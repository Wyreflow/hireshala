/**
 * Normalizes raw application status to standard display status
 */
export const normalizeStatus = (rawStatus) => {
  if (!rawStatus) return "New";
  const key = String(rawStatus).toLowerCase().replace(/[\s-]+/g, "_");
  const map = {
    new: "New",
    applied: "Applied",
    shortlisted: "Shortlisted",
    not_shortlisted: "Not Shortlisted",
    interview_scheduled: "Interview Scheduled",
    interview: "Interview Scheduled",
    under_review: "Under Review",
    pending_interview: "Pending Interview",
    pending_internview: "Pending Interview",
    rejected: "Rejected",
    accepted: "Selected",
    selected: "Selected",
    joining_pending: "Joining Pending",
    offer_accepted: "Offer Accepted",
    joined: "Joined",
    not_joined: "Not Joined",
    offer_declined: "Offer Declined",
  };
  return map[key] || rawStatus;
};

/**
 * Maps a display/filter status (FE) to the backend status enum.
 * Unknown values are passed through uppercased with spaces normalized to underscores.
 */
export const toBackendStatus = (status) => {
  if (status == null) return "";
  const key = String(status).toLowerCase().trim().replace(/[\s-]+/g, "_");
  const map = {
    all: "",
    "": "",
    new: "APPLIED",
    applied: "APPLIED",
    under_review: "PENDING_INTERVIEW",
    pending: "PENDING_INTERVIEW",
    pending_interview: "PENDING_INTERVIEW",
    pending_internview: "PENDING_INTERVIEW",
    interview: "PENDING_INTERVIEW",
    interview_scheduled: "INTERVIEW_SCHEDULED",
    shortlisted: "SHORTLISTED",
    not_shortlisted: "NOT_SHORTLISTED",
    selected: "ACCEPTED",
    accepted: "ACCEPTED",
    joining_pending: "JOINING_PENDING",
    offer_accepted: "OFFER_ACCEPTED",
    joined: "JOINED",
    not_joined: "NOT_JOINED",
    offer_declined: "OFFER_DECLINED",
    rejected: "REJECTED",
  };
  if (Object.prototype.hasOwnProperty.call(map, key)) return map[key];
  return String(status).toUpperCase().trim().replace(/[\s-]+/g, "_");
};

/**
 * Formats date into readable string (e.g., 04 Oct 2026)
 */
export const formatDisplayDate = (dateVal) => {
  if (!dateVal) return "";
  try {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(dateVal);
  }
};

/**
 * Formats date to YYYY-MM-DD
 */
export const formatDateISO = (dateStr) => {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  } catch {
    return dateStr;
  }
};

const toFiniteNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const formatRupees = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;

/**
 * Formats compensation from the linked job (`package`) or internship (`stipend`, `internshipType`).
 */
export const formatOpportunityCompensation = (
  opportunity,
  isIntern,
  fallbackSalary = "",
) => {
  const opp = opportunity && typeof opportunity === "object" ? opportunity : {};

  if (isIntern) {
    if (String(opp.internshipType || "").trim().toLowerCase() === "unpaid") {
      return "Unpaid";
    }

    const stipend = opp.stipend;
    if (stipend !== undefined && stipend !== null && stipend !== "") {
      if (typeof stipend !== "object") {
        const str = String(stipend).trim();
        const num = toFiniteNumber(str);
        if (num !== null) return num === 0 ? "Unpaid" : `${formatRupees(num)}/month`;
        return str || fallbackSalary || "";
      }
      if (stipend.isNotDisclosed) return "Not Disclosed";

      const min = toFiniteNumber(stipend.min ?? stipend.minCTC);
      const max = toFiniteNumber(stipend.max ?? stipend.maxCTC);

      if (min === 0 && (max === 0 || max === null)) return "Unpaid";
      if (min !== null && max !== null && max > 0) {
        if (min === 0) return `${formatRupees(max)}/month`;
        if (min === max || max < min) return `${formatRupees(min)}/month`;
        return `${formatRupees(min)} - ${formatRupees(max)}/month`;
      }
      const single =
        min !== null && min > 0 ? min : max !== null && max > 0 ? max : null;
      if (single !== null) return `${formatRupees(single)}/month`;
      return "Not Disclosed";
    }

    return fallbackSalary || "";
  }

  const pkg = opp.package;
  if (pkg !== undefined && pkg !== null && pkg !== "") {
    if (typeof pkg !== "object") {
      const str = String(pkg).trim();
      if (!str || str.toLowerCase() === "not disclosed") return "Not Disclosed";
      if (str.includes("₹") || str.toLowerCase().includes("lpa")) return str;
      const num = toFiniteNumber(str);
      return num !== null && num > 0 ? formatRupees(num) : str;
    }
    if (pkg.isNotDisclosed) return "Not Disclosed";

    const min = toFiniteNumber(pkg.minCTC ?? pkg.min);
    const max = toFiniteNumber(pkg.maxCTC ?? pkg.max);

    if (min !== null && max !== null && max > 0) {
      if (min === 0) return formatRupees(max);
      if (min === max || max < min) return formatRupees(min);
      return `${formatRupees(min)} - ${formatRupees(max)}`;
    }
    const single =
      min !== null && min > 0 ? min : max !== null && max > 0 ? max : null;
    if (single !== null) return formatRupees(single);
    return "Not Disclosed";
  }

  return fallbackSalary || "";
};

