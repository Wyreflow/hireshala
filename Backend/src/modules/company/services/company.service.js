import { sendRecruiterUnderReviewEmail } from "../../../services/recruiter-email.service.js";
import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import logger from "../../../config/logger.config.js";
import { ROLES } from "../../../constants/roles.constant.js";
import {
  detectOwnershipViolation,
  detectRbacViolation,
} from "../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";

import Company, { COMPANY_VERIFICATION_STATUS } from "../models/company.model.js";
import {
  resolveCompanyPayloadLogos,
  validateWebsiteLogoPayload,
} from "../utils/websiteLogo.validation.js";
import { calculateCompanyCompletion } from "../../recruiter/helper/profileCompletion.helper.js";
import {
  normalizeEmailValue,
  resolveRecruiterCompanyEmail,
  resolveUserLoginEmail,
} from "../../recruiter/helper/recruiterEmail.helper.js";
import { escapeRegExp } from "../../../utils/regex.util.js";
import {
  CACHE_KEYS,
  CACHE_TTLS,
  getOrLoadCached,
  invalidateCompanyLogoCaches,
  invalidateJobCaches,
} from "../../../utils/responseCache.util.js";
import { invalidatePublicListCache } from "../../internship/utils/internship.cache.js";

const invalidateCompanyOpportunityCaches = async () => {
  await Promise.allSettled([
    invalidateCompanyLogoCaches(),
    invalidateJobCaches(),
    invalidatePublicListCache(),
  ]);
};

import {
  /* ------------------------------------------------------------------------ */
  /* Recruiter / Public Repository Functions                                  */
  /* ------------------------------------------------------------------------ */

  createCompany,
  findCompanyById,
  findCompanyByRecruiterId,
  updateCompany,
  deleteCompany,
  getAllCompanyLogos,
  getHomepageLogos,
  updateCompanyHomepageVisibility,
  updateCompanyDirectoryVisibility,
  getAdminWebsiteLogos,
  createWebsiteLogoRepo,
  updateWebsiteLogoRepo,
  deleteWebsiteLogoRepo,
  updateWebsiteLogoVisibilityRepo,
  getDirectoryCompanies,
  getDirectoryCompaniesCount,
  getNotListedCompanies,
  getNotListedCompaniesCount,
  findCompanyByNormalizedName,
  countProtectedRecordsForCompany,

  /* ------------------------------------------------------------------------ */
  /* Admin Repository Functions                                                */
  /* ------------------------------------------------------------------------ */
  getAdminCompanies,
  getAdminCompaniesCount,
  getAdminCompanyStats,
  createAdminCompany,
  importCompanies,
  getCompaniesForExport,
} from "../repositories/company.repository.js";

/* ========================================================================== */
/*                              HELPER FUNCTIONS                              */
/* ========================================================================== */

/**
 * Normalizes company name: trims whitespace, lowercases, and collapses multiple spaces.
 */
export const normalizeCompanyName = (name) => {
  if (!name || typeof name !== "string") return "";
  return name.trim().toLowerCase().replace(/\s+/g, " ");
};

/**
 * Formats a company document/object with both schema fields and frontend aliases.
 * Preserves all original Mongoose properties while guaranteeing dual-aliasing compatibility.
 */
export const formatCompanyDetails = (companyDoc, metrics = null) => {
  if (!companyDoc) return null;
  const comp = typeof companyDoc.toObject === "function" ? companyDoc.toObject() : { ...companyDoc };
  const idStr = comp._id ? comp._id.toString() : (comp.id ? String(comp.id) : "");

  return {
    ...comp,
    _id: comp._id,
    id: idStr,
    organizationName: comp.organizationName || comp.companyName || "",
    companyName: comp.organizationName || comp.companyName || "",
    logo: comp.logo || comp.companyIcon || "",
    companyIcon: comp.logo || comp.companyIcon || "",
    website: comp.website || comp.companyWebsite || "",
    companyWebsite: comp.website || comp.companyWebsite || "",
    officialEmail: comp.officialEmail || comp.contactEmail || comp.workEmail || "",
    contactEmail: comp.officialEmail || comp.contactEmail || comp.workEmail || "",
    workEmail: comp.officialEmail || comp.workEmail || comp.contactEmail || "",
    yearFounded: comp.yearFounded || comp.establishedYear || "",
    establishedYear: comp.yearFounded || comp.establishedYear || "",
    contactNumber: comp.contactNumber || comp.mobileNo || "",
    mobileNo: comp.contactNumber || comp.mobileNo || "",
    location: comp.location || "",
    fullAddress: comp.fullAddress || "",
    companyType: comp.companyType || "",
    industry: comp.industry || "Technology",
    totalRecruiters: metrics?.totalRecruiters ?? (comp.totalRecruiters !== undefined ? comp.totalRecruiters : 1),
    totalPost: metrics?.totalPost ?? (comp.totalPost !== undefined ? comp.totalPost : 0),
    totalSelections: metrics?.totalSelections ?? (comp.totalSelections !== undefined ? comp.totalSelections : 0),
  };
};

// In-process promise map to serialize concurrent unlisted company submissions for the same normalized name
const pendingCreationLocks = new Map();

export const withNormalizedNameLock = async (normalizedName, fn) => {
  if (!normalizedName) return await fn();

  while (pendingCreationLocks.has(normalizedName)) {
    try {
      await pendingCreationLocks.get(normalizedName);
    } catch {
      // Ignore errors from earlier operations; proceed to retry
    }
  }

  let resolveLock;
  const lockPromise = new Promise((resolve) => {
    resolveLock = resolve;
  });
  pendingCreationLocks.set(normalizedName, lockPromise);

  try {
    return await fn();
  } finally {
    pendingCreationLocks.delete(normalizedName);
    resolveLock();
  }
};

/* -------------------------------------------------------------------------- */
/* Get Company Or Throw                                                       */
/* -------------------------------------------------------------------------- */

/*
 * Company ID se company fetch karta hai.
 *
 * Agar company nahi milti:
 *
 * 404 - Company not found
 *
 * Ye helper multiple services mein use hoga.
 */
const getCompanyOrThrow = async (companyId) => {
  const company = await findCompanyById(companyId);

  if (!company) {
    throw new ApiError(404, "Company not found.");
  }

  return company;
};

/* -------------------------------------------------------------------------- */
/* Validate Company Owner                                                     */
/* -------------------------------------------------------------------------- */

/*
 * Check karta hai ki company current recruiter ki hi hai.
 *
 * Ownership:
 *
 * Company.createdBy
 *        =
 * Recruiter ID
 *
 * Same organizationName / officialEmail different recruiters
 * use kar sakte hain.
 *
 * Isliye ownership company ke createdBy se decide hogi.
 */
const validateCompanyOwner = (company, recruiterId) => {
  if (
    !company.createdBy ||
    company.createdBy.toString() !== recruiterId.toString() ||
    company.createdByModel !== "Recruiter"
  ) {
    void Promise.resolve(
      detectOwnershipViolation({
        user: { id: recruiterId, role: ROLES.RECRUITER },
        resourceType: "COMPANY",
        resourceId: company._id,
        ownerExists: Boolean(company.createdBy),
        isCrossTenant: Boolean(company.createdBy && company.createdByModel === "Recruiter"),
        actorTenantId: recruiterId,
        targetTenantId: company.createdBy,
        decisionSource: "company.service.validateCompanyOwner",
        reason: "COMPANY_NOT_OWNER",
      }),
    ).catch(() => {});
    throw new ApiError(403, "You are not authorized to access this company.");
  }
};

