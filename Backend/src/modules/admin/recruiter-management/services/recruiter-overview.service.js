import ApiError from "../../../../utils/apiError.util.js";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Company from "../../../company/models/company.model.js";
import { findCandidatesByUserIds } from "../../job-management/repositories/job-applicants.repository.js";
import { getAccessSummaries } from "./recruiter-access.service.js";
import {
  findRecruiterWithLogin,
  findRecruiterCompany,
  findListedPartnerCompanyByName,
  findRecruiterJobs,
  findRecruiterInternships,
  findFreeJobPricing,
  countApplicationsForPosts,
  findApplicationsWithStatus,
} from "../repositories/recruiter-overview.repository.js";
import { mapRecruiterToPlanDto } from "../repositories/recruiter-plan.repository.js";
import {
  getPostingEligibility,
  resolveVisibleCompanyForRecruiter,
} from "../../../recruiter/helper/profileCompletion.helper.js";
import {
  HIRED_STATUSES,
  isPaidPost,
  isCompanyListedInPartnerDirectory,
  buildRecruiterStats,
  mapHiredCandidate,
  mapRecruiterProfile,
  mapRecruiterCompany,
} from "../utils/recruiter-overview.utils.js";

const indexById = (posts) => new Map(posts.map((post) => [String(post._id), post]));

const toHiredRow = (application, candidates, jobsById, internshipsById) => {
  const isInternship = Boolean(application.internshipId);
  const postId = String(isInternship ? application.internshipId : application.jobId);
  const post = (isInternship ? internshipsById : jobsById).get(postId);
  const candidate = candidates.get(String(application.candidateId?._id));

  return mapHiredCandidate(application, candidate, post, isInternship);
};

const summarizePostingCounts = (jobs, internships, now) => {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );
  const counts = {
    freeTotal: 0,
    freeThisMonth: 0,
    paidTotal: 0,
    paidThisMonth: 0,
  };

  for (const post of [...jobs, ...internships]) {
    if (post.status === "DRAFT" || post.status === "PENDING_PAYMENT") continue;
    const paid = isPaidPost(post);
    const createdAt = post.createdAt ? new Date(post.createdAt) : null;
    const isThisMonth =
      Boolean(createdAt) && createdAt >= startOfMonth && createdAt <= endOfMonth;

    if (paid) {
      counts.paidTotal += 1;
      if (isThisMonth) counts.paidThisMonth += 1;
    } else {
      counts.freeTotal += 1;
      if (isThisMonth) counts.freeThisMonth += 1;
    }
  }

  return counts;
};

const resolvePartnerListingStatus = async (company, recruiter) => {
  if (isCompanyListedInPartnerDirectory(company)) {
    return true;
  }
  const companyName = company?.organizationName || recruiter?.companyName;
  if (!companyName) return false;
  const listedMatch = await findListedPartnerCompanyByName(companyName);
  return isCompanyListedInPartnerDirectory(listedMatch);
};

/**
 * Everything the admin Recruiter Account Details page shows that is not in the
 * recruiter list: full profile, company, post and application counts, and the
 * candidates this recruiter hired.
 */
export const getRecruiterOverviewService = async (recruiterId) => {
  const recruiter = await findRecruiterWithLogin(recruiterId);

  if (!recruiter) {
    throw new ApiError(404, "Recruiter not found");
  }

  const [company, jobs, internships, freePricing] = await Promise.all([
    findRecruiterCompany(recruiter),
    findRecruiterJobs(recruiterId),
    findRecruiterInternships(recruiterId),
    findFreeJobPricing(),
  ]);

  const isListed = await resolvePartnerListingStatus(company, recruiter);

  const postIds = {
    jobIds: jobs.map((job) => job._id),
    internshipIds: internships.map((internship) => internship._id),
  };

  const [totalApplications, hiredApplications] = await Promise.all([
    countApplicationsForPosts(postIds),
    findApplicationsWithStatus(postIds, HIRED_STATUSES),
  ]);

  const userIds = hiredApplications.map((a) => a.candidateId?._id).filter(Boolean);
  const candidateList = await findCandidatesByUserIds(userIds);
  const candidates = new Map(candidateList.map((c) => [String(c.userId), c]));
  const jobsById = indexById(jobs);
  const internshipsById = indexById(internships);

  const access = (await getAccessSummaries([recruiter._id]))(recruiter._id);
  const now = new Date();
  const postingCounts = summarizePostingCounts(jobs, internships, now);
  const eligibility = getPostingEligibility(
    recruiter,
    resolveVisibleCompanyForRecruiter(recruiter, company)
  );

  return {
    access,
    profile: mapRecruiterProfile(recruiter),
    company: mapRecruiterCompany(company, recruiter, { isListed }),
    profileCompletion: eligibility.recruiterCompletion,
    companyCompletion: eligibility.companyCompletion,
    plan: mapRecruiterToPlanDto(recruiter, postingCounts, freePricing, now),
    stats: buildRecruiterStats({
      jobs,
      internships,
      totalApplications,
      totalHired: hiredApplications.length,
    }),
    hiredCandidates: hiredApplications.map((application) =>
      toHiredRow(application, candidates, jobsById, internshipsById)
    ),
  };
};

