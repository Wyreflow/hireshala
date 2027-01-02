import mongoose from "mongoose";

import Job, { JOB_STATUS, JOB_POSTED_BY_TYPES } from "../models/job.model.js";
import Application from "../../application/models/application.model.js";
import {
  buildRecruiterStatusFilter,
  applyRecruiterStatusFilter,
  applyDeletedByRoleFilter,
} from "../../../helpers/recruiterListingQuery.helper.js";
import { buildManagedOpportunityCondition } from "../../../utils/managedOpportunity.util.js";
import {
  applyWorkModeFilter,
  buildWorkModeCondition,
} from "../../../helpers/workMode.helper.js";

import logger from "../../../config/logger.config.js";

import User from "../../auth/models/user.model.js";
import Company from "../../company/models/company.model.js";

/* -------------------------------------------------------------------------- */
/*                              Select Fields                                 */
/* -------------------------------------------------------------------------- */

const CandidateJobBaseSelect = `
  jobId
  title
  companyId
  recruiterId
  postedByType
  isManaged
  badge
  workMode
  workModes
  experience
  location
  package
`;

const CandidateJobDetailSelect = `
  ${CandidateJobBaseSelect}
  createdAt
  employmentType
  numberOfOpenings
  applicationEndDate
  aboutTheRole
  preferredQualifications
  additionalInfo
  additionalCompensation
  employeeBenefits
  additionalEmployeeBenefits
  publishedAt
`;

const CandidateJobListSelect = `
  ${CandidateJobBaseSelect}
  publishedAt
  createdAt
`;

const RecruiterJobBaseSelect = `
  jobId
  title
  companyId
  recruiterId
  postedByType
  isManaged
  badge
  workMode
  workModes
  experience
  location
  package
  numberOfOpenings
  status
  views
  uniqueViews
  createdAt
  employmentType
  applicationEndDate
  aboutTheRole
  preferredQualifications
  additionalInfo
  additionalCompensation
  employeeBenefits
  additionalEmployeeBenefits
  contactEmail
  postingPlan
  plan
  isPaid
  deletionReason
  deletedAt
  isDeleted
  deletedBy
  deletedByRole
  rejectionReason
  rejectedAt
  recheckReason
  recheckedAt
`;

const RecruiterJobDetailSelect = `
  ${CandidateJobDetailSelect}
  status
  views
  uniqueViews
  contactEmail
  applicationInstructions
  postingPlan
  plan
  isPaid
  deletionReason
  deletedAt
  isDeleted
  deletedBy
  deletedByRole
  rejectionReason
  rejectedAt
  recheckReason
  recheckedAt
`;

/* -------------------------------------------------------------------------- */
/*                          Build Public Job Query                             */
/* -------------------------------------------------------------------------- */

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildPublicJobQuery = ({
  search,
  workMode,
  department,
  category,
  location,
  experience,
  minSalary,
  maxSalary,
  isManaged,
  postedByType,
} = {}) => {
  const query = {
    status: JOB_STATUS.PUBLISHED,
  };
  const andConditions = [
    {
      $or: [
        { applicationEndDate: null },
        { applicationEndDate: { $gte: new Date() } },
        { isManaged: true },
        { postedByType: JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA },
        { postingPlan: "PREMIUM" },
        { plan: "PREMIUM" },
        { isPaid: true },
      ],
    },
  ];

  const managedCondition = buildManagedOpportunityCondition({
    isManaged,
    postedByType,
    managedValue: JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA,
    directValue: JOB_POSTED_BY_TYPES.POSTED_DIRECTLY_BY_COMPANY,
  });
  if (managedCondition) {
    andConditions.push(managedCondition);
  }

  if (search) {
    query.$text = { $search: search };
  }

  if (workMode) {
    const workModeCondition = buildWorkModeCondition(workMode);
    if (workModeCondition) {
      andConditions.push(workModeCondition);
    }
  }

  if (department) {
    query.department = department;
  }

  if (category) {
    query.category = category;
  }

  if (location) {
    // Match a location fragment in any stored location field without treating it as a regex.
    const locationPattern = new RegExp(escapeRegex(location), "i");
    andConditions.push({
      $or: [
        { "location.city": locationPattern },
        { "location.state": locationPattern },
        { "location.country": locationPattern },
      ],
    });
  }

  if (experience) {
    // Experience is stored as a label, so compare the full value without case sensitivity.
    query.experience = new RegExp(`^${escapeRegex(experience)}$`, "i");
  }

  // Overlap a requested range with the stored CTC range using its opposite bound.
  if (minSalary !== undefined) {
    query["package.maxCTC"] = { $gte: minSalary };
  }

  if (maxSalary !== undefined) {
    query["package.minCTC"] = { $lte: maxSalary };
  }

  query.$and = andConditions;
  return query;
};