/* ========================================================================== */
/*                           RECRUITER COMPANY APIs                            */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Create Company                                                             */
/* -------------------------------------------------------------------------- */

/*
 * Recruiter company create karega.
 *
 * Rule:
 *
 * Ek recruiter sirf ONE company create kar sakta hai.
 *
 * Important:
 *
 * Same organizationName / officialEmail
 * different recruiters use kar sakte hain.
 *
 * Example:
 *
 * Recruiter A → Google → Company Document A
 * Recruiter B → Google → Company Document B
 *
 * Dono allowed hain.
 */
export const linkRecruiterToCompany = async (
  Recruiter,
  recruiterId,
  company,
  errorMessage = "Failed to link recruiter profile to company",
) => {
  let updatedRecruiter;
  try {
    updatedRecruiter = await Recruiter.findByIdAndUpdate(
      recruiterId,
      {
        $set: {
          companyId: company._id,
          companyName: company.organizationName,
        },
      },
      { new: true, runValidators: true },
    );
  } catch (err) {
    logger.error("Failed to link recruiter profile to company", {
      recruiterId,
      companyId: company._id,
      error: err.message,
    });
    throw new ApiError(500, `${errorMessage}: ${err.message}`);
  }

  if (!updatedRecruiter) {
    throw new ApiError(500, errorMessage);
  }
  return updatedRecruiter;
};

export const normalizeCompanyPayload = (companyData) => {
  const payload = { ...companyData };
  if (!payload.organizationName && payload.companyName) {
    payload.organizationName = payload.companyName.trim();
  }
  if (!payload.website && payload.companyWebsite) {
    payload.website = payload.companyWebsite.trim();
  }
  if (!payload.logo && payload.companyIcon) {
    payload.logo = payload.companyIcon.trim();
  }
  if (!payload.officialEmail && (payload.contactEmail || payload.workEmail)) {
    payload.officialEmail = (payload.contactEmail || payload.workEmail).trim().toLowerCase();
  }
  if (!payload.contactNumber && payload.mobileNo) {
    payload.contactNumber = String(payload.mobileNo).trim();
  }
  if (!payload.yearFounded && payload.establishedYear) {
    payload.yearFounded = String(payload.establishedYear).trim();
  }
  return payload;
};

export const getVerifiedSelectedCompany = async (payload) => {
  if (payload.companyId === undefined || payload.companyId === null || payload.companyId === "") {
    return null;
  }
  if (!mongoose.Types.ObjectId.isValid(payload.companyId)) {
    throw new ApiError(400, "Invalid Company Id");
  }

  const company = await findCompanyById(payload.companyId);
  if (!company) {
    throw new ApiError(404, "Company not found");
  }
  if (company.verificationStatus === COMPANY_VERIFICATION_STATUS.PENDING) {
    throw new ApiError(
      400,
      "Selected company is pending verification. Only verified companies can be selected from directory."
    );
  }
  if (company.verificationStatus === COMPANY_VERIFICATION_STATUS.REJECTED) {
    throw new ApiError(
      400,
      "Selected company is rejected. Only verified companies can be selected from directory."
    );
  }
  if (company.verificationStatus !== COMPANY_VERIFICATION_STATUS.VERIFIED) {
    throw new ApiError(
      400,
      "Selected company is not verified. Only verified companies can be selected from directory."
    );
  }
  return company;
};

export const rollbackCompany = async (companyId, logMessage) => {
  let rollbackErrorMsg = null;
  try {
    await deleteCompany(companyId);
  } catch (rollbackError) {
    rollbackErrorMsg = rollbackError.message;
    logger.error(logMessage, {
      companyId,
      error: rollbackError.message,
    });
  }
  return rollbackErrorMsg;
};

export const createAndLinkPendingCompany = async ({ Recruiter, recruiter, payload, nameRegex }) => {
  const safePayload = pickKeys(withoutKeys(payload, PROTECTED_COMPANY_FIELDS), RECRUITER_CREATABLE_COMPANY_FIELDS);
  const created = await createCompany({
    ...safePayload,
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    createdBy: recruiter._id,
    createdByModel: "Recruiter",
    recruiterId: recruiter._id,
  });

  let concurrentPending = null;
  try {
    concurrentPending = await Company.findOne({
      _id: { $ne: created._id },
      organizationName: { $regex: nameRegex },
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    });
  } catch {
    // Ignore if findOne with $ne is not supported by mock
  }

  if (concurrentPending) {
    logger.warn("Concurrent duplicate company creation detected. Removing duplicate and linking canonical.", {
      duplicateId: created._id,
      canonicalId: concurrentPending._id,
      name: created.organizationName,
    });
    await rollbackCompany(created._id, "Failed to cleanup concurrent duplicate company");
    await linkRecruiterToCompany(Recruiter, recruiter._id, concurrentPending);
    return formatCompanyDetails(concurrentPending);
  }

  let updatedRecruiter;
  try {
    updatedRecruiter = await linkRecruiterToCompany(
      Recruiter,
      recruiter._id,
      created,
      "Failed to link recruiter to newly created company",
    );
  } catch (err) {
    const rollbackErrorMsg = await rollbackCompany(
      created._id,
      "Failed to rollback created company after recruiter update failure",
    );
    const suffix = rollbackErrorMsg
      ? `. Critical: Rollback deletion of created company also failed (${rollbackErrorMsg}) - companyId: ${created._id}`
      : "";
    throw new ApiError(500, `${err.message}${suffix}`);
  }

  if (!updatedRecruiter) {
    const rollbackErrorMsg = await rollbackCompany(
      created._id,
      "Failed to rollback created company after recruiter not found",
    );
    const suffix = rollbackErrorMsg
      ? `. Critical: Rollback deletion also failed (${rollbackErrorMsg}) - companyId: ${created._id}`
      : "";
    throw new ApiError(500, `Failed to link recruiter to newly created company: Recruiter record not found${suffix}`);
  }

  return formatCompanyDetails(created);
};

// Details a recruiter may fill in on a verified company that is missing them.
const FILLABLE_COMPANY_FIELDS = [
  "officialEmail",
  "contactNumber",
  "industry",
  "companySize",
  "headquartersLocation",
  "fullAddress",
  "website",
  "whatsappNumber",
  "companyType",
  "companyDescription",
  "registrationNumber",
  "cinNumber",
  "yearFounded",
  "linkedin",
  "instagram",
  "twitter",
  "facebook",
];

// Fields a typed payload may never set: status, visibility, and ownership are controlled by the server.
const PROTECTED_COMPANY_FIELDS = [
  "verificationStatus",
  "createdBy",
  "createdByModel",
  "recruiterId",
  "showInDirectory",
  "showOnWebsite",
  "isWebsiteLogo",
  "isEmailVerified",
  "logoKey",
];

