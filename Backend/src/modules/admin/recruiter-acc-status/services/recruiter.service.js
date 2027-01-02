import {
  getRecruiterStats,
  findRecruiters
} from "../repositories/recruiter.repository.js";
import { getAccessSummaries } from "../../recruiter-management/services/recruiter-access.service.js";
import {
  calculateRecruiterCompletion,
  calculateCompanyCompletion,
} from "../../../recruiter/helper/profileCompletion.helper.js";
import { buildPrefixedId } from "../../../auth/utils/student-id.util.js";

export const getRecruiterStatsService = async () => {
  return await getRecruiterStats();
};  
 

const text = (value) => (value === undefined || value === null ? "" : String(value).trim());

/**
 * The extra columns of the admin recruiter table. The recruiter's own details
 * win; the linked company record fills the gaps. Empty means "not provided".
 */
export const toListProfile = (recruiter) => {
  const company = recruiter.companyId && typeof recruiter.companyId === "object" ? recruiter.companyId : {};

  return {
    designation: text(recruiter.designation) || null,
    location: text(recruiter.workLocation || recruiter.location || company.location) || null,
    companySize: text(recruiter.companySize || company.companySize) || null,
    website: text(recruiter.website || company.website) || null,
    headquarters: text(company.headquartersLocation || company.location || recruiter.location) || null,
    industry: text(recruiter.industry || company.industry) || null,
  };
};

export const toListCompletionPercentage = (recruiter) => {
  const recCompletion = calculateRecruiterCompletion(recruiter);
  const rawCompany =
    recruiter.companyId && typeof recruiter.companyId === "object"
      ? recruiter.companyId
      : null;
  const isApproved =
    String(recruiter.accountStatus || "").toLowerCase() === "approved";
  const isCreator = Boolean(
    rawCompany &&
      rawCompany.createdByModel === "Recruiter" &&
      rawCompany.createdBy &&
      String(rawCompany.createdBy) === String(recruiter._id)
  );
  const isOwnedByAnotherRecruiter = Boolean(
    rawCompany &&
      rawCompany.createdByModel === "Recruiter" &&
      rawCompany.createdBy &&
      String(rawCompany.createdBy) !== String(recruiter._id)
  );
  const isSharedVerified = Boolean(
    rawCompany &&
      String(rawCompany.verificationStatus || "").toLowerCase() === "verified" &&
      !isCreator
  );
  const visibleCompany =
    rawCompany && (isApproved || (!isOwnedByAnotherRecruiter && !isSharedVerified))
      ? rawCompany
      : null;
  const compCompletion = calculateCompanyCompletion(visibleCompany);
  return Math.round((recCompletion.percentage + compCompletion.percentage) / 2);
};

export const getRecruiters = async ({
  search,
  status,
  dateRange,
  page,
  limit,
}) => {
  const { recruiters, totalRecords } = await findRecruiters({
    search,
    status,
    dateRange,
    page,
    limit,
  });

  const totalPages = Math.ceil(totalRecords / limit);
  const accessOf = await getAccessSummaries(recruiters.map((recruiter) => recruiter._id));

  const formattedRecruiters = recruiters.map((recruiter) => ({
    id: recruiter._id,

    recruiterId:
      recruiter.recruiterUniqueId || buildPrefixedId(recruiter._id, "HSR"),

    recruiterName: `${recruiter.firstName} ${recruiter.lastName}`,

    companyName: recruiter.companyName,

    joiningDate: recruiter.joiningDate,

    accountCreated: recruiter.createdAt || null,

    ...toListProfile(recruiter),

    companyEmail: recruiter.userId?.email || null,

    personalEmail: recruiter.personalEmail || null,

    contactNumber: recruiter.contactNumber || null,

    lastLogin: recruiter.userId?.lastLogin || null,

    accountStatus: recruiter.accountStatus || "under_review",

    profileCompleted: Boolean(recruiter.profileCompleted),

    profileCompletionPercentage: toListCompletionPercentage(recruiter),

    accessStatus: accessOf(recruiter._id).status,

    accessReason: accessOf(recruiter._id).reason,
  }));

  return {
    recruiters: formattedRecruiters,

    pagination: {
      currentPage: page,
      limit,
      totalRecords,
      totalPages,
    },
  };
};