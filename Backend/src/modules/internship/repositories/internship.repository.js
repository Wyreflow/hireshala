import Internship, {
  INTERNSHIP_STATUS,
  INTERNSHIP_POSTED_BY_TYPES,
} from "../models/internship.model.js";
import SavedInternship from "../models/saved-internship.model.js";
import InternshipReport from "../models/internship-report.model.js";
import InternshipEvent from "../models/internship-event.model.js";
import Company from "../../company/models/company.model.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import mongoose from "mongoose";
import Application from "../../application/models/application.model.js";
import { escapeRegex, decodeCursor } from "../utils/internship.utils.js";
import logger from "../../../config/logger.config.js";
import {
  buildRecruiterStatusFilter,
  applyRecruiterStatusFilter,
  applyDeletedByRoleFilter,
} from "../../../helpers/recruiterListingQuery.helper.js";
import { buildManagedOpportunityCondition } from "../../../utils/managedOpportunity.util.js";
import { applyWorkModeFilter } from "../../../helpers/workMode.helper.js";

/* -------------------------------------------------------------------------- */
/*                               Select Fields                                */
/* -------------------------------------------------------------------------- */

// Public responses never include the recruiter (no personal data).
export const publicInternshipBaseSelect =
  "internshipId title companyId department category postedByType isManaged badge workMode workModes location internshipType internshipDuration skills stipend numberOfOpenings applicationDeadline status createdAt";

// The owner's own views also carry the recruiter reference.
const recruiterInternshipBaseSelect = `${publicInternshipBaseSelect} recruiterId views deletionReason deletedAt isDeleted deletedBy deletedByRole rejectionReason rejectedAt recheckReason recheckedAt`;

const detailFields = `
  aboutRole
  preferredQualification
  additionalInfo
  skills
  perks
  additionalPerks
  contactEmail
  applicationInstructions
  postingPlan
  plan
  isPaid
  views
  uniqueViews
  applicationCount
  updatedAt`;

const publicInternshipDetailSelect = `${publicInternshipBaseSelect}${detailFields}`;
const recruiterInternshipDetailSelect = `${recruiterInternshipBaseSelect}${detailFields}`;

/* -------------------------------------------------------------------------- */
/*                           Build Public Query                               */
/* -------------------------------------------------------------------------- */

/**
 * Search title, department, category, location, skills and company name.
 * Partial words work ("pyth" finds "Python").
 */
const applySearch = async (query, search) => {
  if (!search) return;

  const pattern = new RegExp(escapeRegex(search), "i");

  const companies = await Company.find({ organizationName: pattern })
    .select("_id")
    .limit(200)
    .lean();

  query.$or = [
    { title: pattern },
    { department: pattern },
    { category: pattern },
    { location: pattern },
    { skills: pattern },
    ...(companies.length
      ? [{ companyId: { $in: companies.map((company) => company._id) } }]
      : []),
  ];
};

export const buildPublicInternshipQuery = async ({
  search,
  workMode,
  department,
  category,
  location,
  minStipend,
  duration,
  featured,
  isManaged,
  postedByType,
} = {}) => {
  const query = {
    isActive: true,
    status: INTERNSHIP_STATUS.PUBLISHED,
    // Hide a listing as soon as its deadline passes (null = no deadline, managed/premium = manual close/delete only).
    $and: [
      {
        $or: [
          { applicationDeadline: null },
          { applicationDeadline: { $gte: new Date() } },
          { isManaged: true },
          { postedByType: INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA },
          { postingPlan: "PREMIUM" },
          { plan: "PREMIUM" },
          { isPaid: true },
        ],
      },
    ],
  };

  await applySearch(query, search);

  if (workMode) {
    applyWorkModeFilter(query, workMode);
  }

  if (department) {
    query.department = department;
  }

  if (category) {
    query.category = category;
  }

  if (location) {
    query.location = new RegExp(escapeRegex(location), "i");
  }

  if (duration) {
    query.internshipDuration = new RegExp(`^${escapeRegex(duration)}$`, "i");
  }

  if (minStipend !== undefined) {
    query["stipend.max"] = { $gte: minStipend };
  }

  if (featured === true) {
    query.isFeatured = true;
  } else if (featured === false) {
    query.isFeatured = { $ne: true };
  }

  const managedCondition = buildManagedOpportunityCondition({
    isManaged,
    postedByType,
    managedValue: INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA,
    directValue: INTERNSHIP_POSTED_BY_TYPES.POSTED_DIRECTLY_BY_COMPANY,
  });
  if (managedCondition) {
    query.$and = [...(query.$and || []), managedCondition];
  }

  return query;
};

const PUBLIC_SORTS = {
  newest: { createdAt: -1, _id: -1 },
  stipend: { "stipend.max": -1, createdAt: -1, _id: -1 },
  deadline: { applicationDeadline: 1, _id: 1 },
};