const extractCandidatePhone = (candidateInfo = {}, item = {}) => {
  const personal = candidateInfo.personal || item.personal || {};
  return (
    candidateInfo.phone ||
    candidateInfo.mobile ||
    candidateInfo.contactNumber ||
    personal.contactNumber ||
    personal.whatsappNumber ||
    personal.phone ||
    personal.mobile ||
    item.phone ||
    item.mobile ||
    item.contactNumber ||
    ""
  );
};

const extractCandidateSkills = (candidateInfo = {}, item = {}) => {
  const rawSkills =
    (Array.isArray(candidateInfo.skills) && candidateInfo.skills.length > 0
      ? candidateInfo.skills
      : null) ||
    (Array.isArray(candidateInfo.preferences?.skills) &&
    candidateInfo.preferences.skills.length > 0
      ? candidateInfo.preferences.skills
      : null) ||
    (typeof candidateInfo.skills === "string" && candidateInfo.skills.trim()
      ? candidateInfo.skills
      : null) ||
    item.skills ||
    [];

  if (Array.isArray(rawSkills)) {
    return rawSkills
      .map((s) => (typeof s === "string" ? s : s?.name || s?.label || "").trim())
      .filter(Boolean)
      .join(", ");
  }
  return typeof rawSkills === "string" ? rawSkills.trim() : "";
};

/**
 * Maps raw backend application item into standard candidate UI object
 */