const RECRUITER_CREATABLE_COMPANY_FIELDS = [
  ...FILLABLE_COMPANY_FIELDS,
  "organizationName",
  "logo",
  "registrationDate",
];

const withoutKeys = (source, keys) =>
  Object.fromEntries(Object.entries(source || {}).filter(([key]) => !keys.includes(key)));

const pickKeys = (source, keys) =>
  Object.fromEntries(
    Object.entries(source || {}).filter(([key, value]) => keys.includes(key) && value !== undefined),
  );

// Value the signup flow stores before a recruiter has entered the real one.
const PLACEHOLDER_VALUES = { contactNumber: "0000000000" };

const isBlank = (value, field) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" || trimmed === PLACEHOLDER_VALUES[field];
  }
  return !value;
};

export const isCompanyLockedForRecruiter = (recruiter) => {
  if (!recruiter || isManagedPremiumRecruiter(recruiter)) return false;
  return String(recruiter.accountStatus || "").toLowerCase() === "approved";
};

/*
 * Company info is locked only after the recruiter is approved by Admin
 * (or for non-creators viewing an already-locked approved state).
 */
export const isCompanyDetailsLocked = (company, recruiter = null) => {
  if (recruiter) {
    return isCompanyLockedForRecruiter(recruiter);
  }
  const effective = { ...(company?.toObject ? company.toObject() : company) };
  if (isBlank(effective.contactNumber, "contactNumber")) effective.contactNumber = "";
  return calculateCompanyCompletion(effective).completed;
};

const isManagedPremiumRecruiter = (recruiter) =>
  Boolean(
    recruiter &&
      (recruiter.isManagedHiringHr === true ||
        recruiter.isAdminManaged === true ||
        recruiter.managedHiringHrId)
  );

const isCompanyCreator = (company, recruiter) =>
  company.createdByModel === "Recruiter" &&
  Boolean(company.createdBy) &&
  String(company.createdBy) === String(recruiter?._id);

/*
 * Before Admin approval, no company fields are frozen/locked for the recruiter.
 * Once approved by Admin, all company fields are locked for that recruiter.
 */
export const getLockedCompanyFields = (company, recruiter) => {
  if (!company || !recruiter || !isCompanyLockedForRecruiter(recruiter)) return [];

  return [...RECRUITER_CREATABLE_COMPANY_FIELDS];
};

const findViewingRecruiter = async (recruiterIdOrUserId) => {
  if (!recruiterIdOrUserId) return null;
  const { default: Recruiter } = await import("../../recruiter/models/recruiter.model.js");

  const isObjId = mongoose.Types.ObjectId.isValid(recruiterIdOrUserId);
  if (!isObjId) return null;

  let rec = await Recruiter.findOne({
    userId: new mongoose.Types.ObjectId(recruiterIdOrUserId),
  })
    .select(
      "_id userId personalEmail companyEmail corporateEmail accountStatus isManagedHiringHr isAdminManaged managedHiringHrId",
    )
    .lean();

  if (!rec) {
    rec = await Recruiter.findById(recruiterIdOrUserId)
      .select(
        "_id userId personalEmail companyEmail corporateEmail accountStatus isManagedHiringHr isAdminManaged managedHiringHrId",
      )
      .lean();
  }
  return rec;
};

const resolveAuthoritativeCompanyEmail = async (
  recruiter,
  authenticatedEmail = null,
) => {
  const loginEmail = await resolveUserLoginEmail(recruiter, authenticatedEmail);
  return resolveRecruiterCompanyEmail({
    recruiter,
    authenticatedEmail: loginEmail,
  });
};

/*
 * Save the details a recruiter typed for a company:
 *  - approved recruiter (not managed) -> locked (admin only)
 *  - creator before approval          -> may complete and edit all allowed fields
 *  - non-creator                      -> fills missing fields without overwriting existing
 * The verification status is never changed here.
 */
export const applyRecruiterCompanyDetails = async (company, payload, recruiter) => {
  if (isCompanyLockedForRecruiter(recruiter)) return company;

  if (isCompanyCreator(company, recruiter)) {
    const details = await resolveCompanyPayloadLogos(
      pickKeys(withoutKeys(payload, PROTECTED_COMPANY_FIELDS), RECRUITER_CREATABLE_COMPANY_FIELDS)
    );
    return (
      (await updateCompany(company._id, {
        ...details,
        verificationStatus: company.verificationStatus,
      })) || company
    );
  }

  return await fillMissingCompanyDetails(company, payload);
};

/*
 * A verified company can be linked by a recruiter but still lack details (for example
 * one created by an admin). Fill only the empty fields from what the recruiter typed.
 * Existing values and the verification status are never changed.
 */
export const fillMissingCompanyDetails = async (company, payload) => {
  const fill = {};
  for (const field of FILLABLE_COMPANY_FIELDS) {
    if (isBlank(company[field], field) && !isBlank(payload[field], field)) {
      fill[field] = typeof payload[field] === "string" ? payload[field].trim() : payload[field];
    }
  }
  if (Object.keys(fill).length === 0) return company;

  return (await updateCompany(company._id, fill)) || company;
};

/*
 * Finds the one company stored under this name (case and extra spaces ignored).
 * A verified company wins over a pending one; rejected companies are never matched.
 */
export const findExistingCompanyByName = async (name) => {
  const normalized = normalizeCompanyName(name);
  if (!normalized) return null;

  const escapedWords = normalized
    .slice(0, 200)
    .split(" ")
    .map((word) => escapeRegExp(word));
  const organizationName = { $regex: new RegExp(`^${escapedWords.join(String.raw`\s+`)}$`, "i") };

  const verified = await Company.findOne({
    organizationName,
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    isWebsiteLogo: { $ne: true },
  });
  if (verified) return verified;

  return await Company.findOne({
    organizationName,
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    isWebsiteLogo: { $ne: true },
  });
};

export const resolveUnlistedCompany = async ({ Recruiter, recruiter, payload, normalizedName }) =>
  withNormalizedNameLock(normalizedName, async () => {
    const escaped = escapeRegExp(String(normalizedName || "").slice(0, 200));
    const nameRegex = new RegExp(`^${escaped}$`, "i");

    const existingVerified = await Company.findOne({
      organizationName: { $regex: nameRegex },
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    });
    if (existingVerified) {
      await linkRecruiterToCompany(Recruiter, recruiter._id, existingVerified);
      logger.info("Recruiter linked to existing verified company via normalized name match", {
        recruiterId: recruiter._id,
        companyId: existingVerified._id,
        matchedName: existingVerified.organizationName,
      });
      return formatCompanyDetails(
        await applyRecruiterCompanyDetails(existingVerified, payload, recruiter),
      );
    }

    const existingPending = await Company.findOne({
      organizationName: { $regex: nameRegex },
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    });
    if (existingPending) {
      const updatedPending = await applyRecruiterCompanyDetails(existingPending, payload, recruiter);
      await linkRecruiterToCompany(Recruiter, recruiter._id, updatedPending);
      logger.info("Recruiter linked to existing pending company via normalized name match", {
        recruiterId: recruiter._id,
        companyId: updatedPending._id,
        matchedName: updatedPending.organizationName,
      });
      return formatCompanyDetails(updatedPending);
    }

    const recruiterCompany = await findCompanyByRecruiterId(recruiter._id);
    if (recruiterCompany?.verificationStatus === COMPANY_VERIFICATION_STATUS.PENDING) {
      const updatedRecCompany = await applyRecruiterCompanyDetails(recruiterCompany, payload, recruiter);
      await linkRecruiterToCompany(Recruiter, recruiter._id, updatedRecCompany);
      return formatCompanyDetails(updatedRecCompany);
    }

    return createAndLinkPendingCompany({ Recruiter, recruiter, payload, nameRegex });
  });