// No isActive filter here: the expiry cron sets isActive=false on closed
// listings, and the owner must still see them.
const buildRecruiterInternshipQuery = async ({
  recruiterId,
  status,
  search,
  workMode,
} = {}) => {
  const query = {
    recruiterId,
    deletedByRole: { $ne: "RECRUITER" },
  };

  await applySearch(query, search);

  const statusFilter = buildRecruiterStatusFilter({
    status,
    deadlineField: "applicationDeadline",
    allStatuses: Object.values(INTERNSHIP_STATUS),
  });
  applyRecruiterStatusFilter(query, statusFilter);
  await applyDeletedByRoleFilter(query, status);

  if (workMode) {
    applyWorkModeFilter(query, workMode);
  }

  return query;
};

/* -------------------------------------------------------------------------- */
/*                           Populate Relations                               */
/* -------------------------------------------------------------------------- */

export const populateCompany = (query) =>
  query.populate({
    path: "companyId",
    select: "organizationName logo location website companyDescription",
  });

const populateInternshipRelations = (query) =>
  populateCompany(query)
    .populate({
      path: "recruiterId",
      select: "firstName lastName userId companyName",
    })
    .populate({
      path: "deletedBy",
      select: "role",
    });

/* -------------------------------------------------------------------------- */
/*                          Public Internship List                            */
/* -------------------------------------------------------------------------- */

export const getAllPublicInternships = async ({
  page = 1,
  limit = 10,
  search,
  workMode,
  department,
  category,
  location,
  minStipend,
  duration,
  featured,
  isManaged,
  postedByType,
  sort = "newest",
  cursor,
} = {}) => {
  const query = await buildPublicInternshipQuery({
    search,
    workMode,
    department,
    category,
    location,
    minStipend,
    duration,
    featured,
    isManaged,
    postedByType,
  });

  // Cursor paging (newest first): continue after the last item of the previous
  // page instead of skipping rows, so deep pages stay fast.
  const after = cursor && sort === "newest" ? decodeCursor(cursor) : null;

  if (after) {
    query.$and = [
      ...(query.$and || []),
      {
        $or: [
          { createdAt: { $lt: after.createdAt } },
          { createdAt: after.createdAt, _id: { $lt: new mongoose.Types.ObjectId(after.id) } },
        ],
      },
    ];
  }

  return await populateCompany(
    Internship.find(query)
      .sort(PUBLIC_SORTS[sort] || PUBLIC_SORTS.newest)
      .skip(after ? 0 : (page - 1) * limit)
      .limit(limit)
      .select(publicInternshipBaseSelect),
  ).lean();
};

/* -------------------------------------------------------------------------- */
/*                          Public Internship Count                           */
/* -------------------------------------------------------------------------- */

export const getPublicInternshipsCount = async ({
  search,
  workMode,
  department,
  category,
  location,
  minStipend,
  duration,
  featured,
  isManaged,
  postedByType,
} = {}) => {
  const query = await buildPublicInternshipQuery({
    search,
    workMode,
    department,
    category,
    location,
    minStipend,
    duration,
    featured,
    isManaged,
    postedByType,
  });

  return await Internship.countDocuments(query);
};

/* -------------------------------------------------------------------------- */
/*                        Public Internship Details                           */
/* -------------------------------------------------------------------------- */

export const getPublicInternshipById = async (id) => {
  const internship = await populateCompany(
    Internship.findOne({
      _id: id,
      status: INTERNSHIP_STATUS.PUBLISHED,
      isActive: true,
      $or: [
        { applicationDeadline: null },
        { applicationDeadline: { $gte: new Date() } },
        { isManaged: true },
        { postedByType: INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA },
        { postingPlan: "PREMIUM" },
        { plan: "PREMIUM" },
        { isPaid: true },
      ],
    }).select(publicInternshipDetailSelect),
  ).lean();

  if (!internship) return null;

  const cleaned = { ...internship };
  if (Array.isArray(cleaned.skills) && cleaned.skills.length === 0) {
    delete cleaned.skills;
  }

  return cleaned;
};

/* -------------------------------------------------------------------------- */
/*                           Increment Views                                  */
/* -------------------------------------------------------------------------- */

export const incrementApplicationCount = async (id) => {
  return await Internship.updateOne({ _id: id }, { $inc: { applicationCount: 1 } });
};

// Fire and forget: a failed counter must never break the page.
export const incrementInternshipViews = (id, { isUnique = false } = {}) => {
  const inc = isUnique ? { views: 1, uniqueViews: 1 } : { views: 1 };
  Internship.updateOne({ _id: id }, { $inc: inc }).catch((error) =>
    logger.error("Failed to increment internship views", {
      message: error.message,
    }),
  );
};

/* -------------------------------------------------------------------------- */
/*                           Create Internship                                */
/* -------------------------------------------------------------------------- */

export const createInternship = async (internshipData) => {
  return await Internship.create(internshipData);
};
/* -------------------------------------------------------------------------- */
/*                        Recruiter Internships                               */
/* -------------------------------------------------------------------------- */