const ALLOWED_ADMIN_COMPANY_FIELDS = [
  "organizationName",
  "officialEmail",
  "contactNumber",
  "whatsappNumber",
  "website",
  "linkedin",
  "instagram",
  "registrationNumber",
  "cinNumber",
  "yearFounded",
  "companySize",
  "headquartersLocation",
  "fullAddress",
];

/**
 * Persists admin edits to a recruiter's linked Company record and syncs
 * fallback company fields on the Recruiter document so refreshes reflect them.
 */
export const updateRecruiterCompanyService = async (recruiterId, payload = {}) => {
  const recruiter = await Recruiter.findById(recruiterId);
  if (!recruiter) {
    throw new ApiError(404, "Recruiter not found");
  }

  const companyUpdates = {};
  for (const field of ALLOWED_ADMIN_COMPANY_FIELDS) {
    if (payload[field] !== undefined) {
      companyUpdates[field] = payload[field];
    }
  }
  if (payload.headquartersLocation !== undefined) {
    companyUpdates.location = payload.headquartersLocation;
  }

  let updatedCompany = await findRecruiterCompany(recruiter);
  const isOwnedByThisRecruiter = Boolean(
    updatedCompany &&
      updatedCompany.createdByModel === "Recruiter" &&
      updatedCompany.createdBy &&
      String(updatedCompany.createdBy) === String(recruiter._id)
  );
  const isSharedWithOtherRecruiters = Boolean(
    updatedCompany?._id &&
      (await Recruiter.exists({
        companyId: updatedCompany._id,
        _id: { $ne: recruiter._id },
      }))
  );

  if (updatedCompany?._id && isOwnedByThisRecruiter && !isSharedWithOtherRecruiters) {
    updatedCompany = await Company.findByIdAndUpdate(
      updatedCompany._id,
      { $set: companyUpdates },
      { new: true, runValidators: true }
    ).lean();
  } else {
    const baseFields = updatedCompany ? { ...updatedCompany } : {};
    delete baseFields._id;
    delete baseFields.id;
    delete baseFields.createdAt;
    delete baseFields.updatedAt;
    delete baseFields.__v;

    const isolatedDoc = await Company.create({
      ...baseFields,
      ...companyUpdates,
      organizationName:
        companyUpdates.organizationName ||
        baseFields.organizationName ||
        recruiter.companyName ||
        "Company",
      officialEmail:
        companyUpdates.officialEmail ||
        baseFields.officialEmail ||
        recruiter.companyEmail ||
        recruiter.personalEmail ||
        "contact@company.com",
      contactNumber:
        companyUpdates.contactNumber ||
        baseFields.contactNumber ||
        recruiter.contactNumber ||
        "0000000000",
      location:
        companyUpdates.location ||
        companyUpdates.headquartersLocation ||
        baseFields.location ||
        recruiter.location ||
        "India",
      verificationStatus:
        baseFields.verificationStatus ||
        (String(recruiter.accountStatus || "").toLowerCase() === "approved"
          ? "verified"
          : "pending"),
      createdBy: recruiter._id,
      createdByModel: "Recruiter",
      recruiterId: recruiter._id,
      showInDirectory: false,
      showOnWebsite: false,
    });
    updatedCompany =
      typeof isolatedDoc?.toObject === "function"
        ? isolatedDoc.toObject()
        : isolatedDoc;
    recruiter.companyId = updatedCompany._id;
  }

  if (companyUpdates.organizationName !== undefined) {
    recruiter.companyName = companyUpdates.organizationName;
  }
  if (companyUpdates.officialEmail !== undefined) {
    recruiter.companyEmail = companyUpdates.officialEmail;
  }
  if (companyUpdates.website !== undefined) {
    recruiter.website = companyUpdates.website;
  }
  if (companyUpdates.companySize !== undefined) {
    recruiter.companySize = companyUpdates.companySize;
  }
  if (companyUpdates.headquartersLocation !== undefined) {
    recruiter.location = companyUpdates.headquartersLocation;
  }
  await recruiter.save();

  const isListed = await resolvePartnerListingStatus(updatedCompany, recruiter);

  return {
    company: mapRecruiterCompany(updatedCompany, recruiter.toObject(), { isListed }),
  };
};

const ALLOWED_ADMIN_PROFILE_FIELDS = [
  "firstName",
  "lastName",
  "personalEmail",
  "contactNumber",
  "whatsappNumber",
  "designation",
  "employeeId",
  "workLocation",
  "linkedinUrl",
];

/**
 * Persists admin edits to a recruiter's personal/work profile fields so
 * changes are reflected in both Admin views and the recruiter's own profile.
 */
export const updateRecruiterProfileService = async (recruiterId, payload = {}) => {
  const recruiter = await Recruiter.findById(recruiterId).populate("userId", "email");
  if (!recruiter) {
    throw new ApiError(404, "Recruiter not found");
  }

  for (const field of ALLOWED_ADMIN_PROFILE_FIELDS) {
    if (payload[field] !== undefined) {
      recruiter[field] = payload[field];
    }
  }

  if (payload.contactNumber !== undefined) {
    recruiter.contactNo = payload.contactNumber;
  }
  if (payload.whatsappNumber !== undefined) {
    recruiter.whatsappNo = payload.whatsappNumber;
  }
  if (payload.workLocation !== undefined) {
    recruiter.location = payload.workLocation;
  }

  await recruiter.save();

  return {
    profile: mapRecruiterProfile(recruiter.toObject()),
  };
};
