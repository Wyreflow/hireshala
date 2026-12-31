import { formatStipendOrSalary } from "../../../../utils/helper/opportunityFormatter";
import { lookup, resolveOpportunityRecruiterEmail, toDateOnly } from "../../../../utils/helper/adminMapperUtils";

/**
 * Backend job status -> label used by the Posted Jobs UI.
 * DRAFT and PENDING_PAYMENT are intentionally absent: those jobs are not
 * ready for admin review, so they are hidden from the admin list.
 */
const BACKEND_TO_UI_STATUS = {
  UNDER_REVIEW: "Under Review",
  RECHECK: "Recheck",
  PUBLISHED: "Live",
  REJECTED: "Rejected",
  ON_HOLD: "On Hold",
  CLOSED: "Closed",
  EXPIRED: "Expired",
  DELETED: "Deleted",
};

/**
 * Status label chosen in the UI -> backend status accepted by
 * PATCH /admin/jobs/:jobId. Labels with no backend equivalent
 * ("Deleted") are not listed and resolve to null.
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
  closed: "CLOSED",
};

const WORK_MODE_TO_UI = {
  REMOTE: "remote",
  HYBRID: "hybrid",
  WORK_FROM_OFFICE: "on-site",
  ONSITE: "on-site",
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

const formatLocation = (location) => {
  if (!location) return "";
  if (typeof location === "string") return location;
  return [location.city, location.state].filter(Boolean).join(", ");
};

const BENEFIT_LABELS = {
  healthInsurance: "Health Insurance",
  flexibleHours: "Flexible Hours",
  performanceBonus: "Performance Bonus",
  paidTimeOff: "Paid Time Off",
  learningAndDevelopment: "Learning & Development",
  workFromHome: "Work From Home",
  internetAllowance: "Internet Allowance",
  freeFood: "Free Food & Snacks",
  relocationAssistance: "Relocation Assistance",
  transportation: "Cab / Transportation",
  stockOptions: "Stock Options / ESOPs",
  teamOutings: "Team Outings",
};

const joinTextList = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean).join("\n");
  }
  return typeof value === "string" ? value.trim() : "";
};

const formatJobPerks = (employeeBenefits, additionalEmployeeBenefits) => {
  const benefitLabels = Array.isArray(employeeBenefits)
    ? employeeBenefits
        .map((key) => BENEFIT_LABELS[key] || String(key || "").trim())
        .filter(Boolean)
    : [];
  const parts = [];
  if (benefitLabels.length > 0) parts.push(benefitLabels.join(", "));
  const extra = typeof additionalEmployeeBenefits === "string" ? additionalEmployeeBenefits.trim() : "";
  if (extra) parts.push(extra);
  return parts.join("\n");
};

export const toBackendJobStatus = (uiStatus) =>
  lookup(UI_TO_BACKEND_STATUS, String(uiStatus || "").trim().toLowerCase());

export const toUiJobStatus = (backendStatus) =>
  lookup(BACKEND_TO_UI_STATUS, backendStatus);

/**
 * Convert one job document returned by GET /admin/jobs into the shape the
 * Posted Jobs table and modals already read.
 */
export const mapBackendJob = (job) => {
  const recruiter = job.recruiterId && typeof job.recruiterId === "object" ? job.recruiterId : {};
  const company = job.companyId && typeof job.companyId === "object" ? job.companyId : {};
  const recruiterName = [recruiter.firstName, recruiter.lastName].filter(Boolean).join(" ");
  const isManaged = Boolean(job.isManaged);
  const id = String(job._id || job.job_id);

  return {
    id,
    job_id: id,
    uniqueId: job.jobId || "",
    jobTitle: job.title || "",
    company: company.organizationName || company.name || job.company || "",
    mode: mapWorkModeValue(job.workMode, job.workModes),
    experience: job.experience || "",
    package: formatStipendOrSalary(job.package),
    postedDate: toDateOnly(job.createdAt),
    deadline: toDateOnly(job.applicationEndDate),
    rawApplicationEndDate: job.applicationEndDate || null,
    application: job.applicationCount ?? job.application ?? 0,
    views: Number(job.views ?? 0),
    ...(job.activity ? { activity: job.activity } : {}),
    status: toUiJobStatus(job.status),
    recheckReason: job.recheckReason || "",
    rejectionReason: job.rejectionReason || "",
    deletionReason: job.deletionReason || "",
    postType: job.isPaid || String(job.plan).toUpperCase() === "PREMIUM" ? "Paid" : "Free",
    isManaged,
    description: job.aboutTheRole || "",
    responsibilities: Array.isArray(job.roleResponsibilities) ? job.roleResponsibilities : [],
    whoCanApply: joinTextList(job.eligibility) || joinTextList(job.requirements),
    skillsRequired: Array.isArray(job.skills) ? job.skills : [],
    preferredQualifications:
      joinTextList(job.preferredQualifications) ||
      joinTextList(job.preferredQualification) ||
      joinTextList(job.preferred_qualifications) ||
      "",
    perks: formatJobPerks(job.employeeBenefits, job.additionalEmployeeBenefits),
    category: job.category || "",
    location: formatLocation(job.location),
    openings: job.numberOfOpenings ?? job.openings ?? null,
    additionalInfo:
      job.additionalInfo ||
      job.additionalInformation ||
      "",
    recruiterID: String(recruiter._id || job.recruiterId || ""),
    recruiterUniqueId: recruiter.recruiterUniqueId || "",
    managedHiringHrId: recruiter.managedHiringHrId || "",
    recruiter: {
      id: String(recruiter._id || ""),
      recruiterUniqueId: recruiter.recruiterUniqueId || "",
      managedHiringHrId: recruiter.managedHiringHrId || "",
      name: recruiterName || recruiter.companyName || "",
      role: recruiter.designation || "",
      email: resolveOpportunityRecruiterEmail(job, recruiter, company),
      phone: recruiter.contactNumber || "",
      isManaged,
    },
  };
};

/**
 * Map the GET /admin/jobs payload to UI jobs, dropping anything that is not
 * reviewable by an admin (drafts, jobs awaiting payment).
 */
export const mapBackendJobs = (jobs) =>
  (Array.isArray(jobs) ? jobs : [])
    .map(mapBackendJob)
    .filter((job) => job.status !== null);
