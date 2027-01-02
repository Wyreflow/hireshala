import { Status } from "../../../application/models/application.model.js";

const NOT_PROVIDED = "Not provided";

const SELECTED_STATUSES = new Set([
  Status.SELECTED,
  Status.ACCEPTED,
  Status.OFFER_ACCEPTED,
  Status.JOINING_PENDING,
  Status.JOINED,
]);

const REJECTED_STATUSES = new Set([
  Status.REJECTED,
  Status.WITHDRAWN,
  Status.OFFER_DECLINED,
  Status.NOT_JOINED,
]);

const text = (value) => {
  if (value === undefined || value === null) return NOT_PROVIDED;
  const trimmed = String(value).trim();
  return trimmed || NOT_PROVIDED;
};

const formatDate = (value) => {
  if (!value) return NOT_PROVIDED;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return NOT_PROVIDED;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const yesNo = (value) => (value ? "Yes" : "No");

/** Collapses the many application statuses into the display statuses the admin screen shows. */
export const toApplicationStatus = (status) => {
  if (status === Status.NOT_SHORTLISTED) return "Not Shortlisted";
  if (SELECTED_STATUSES.has(status)) return "Selected";
  if (REJECTED_STATUSES.has(status)) return "Rejected";
  return "Pending";
};

/** An interview counts as completed once it was scheduled and the application moved past it. */
export const toInterviewStatus = (application) => {
  const wasScheduled = (application.statusHistory || []).some(
    (entry) => entry.status === Status.INTERVIEW_SCHEDULED
  );
  const stillScheduled = application.status === Status.INTERVIEW_SCHEDULED;
  return wasScheduled && !stillScheduled && application.status !== Status.WITHDRAWN
    ? "Completed"
    : "Pending";
};

const toTotalExperience = (experience = {}) => {
  const fullTime = experience.fullTimeExperiences?.length || 0;
  const internships = experience.internshipExperiences?.length || 0;
  if (fullTime) return `${fullTime} full-time role${fullTime > 1 ? "s" : ""}`;
  if (internships) return `${internships} internship${internships > 1 ? "s" : ""}`;
  return "Fresher";
};

export const toUniqueId = (userId) => `HS${String(userId || "").slice(-6).toUpperCase()}`;

export const mapJobApplicant = (application, candidate, jobTitle) => {
  const rawCandidateRef = application.candidateId;
  const user =
    rawCandidateRef &&
    typeof rawCandidateRef === "object" &&
    !rawCandidateRef._bsontype
      ? rawCandidateRef
      : {};
  const profile = candidate || {};
  const resolvedCandidateId = profile._id ? String(profile._id) : null;
  const resolvedUserId =
    profile.userId ||
    user._id ||
    (rawCandidateRef &&
    (typeof rawCandidateRef === "string" || rawCandidateRef._bsontype)
      ? rawCandidateRef
      : null);
  const personal = profile.personal || {};
  const higher = profile.academics?.higherEducation || {};
  const school = profile.academics?.schoolEducation || {};
  const preferences = profile.preferences || {};
  const experience = profile.experience || {};
  const currentAddress = personal.currentAddress || {};
  const permanentAddress = personal.permanentAddress?.address || {};

  const name =
    `${profile.firstName || user.firstName || ""} ${profile.lastName || user.lastName || ""}`.trim() ||
    "Candidate";
  const degree = [higher.degree, higher.branch].filter(Boolean).join(" - ");
  const phone = personal.contactNumber || NOT_PROVIDED;
  const role = preferences.preferredRoles?.[0] || jobTitle;

  return {
    id: String(application._id),
    candidateId: resolvedCandidateId,
    userId: resolvedUserId ? String(resolvedUserId) : null,
    uniqueId:
      user.studentId || profile.uniqueId || toUniqueId(resolvedUserId || ""),
    name,
    email: text(user.email),
    education: degree || NOT_PROVIDED,
    appStatus: toApplicationStatus(application.status),
    interviewStatus: toInterviewStatus(application),
    phone,
    mobileNo: phone,
    appliedDate: formatDate(application.appliedAt || application.createdAt),
    gender: text(personal.gender),
    dob: formatDate(personal.dateOfBirth),
    currentCity: text(currentAddress.city),
    currentState: text(currentAddress.state),
    birthplaceState: text(permanentAddress.state),
    collegeName: text(higher.collegeName),
    collegeState: text(higher.collegeState),
    degree: degree || NOT_PROVIDED,
    passingYear: text(higher.passingYear),
    tenthPercentage: text(school.tenth?.percentageRange),
    twelfthPercentage: text(school.twelfthOrDiploma?.percentageRange),
    whichRoleLookingFor: text(role),
    internshipExp: yesNo(experience.hasInternshipExperience),
    fullTimeExp: yesNo(experience.hasFullTimeExperience),
    totalExp: toTotalExperience(experience),
    openToWork: yesNo(preferences.openToWork !== false),
    skills: (preferences.skills || []).join(", ") || NOT_PROVIDED,
    status: profile.profileCompleted ? "Complete Profile" : "Incomplete Profile",
    profilePercentage: profile.profileCompletionPercentage || 0,
    profileCompletionPercentage: profile.profileCompletionPercentage || 0,
    createdAt: profile.createdAt || user.createdAt || application.createdAt || null,
    lastLogin: user.lastLogin ?? profile.lastLogin ?? null,
  };
};

export const summariseApplicants = (applicants) => ({
  total: applicants.length,
  selected: applicants.filter((a) => a.appStatus === "Selected").length,
  rejected: applicants.filter((a) => a.appStatus === "Rejected").length,
  pending: applicants.filter((a) => a.appStatus === "Pending").length,
});