export const mapRecruiterApplication = (item, idx = 0, defaultStatus = "New") => {
  if (!item) return null;

  const candidateInfo =
    item.candidate || item.candidateId || item.applicant || item.user || {};

  const isIntern =
    item.applicationType === "INTERNSHIP" ||
    Boolean(item.internship) ||
    Boolean(item.internshipId) ||
    (item.type || "").toLowerCase() === "internship";

  const jobInfo = isIntern
    ? item.internship ||
      item.internshipId ||
      item.opportunity ||
      item.opportunityId ||
      item.job ||
      item.jobId ||
      {}
    : item.job ||
      item.jobId ||
      item.opportunity ||
      item.opportunityId ||
      item.internship ||
      item.internshipId ||
      {};

  const rawStatus = item.status || defaultStatus;
  const normalizedStatus = normalizeStatus(rawStatus);

  const candidateEmail =
    candidateInfo.email ||
    candidateInfo.userId?.email ||
    candidateInfo.personal?.email ||
    item.email ||
    item.candidateEmail ||
    "";

  const candidateName =
    candidateInfo.fullName ||
    candidateInfo.name ||
    (candidateInfo.firstName
      ? `${candidateInfo.firstName} ${candidateInfo.lastName || ""}`.trim()
      : "") ||
    candidateInfo.userId?.fullName ||
    candidateInfo.userId?.name ||
    item.candidateName ||
    item.applicantName ||
    item.name ||
    (candidateEmail ? candidateEmail.split("@")[0] : "") ||
    "Candidate";

  const roleName =
    jobInfo.title ||
    jobInfo.jobTitle ||
    jobInfo.name ||
    item.role ||
    "";

  const displaySalary = formatOpportunityCompensation(
    jobInfo,
    isIntern,
    item.salary || "",
  );
  const phoneVal = extractCandidatePhone(candidateInfo, item);
  const skillsVal = extractCandidateSkills(candidateInfo, item);

  return {
    id: item._id || item.id || `app-${idx}`,
    applicationId: item._id || item.id,
    candidateId: candidateInfo._id || candidateInfo.id || item.candidateId,
    name: candidateName,
    email: candidateEmail,
    phone: phoneVal,
    mobile: phoneVal,
    location: candidateInfo.location || item.location || "",
    role: roleName,
    department: jobInfo.department || item.department || "",
    type: isIntern ? "Internship" : "Full Time",
    experience: candidateInfo.experience || item.experience || "",
    skills: skillsVal,
    salary: displaySalary,
    salarySubtext: isIntern ? "Stipend / Month" : "Salary",
    status: normalizedStatus,
    action: normalizedStatus === "Shortlisted" ? "Schedule Interview" : "View Profile",
    resumeUrl: (() => {
      const raw =
        candidateInfo.resumeUrl ||
        item.resumeUrl ||
        (typeof candidateInfo.resume === "string" ? candidateInfo.resume : null) ||
        candidateInfo.resume?.url ||
        candidateInfo.resume?.secureUrl ||
        (typeof item.resume === "string" ? item.resume : null) ||
        item.resume?.url ||
        item.resume?.secureUrl ||
        (typeof item.resumeId === "string" ? item.resumeId : null) ||
        item.resumeId?.url ||
        item.resumeId?.secureUrl ||
        null;
      if (!raw || typeof raw !== "string" || !raw.trim()) return null;
      const trimmed = raw.trim();
      return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    })(),
    resume: (() => {
      const rawResume = candidateInfo.resume || item.resume || item.resumeId || null;
      const rawUrl =
        candidateInfo.resumeUrl ||
        item.resumeUrl ||
        (typeof candidateInfo.resume === "string" ? candidateInfo.resume : null) ||
        candidateInfo.resume?.url ||
        candidateInfo.resume?.secureUrl ||
        (typeof item.resume === "string" ? item.resume : null) ||
        item.resume?.url ||
        item.resume?.secureUrl ||
        (typeof item.resumeId === "string" ? item.resumeId : null) ||
        item.resumeId?.url ||
        item.resumeId?.secureUrl ||
        null;
      const formattedUrl = rawUrl && typeof rawUrl === "string" && rawUrl.trim()
        ? (/^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`)
        : "";

      return typeof rawResume === "object" && rawResume !== null
        ? {
            ...rawResume,
            url: formattedUrl || rawResume.url || rawResume.secureUrl || "",
            secureUrl: formattedUrl || rawResume.secureUrl || rawResume.url || "",
            email: candidateEmail || rawResume.email,
            phone: phoneVal || rawResume.phone,
            location: candidateInfo.location || item.location || rawResume.location,
          }
        : {
            url: formattedUrl,
            secureUrl: formattedUrl,
            email: candidateEmail,
            phone: phoneVal,
            location: candidateInfo.location || item.location,
          };
    })(),
    shortlistedOn: formatDisplayDate(item.updatedAt || item.createdAt),
    selectedOn: formatDisplayDate(item.updatedAt || item.createdAt),
    appliedDate: formatDateISO(item.createdAt || item.appliedDate),
    rawItem: item,
  };
};

export const matchesCandidateOpportunityId = (item, targetId) => {
  const normalizedTarget = String(targetId || "").trim();
  if (!normalizedTarget) return true;

  const raw = item?.rawItem || {};
  const candidateIds = [
    raw.jobId?._id,
    raw.jobId?.id,
    raw.jobId?.jobId,
    typeof raw.jobId === "string" ? raw.jobId : null,
    raw.internshipId?._id,
    raw.internshipId?.id,
    raw.internshipId?.internshipId,
    typeof raw.internshipId === "string" ? raw.internshipId : null,
    raw.opportunityId?._id,
    raw.opportunityId?.id,
    typeof raw.opportunityId === "string" ? raw.opportunityId : null,
    raw.job?._id,
    raw.internship?._id,
  ]
    .filter(Boolean)
    .map((v) => String(v));

  return candidateIds.includes(normalizedTarget);
};
