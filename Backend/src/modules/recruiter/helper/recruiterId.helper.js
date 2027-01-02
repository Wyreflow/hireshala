import { buildPrefixedId } from "../../auth/utils/student-id.util.js";

const cleanString = (value) =>
  typeof value === "string" && value.trim() !== "" && !value.includes("@")
    ? value.trim()
    : "";

/**
 * Returns true when a Recruiter document represents a Managed Hiring HR
 * (Premium Recruiter) account.
 */
export const isManagedRecruiterRecord = (recruiter) =>
  Boolean(
    recruiter &&
      (recruiter.isManagedHiringHr === true ||
        recruiter.isAdminManaged === true ||
        cleanString(recruiter.managedHiringHrId))
  );

/**
 * Consistent fallback HR ID derived from the recruiter's Mongo _id when
 * `managedHiringHrId` is not yet populated.
 */
export const formatManagedHrFallbackId = (recruiterId) => {
  const rawId = recruiterId ? String(recruiterId).trim() : "";
  return rawId ? `HR-${rawId.slice(-4).toUpperCase()}` : "";
};

/**
 * Canonical recruiter display ID used across Admin APIs.
 * - Managed / Premium recruiters always resolve to `managedHiringHrId` (HR-XXXX)
 *   before falling back to `HR-<last4>` or `recruiterUniqueId`.
 * - Self-serve recruiters resolve to `recruiterUniqueId` (HSR...) or `buildPrefixedId`.
 */
export const resolveCanonicalRecruiterId = (
  recruiter,
  { fallback = "" } = {}
) => {
  if (!recruiter || typeof recruiter !== "object") return fallback;

  const managedHrId = cleanString(recruiter.managedHiringHrId);
  const uniqueId = cleanString(recruiter.recruiterUniqueId);
  const rawId = recruiter._id ? String(recruiter._id).trim() : "";

  if (isManagedRecruiterRecord(recruiter)) {
    return (
      managedHrId ||
      formatManagedHrFallbackId(rawId) ||
      uniqueId ||
      fallback
    );
  }

  return uniqueId || (rawId ? buildPrefixedId(rawId, "HSR") : "") || fallback;
};