const resubmitRejectedRecruiterIfNeeded = async (recruiter) => {
  if (String(recruiter?.accountStatus || "").toLowerCase() !== "rejected") return;
  const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
  await Recruiter.findByIdAndUpdate(recruiter._id, {
    $set: { accountStatus: "under_review", rejectionReason: "", reviewEmailSentAt: null },
  });
};

const afterRecruiterCompanySaved = async (recruiter) => {
  await resubmitRejectedRecruiterIfNeeded(recruiter);
  if (recruiter?._id) void sendRecruiterUnderReviewEmail({ recruiterId: recruiter._id });
};

export const createCompanyService = async (
  companyData,
  recruiterId,
  authenticatedEmail = null,
) => {
  try {
    const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
    const isObjId = mongoose.Types.ObjectId.isValid(recruiterId);

    let recruiter = await Recruiter.findOne({
      userId: isObjId ? new mongoose.Types.ObjectId(recruiterId) : recruiterId,
    });
    if (!recruiter && isObjId) {
      recruiter = await Recruiter.findById(recruiterId);
    }
    if (!recruiter) {
      throw new ApiError(404, "Recruiter profile not found");
    }

    const payload = normalizeCompanyPayload(companyData);

    if (isCompanyLockedForRecruiter(recruiter)) {
      throw new ApiError(
        403,
        "Your company information is locked after admin approval. Please contact the HireShala admin to change it.",
        "COMPANY_LOCKED",
      );
    }

    const hasCompanyFormDetails = Boolean(
      payload.officialEmail ||
        payload.contactNumber ||
        payload.fullAddress ||
        payload.headquartersLocation ||
        payload.companySize ||
        payload.website ||
        payload.companyDescription ||
        payload.whatsappNumber ||
        payload.cinNumber ||
        payload.registrationNumber ||
        payload.yearFounded ||
        payload.linkedin ||
        payload.instagram
    );
    if (payload.companyId && !hasCompanyFormDetails) {
      const selectedCompany = await getVerifiedSelectedCompany(payload);
      await linkRecruiterToCompany(Recruiter, recruiter._id, selectedCompany);
      await afterRecruiterCompanySaved(recruiter);
      return formatCompanyDetails(selectedCompany);
    }

    const authoritativeEmail = await resolveAuthoritativeCompanyEmail(
      recruiter,
      authenticatedEmail,
    );
    if (authoritativeEmail) {
      payload.officialEmail = authoritativeEmail;
      delete payload.contactEmail;
      delete payload.workEmail;
    }

    // Option A: Each unapproved recruiter manages their own PENDING company submission
    // without freezing or overwriting an existing verified directory company.
    const existingCompany = await findCompanyByRecruiterId(recruiter._id);
    if (
      existingCompany &&
      isCompanyCreator(existingCompany, recruiter) &&
      existingCompany.verificationStatus !== COMPANY_VERIFICATION_STATUS.VERIFIED
    ) {
      const updated = await applyRecruiterCompanyDetails(existingCompany, payload, recruiter);
      await linkRecruiterToCompany(Recruiter, recruiter._id, updated);
      await afterRecruiterCompanySaved(recruiter);
      return formatCompanyDetails(updated);
    }

    const safePayload = await resolveCompanyPayloadLogos(
      pickKeys(withoutKeys(payload, PROTECTED_COMPANY_FIELDS), RECRUITER_CREATABLE_COMPANY_FIELDS)
    );
    const created = await createCompany({
      ...safePayload,
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
      createdBy: recruiter._id,
      createdByModel: "Recruiter",
      recruiterId: recruiter._id,
    });

    let updatedRecruiter;
    try {
      updatedRecruiter = await linkRecruiterToCompany(
        Recruiter,
        recruiter._id,
        created,
        "Failed to link recruiter to newly created company",
      );
    } catch (err) {
      const rollbackErrorMsg = await rollbackCompany(
        created._id,
        "Failed to rollback created company after recruiter update failure",
      );
      const suffix = rollbackErrorMsg
        ? `. Critical: Rollback deletion of created company also failed (${rollbackErrorMsg}) - companyId: ${created._id}`
        : "";
      throw new ApiError(500, `${err.message}${suffix}`);
    }

    if (!updatedRecruiter) {
      const rollbackErrorMsg = await rollbackCompany(
        created._id,
        "Failed to rollback created company after recruiter not found",
      );
      const suffix = rollbackErrorMsg
        ? `. Critical: Rollback deletion also failed (${rollbackErrorMsg}) - companyId: ${created._id}`
        : "";
      throw new ApiError(500, `Failed to link recruiter to newly created company: Recruiter record not found${suffix}`);
    }

    await afterRecruiterCompanySaved(recruiter);
    return formatCompanyDetails(created);
  } catch (error) {
    logger.error("Failed to create company", {
      message: error.message,
    });
    throw error;
  }
};

export const getMyCompanyService = async (
  recruiterId,
  authenticatedEmail = null,
) => {
  const company = await findCompanyByRecruiterId(recruiterId);
  if (!company) return null;

  const recruiter = await findViewingRecruiter(recruiterId);
  if (recruiter && !isManagedPremiumRecruiter(recruiter)) {
    const isCreator = isCompanyCreator(company, recruiter);
    const isOwnedByAnotherRecruiter =
      company.createdByModel === "Recruiter" &&
      Boolean(company.createdBy) &&
      String(company.createdBy) !== String(recruiter._id);
    const isSharedVerified =
      !isCompanyLockedForRecruiter(recruiter) &&
      String(company.verificationStatus || "").toLowerCase() === "verified" &&
      !isCreator;

    if (isOwnedByAnotherRecruiter || isSharedVerified) {
      return null;
    }
  }

  const formatted = formatCompanyDetails(company);
  const authoritativeEmail = await resolveAuthoritativeCompanyEmail(
    recruiter,
    authenticatedEmail,
  );
  const resolvedOfficialEmail =
    authoritativeEmail || normalizeEmailValue(formatted?.officialEmail);

  return {
    ...formatted,
    ...(resolvedOfficialEmail
      ? {
          officialEmail: resolvedOfficialEmail,
          contactEmail: resolvedOfficialEmail,
          workEmail: resolvedOfficialEmail,
        }
      : {}),
    isCompanyLocked: isCompanyLockedForRecruiter(recruiter),
    lockedFields: getLockedCompanyFields(company, recruiter),
  };
};

/* -------------------------------------------------------------------------- */
/* Get Company By ID                                                          */
/* -------------------------------------------------------------------------- */

