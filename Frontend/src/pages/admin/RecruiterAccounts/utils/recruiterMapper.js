import { formatRecruiterId, lookup, pad, toDateOnly } from "../../../../utils/helper/adminMapperUtils";

/**
 * Backend accountStatus -> label used by the Recruiter Accounts UI.
 * "on_hold" is shown under "Pending Verification" because the page has no
 * dedicated on-hold tab; the raw value is kept in `accountStatus`.
 */
const BACKEND_TO_UI_STATUS = {
  under_review: "Pending Verification",
  on_hold: "Pending Verification",
  approved: "Verified",
  rejected: "Rejected",
};

/**
 * Status label chosen in the UI -> accountStatus accepted by
 * PATCH /admin/recruiter-management/:recruiterId/status.
 * Labels with no backend equivalent ("Blacklist", "Incomplete profiles")
 * are not listed and resolve to null.
 */
const UI_TO_BACKEND_STATUS = {
  verified: "approved",
  approved: "approved",
  rejected: "rejected",
  "pending verification": "under_review",
};

const toDateTime = (value) => {
  const date = toDateOnly(value);
  if (!date) return "Never";
  const d = new Date(value);
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const getInitials = (text) =>
  String(text || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

/**
 * How an access state from the server (active | blocked | blacklisted) shows in
 * the UI. A blacklisted recruiter is listed under "Blacklist"; any other state
 * keeps the verification status the recruiter already had.
 */
export const toUiAccessFields = (accessState, reason, accountStatus, profileCompleted) => {
  const state = accessState || "active";
  const closed = state !== "active";

  return {
    status:
      state === "blacklisted"
        ? "Blacklist"
        : toUiRecruiterStatus(accountStatus, profileCompleted),
    accessStatus: closed ? "Blocked" : "Not blocked",
    accessBlocked: closed,
    accessState: state,
    accessReason: closed ? reason || "" : "",
  };
};

export const toBackendRecruiterStatus = (uiStatus) =>
  lookup(UI_TO_BACKEND_STATUS, String(uiStatus || "").trim().toLowerCase());

const hasDetailValue = (value) =>
  typeof value === "string" ? value.trim().length > 0 : Boolean(value);

/**
 * Computes admin Profile Verification checklist completion and whether approval is allowed.
 * Uses backend completion flags when present, with a strict required-field fallback.
 */
export const getRecruiterVerificationChecklist = (recruiter) => {
  if (!recruiter) {
    return { recruiterInfoDone: false, companyInfoDone: false, canApprove: false };
  }

  const isManaged = Boolean(
    recruiter.isManaged ||
      recruiter.isManagedRecruiter ||
      /managed/i.test(String(recruiter.accountType || ""))
  );

  const recruiterInfoDone =
    typeof recruiter.profileCompletion?.completed === "boolean"
      ? recruiter.profileCompletion.completed
      : Boolean(
          (hasDetailValue(recruiter.name) ||
            (hasDetailValue(recruiter.firstName) && hasDetailValue(recruiter.lastName))) &&
            (hasDetailValue(recruiter.company) || hasDetailValue(recruiter.organizationName)) &&
            (hasDetailValue(recruiter.personalEmail) || hasDetailValue(recruiter.email)) &&
            (hasDetailValue(recruiter.mobile) || hasDetailValue(recruiter.contactNo)) &&
            hasDetailValue(recruiter.designation) &&
            (isManaged ||
              ((hasDetailValue(recruiter.whatsappNo) || hasDetailValue(recruiter.whatsappNumber)) &&
                (hasDetailValue(recruiter.workLocation) || hasDetailValue(recruiter.location))))
        );

  const companyInfoDone =
    typeof recruiter.companyCompletion?.completed === "boolean"
      ? recruiter.companyCompletion.completed
      : Boolean(
          isManaged ||
            ((hasDetailValue(recruiter.company) || hasDetailValue(recruiter.organizationName)) &&
              (hasDetailValue(recruiter.officialEmail) ||
                hasDetailValue(recruiter.officialCompanyEmail)) &&
              hasDetailValue(recruiter.companyContactNumber) &&
              hasDetailValue(recruiter.companySize) &&
              (hasDetailValue(recruiter.headquarters) ||
                hasDetailValue(recruiter.headquartersLocation)) &&
              hasDetailValue(recruiter.fullAddress))
        );

  return {
    recruiterInfoDone,
    companyInfoDone,
    canApprove: Boolean(recruiterInfoDone && companyInfoDone),
  };
};

export const toUiRecruiterStatus = (backendStatus, profileCompleted) => {
  const mapped =
    lookup(BACKEND_TO_UI_STATUS, backendStatus) || BACKEND_TO_UI_STATUS.under_review;
  if (mapped === "Pending Verification" && profileCompleted === false) {
    return "Incomplete Profile";
  }
  return mapped;
};

/**
 * Convert one row of GET /admin/recruiters into the shape the Recruiter
 * Accounts table and detail views already read.
 */
const isManagedRecruiterAccount = (item) =>
  Boolean(
    item?.isManaged ||
      item?.isManagedRecruiter ||
      item?.access?.isManaged ||
      /managed/i.test(String(item?.recruiterRole || "")) ||
      /managed/i.test(String(item?.designation || ""))
  );

export const mapBackendRecruiter = (item) => {
  const id = String(item.id || item._id);
  const company = item.companyName || "";
  const email = item.companyEmail || item.personalEmail || "";
  const explicitRecruiterId = item.recruiterUniqueId || item.recruiterId || item.recruiterCode || item.uniqueId || "";

  return {
    id,
    uniqueId: formatRecruiterId(explicitRecruiterId, {
      managed: isManagedRecruiterAccount(item),
      fallback: "",
    }),
    name: item.recruiterName || "",
    company,
    companyInitials: getInitials(company),
    organizationName: company,
    email,
    personalEmail: item.personalEmail || "",
    officialCompanyEmail: item.companyEmail || "",
    mobile: item.contactNumber || "",
    contactNo: item.contactNumber || "",
    accountCreationDate: toDateOnly(item.joiningDate || item.accountCreated),
    lastLogin: toDateTime(item.lastLogin),
    accountStatus: item.accountStatus || "under_review",
    profileCompleted: item.profileCompleted,
    profileCompletionPercentage:
      typeof item.profileCompletionPercentage === "number"
        ? Math.max(0, Math.min(100, Math.round(item.profileCompletionPercentage)))
        : item.profileCompleted
          ? 100
          : 0,
    designation: item.designation || "",
    location: item.location || "",
    companySize: item.companySize || "",
    website: item.website || "",
    headquarters: item.headquarters || "",
    industry: item.industry || "",
    ...toUiAccessFields(
      item.accessStatus,
      item.accessReason,
      item.accountStatus,
      item.profileCompleted
    ),
  };
};

export const mapBackendRecruiters = (items) =>
  (Array.isArray(items) ? items : []).map(mapBackendRecruiter);

/**
 * Merge the extra fields returned by GET /admin/recruiter-management/:id
 * (location, industry, website, company size ...) into a list row.
 */
export const mergeRecruiterDetails = (recruiter, details) => {
  if (!details) return recruiter;
  const location = details.location;
  const locationText =
    location && typeof location === "object"
      ? [location.city, location.state].filter(Boolean).join(", ")
      : location || "";
  const nextPlan = details.plan || recruiter.plan || null;

  return {
    ...recruiter,
    ...(nextPlan ? { plan: nextPlan } : {}),
    industry: details.industry || recruiter.industry || "",
    companySize: details.companySize || recruiter.companySize || "",
    website: details.website || recruiter.website || "",
    websiteUrl: details.website || recruiter.websiteUrl || "",
    location: locationText || recruiter.location || "",
    workLocation: locationText || recruiter.workLocation || "",
  };
};

export const mergeRecruiterPlan = (recruiter, plan) => {
  if (!recruiter || !plan) return recruiter;
  return {
    ...recruiter,
    plan,
  };
};

/**
 * Merge GET /admin/recruiter-management/:id/overview into a list row: the full
 * personal profile, the company record, the five card counts and the hired
 * candidates. Nothing here is invented - empty values stay empty.
 */
export const mergeRecruiterOverview = (recruiter, overview) => {
  if (!overview) return recruiter;
  const {
    profile = {},
    company = {},
    stats = null,
    hiredCandidates = [],
    plan = null,
  } = overview;
  const nextPlan = plan || recruiter.plan || null;

  return {
    ...recruiter,
    ...(nextPlan ? { plan: nextPlan } : {}),
    profileCompletion: overview.profileCompletion || recruiter.profileCompletion || null,
    companyCompletion: overview.companyCompletion || recruiter.companyCompletion || null,
    firstName: profile.firstName || "",
    lastName: profile.lastName || "",
    designation: profile.designation || "",
    employeeId: profile.employeeId || "",
    personalEmail: profile.personalEmail || recruiter.personalEmail || "",
    loginEmail: profile.loginEmail || "",
    whatsappNo: profile.whatsappNumber || "",
    linkedinUrl: profile.linkedinUrl || "",
    workLocation: profile.workLocation || "",
    idProofType: profile.idProofType || "",
    idNumber: profile.idNumber || "",
    accountType: profile.accountType || "",
    accountCreationDate: toDateOnly(profile.joinedAt) || recruiter.accountCreationDate,
    company: company.name || recruiter.company,
    isCompanyListed:
      typeof company.isListed === "boolean"
        ? company.isListed
        : (recruiter.isCompanyListed ?? null),
    officialEmail: company.officialEmail || recruiter.officialEmail || "",
    companyContactNumber: company.contactNumber || "",
    companyWhatsapp: company.whatsappNumber || "",
    website: company.website || recruiter.website || "",
    websiteUrl: company.website || recruiter.websiteUrl || "",
    linkedinCompanyPage: company.linkedin || "",
    instagramProfile: company.instagram || "",
    registrationNumber: company.registrationNumber || company.cinNumber || "",
    cinNumber: company.cinNumber || "",
    yearFounded: company.yearFounded || "",
    companySize: company.companySize || recruiter.companySize || "",
    industry: company.industry || recruiter.industry || "",
    headquarters: company.headquarters || "",
    fullAddress: company.fullAddress || "",
    stats,
    hiredCandidates: Array.isArray(hiredCandidates) ? hiredCandidates : [],
    accessState: overview.access?.status || recruiter.accessState || "active",
    accessReason: overview.access?.reason || "",
    overviewLoaded: true,
  };
};
