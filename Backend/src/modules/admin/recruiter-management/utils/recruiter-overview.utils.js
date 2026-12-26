import { Status } from "../../../application/models/application.model.js";
import { buildPrefixedId } from "../../../auth/utils/student-id.util.js";
import { toUniqueId } from "../../job-management/utils/job-applicants.utils.js";
import { sanitizeIdNumberForDisplay } from "../../../recruiter/helper/governmentId.helper.js";

/** Applications that count as a hire for the admin recruiter page. */
export const HIRED_STATUSES = [
  Status.SELECTED,
  Status.ACCEPTED,
  Status.OFFER_ACCEPTED,
  Status.JOINING_PENDING,
  Status.JOINED,
];

const JOINING_PENDING_STATUSES = new Set([Status.OFFER_ACCEPTED, Status.JOINING_PENDING]);

const EMPLOYMENT_LABELS = {
  FULL_TIME: "Full-Time",
  CONTRACT: "Contract",
};

const text = (value) => (value === undefined || value === null ? "" : String(value).trim());

export const isPaidPost = (post) =>
  post.isPaid === true ||
  text(post.plan).toUpperCase() === "PREMIUM" ||
  text(post.postingPlan).toUpperCase() === "PREMIUM";

/** Counts for the five cards at the top of the recruiter page. Drafts are not posts yet. */
export const buildRecruiterStats = ({ jobs, internships, totalApplications, totalHired }) => {
  const posts = [...jobs, ...internships].filter((post) => post.status !== "DRAFT");
  const paidPosts = posts.filter(isPaidPost).length;

  return {
    totalApplications,
    totalHired,
    totalPosts: posts.length,
    freePosts: posts.length - paidPosts,
    paidPosts,
  };
};

export const toHiredStatus = (status) => {
  if (status === Status.JOINED) return "Joined";
  if (JOINING_PENDING_STATUSES.has(status)) return "Joining Pending";
  return "Selected";
};

export const toOpportunityType = (post, isInternship) => {
  if (isInternship) return "Internship";
  return EMPLOYMENT_LABELS[post?.employmentType] || "Full-Time";
};

/** The day the application first reached a hired status, or the last change as a fallback. */
export const getSelectedAt = (application) => {
  const entry = (application.statusHistory || []).find((item) =>
    HIRED_STATUSES.includes(item.status)
  );

  return entry?.changedAt || application.updatedAt || application.createdAt || null;
};

export const mapHiredCandidate = (application, candidate, post, isInternship) => {
  const user = application.candidateId || {};
  const profile = candidate || {};
  const name =
    `${profile.firstName || user.firstName || ""} ${profile.lastName || user.lastName || ""}`.trim() ||
    "Candidate";

  return {
    id: String(application._id),
    name,
    email: text(user.email),
    candidateId: user.studentId || toUniqueId(user._id || application.candidateId),
    role: text(post?.title) || "Opportunity",
    type: toOpportunityType(post, isInternship),
    selectedDate: getSelectedAt(application),
    joiningDate: application.joiningDate || null,
    status: toHiredStatus(application.status),
  };
};

export const mapRecruiterProfile = (recruiter) => {
  const idProofType = text(recruiter.idProofType || recruiter.governmentIdType);

  return {
    uniqueId:
      text(recruiter.recruiterUniqueId) ||
      (recruiter._id ? buildPrefixedId(recruiter._id, "HSR") : ""),
    firstName: text(recruiter.firstName),
    lastName: text(recruiter.lastName),
    designation: text(recruiter.designation),
    employeeId: text(recruiter.employeeId),
    personalEmail: text(recruiter.personalEmail),
    loginEmail: text(recruiter.userId?.email),
    contactNumber: text(recruiter.contactNumber || recruiter.contactNo),
    whatsappNumber: text(recruiter.whatsappNumber || recruiter.whatsappNo),
    linkedinUrl: text(recruiter.linkedinUrl),
    workLocation: text(recruiter.workLocation || recruiter.location),
    idProofType,
    idNumber: sanitizeIdNumberForDisplay(idProofType, text(recruiter.idNumber)),
    accountType: text(recruiter.accountType),
    accountStatus: text(recruiter.accountStatus) || "under_review",
    rejectionReason: text(recruiter.rejectionReason),
    joinedAt: recruiter.joiningDate || recruiter.createdAt || null,
  };
};

/** Whether a Company document is listed in the Partner Companies directory. */
export const isCompanyListedInPartnerDirectory = (company) =>
  Boolean(
    company &&
      String(company.verificationStatus || "").toUpperCase() === "VERIFIED" &&
      company.showInDirectory !== false
  );

/** Company details from the company record, falling back to what the recruiter entered. */
export const mapRecruiterCompany = (company, recruiter, { isListed = null } = {}) => {
  const isOwnedByAnotherRecruiter = Boolean(
    company &&
      company.createdByModel === "Recruiter" &&
      company.createdBy &&
      recruiter?._id &&
      String(company.createdBy) !== String(recruiter._id)
  );
  const record = isOwnedByAnotherRecruiter ? {} : (company || {});
  const resolvedListed =
    typeof isListed === "boolean"
      ? isListed
      : isCompanyListedInPartnerDirectory(isOwnedByAnotherRecruiter ? null : company);
  const loginEmail = text(recruiter?.userId?.email).toLowerCase();
  const personalEmail = text(recruiter?.personalEmail).toLowerCase();
  const cleanRecruiterCompanyEmail =
    recruiter?.companyEmail && text(recruiter.companyEmail).toLowerCase() !== personalEmail
      ? text(recruiter.companyEmail).toLowerCase()
      : "";

  return {
    name: text(record.organizationName || recruiter.companyName),
    isListed: resolvedListed,
    logo: text(record.logo),
    officialEmail: text(
      loginEmail || record.officialEmail || cleanRecruiterCompanyEmail
    ),
    contactNumber: text(record.contactNumber || (isOwnedByAnotherRecruiter ? recruiter.contactNumber : "")),
    whatsappNumber: text(record.whatsappNumber || (isOwnedByAnotherRecruiter ? recruiter.whatsappNumber : "")),
    website: text(record.website || recruiter.website),
    linkedin: text(record.linkedin),
    instagram: text(record.instagram),
    registrationNumber: text(record.registrationNumber),
    cinNumber: text(record.cinNumber),
    yearFounded: text(record.yearFounded),
    companySize: text(record.companySize || recruiter.companySize),
    industry: text(record.industry || recruiter.industry),
    headquarters: text(record.headquartersLocation || record.location || recruiter.location),
    fullAddress: text(record.fullAddress),
  };
};