const buildPublicJobSort = (sort, search) => {
  // Sort before pagination; relevance uses MongoDB's existing text search score.
  switch (sort) {
    case "salary_high_to_low":
      return { "package.maxCTC": -1, createdAt: -1 };
    case "salary_low_to_high":
      return { "package.minCTC": 1, createdAt: -1 };
    case "deadline":
      return { applicationEndDate: 1, createdAt: -1 };
    case "relevance":
      return search ? { score: { $meta: "textScore" }, createdAt: -1 } : { createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
};

/* -------------------------------------------------------------------------- */
/*                        Build Recruiter Job Query                            */
/* -------------------------------------------------------------------------- */

const buildRecruiterJobQuery = async ({
  search,
  workMode,
  status,
  recruiterId,
} = {}) => {
  const query = {
    deletedByRole: { $ne: "RECRUITER" },
  };

  if (search) {
    query.$text = { $search: search };
  }

  const statusFilter = buildRecruiterStatusFilter({
    status,
    deadlineField: "applicationEndDate",
    allStatuses: Object.values(JOB_STATUS),
  });
  applyRecruiterStatusFilter(query, statusFilter);
  await applyDeletedByRoleFilter(query, status);

  if (workMode) {
    applyWorkModeFilter(query, workMode);
  }

  if (recruiterId) {
    query.recruiterId = recruiterId;
  }

  return query;
};

/* -------------------------------------------------------------------------- */
/*                         Populate Job Relations                              */
/* -------------------------------------------------------------------------- */

const populateJobRelations = (query) =>
  query
    .populate({
      path: "companyId",
      select: "organizationName logo location website companyDescription",
    })
    .populate({
      path: "recruiterId",
      select: "firstName lastName userId companyName",
    })
    .populate({
      path: "deletedBy",
      select: "role",
    });

const mapPublicJob = (job, { includePublishedAt = false } = {}) => {
  const { publishedAt, createdAt, ...jobFields } = job;

  if (Array.isArray(jobFields.skills) && jobFields.skills.length === 0) {
    delete jobFields.skills;
  }

  return {
    ...jobFields,
    ...(includePublishedAt ? { publishedAt } : {}),
    postedAt: publishedAt || createdAt,
  };
};

/* -------------------------------------------------------------------------- */
/*                           Find Public Jobs                                  */
/* -------------------------------------------------------------------------- */

export const findPublicJobs = async ({
  page = 1,
  limit = 10,
  search,
  workMode,
  department,
  category,
  location,
  experience,
  minSalary,
  maxSalary,
  isManaged,
  postedByType,
  sort,
} = {}) => {
  const query = buildPublicJobQuery({
    search,
    workMode,
    department,
    category,
    location,
    experience,
    minSalary,
    maxSalary,
    isManaged,
    postedByType,
  });

  const jobs = await populateJobRelations(
    Job.find(query)
      .sort(buildPublicJobSort(sort, search))
      .skip((page - 1) * limit)
      .limit(limit)
      .select(CandidateJobListSelect),
  ).lean();

  return jobs.map((job) => mapPublicJob(job));
};

/* -------------------------------------------------------------------------- */
/*                         Count Public Jobs                                   */
/* -------------------------------------------------------------------------- */

export const countPublicJobs = async ({
  search,
  workMode,
  department,
  category,
  location,
  experience,
  minSalary,
  maxSalary,
  isManaged,
  postedByType,
} = {}) => {
  const query = buildPublicJobQuery({
    search,
    workMode,
    department,
    category,
    location,
    experience,
    minSalary,
    maxSalary,
    isManaged,
    postedByType,
  });

  return await Job.countDocuments(query);
};

/* -------------------------------------------------------------------------- */
/*                       Public Job Filter Options                            */
/* -------------------------------------------------------------------------- */

export const findPublicJobFilterOptions = async () => {
  const publicJobsOnly = buildPublicJobQuery();
  const [departments, categories, workModes, experiences, locations] = await Promise.all([
    Job.distinct("department", publicJobsOnly),
    Job.distinct("category", publicJobsOnly),
    Job.distinct("workMode", publicJobsOnly),
    Job.distinct("experience", publicJobsOnly),
    Job.aggregate([
      { $match: publicJobsOnly },
      {
        $group: {
          _id: {
            city: "$location.city",
            state: "$location.state",
            country: "$location.country",
          },
        },
      },
      { $sort: { "_id.city": 1, "_id.state": 1, "_id.country": 1 } },
      { $project: { _id: 0, city: "$_id.city", state: "$_id.state", country: "$_id.country" } },
    ]),
  ]);

  // Keep filter options unique, sorted, and limited to values used by public jobs.
  const cleanValues = (values) => values.filter((value) => typeof value === "string" && value.trim()).sort();
  return {
    departments: cleanValues(departments),
    categories: cleanValues(categories),
    locations: locations.filter((location) => location.city || location.state || location.country),
    workModes: cleanValues(workModes),
    experiences: cleanValues(experiences),
  };
};

/* -------------------------------------------------------------------------- */
/*                         Public Job Suggestions                             */
/* -------------------------------------------------------------------------- */

export const findPublicJobSuggestions = async (searchTerm) => {
  const pattern = new RegExp(escapeRegex(searchTerm), "i");
  // Search existing company and job fields while bounding the candidates used for suggestions.
  const matchingCompanies = await Company.find({ organizationName: pattern })
    .select("organizationName")
    .sort({ organizationName: 1 })
    .limit(100)
    .lean();
  const companyIds = matchingCompanies.map((company) => company._id);
  const suggestionMatches = [
    { title: pattern },
    { department: pattern },
    { category: pattern },
    { skills: pattern },
    { "location.city": pattern },
    { "location.state": pattern },
    { "location.country": pattern },
  ];

  if (companyIds.length) {
    suggestionMatches.push({ companyId: { $in: companyIds } });
  }

  const jobs = await Job.find({
    ...buildPublicJobQuery(),
    $or: suggestionMatches,
  })
    .select("title companyId department category skills location")
    .populate({ path: "companyId", select: "organizationName" })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  // Deduplicate suggestions across jobs and fields while tracking repeated matches.
  const candidates = new Map();
  const addSuggestion = (type, value) => {
    if (typeof value !== "string" || !value.trim() || !value.toLowerCase().includes(searchTerm.toLowerCase())) return;
    const normalizedValue = value.trim();
    const key = normalizedValue.toLowerCase();
    const existing = candidates.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      candidates.set(key, { type, value: normalizedValue, count: 1 });
    }
  };

  for (const job of jobs) {
    addSuggestion("title", job.title);
    addSuggestion("company", job.companyId?.organizationName);
    for (const skill of job.skills || []) addSuggestion("skill", skill);
    addSuggestion("location", job.location?.city);
    addSuggestion("location", job.location?.state);
    addSuggestion("location", job.location?.country);
    addSuggestion("department", job.department);
    addSuggestion("category", job.category);
  }

  // Rank direct prefixes and repeated suggestions ahead of secondary field matches.
  const typeOrder = { title: 0, company: 1, skill: 2, location: 3, department: 4, category: 5 };
  return [...candidates.values()]
    .sort((left, right) => {
      const leftPrefix = left.value.toLowerCase().startsWith(searchTerm.toLowerCase()) ? 1 : 0;
      const rightPrefix = right.value.toLowerCase().startsWith(searchTerm.toLowerCase()) ? 1 : 0;
      return rightPrefix - leftPrefix || right.count - left.count || typeOrder[left.type] - typeOrder[right.type];
    })
    .slice(0, 10)
    .map(({ type, value }) => ({ type, value }));
};

/* -------------------------------------------------------------------------- */
/*                        Similar Public Jobs                                 */
/* -------------------------------------------------------------------------- */

export const findSimilarPublicJobs = async (sourceJob, { limit = 10 } = {}) => {
  const conditions = [];
  const scoreParts = [];
  const addExactMatch = (field, value, weight) => {
    if (typeof value !== "string" || !value.trim()) return;
    conditions.push({ [field]: value });
    scoreParts.push({ $cond: [{ $eq: [`$${field}`, value] }, weight, 0] });
  };

  // Give stronger weight to shared departments and categories than broad work-mode matches.
  addExactMatch("department", sourceJob.department, 5);
  addExactMatch("category", sourceJob.category, 4);
  addExactMatch("workMode", sourceJob.workMode, 1);
  addExactMatch("experience", sourceJob.experience, 1);
  addExactMatch("location.city", sourceJob.location?.city, 3);
  addExactMatch("location.state", sourceJob.location?.state, 2);

  const skills = [...new Set((sourceJob.skills || []).filter((skill) => typeof skill === "string" && skill.trim()))];
  if (skills.length) {
    conditions.push({ skills: { $in: skills } });
    scoreParts.push({
      $multiply: [
        2,
        { $size: { $setIntersection: [{ $ifNull: ["$skills", []] }, skills] } },
      ],
    });
  }

  if (!conditions.length) return [];

  // Exclude the source job and unpublished records before ranking similar public jobs.
  const publicJobQuery = buildPublicJobQuery();
  const rankedJobs = await Job.aggregate([
    {
      $match: {
        ...publicJobQuery,
        _id: { $ne: sourceJob._id },
        $and: [
          ...publicJobQuery.$and,
          { $or: conditions },
        ],
      },
    },
    { $addFields: { similarityScore: { $add: scoreParts } } },
    { $sort: { similarityScore: -1, createdAt: -1 } },
    { $limit: limit },
    { $project: { _id: 1 } },
  ]);
  const rankedIds = rankedJobs.map((job) => job._id);
  if (!rankedIds.length) return [];

  // Fetch only ranked public jobs and reuse the same fields and populated relations as job listings.
  const jobs = await populateJobRelations(
    Job.find({ ...publicJobQuery, _id: { $in: rankedIds } })
      .select(CandidateJobBaseSelect),
  ).lean();
  const jobsById = new Map(jobs.map((job) => [String(job._id), job]));
  return rankedIds.map((id) => jobsById.get(String(id))).filter(Boolean);
};

/* -------------------------------------------------------------------------- */
/*                    Count Recruiter Posted Jobs                              */
/* -------------------------------------------------------------------------- */

export const countRecruiterPostedJobs = async (
  recruiterId,
  { search, workMode, status } = {},
) => {
  const query = await buildRecruiterJobQuery({
    search,
    workMode,
    status,
    recruiterId,
  });

  return await Job.countDocuments(query);
};

/* -------------------------------------------------------------------------- */
/*                         Find Public Job By ID                               */
/* -------------------------------------------------------------------------- */

export const findPublicJobById = async (id) => {
  const job = await populateJobRelations(
    Job.findOne({
      _id: id,
      ...buildPublicJobQuery(),
    }).select(CandidateJobDetailSelect),
  ).lean();

  return job ? mapPublicJob(job, { includePublishedAt: true }) : job;
};

/* -------------------------------------------------------------------------- */
/*                              Update View                                    */
/* -------------------------------------------------------------------------- */

export const updateView = (jobId, { isUnique = false } = {}) => {
  const inc = isUnique ? { views: 1, uniqueViews: 1 } : { views: 1 };
  Job.updateOne({ _id: jobId }, { $inc: inc }).catch((err) =>
    logger.error(err),
  );
};

/* -------------------------------------------------------------------------- */
/*                              Create Job                                     */
/* -------------------------------------------------------------------------- */

export const createJob = async (jobData) => {
  return await Job.create(jobData);
};

/* -------------------------------------------------------------------------- */
/*                              Update Job                                     */
/* -------------------------------------------------------------------------- */

export const updateJob = async (jobId, updateData) => {
  return await Job.findByIdAndUpdate(jobId, updateData, {
    new: true,
    runValidators: true,
  })
    .populate({
      path: "companyId",
      select: "organizationName logo location website",
    })
    .populate({
      path: "recruiterId",
      select: "firstName lastName userId companyName",
    });
};

/* -------------------------------------------------------------------------- */
/*                              Delete Job                                     */
/* -------------------------------------------------------------------------- */

export const deleteJob = async (
  jobId,
  { deletedBy = null, deletedByRole = "RECRUITER" } = {},
) => {
  return await Job.findByIdAndUpdate(
    jobId,
    {
      $set: {
        status: JOB_STATUS.DELETED,
        isDeleted: true,
        deletedAt: new Date(),
        deletedBy,
        deletedByRole,
        publishedAt: null,
      },
    },
    { new: true },
  );
};

/* -------------------------------------------------------------------------- */
/*                           Find Job By ID                                    */
/* -------------------------------------------------------------------------- */

export const findJobById = async (jobId, populateFields = []) => {
  let query = Job.findById(jobId);

  populateFields.forEach((field) => {
    if (field === "recruiterId") {
      query = query.populate({
        path: "recruiterId",
        populate: { path: "userId", select: "email" },
      });
    } else {
      query = query.populate(field);
    }
  });

  return await query;
};

/* -------------------------------------------------------------------------- */
/*                     Find Recruiter Posted Jobs                              */
/* -------------------------------------------------------------------------- */

export const findRecruiterPostedJobs = async (
  recruiterId,
  { page = 1, limit = 10, search, workMode, status } = {},
) => {
  const query = await buildRecruiterJobQuery({
    search,
    workMode,
    status,
    recruiterId,
  });

  const jobs = await populateJobRelations(
    Job.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(RecruiterJobBaseSelect),
  ).lean();

  // Applications are the source of truth for the per-listing count.
  const counts = jobs.length
    ? await Application.aggregate([
        { $match: { jobId: { $in: jobs.map((job) => job._id) } } },
        { $group: { _id: "$jobId", count: { $sum: 1 } } },
      ])
    : [];
  const countByJob = new Map(counts.map((row) => [String(row._id), row.count]));

  return jobs.map((job) => ({
    ...job,
    applicationCount: countByJob.get(String(job._id)) ?? 0,
  }));
};

export const getRecruiterJobIds = async (recruiterId) => {
  const rows = await Job.find({ recruiterId }).select("_id").lean();
  return rows.map((row) => row._id);
};

export const getRecruiterJobTitleById = async (recruiterId, jobId) => {
  const doc = await Job.findOne({ _id: jobId, recruiterId }).select("title").lean();
  return doc?.title || null;
};

/* -------------------------------------------------------------------------- */
/*                  Find Recruiter Posted Job By ID                            */
/* -------------------------------------------------------------------------- */

export const findRecruiterPostedJobById = async (recruiterId, jobId) => {
  return await populateJobRelations(
    Job.findOne({
      _id: jobId,
      recruiterId: recruiterId,
      deletedByRole: { $ne: "RECRUITER" },
    }).select(RecruiterJobDetailSelect),
  ).lean();
};

/* -------------------------------------------------------------------------- */
/*                               Get Stats                                     */
/* -------------------------------------------------------------------------- */

export const getStats = async (recruiterId = null) => {
  const pipeline = [];

  if (recruiterId) {
    pipeline.push({
      $match: {
        recruiterId: new mongoose.Types.ObjectId(recruiterId),
        deletedByRole: { $ne: "RECRUITER" },
      },
    });
  }

  pipeline.push({
    $group: {
      _id: "$status",
      count: { $sum: 1 },
    },
  });

  return Job.aggregate(pipeline);
};

/* -------------------------------------------------------------------------- */
/*                            Increment Views                                  */
/* -------------------------------------------------------------------------- */

export const incrementViews = async (jobId) => {
  return await Job.findByIdAndUpdate(jobId, {
    $inc: {
      views: 1,
    },
  });
};

/* -------------------------------------------------------------------------- */
/*                              Get All Jobs                                   */
/* -------------------------------------------------------------------------- */

export const getAllJobs = async (query) => {
  return await Job.find(query)
    .populate("companyId")
    .populate({
      path: "recruiterId",
      populate: { path: "userId", select: "email" },
    })
    .sort({ createdAt: -1 });
};

/* -------------------------------------------------------------------------- */
/*                  Get Users For New Job Notifications                       */
/* -------------------------------------------------------------------------- */

/**
 * Finds active users who have enabled the
 * "Jobs & Internships" email preference.
 *
 * These users are eligible to receive an email when
 * a job is published by Admin.
 *
 * User authentication data comes from the User collection.
 * Candidate firstName comes from the Candidate collection.
 */

export const getUsersForJobNotifications = async () => {
  return await User.aggregate([
    {
      $match: {
        isActive: true,
        "emailPreferences.jobsAndInternships": true,
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Join User with Candidate                                               */
    /* ---------------------------------------------------------------------- */

    {
      $lookup: {
        from: "candidates",
        localField: "_id",
        foreignField: "userId",
        as: "candidate",
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Convert candidate array into object                                    */
    /* ---------------------------------------------------------------------- */

    {
      $unwind: {
        path: "$candidate",
        preserveNullAndEmptyArrays: true,
      },
    },

    /* ---------------------------------------------------------------------- */
    /* Select only required fields                                            */
    /* ---------------------------------------------------------------------- */

    {
      $project: {
        _id: 1,
        email: 1,
        firstName: "$candidate.firstName",
        lastName: "$candidate.lastName",
      },
    },
  ]);
};

export const expireJobs = async () => {
  const now = new Date();
  return await Job.updateMany(
    {
      status: JOB_STATUS.PUBLISHED,
      isManaged: { $ne: true },
      postedByType: { $ne: JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA },
      postingPlan: { $ne: "PREMIUM" },
      plan: { $ne: "PREMIUM" },
      isPaid: { $ne: true },
      applicationEndDate: {
        $lt: now,
      },
    },
    {
      $set: {
        status: JOB_STATUS.EXPIRED,
        closedAt: now,
      },
    },
  );
};