export const getRecruiterInternships = async (
  recruiterId,
  { page = 1, limit = 10, status, search, workMode } = {},
) => {
  const query = await buildRecruiterInternshipQuery({
    recruiterId,
    status,
    search,
    workMode,
  });

  const internships = await populateInternshipRelations(
    Internship.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(recruiterInternshipDetailSelect),
  ).lean();

  // Applications are the source of truth for the per-listing count.
  const counts = internships.length
    ? await Application.aggregate([
        { $match: { internshipId: { $in: internships.map((item) => item._id) } } },
        { $group: { _id: "$internshipId", count: { $sum: 1 } } },
      ])
    : [];
  const countByInternship = new Map(
    counts.map((row) => [String(row._id), row.count]),
  );

  return internships.map((item) => ({
    ...item,
    applicationCount: countByInternship.get(String(item._id)) ?? 0,
  }));
};

/* -------------------------------------------------------------------------- */
/*                     Recruiter Internship Count                             */
/* -------------------------------------------------------------------------- */

export const countRecruiterInternships = async (
  recruiterId,
  { status, search, workMode } = {},
) => {
  const query = await buildRecruiterInternshipQuery({
    recruiterId,
    status,
    search,
    workMode,
  });

  return await Internship.countDocuments(query);
};

/* -------------------------------------------------------------------------- */
/*                         Internship Dashboard Stats                         */
/* -------------------------------------------------------------------------- */

export const getInternshipStats = async (recruiterId) => {
  const pipeline = [
    {
      $match: {
        recruiterId: new mongoose.Types.ObjectId(recruiterId),
        deletedByRole: { $ne: "RECRUITER" },
      },
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ];

  return await Internship.aggregate(pipeline);
};

/* -------------------------------------------------------------------------- */
/*                     Recruiter Internship Details                           */
/* -------------------------------------------------------------------------- */

export const getRecruiterInternshipById = async (recruiterId, internshipId) => {
  return await populateInternshipRelations(
    Internship.findOne({
      _id: internshipId,
      recruiterId,
      deletedByRole: { $ne: "RECRUITER" },
    }).select(recruiterInternshipDetailSelect),
  ).lean();
};

/* -------------------------------------------------------------------------- */
/*                         Find Internship By Id                              */
/* -------------------------------------------------------------------------- */

export const findInternshipById = async (id) => {
  return await Internship.findById(id);
};
/* -------------------------------------------------------------------------- */
/*                           Update Internship                                */
/* -------------------------------------------------------------------------- */

export const updateInternship = async (id, internshipData) => {
  return await Internship.findByIdAndUpdate(id, internshipData, {
    new: true,
    runValidators: true,
  });
};

/* -------------------------------------------------------------------------- */
/*                           Delete Internship                                */
/* -------------------------------------------------------------------------- */

export const deleteInternship = async (
  id,
  { deletedBy = null, deletedByRole = "RECRUITER" } = {},
) => {
  const deleted = await Internship.findByIdAndUpdate(
    id,
    {
      $set: {
        status: INTERNSHIP_STATUS.DELETED,
        isDeleted: true,
        isActive: false,
        publishedAt: null,
        deletedAt: new Date(),
        deletedBy,
        deletedByRole,
      },
    },
    { new: true },
  );

  if (deleted) {
    // Remove what only made sense for an active listing (saves, reports, tracking).
    // Keep candidate Application records intact so students still see DELETED status.
    // A failed clean-up must not undo or fail the delete.
    try {
      await Promise.all([
        SavedInternship.deleteMany({ internshipId: id }),
        InternshipReport.deleteMany({ internshipId: id }),
        InternshipEvent.deleteMany({ internshipId: id }),
      ]);
    } catch (error) {
      logger.warn("Internship clean-up after delete failed", { message: error.message });
    }
  }

  return deleted;
};

export const countInternshipApplications = async (internshipId) => {
  return await Application.countDocuments({ internshipId });
};

/* -------------------------------------------------------------------------- */
/*              All internship ids of a recruiter (no paging)                 */
/* -------------------------------------------------------------------------- */

export const getRecruiterInternshipIds = async (recruiterId) => {
  const rows = await Internship.find({
    recruiterId,
    deletedByRole: { $ne: "RECRUITER" },
  })
    .select("_id")
    .lean();

  return rows.map((row) => row._id);
};

export const getRecruiterInternshipTitleById = async (recruiterId, internshipId) => {
  const doc = await Internship.findOne({ _id: internshipId, recruiterId })
    .select("title")
    .lean();
  return doc?.title || null;
};

export const saveInternship = async (internship) => {
  return await internship.save();
};

export const closeExpiredInternships = async () => {
  const now = new Date();
  return await Internship.updateMany(
    {
      status: INTERNSHIP_STATUS.PUBLISHED,
      isManaged: { $ne: true },
      postedByType: { $ne: INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA },
      postingPlan: { $ne: "PREMIUM" },
      plan: { $ne: "PREMIUM" },
      isPaid: { $ne: true },
      applicationDeadline: { $lt: now },
    },
    {
      $set: {
        status: INTERNSHIP_STATUS.CLOSED,
        isActive: false,
        closedAt: now,
      },
    }
  );
};