/*
 * Recruiter apni company fetch karega.
 *
 * Pehle company existence check.
 * Uske baad ownership check.
 */
export const getCompanyByIdService = async (companyId, recruiterId) => {
  try {
    const company = await getCompanyOrThrow(companyId);
    const recruiter = await findViewingRecruiter(recruiterId);

    if (isCompanyLockedForRecruiter(recruiter)) {
      throw new ApiError(
        403,
        "Your company information is locked after admin approval. Please contact the HireShala admin to change it.",
        "COMPANY_LOCKED",
      );
    }

    validateCompanyOwner(company, recruiter?._id || recruiterId);

    return formatCompanyDetails(company);
  } catch (error) {
    logger.error("Failed to fetch company", {
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* Update Company                                                             */
/* -------------------------------------------------------------------------- */

/*
 * Recruiter sirf apni company update kar sakta hai.
 */
export const updateCompanyService = async (
  companyId,
  recruiterId,
  updateData,
  authenticatedEmail = null,
) => {
  try {
    const company = await getCompanyOrThrow(companyId);

    const recruiter = await findViewingRecruiter(recruiterId);

    /*
     * Once approved by Admin, company information is locked for that recruiter.
     */
    if (isCompanyLockedForRecruiter(recruiter)) {
      throw new ApiError(
        403,
        "Your company information is locked after admin approval. Please contact the HireShala admin to change it.",
        "COMPANY_LOCKED",
      );
    }

    const resolvedRecruiterId =
      recruiter?._id &&
      (String(recruiter._id) === String(recruiterId) ||
        String(recruiter.userId) === String(recruiterId))
        ? recruiter._id
        : recruiterId;
    const isOwner =
      company.createdByModel === "Recruiter" &&
      Boolean(company.createdBy) &&
      String(company.createdBy) === String(resolvedRecruiterId);

    if (!isOwner) {
      dispatchPassiveTelemetry(
        () =>
          detectOwnershipViolation({
            user: { id: resolvedRecruiterId, role: ROLES.RECRUITER },
            resourceType: "COMPANY",
            resourceId: company._id,
            ownerExists: Boolean(company.createdBy),
            isCrossTenant: Boolean(company.createdBy && company.createdByModel === "Recruiter"),
            actorTenantId: resolvedRecruiterId,
            targetTenantId: company.createdBy,
            decisionSource: "company.service.updateCompanyByRecruiter",
            reason: "COMPANY_NOT_OWNER",
          }),
        "company.service.updateCompanyByRecruiter.owner",
      );
      throw new ApiError(403, "You are not authorized to access this company.");
    }

    const attemptedProtectedField = Object.keys(updateData || {}).find((key) =>
      PROTECTED_COMPANY_FIELDS.includes(key),
    );
    if (attemptedProtectedField) {
      dispatchPassiveTelemetry(
        () =>
          detectRbacViolation({
            user: { id: resolvedRecruiterId, role: ROLES.RECRUITER },
            requiredRole: ROLES.ADMIN,
            requiredModule: "industry-partner-management",
            requiredAction: "edit",
            decisionSource: "company.service.updateCompanyByRecruiter",
            reason: "COMPANY_PROTECTED_FIELD",
          }),
        "company.service.updateCompanyByRecruiter.protectedField",
      );
      throw new ApiError(
        403,
        "Recruiters cannot modify company verification or public visibility settings.",
        "COMPANY_PROTECTED_FIELD",
      );
    }

    const normalizedUpdate = normalizeCompanyPayload(updateData || {});
    const allowedUpdate = await resolveCompanyPayloadLogos(
      pickKeys(normalizedUpdate, RECRUITER_CREATABLE_COMPANY_FIELDS)
    );
    const authoritativeEmail = await resolveAuthoritativeCompanyEmail(
      recruiter,
      authenticatedEmail,
    );
    if (authoritativeEmail) {
      allowedUpdate.officialEmail = authoritativeEmail;
    }

    /*
     * Ownership verify hone ke baad allowlisted profile update.
     */
    const updated = await updateCompany(companyId, allowedUpdate);
    await afterRecruiterCompanySaved(recruiter);
    await invalidateCompanyOpportunityCaches();
    return updated;
  } catch (error) {
    logger.error("Failed to update company", {
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* Upload Company Logo                                                        */
/* -------------------------------------------------------------------------- */

/*
 * Recruiter apni company ka logo update karega.
 *
 * Logo upload / Cloudinary handling controller ya
 * upload middleware side se hogi.
 *
 * Service ko final logo URL milega.
 */
export const uploadCompanyLogoService = async (
  companyId,
  recruiterId,
  logoUrl,
) => {
  try {
    const company = await getCompanyOrThrow(companyId);
    const recruiter = await findViewingRecruiter(recruiterId);

    if (isCompanyLockedForRecruiter(recruiter)) {
      throw new ApiError(
        403,
        "Your company information is locked after admin approval. Please contact the HireShala admin to change it.",
        "COMPANY_LOCKED",
      );
    }

    validateCompanyOwner(company, recruiter?._id || recruiterId);

    const updated = await updateCompany(companyId, {
      logo: logoUrl,
    });
    await invalidateCompanyOpportunityCaches();
    return updated;
  } catch (error) {
    logger.error("Failed to upload company logo", {
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* Directory & Not Listed Services                                            */
/* -------------------------------------------------------------------------- */

export const getDirectoryCompaniesService = async (queryParams = {}) => {
  try {
    const page = Math.max(1, Number(queryParams.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(queryParams.limit) || 10));
    const search = queryParams.search ? String(queryParams.search).trim() : undefined;
    const companyType = queryParams.companyType ? String(queryParams.companyType).trim() : undefined;
    const industry = queryParams.industry ? String(queryParams.industry).trim() : undefined;

    const [companies, total] = await Promise.all([
      getDirectoryCompanies({ page, limit, search, companyType, industry }),
      getDirectoryCompaniesCount({ search, companyType, industry }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      companies,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  } catch (error) {
    logger.error("Failed to fetch directory companies", {
      message: error.message,
    });
    throw error;
  }
};

export const getNotListedCompaniesService = async (queryParams = {}) => {
  try {
    const page = Math.max(1, Number(queryParams.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(queryParams.limit) || 10));
    const search = queryParams.search ? String(queryParams.search).trim() : undefined;

    const [companies, total] = await Promise.all([
      getNotListedCompanies({ page, limit, search }),
      getNotListedCompaniesCount({ search }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      companies,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  } catch (error) {
    logger.error("Failed to fetch not listed companies", {
      message: error.message,
    });
    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* Promote Company                                                            */
/* -------------------------------------------------------------------------- */

export const promoteCompanyService = async (companyId, promotionData = {}, adminId = null) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(companyId)) {
      throw new ApiError(400, "Invalid Company Id");
    }

    const company = await findCompanyById(companyId);
    if (!company) {
      throw new ApiError(404, "Company not found");
    }

    const targetName = (
      promotionData.organizationName ||
      promotionData.companyName ||
      company.organizationName ||
      ""
    ).trim();

    if (!targetName) {
      throw new ApiError(400, "Company name is required for promotion");
    }

    // Check duplicate verified directory company with identical normalized name (excluding this company._id)
    const normalizedTarget = normalizeCompanyName(targetName);
    const escaped = escapeRegExp(normalizedTarget.slice(0, 200));
    const isSameVerifiedName =
      company.verificationStatus === COMPANY_VERIFICATION_STATUS.VERIFIED &&
      normalizeCompanyName(company.organizationName || "") === normalizedTarget;

    if (!isSameVerifiedName) {
      const duplicateVerified = await Company.findOne({
        _id: { $ne: company._id },
        organizationName: { $regex: new RegExp(`^${escaped}$`, "i") },
        verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
        isWebsiteLogo: { $ne: true },
        showInDirectory: { $ne: false },
      });

      if (duplicateVerified) {
        throw new ApiError(409, "A verified company with this name already exists in the directory.");
      }
    }

    const targetEmail = (
      promotionData.officialEmail ||
      promotionData.contactEmail ||
      ""
    ).trim().toLowerCase();

    const targetFullAddress = (
      promotionData.fullAddress ||
      ""
    ).trim();

    const targetYearFounded = (
      promotionData.yearFounded ||
      promotionData.establishedYear ||
      ""
    ).trim();

    const resolvedPromotionLogo = await resolveCompanyPayloadLogos({
      logo: (promotionData.logo || promotionData.companyIcon || company.logo || "").trim(),
    });
    const updatePayload = {
      organizationName: targetName,
      website: (promotionData.website || promotionData.companyWebsite || company.website || "").trim(),
      companyType: (promotionData.companyType || company.companyType || "").trim(),
      logo: resolvedPromotionLogo.logo,
      industry: (promotionData.industry || company.industry || "Technology").trim(),
      location: (promotionData.location || company.location || "").trim(),
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
      showInDirectory: true,
    };

    if (targetEmail) {
      updatePayload.officialEmail = targetEmail;
    }
    if (targetFullAddress) {
      updatePayload.fullAddress = targetFullAddress;
    }
    if (targetYearFounded) {
      updatePayload.yearFounded = targetYearFounded;
    }

    // Update the same company document in-place (_id remains unchanged)
    const updated = await Company.findByIdAndUpdate(
      company._id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    );

    // Synchronize companyName across all linked recruiters
    try {
      const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
      await Recruiter.updateMany(
        { companyId: company._id },
        { $set: { companyName: updated.organizationName } }
      );
    } catch (recruiterSyncErr) {
      logger.warn("Recruiter name sync warning during company promotion", {
        companyId: company._id,
        error: recruiterSyncErr.message,
      });
    }

    await invalidateCompanyOpportunityCaches();

    logger.info("Admin promoted company to directory", {
      companyId: company._id,
      adminId,
      organizationName: updated.organizationName,
    });

    return formatCompanyDetails(updated);
  } catch (error) {
    logger.error("Failed to promote company", {
      message: error.message,
    });
    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* Verify Company                                                             */
/* -------------------------------------------------------------------------- */

export const verifyCompanyService = async (companyId, adminId = null, body = {}) => {
  return await promoteCompanyService(companyId, body, adminId);
};

/* -------------------------------------------------------------------------- */
/* Delete Company                                                             */
/* -------------------------------------------------------------------------- */

export const deleteCompanyService = async (companyId, userOrRole) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(companyId)) {
      throw new ApiError(400, "Invalid Company Id");
    }

    const company = await findCompanyById(companyId);
    if (!company) {
      throw new ApiError(404, "Company not found");
    }

    // Role check: If object with role is passed, verify admin role
    const role = typeof userOrRole === "object" ? userOrRole?.role : null;
    const userId = typeof userOrRole === "object" ? userOrRole?.id || userOrRole?._id : userOrRole;
    if (role && String(role).toLowerCase() !== ROLES.ADMIN) {
      dispatchPassiveTelemetry(
        () =>
          detectRbacViolation({
            user: { id: userId, role },
            requiredRole: ROLES.ADMIN,
            requiredModule: "industry-partner-management",
            requiredAction: "delete",
            decisionSource: "company.service.deletePendingCompany",
          }),
        "company.service.deletePendingCompany",
      );
      throw new ApiError(403, "Only admin can perform this action.");
    }

    // Safeguard 1: Do not delete verified companies through this pending workflow
    if (company.verificationStatus === COMPANY_VERIFICATION_STATUS.VERIFIED) {
      throw new ApiError(400, "Cannot delete a verified company through the pending company workflow.");
    }

    // Safeguard 2: Prevent deletion if active jobs or internships reference this company
    const { jobCount, internshipCount } = await countProtectedRecordsForCompany(company._id);
    if (jobCount > 0 || internshipCount > 0) {
      throw new ApiError(
        409,
        `Cannot delete company: Protected records (${jobCount} jobs, ${internshipCount} internships) reference this company.`
      );
    }

    // 1. Safely unlink referencing recruiters before deleting company
    const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
    try {
      await Recruiter.updateMany(
        { companyId: company._id },
        { $set: { companyId: null } }
      );
    } catch (recruiterUnlinkErr) {
      logger.error("Failed to unlink recruiters before company deletion, aborting deletion", {
        companyId: company._id,
        error: recruiterUnlinkErr.message,
      });
      throw new ApiError(500, `Failed to unlink referencing recruiters: ${recruiterUnlinkErr.message}`);
    }

    // 2. Delete the company document with compensation rollback on failure
    try {
      await deleteCompany(company._id);
    await invalidateCompanyLogoCaches();
    } catch (deleteError) {
      logger.error("Company deletion failed after unlinking recruiters, attempting compensation rollback", {
        companyId: company._id,
        error: deleteError.message,
      });

      // Rollback: Re-link the recruiters who were referencing this company
      try {
        await Recruiter.updateMany(
          { companyName: company.organizationName, companyId: null },
          { $set: { companyId: company._id } }
        );
        logger.info("Compensation rollback successful: re-linked recruiters after company deletion failure", {
          companyId: company._id,
        });
      } catch (rollbackErr) {
        logger.error("CRITICAL: Recruiter re-linking compensation rollback failed after company deletion failure", {
          companyId: company._id,
          error: rollbackErr.message,
        });
        throw new ApiError(
          500,
          `Failed to delete company: ${deleteError.message}. Critical: Rollback re-linking of recruiters also failed: ${rollbackErr.message}`
        );
      }

      throw deleteError;
    }

    logger.info("Admin deleted pending company", {
      companyId: company._id,
      deletedBy: userId,
    });

    return {
      message: "Pending company submission deleted successfully.",
    };
  } catch (error) {
    logger.error("Failed to delete company", {
      message: error.message,
    });
    throw error;
  }
};

/* ========================================================================== */
/*                           PUBLIC COMPANY APIs                               */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Get All Verified Company Logos                                             */
/* -------------------------------------------------------------------------- */

/*
 * Landing page ke liye verified companies ke logos.
 *
 * Sirf VERIFIED companies return hongi.
 *
 * Ye public API hai.
 * Isliye recruiter ownership check nahi lagega.
 */
export const getAllCompanyLogosService = async () => {
  try {
    return await getOrLoadCached(
      CACHE_KEYS.COMPANY_ALL_LOGOS,
      () => getAllCompanyLogos(),
      { ttlSeconds: CACHE_TTLS.ALL_LOGOS_SECONDS }
    );
  } catch (error) {
    logger.error("Failed to fetch company logos", {
      message: error.message,
    });

    throw error;
  }
};

/*
 * Public Homepage logos API.
 * Returns only companies marked as showOnWebsite: true with valid logos.
 */
export const getHomepageLogosService = async () => {
  try {
    return await getOrLoadCached(
      CACHE_KEYS.COMPANY_HOMEPAGE_LOGOS,
      () => getHomepageLogos(),
      { ttlSeconds: CACHE_TTLS.HOMEPAGE_LOGOS_SECONDS }
    );
  } catch (error) {
    logger.error("Failed to fetch homepage company logos", {
      message: error.message,
    });

    throw error;
  }
};

/*
 * Admin Homepage Visibility update service.
 * Updates showOnWebsite boolean flag for a company.
 */
export const updateCompanyHomepageVisibilityService = async (
  companyId,
  showOnWebsite,
) => {
  try {
    await getCompanyOrThrow(companyId);

    const updatedCompany = await updateCompanyHomepageVisibility(
      companyId,
      showOnWebsite,
    );
    await invalidateCompanyLogoCaches();

    return updatedCompany;
  } catch (error) {
    logger.error("Failed to update company homepage visibility", {
      companyId,
      showOnWebsite,
      message: error.message,
    });

    throw error;
  }
};

/*
 * Admin Directory / Partner List Visibility update service.
 * Controls whether a company appears in Partner Companies / Recruiter Signup directory lists
 * without deleting the company document or unlinking existing recruiters, jobs, or internships.
 */
export const updateCompanyDirectoryVisibilityService = async (
  companyId,
  showInDirectory,
  adminId = null,
) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(companyId)) {
      throw new ApiError(400, "Invalid Company Id");
    }

    const company = await findCompanyById(companyId);
    if (!company) {
      throw new ApiError(404, "Company not found");
    }

    if (typeof showInDirectory !== "boolean") {
      throw new ApiError(400, "showInDirectory must be a boolean.");
    }

    const updatedCompany = await updateCompanyDirectoryVisibility(
      company._id,
      showInDirectory,
    );

    logger.info("Admin updated company directory visibility", {
      companyId: company._id,
      showInDirectory,
      adminId,
    });

    return formatCompanyDetails(updatedCompany);
  } catch (error) {
    logger.error("Failed to update company directory visibility", {
      companyId,
      showInDirectory,
      message: error.message,
    });

    throw error;
  }
};

/*
 * Get all Website Logos for Admin Tab
 */
export const getWebsiteLogosService = async () => {
  try {
    return await getOrLoadCached(
      CACHE_KEYS.COMPANY_WEBSITE_LOGOS,
      () => getAdminWebsiteLogos(),
      { ttlSeconds: CACHE_TTLS.WEBSITE_LOGOS_SECONDS }
    );
  } catch (error) {
    logger.error("Failed to fetch admin website logos", { message: error.message });
    throw error;
  }
};

/*
 * Create Website Logo (Admin)
 */
export const createWebsiteLogoService = async (data, adminId) => {
  try {
    validateWebsiteLogoPayload(data);
    if (!data.name && !data.organizationName) {
      throw new ApiError(400, "Company name is required.");
    }
    const preparedData = await resolveCompanyPayloadLogos(data);
    const created = await createWebsiteLogoRepo(preparedData, adminId);
    await invalidateCompanyLogoCaches();
    return created;
  } catch (error) {
    logger.error("Failed to create website logo", { message: error.message });
    throw error;
  }
};

/*
 * Update Website Logo (Admin)
 */
export const updateWebsiteLogoService = async (id, data) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(400, `Invalid company ID: ${id}`);
    }
    validateWebsiteLogoPayload(data);
    const preparedData = await resolveCompanyPayloadLogos(data);
    const updated = await updateWebsiteLogoRepo(id, preparedData);
    if (!updated) {
      throw new ApiError(404, "Website logo record not found.");
    }
    await invalidateCompanyLogoCaches();
    return updated;
  } catch (error) {
    logger.error("Failed to update website logo", { id, message: error.message });
    throw error;
  }
};

/*
 * Delete Website Logo (Admin)
 */
export const deleteWebsiteLogoService = async (id) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(400, `Invalid company ID: ${id}`);
    }
    const deleted = await deleteWebsiteLogoRepo(id);
    if (!deleted) {
      throw new ApiError(404, "Website logo record not found.");
    }
    await invalidateCompanyLogoCaches();
    return deleted;
  } catch (error) {
    logger.error("Failed to delete website logo", { id, message: error.message });
    throw error;
  }
};

/*
 * Update Website Logo Visibility (Admin)
 */
export const updateWebsiteLogoVisibilityService = async (id, showOnWebsite) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(400, `Invalid company ID: ${id}`);
    }
    const updated = await updateWebsiteLogoVisibilityRepo(id, showOnWebsite);
    if (!updated) {
      throw new ApiError(404, "Website logo record not found.");
    }
    await invalidateCompanyLogoCaches();
    return updated;
  } catch (error) {
    logger.error("Failed to update website logo visibility", { id, showOnWebsite, message: error.message });
    throw error;
  }
};

/* ========================================================================== */
/*                           ADMIN COMPANY APIs                               */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* 1. Get Admin Companies                                                    */
/* -------------------------------------------------------------------------- */

/*
 * Admin Industry Partners Dashboard ki main GET API.
 *
 * ONE API response mein:
 *
 * 1. Stats
 * 2. Companies table
 * 3. Pagination
 *
 * sab jayega.
 *
 * Example response:
 *
 * {
 *   stats: {...},
 *   companies: [...],
 *   pagination: {...}
 * }
 */
export const getAdminCompaniesService = async (filters = {}) => {
  try {
    const { page = 1, limit = 10, search, verificationStatus } = filters;

    /*
     * Teen database operations parallel mein chalengi:
     *
     * 1. Companies table
     * 2. Total companies
     * 3. Dashboard stats
     */
    const [companies, total, stats] = await Promise.all([
      getAdminCompanies({
        page,
        limit,
        search,
        verificationStatus,
      }),

      getAdminCompaniesCount({
        search,
        verificationStatus,
      }),

      getAdminCompanyStats(),
    ]);

    /*
     * Frontend ko complete dashboard response.
     */
    return {
      stats,

      companies,

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    logger.error("Failed to fetch admin companies", {
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* 2. Admin Add Company                                                       */
/* -------------------------------------------------------------------------- */

/*
 * Admin Dashboard:
 *
 * Industry Partners
 *       ↓
 * Add Company
 *       ↓
 * Company Form
 *       ↓
 * POST /companies/admin
 *
 * Admin-created company:
 *
 * createdBy      = adminId
 * createdByModel = "Admin"
 *
 * IMPORTANT:
 *
 * Official email unique nahi hai.
 * Same email se multiple company documents possible hain.
 */
export const createAdminCompanyService = async (companyData, adminId) => {
  try {
    const payload = { ...companyData };
    if (!payload.organizationName && payload.companyName) {
      payload.organizationName = payload.companyName.trim();
    }
    if (!payload.website && payload.companyWebsite) {
      payload.website = payload.companyWebsite.trim();
    }
    if (!payload.logo && payload.companyIcon) {
      payload.logo = payload.companyIcon.trim();
    }
    if (!payload.officialEmail && (payload.contactEmail || payload.workEmail)) {
      payload.officialEmail = (payload.contactEmail || payload.workEmail).trim().toLowerCase();
    }
    if (!payload.fullAddress && payload.companyDescription) {
      payload.fullAddress = payload.companyDescription.trim();
    }
    if (!payload.yearFounded && payload.establishedYear) {
      payload.yearFounded = String(payload.establishedYear).trim();
    }

    let initialVerificationStatus =
      payload.verificationStatus || COMPANY_VERIFICATION_STATUS.PENDING;

    // Check if company is being assigned to the Premium / Managed Recruiter
    if (payload.recruiterId) {
      const Recruiter = mongoose.model("Recruiter");
      const recruiter = await Recruiter.findById(payload.recruiterId)
        .populate("userId", "email")
        .select("isAdminManaged personalEmail userId");

      const isManagedAccount =
        recruiter?.isAdminManaged === true ||
        recruiter?.userId?.email === "recruiter@hireshala.com" ||
        recruiter?.personalEmail === "recruiter@hireshala.com";

      // ONLY auto-verify for the designated managed/premium recruiter account
      if (isManagedAccount) {
        initialVerificationStatus = COMPANY_VERIFICATION_STATUS.VERIFIED;
      }
    }

    const resolvedPayload = await resolveCompanyPayloadLogos(payload);

    /*
     * One record per company: if a company with this name already exists (verified or
     * pending), reuse it instead of storing a second one. Companies assigned to a
     * specific recruiter keep the existing behaviour.
     */
    if (!resolvedPayload.recruiterId) {
      const existing = await findExistingCompanyByName(resolvedPayload.organizationName);
      if (existing) {
        // An admin may change a company's details (recruiters cannot once it is filled).
        // The stored company name is kept as it is.
        const typed = withoutKeys(resolvedPayload, [...PROTECTED_COMPANY_FIELDS, "organizationName"]);
        const changes = Object.fromEntries(
          Object.entries(typed).filter(([, value]) => !isBlank(value)),
        );
        const shouldVerify =
          existing.verificationStatus === COMPANY_VERIFICATION_STATUS.PENDING &&
          initialVerificationStatus === COMPANY_VERIFICATION_STATUS.VERIFIED;
        if (shouldVerify) {
          changes.verificationStatus = COMPANY_VERIFICATION_STATUS.VERIFIED;
        }
        if (
          existing.showInDirectory === false &&
          initialVerificationStatus === COMPANY_VERIFICATION_STATUS.VERIFIED
        ) {
          changes.showInDirectory = true;
        }

        const hasChanges = Object.keys(changes).length > 0;
        const updated = hasChanges
          ? await updateCompany(existing._id, changes)
          : existing;
        if (hasChanges) {
          await invalidateCompanyOpportunityCaches();
        }
        return formatCompanyDetails(updated || existing);
      }
    }

    /*
     * Admin company create kar raha hai.
     *
     * Isliye creator Admin hoga.
     */
    const created = await createAdminCompany({
      ...resolvedPayload,

      createdBy: adminId,
      createdByModel: "Admin",
      recruiterId: payload.recruiterId || null,

      /*
       * Managed recruiter gets VERIFIED; all other companies remain PENDING.
       */
      verificationStatus: initialVerificationStatus,
    });
    await invalidateCompanyLogoCaches();

    return formatCompanyDetails(created);
  } catch (error) {
    logger.error("Failed to create company by admin", {
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* 3. Import Companies                                                        */
/* -------------------------------------------------------------------------- */

/*
 * Admin CSV / Excel file upload karega.
 *
 * File parsing controller / upload utility karegi.
 *
 * Service ko parsed companies array milega:
 *
 * [
 *   {
 *     organizationName: "...",
 *     industry: "...",
 *     officialEmail: "..."
 *   },
 *   ...
 * ]
 *
 * Service creator information add karke
 * repository ko bulk data dega.
 */
export const importCompaniesService = async (companiesData, adminId) => {
  try {
    /*
     * Empty import file allowed nahi.
     */
    if (!Array.isArray(companiesData) || companiesData.length === 0) {
      throw new ApiError(400, "No companies found in import file.");
    }

    /*
     * Har imported company mein
     * Admin creator information add.
     */
    const formattedCompanies = companiesData.map((company) => ({
      ...company,

      createdBy: adminId,
      createdByModel: "Admin",

      /*
       * Status nahi diya to PENDING.
       */
      verificationStatus:
        company.verificationStatus || COMPANY_VERIFICATION_STATUS.PENDING,
    }));

    /*
     * Repository bulk insert karega.
     */
    const importedCompanies = await importCompanies(formattedCompanies);

    return {
      message: "Companies imported successfully.",

      importedCount: importedCompanies.length,

      companies: importedCompanies,
    };
  } catch (error) {
    logger.error("Failed to import companies", {
      message: error.message,
    });

    throw error;
  }
};

/* -------------------------------------------------------------------------- */
/* 4. Export Companies                                                        */
/* -------------------------------------------------------------------------- */

/*
 * Admin Export button click karega.
 * Optional filters:
 * search
 * verificationStatus
 * Repository matching companies fetch karega.
 * Controller us data ko CSV format mein
 * convert karega.
 */
export const exportCompaniesService = async (filters = {}) => {
  try {
    const { search, verificationStatus } = filters;

    const companies = await getCompaniesForExport({
      search,
      verificationStatus,
    });

    /*
     * Export karne ke liye koi company nahi mili.
     */
    if (!companies || companies.length === 0) {
      throw new ApiError(404, "No companies found to export.");
    }

    /*
     * Controller ko raw company data return.
     * Controller:
     * data → CSV → response
     */
    return companies;
  } catch (error) {
    logger.error("Failed to export companies", {
      message: error.message,
    });

    throw error;
  }
};
/* -------------------------------------------------------------------------- */
/* Get Admin Company By ID                                                    */
/* -------------------------------------------------------------------------- */

/*
 * Admin company details ke liye.
 *
 * Admin kisi bhi company ko dekh sakta hai.
 * Isliye recruiter ownership validation nahi lagega.
 */
export const getAdminCompanyByIdService = async (companyId) => {
  try {
    const company = await getCompanyOrThrow(companyId);
    let metrics = { totalRecruiters: 1, totalPost: 0, totalSelections: 0 };
    try {
      const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
      const [recruiterCount, protectedCounts] = await Promise.all([
        Recruiter.countDocuments({ companyId: company._id }),
        countProtectedRecordsForCompany(company._id).catch(() => ({ total: 0 })),
      ]);
      metrics = {
        totalRecruiters: Math.max(1, recruiterCount),
        totalPost: protectedCounts?.total || 0,
        totalSelections: 0,
      };
    } catch {}
    return formatCompanyDetails(company, metrics);
  } catch (error) {
    logger.error("Failed to fetch admin company details", {
      message: error.message,
    });

    throw error;
  }
};