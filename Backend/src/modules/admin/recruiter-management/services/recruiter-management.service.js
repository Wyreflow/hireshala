import ApiError from "../../../../utils/apiError.util.js";
import {
  updateRecruiterStatus,
  findRecruiterById,
  getRecruiterManagementStats,
  exportRecruiters,
} from "../repositories/recruiter-management.repository.js";
import { findRecruiterCompany } from "../repositories/recruiter-overview.repository.js";
import {
  getPostingEligibility,
  resolveVisibleCompanyForRecruiter,
} from "../../../recruiter/helper/profileCompletion.helper.js";

export const updateRecruiterStatusService = async (
  recruiterId,
  status,
  reason = ""
) => {
  if (status === "approved") {
    const recruiter = await findRecruiterById(recruiterId);
    if (!recruiter) {
      return null;
    }
    const company = await findRecruiterCompany(recruiter);
    const eligibility = getPostingEligibility(
      recruiter,
      resolveVisibleCompanyForRecruiter(recruiter, company)
    );
    if (!eligibility.recruiterCompletion.completed || !eligibility.companyCompletion.completed) {
      throw new ApiError(
        400,
        "Cannot approve recruiter before both recruiter and company profiles are complete.",
        "RECRUITER_INCOMPLETE_PROFILE"
      );
    }
  }

  return await updateRecruiterStatus(
    recruiterId,
    status,
    reason
  );
};

export const getRecruiterDetailsService = async (
  recruiterId
) => {
  return await findRecruiterById(recruiterId);
};

export const getRecruiterManagementStatsService = async () => {
  return await getRecruiterManagementStats();
};

export const exportRecruitersService = async ({
  search,
  status,
  dateRange,
}) => {
  return await exportRecruiters({
    search,
    status,
    dateRange,
  });
};

export const provisionManagedRecruiterService = async ({
  recruiterId,
  companyId,
}) => {
  const Recruiter = (await import("../../../recruiter/models/recruiter.model.js")).default;
  const Company = (await import("../../../company/models/company.model.js")).default;
  const ApiError = (await import("../../../../utils/apiError.util.js")).default;

  const recruiter = await Recruiter.findById(recruiterId);
  if (!recruiter) {
    throw new ApiError(404, "Recruiter not found");
  }

  recruiter.isAdminManaged = true;
  recruiter.isCompanyVerified = true;
  recruiter.accountStatus = "approved";
  await recruiter.save();

  if (companyId) {
    const company = await Company.findById(companyId);
    if (company) {
      company.recruiterId = recruiter._id;
      company.verificationStatus = "VERIFIED";
      await company.save();
    }
  }

  return {
    recruiterId: recruiter._id,
    isAdminManaged: recruiter.isAdminManaged,
    accountStatus: recruiter.accountStatus,
    isCompanyVerified: recruiter.isCompanyVerified,
  };
};