import { formatStipendOrSalary } from "../../../../utils/helper/opportunityFormatter";
import { lookup, resolveOpportunityRecruiterEmail, toDateOnly } from "../../../../utils/helper/adminMapperUtils";

/**
 * Backend internship status -> label used by the Posted Internships UI.
 * DRAFT and PENDING_PAYMENT are intentionally absent: those internships are not
 * ready for admin review, so they are hidden from the admin list.
 */
const BACKEND_TO_UI_STATUS = {
  UNDER_REVIEW: "Under Review",
  PUBLISHED: "Live",
  REJECTED: "Rejected",
  RECHECK: "Recheck",
  ON_HOLD: "On Hold",
  CLOSED: "Closed",
  DELETED: "Deleted",
};

/**
 * Status label chosen in the UI -> status accepted by
 * PATCH /admin/internship-list/:id/status (PUBLISHED, REJECTED, ON_HOLD or RECHECK).
 * Labels with no backend equivalent ("Closed", "Deleted") resolve to null.
 */
const UI_TO_BACKEND_STATUS = {
  live: "PUBLISHED",
  approved: "PUBLISHED",
  rejected: "REJECTED",
  "under review": "UNDER_REVIEW",
  recheck: "RECHECK",
  "recheck / need improvement": "RECHECK",
  "need improvement": "RECHECK",
  "on hold": "ON_HOLD",
};

const WORK_MODE_TO_UI = {
  REMOTE: "remote",
  HYBRID: "hybrid",
  ONSITE: "on-site",
  WORK_FROM_OFFICE: "on-site",
  ON_SITE: "on-site",
  "ON-SITE": "on-site",
};

const mapWorkModeValue = (workMode, workModes) => {
  const source = Array.isArray(workModes) && workModes.length > 0 ? workModes : workMode;
  if (!source) return "";
  const parts = Array.isArray(source) ? source : String(source).split(",");
  const mapped = [];
  for (const part of parts) {
    const key = String(part || "").trim().toUpperCase();
    const uiMode = lookup(WORK_MODE_TO_UI, key) ?? lookup(WORK_MODE_TO_UI, String(part || "").trim());
    if (uiMode && !mapped.includes(uiMode)) {
      mapped.push(uiMode);
    }
  }
  return mapped.join(", ");
};

const INTERNSHIP_PERK_LABELS = {
  certificate: "Internship Certificate",
  letterOfRec: "Letter of Recommendation",
  flexibleHours: "Flexible Hours",
  mentorship: "Mentorship",
  ppo: "Pre-placement Offer",
  wfh: "Work-from-Home Option",
  bonus: "Performance Bonus",
  realWorldProjects: "Real-world Projects",
};

const formatInternshipPerks = (perks, additionalPerks) => {
  const labels = Array.isArray(perks)
    ? perks.map((key) => INTERNSHIP_PERK_LABELS[key] || String(key || "").trim()).filter(Boolean)
    : typeof perks === "string" && perks.trim()
    ? [perks.trim()]
    : [];
  const parts = [];
  if (labels.length > 0) parts.push(labels.join(", "));
  const extra = typeof additionalPerks === "string" ? additionalPerks.trim() : "";
  if (extra) parts.push(extra);
  return parts.join("\n");
};

export const toBackendInternshipStatus = (uiStatus) =>
  lookup(UI_TO_BACKEND_STATUS, String(uiStatus || "").trim().toLowerCase());

export const toUiInternshipStatus = (backendStatus) =>
  lookup(BACKEND_TO_UI_STATUS, backendStatus);

/**
 * Convert one internship returned by GET /admin/internship-list into the shape the
 * Posted Internships table and modals already read.
 */
export const mapBackendInternship = (internship) => {
  const recruiter =
    internship.recruiterId && typeof internship.recruiterId === "object"
      ? internship.recruiterId
      : {};
  const company =
    internship.companyId && typeof internship.companyId === "object"
      ? internship.companyId
      : {};
  const id = String(internship._id || internship.id);
  const isManaged = internship.postedByType === "MANAGED_BY_HIRESHALA";
  const recruiterName = [recruiter.firstName, recruiter.lastName].filter(Boolean).join(" ");
  const contactEmail = resolveOpportunityRecruiterEmail(internship, recruiter, company);

  return {
    id,
    uniqueId: internship.internshipId || "",
    title: internship.title || "",
    company: company.organizationName || "",
    mode: mapWorkModeValue(internship.workMode, internship.workModes),
    duration: internship.internshipDuration || "",
    stipend: formatStipendOrSalary(internship.stipend, "", internship.internshipType),
    location: internship.location || "",
    openings: internship.numberOfOpenings ?? internship.openings ?? null,
    postedDate: toDateOnly(internship.createdAt),
    applicationEndDate: toDateOnly(internship.applicationDeadline),
    rawApplicationDeadline: internship.applicationDeadline || null,
    application: internship.applicationCount ?? 0,
    views: Number(internship.views ?? 0),
    status: toUiInternshipStatus(internship.status),
    recheckReason: internship.recheckReason || "",
    rejectionReason: internship.rejectionReason || "",
    deletionReason: internship.deletionReason || "",
    postType: internship.isPaid || String(internship.plan).toUpperCase() === "PREMIUM" ? "Paid" : "Free",
    isManaged,
    about: internship.aboutRole || internship.aboutTheRole || "",
    responsibilities: internship.rolesAndResponsibilities || internship.roleResponsibilities || "",
    whoCanApply: internship.eligibility || internship.requirements || "",
    skills: Array.isArray(internship.skills)
      ? internship.skills.filter(Boolean).join(", ")
      : (internship.skills || ""),
    preferredQualifications:
      Array.isArray(internship.preferredQualifications)
        ? internship.preferredQualifications.join("\n")
        : Array.isArray(internship.preferredQualification)
        ? internship.preferredQualification.join("\n")
        : internship.preferredQualifications ||
          internship.preferredQualification ||
          internship.preferred_qualifications ||
          "",
    perks: formatInternshipPerks(internship.perks, internship.additionalPerks),
    additionalInfo:
      internship.additionalInfo ||
      internship.additionalInformation ||
      "",
    recruiterID: String(recruiter._id || ""),
    recruiterUniqueId: recruiter.recruiterUniqueId || "",
    managedHiringHrId: recruiter.managedHiringHrId || "",
    recruiterName,
    email: contactEmail,
    mobile: recruiter.contactNumber || "",
    recruiter: {
      id: String(recruiter._id || ""),
      recruiterUniqueId: recruiter.recruiterUniqueId || "",
      managedHiringHrId: recruiter.managedHiringHrId || "",
      name: recruiterName,
      role: recruiter.designation || "",
      email: contactEmail,
      phone: recruiter.contactNumber || "",
      isManaged,
    },
  };
};

/**
 * Map the GET /admin/internship-list payload to UI internships, dropping anything
 * that is not reviewable by an admin (drafts, internships awaiting payment).
 */
export const mapBackendInternships = (internships) =>
  (Array.isArray(internships) ? internships : [])
    .map(mapBackendInternship)
    .filter((internship) => internship.status !== null);
