import ApiError from "../../../utils/apiError.util.js";
import { isManagedHiringRecruiter } from "../services/managedHiringLimits.service.js";

/**
 * Completion rules for recruiter and company profiles.
 * The same result is exposed by GET /recruiter/profile and used to block posting.
 */

const hasValue = (value) =>
  typeof value === "string" ? value.trim().length > 0 : Boolean(value);

/** Whether a recruiter's profile and company details are locked after admin approval. */
export const isRecruiterProfileLocked = (recruiter) => {
  if (!recruiter) return false;
  const isManagedHr = Boolean(
    recruiter.isManagedHiringHr ||
      recruiter.isAdminManaged ||
      recruiter.managedHiringHrId
  );
  return Boolean(
    !isManagedHr &&
      String(recruiter.accountStatus || "").toLowerCase() === "approved"
  );
};

/** Resolve the company document that actually belongs to or applies to this recruiter. */
export const resolveVisibleCompanyForRecruiter = (recruiter, company) => {
  if (!company) return null;
  const isManagedHr = Boolean(
    recruiter?.isManagedHiringHr ||
      recruiter?.isAdminManaged ||
      recruiter?.managedHiringHrId
  );
  const isLocked = isRecruiterProfileLocked(recruiter);
  const isCompanyCreator = Boolean(
    company.createdByModel === "Recruiter" &&
      company.createdBy &&
      recruiter?._id &&
      String(company.createdBy) === String(recruiter._id)
  );
  const isOwnedByAnotherRecruiter = Boolean(
    company.createdByModel === "Recruiter" &&
      company.createdBy &&
      recruiter?._id &&
      String(company.createdBy) !== String(recruiter._id)
  );
  const isSharedVerifiedDirectoryCompany = Boolean(
    String(company.verificationStatus || "").toLowerCase() === "verified" &&
      !isCompanyCreator
  );

  return isLocked ||
    isManagedHr ||
    (!isOwnedByAnotherRecruiter && !isSharedVerifiedDirectoryCompany)
    ? company
    : null;
};

const calculateCompletion = (source, fields) => {
  const data = source && typeof source === "object" ? source : {};
  const incomplete = fields
    .filter(({ keys }) => !keys.some((key) => hasValue(data[key])))
    .map(({ label }) => label);
  const completedFields = fields.length - incomplete.length;
  const percentage = fields.length
    ? Math.round((completedFields / fields.length) * 100)
    : 100;

  return {
    completed: incomplete.length === 0,
    percentage,
    incomplete,
  };
};

export const RECRUITER_COMPLETION_FIELDS = [
  { label: "First name", keys: ["firstName"] },
  { label: "Last name", keys: ["lastName"] },
  { label: "Company name", keys: ["companyName"] },
  { label: "Personal email", keys: ["personalEmail", "personalEmailId", "email"] },
  { label: "Contact number", keys: ["contactNumber", "contactNo"] },
  { label: "WhatsApp number", keys: ["whatsappNumber", "whatsappNo"] },
  { label: "Designation", keys: ["designation"] },
  { label: "Work location", keys: ["workLocation", "location"] },
];

export const COMPANY_COMPLETION_FIELDS = [
  { label: "Organization name", keys: ["organizationName", "companyName"] },
  { label: "Official email", keys: ["officialEmail", "officeEmail"] },
  { label: "Contact number", keys: ["contactNumber", "contactNo"] },
  { label: "Industry", keys: ["industry"] },
  { label: "Company size", keys: ["companySize"] },
  { label: "Headquarters location", keys: ["headquartersLocation", "location"] },
  { label: "Full company address", keys: ["fullAddress"] },
];

const MANAGED_HR_EXCLUDED_FIELDS = new Set(["Work location", "WhatsApp number"]);

export const calculateRecruiterCompletion = (recruiter, options = {}) => {
  const isManagedHr =
    typeof options.isManagedHr === "boolean"
      ? options.isManagedHr
      : isManagedHiringRecruiter(
          recruiter,
          recruiter?.personalEmail || recruiter?.companyEmail || ""
        );
  const fields = isManagedHr
    ? RECRUITER_COMPLETION_FIELDS.filter(
        ({ label }) => !MANAGED_HR_EXCLUDED_FIELDS.has(label)
      )
    : RECRUITER_COMPLETION_FIELDS;
  return calculateCompletion(recruiter, fields);
};

export const calculateCompanyCompletion = (company) =>
  calculateCompletion(company, COMPANY_COMPLETION_FIELDS);

/**
 * Single source of truth for "can this recruiter post an opportunity?"
 */
export const getPostingEligibility = (recruiter, company) => {
  const isManagedHr = isManagedHiringRecruiter(
    recruiter,
    recruiter?.personalEmail || recruiter?.companyEmail || ""
  );
  const recruiterCompletion = calculateRecruiterCompletion(recruiter, {
    isManagedHr,
  });
  const companyCompletion = isManagedHr
    ? { completed: true, percentage: 100, incomplete: [] }
    : calculateCompanyCompletion(company);

  const reasons = [];
  if (!isManagedHr) {
    const accountStatus = String(
      recruiter?.accountStatus || "under_review",
    ).toLowerCase();
    if (accountStatus === "rejected") {
      reasons.push({
        type: "RECRUITER_ACCOUNT_REJECTED",
        message:
          "Your recruiter profile has been rejected. Please update your details and resubmit before posting.",
      });
    }
  }
  if (!recruiterCompletion.completed) {
    reasons.push({
      type: "RECRUITER_PROFILE_INCOMPLETE",
      message: `Complete your profile before posting: ${recruiterCompletion.incomplete.join(", ")}.`,
      incomplete: recruiterCompletion.incomplete,
    });
  }
  if (!companyCompletion.completed) {
    reasons.push({
      type: "COMPANY_PROFILE_INCOMPLETE",
      message: `Complete your company profile before posting: ${companyCompletion.incomplete.join(", ")}.`,
      incomplete: companyCompletion.incomplete,
    });
  }

  return {
    canPost: reasons.length === 0,
    recruiterCompletion,
    companyCompletion,
    reasons,
  };
};

const APPROVAL_BLOCK_TYPES = new Set([
  "RECRUITER_ACCOUNT_REJECTED",
  "RECRUITER_ACCOUNT_ON_HOLD",
  "RECRUITER_ACCOUNT_PENDING_APPROVAL",
]);

export const assertCanPostOpportunity = (recruiter, company) => {
  const eligibility = getPostingEligibility(recruiter, company);
  if (eligibility.canPost) return eligibility;

  const statusCode = APPROVAL_BLOCK_TYPES.has(eligibility.reasons[0]?.type)
    ? 403
    : 400;

  throw new ApiError(
    statusCode,
    eligibility.reasons.map((reason) => reason.message).join(" "),
    eligibility.reasons[0].type,
    eligibility.reasons,
  );
};
