import { memo, useState, useEffect } from "react";
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import { X, ExternalLink, Pencil, Link2, Check } from "lucide-react";
import toast from "react-hot-toast";
import {
  getStudentById,
  updateStudentProfile,
  fetchStudentResumeBlob,
  getStudentPaymentHistory,
} from "../../../services/admin/candidate-management";
import { sanitizeAndValidateUrl } from "../../../utils/helper/resumeUrlValidator";
import { canCurrentUserEditModule } from "../../../utils/helper/subAdminAccess";
import {
  formatLastLogin,
  normalizePercentage,
  resolveProfilePercentage,
} from "../../../pages/admin/StudentAccounts/utils/studentAccountUtils";
import { safeExternalUrl, openSafeExternalUrl } from "../../../utils/security/safeExternalUrl";
import { isIpOrLocalhost } from "../../../utils/helper/resumeUrlValidator";
import CandidateFeedbackSection from "./CandidateFeedbackSection";

const formatInrAmount = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

const formatYesNoFlag = (flag, fallback) => {
  if (flag === undefined) return fallback;
  return flag ? "Yes" : "No";
};

const joinArrayField = (value, fallback) => {
  if (Array.isArray(value) && value.length > 0) {
    return value.join(", ");
  }
  return fallback;
};

const resolveResumeName = (nextUrl, prevUrl, fallbackName) => {
  if (nextUrl && nextUrl !== prevUrl) {
    try {
      const parsed = new URL(nextUrl);
      if (parsed.hostname === "drive.google.com") return "Google Drive Resume";
      if (parsed.hostname === "docs.google.com") return "Google Docs Resume";
    } catch {
      // Fall through to path segment extraction
    }
    const rawSegment = nextUrl.split("/").pop()?.split("?")[0] || "";
    return decodeURIComponent(rawSegment) || fallbackName;
  }
  return fallbackName;
};

const isDocumentOrDriveResumeUrl = (urlStr) => {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "drive.google.com" ||
      host === "docs.google.com" ||
      host.endsWith(".cloudinary.com")
    ) {
      return true;
    }
    return /\.(pdf|doc|docx)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
};

const shouldOpenWebpageFallback = (res, safeUrl) => {
  if (!safeUrl || isDocumentOrDriveResumeUrl(safeUrl)) {
    return false;
  }
  return (
    res?.error?.code === "EXTERNAL_WEB_PAGE" ||
    res?.error?.status === 422
  );
};

const formatDob = (dateOfBirth, fallbackDob) => {
  if (!dateOfBirth) return fallbackDob;
  const date = new Date(dateOfBirth);
  if (Number.isNaN(date.getTime())) return fallbackDob;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const extractRecordId = (val) =>
  val && typeof val === "object" ? val._id || val.id || "" : val || "";

const getCandidateIdentity = (record) =>
  String(
    extractRecordId(record?.candidateId) ||
      extractRecordId(record?.studentId) ||
      extractRecordId(record?.candidate) ||
      extractRecordId(record?.student) ||
      record?._id ||
      record?.id ||
      extractRecordId(record?.userId) ||
      (record?.uniqueId && record.uniqueId !== "N/A" ? record.uniqueId : "") ||
      ""
  );

const shouldDeferToProfileFetch = (record, requireFullProfile) =>
  Boolean(getCandidateIdentity(record)) &&
  (Boolean(requireFullProfile) ||
    (!record?.createdAt && !record?.collegeName && !record?.currentCity));

const resolveNormalizedPercentage = (value, fallback) => {
  const normalized = normalizePercentage(value);
  return normalized === "N/A" ? fallback : normalized;
};

const pickSectionField = (sectionObj, key, fallbackValue, emptyValue = "N/A") => {
  if (!sectionObj || typeof sectionObj !== "object" || !(key in sectionObj)) {
    return fallbackValue;
  }
  const val = sectionObj[key];
  return val !== undefined && val !== null && val !== "" ? val : emptyValue;
};

const pickArrayField = (hasSection, arr, fallbackValue) => {
  if (hasSection && Array.isArray(arr)) {
    return arr.join(", ") || "N/A";
  }
  return joinArrayField(arr, fallbackValue);
};

const pickDobField = (personal, fallbackDob) => {
  if (personal && typeof personal === "object" && personal.dateOfBirth === undefined) {
    return fallbackDob;
  }
  return formatDob(personal?.dateOfBirth, fallbackDob);
};

const pickBirthplaceState = (permanentState, currentState, profileBirthplace, fallback) => {
  if (permanentState !== undefined) {
    return permanentState || currentState || "N/A";
  }
  return profileBirthplace ?? fallback;
};

const resolveSelectInitialValue = (rawValue, options = [], defaultValue = "") => {
  const cleaned = cleanDisplayValue(rawValue);
  if (!cleaned) return defaultValue;
  const matched = options.find(
    (opt) => opt.toLowerCase() === String(cleaned).trim().toLowerCase()
  );
  return matched || defaultValue;
};

const formatRecordDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getProgramCardTone = (type) => {
  if (type === "INTERNSHIP_PROGRAM") return "border-purple-200 bg-purple-50/30";
  if (type === "CORPORATE_LAUNCHPAD") return "border-amber-200 bg-amber-50/30";
  return "border-blue-200 bg-blue-50/30";
};

const getProgramStatusTone = (rawStatus) => {
  const status = String(rawStatus || "").toUpperCase();
  if (["ACTIVE", "COMPLETED", "SELECTED", "RUNNING", "ONBOARDED"].includes(status)) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (["PENDING", "ONGOING", "IN_PROGRESS"].includes(status)) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (["EXPIRED", "REFUND", "REFUNDED", "REJECTED"].includes(status)) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-50 text-slate-700 border-slate-200";
};

// Normalize a full backend Candidate document into flat view-modal fields
function normalizeProfileResponse(profile, fallback = {}) {
  if (!profile || typeof profile !== "object") return fallback;

  const userObj =
    profile.userId && typeof profile.userId === "object" ? profile.userId : null;
  const fullName = [profile.firstName, profile.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const nestedProfiles = [
    profile,
    profile.candidate,
    profile.profile,
    profile.profileData,
    profile.candidateProfile,
    profile.studentProfile,
  ].filter(Boolean);

  const findNestedObject = (objects, keys) => {
    for (const object of objects) {
      if (!object || typeof object !== "object") continue;
      for (const key of keys) {
        if (object[key] && typeof object[key] === "object") return object[key];
      }
    }
    return {};
  };

  const academics = findNestedObject(nestedProfiles, [
    "academics",
  ]);
  const nestedAcademics =
    academics.academics ||
    findNestedObject(nestedProfiles, ["academicDetails"]);
  const higherEd =
    academics.higherEducation ||
    academics.graduation ||
    nestedAcademics.higherEducation ||
    nestedAcademics.graduation ||
    findNestedObject(nestedProfiles, ["higherEducation"]) ||
    {};
  const schoolEd =
    academics.schoolEducation ||
    academics.school ||
    {};
  const currentAddr = profile.personal?.currentAddress;
  const permanentState = profile.personal?.permanentAddress?.address?.state;
  const hasPrefs = Boolean(profile.preferences && typeof profile.preferences === "object");
  const rawCreatedAt = profile.createdAt || userObj?.createdAt;
  const rawLastLogin =
    profile.lastLogin ||
    profile.lastActivityAt ||
    profile.lastActive ||
    userObj?.lastLogin ||
    userObj?.lastActivityAt ||
    userObj?.lastActive;
  const resolvedBlocked =
    profile.isBlocked ?? userObj?.isBlocked ?? fallback.isBlocked;

  return {
    ...fallback,
    _id: profile._id || fallback._id,
    candidateId: profile._id || fallback.candidateId,
    userId: userObj?._id || profile.userId || fallback.userId,
    uniqueId: profile.uniqueId || fallback.uniqueId,
    firstName: profile.firstName ?? fallback.firstName,
    lastName: profile.lastName ?? fallback.lastName,
    name: fullName || fallback.name || fallback.fullName,
    fullName: fullName || fallback.fullName || fallback.name,
    email: userObj?.email || profile.email || fallback.email,
    mobileNo: pickSectionField(profile.personal, "contactNumber", fallback.mobileNo || fallback.phone),
    gender: pickSectionField(profile.personal, "gender", fallback.gender),
    dob: pickDobField(profile.personal, fallback.dob || fallback.dateOfBirth),
    currentCity: pickSectionField(currentAddr, "city", fallback.currentCity),
    currentState: pickSectionField(currentAddr, "state", fallback.currentState),
    birthplaceState: pickBirthplaceState(
      permanentState,
      currentAddr?.state,
      profile.birthplaceState,
      fallback.birthplaceState
    ),
    address: pickSectionField(currentAddr, "addressLine1", fallback.address, ""),
    collegeName: pickSectionField(higherEd, "collegeName", fallback.collegeName),
    collegeState: pickSectionField(higherEd, "collegeState", fallback.collegeState),
    degree: pickSectionField(higherEd, "degree", fallback.degree),
    currentAcademicYear:
      higherEd.currentAcademicYear ??
      higherEd.academicYear ??
      academics.currentAcademicYear ??
      academics.academicYear ??
      nestedAcademics.currentAcademicYear ??
      profile.currentAcademicYear ??
      profile.academicYear ??
      fallback.currentAcademicYear ??
      "N/A",
    passingYear: pickSectionField(higherEd, "passingYear", fallback.passingYear),
    tenthPercentage: resolveNormalizedPercentage(
      schoolEd?.tenth?.percentageRange,
      fallback.tenthPercentage
    ),
    twelfthPercentage: resolveNormalizedPercentage(
      schoolEd?.twelfthOrDiploma?.percentageRange,
      fallback.twelfthPercentagea
    ),
    internshipExp: formatYesNoFlag(
      profile.experience?.hasInternshipExperience,
      fallback.internshipExp
    ),
    fullTimeExp: formatYesNoFlag(
      profile.experience?.hasFullTimeExperience,
      fallback.fullTimeExp
    ),
    totalExp:
      profile.experience?.workingExperience ||
      profile.experience?.totalExperience ||
      profile.experience?.experienceLevel ||
      profile.totalExp ||
      profile.workingExperience ||
      profile.totalExperience ||
      fallback.totalExp,
    whichRoleLookingFor: pickArrayField(
      hasPrefs,
      profile.preferences?.preferredRoles,
      fallback.whichRoleLookingFor
    ),
    opportunities: pickArrayField(
      hasPrefs,
      profile.preferences?.preferredJobTypes,
      fallback.opportunities
    ),
    workMode: pickSectionField(profile.preferences, "workMode", fallback.workMode),
    availability: pickSectionField(profile.preferences, "availabilityToJoin", fallback.availability),
    openToWork: formatYesNoFlag(
      profile.preferences?.openToWork,
      fallback.openToWork
    ),
    resumeUrl: profile.resume?.url || fallback.resumeUrl,
    resumeName: resolveResumeName(
      profile.resume?.url,
      fallback.resumeUrl,
      fallback.resumeName
    ),
    profileCompletionPercentage:
      profile.profileCompletionPercentage ??
      fallback.profileCompletionPercentage,
    profileCompleted:
      profile.profileCompleted ?? fallback.profileCompleted,
    createdAt: rawCreatedAt
      ? String(rawCreatedAt).slice(0, 10)
      : fallback.createdAt,
    lastLogin: rawLastLogin
      ? formatLastLogin(rawLastLogin)
      : fallback.lastLogin,
    isBlocked:
      resolvedBlocked !== undefined
        ? Boolean(resolvedBlocked)
        : fallback.isBlocked,
    programEnrollments: Array.isArray(profile.programEnrollments)
      ? profile.programEnrollments
      : fallback.programEnrollments || [],
    paidServices: Array.isArray(profile.paidServices)
      ? profile.paidServices
      : fallback.paidServices || [],
    applications: Array.isArray(profile.applications)
      ? profile.applications
      : fallback.applications || [],
  };
}

// Helper to generate initials from full name
function getInitials(name) {
  if (!name) return "AS";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Clean Single Info Tile
 */
function InfoTile({ label, value, subtext = null, isLink = false, linkHref = "#" }) {
  const isAccountStatus = label === "Account Status";
  const isBlockedStatus = isAccountStatus && String(value || "").toLowerCase().includes("block");
  const safeLinkHref = isLink ? safeExternalUrl(linkHref) : null;

  return (
    <div className="p-3.5 bg-white rounded-xl border border-slate-200/80 shadow-2xs flex flex-col justify-center">
      <span className="text-[11px] font-medium text-slate-400 block mb-1">
        {label}
      </span>
      {isLink && safeLinkHref ? (
        <a
          href={safeLinkHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-[#0A58D0] hover:underline truncate block"
        >
          {value || "N/A"}
        </a>
      ) : isLink ? (
        <span className="text-xs font-semibold text-slate-800 truncate block">
          {value || "N/A"}
        </span>
      ) : isAccountStatus ? (
        <div className="inline-flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${isBlockedStatus ? "bg-rose-500" : "bg-emerald-500"
              }`}
          />
          <span
            className={`text-xs font-semibold ${isBlockedStatus ? "text-rose-600" : "text-emerald-700"
              }`}
          >
            {value || "N/A"}
          </span>
        </div>
      ) : (
        <span className="text-xs font-semibold text-slate-800 truncate block">
          {value || "N/A"}
        </span>
      )}
      {subtext && (
        <span className="text-[10px] text-slate-400 mt-0.5 block">{subtext}</span>
      )}
    </div>
  );
}

const TABS = [
  "Overview",
  "Personal Details",
  "Education Details",
  "Work Experience & Resume",
  "Career Preferences",
  "Applications",
  "Payment History",
  "Program Enrollments",
  "Paid Services & Activities",
];

const EDITABLE_TABS = new Set([
  "Overview",
  "Personal Details",
  "Education Details",
  "Work Experience & Resume",
  "Career Preferences",
]);

const SECTION_TAB_KEY_MAP = {
  Overview: "overview",
  "Personal Details": "personal",
  "Education Details": "education",
  "Work Experience & Resume": "experience",
  "Career Preferences": "preferences",
};

const CURRENT_ACADEMIC_YEAR_OPTIONS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Final Year",
  "Graduate",
  "Postgraduate",
  "Other",
];

const SECTION_FIELD_CONFIGS = {
  personal: [
    { key: "name", label: "Full Name", type: "text" },
    { key: "dob", label: "Date of Birth", type: "text", placeholder: "YYYY-MM-DD or 12 May 2002" },
    { key: "gender", label: "Gender", type: "select", defaultValue: "Female", options: ["Female", "Male", "Other"] },
    { key: "email", label: "Email ID", type: "email" },
    { key: "mobileNo", label: "Mobile Number", type: "tel" },
    { key: "currentCity", label: "Current City", type: "text" },
    { key: "currentState", label: "Current State", type: "text" },
    { key: "birthplaceState", label: "Birthplace State", type: "text" },
    { key: "address", label: "Full Address", type: "text" },
  ],
  education: [
    { key: "collegeName", label: "College / Institute", type: "text" },
    { key: "degree", label: "Degree & Branch", type: "text" },
    {
      key: "currentAcademicYear",
      label: "Current Academic Year",
      type: "select",
      defaultValue: "",
      options: ["", ...CURRENT_ACADEMIC_YEAR_OPTIONS],
    },
    { key: "passingYear", label: "Passing Year", type: "number" },
    { key: "tenthPercentage", label: "10th Percentage", type: "select", defaultValue: "Above 60%", options: ["Above 60%", "Below 60%"] },
    { key: "twelfthPercentage", label: "12th Percentage", type: "select", defaultValue: "Above 60%", options: ["Above 60%", "Below 60%"] },
    { key: "collegeState", label: "College State", type: "text" },
  ],
  experience: [
    { key: "internshipExp", label: "Internship Experience", type: "select", defaultValue: "Yes", options: ["Yes", "No"] },
    { key: "fullTimeExp", label: "Full-Time Experience", type: "select", defaultValue: "No", options: ["Yes", "No"] },
    { key: "totalExp", label: "Total Experience", type: "text" },
  ],
  preferences: [
    { key: "opportunities", label: "Looking For", type: "text", placeholder: "Job, Internship" },
    { key: "whichRoleLookingFor", label: "Preferred Role", type: "text" },
    { key: "workMode", label: "Preferred Work Mode", type: "text", placeholder: "Remote, Hybrid, On-site" },
    { key: "currentCity", label: "Current City", type: "text" },
    { key: "openToWork", label: "Open to Work", type: "select", defaultValue: "Yes", options: ["Yes", "No"] },
    { key: "availability", label: "Availability", type: "text" },
  ],
};

const cleanDisplayValue = (value) => (value === "N/A" || value === undefined || value === null ? "" : value);

const DOB_MONTH_MAP = new Map([
  ["jan", 1], ["january", 1],
  ["feb", 2], ["february", 2],
  ["mar", 3], ["march", 3],
  ["apr", 4], ["april", 4],
  ["may", 5],
  ["jun", 6], ["june", 6],
  ["jul", 7], ["july", 7],
  ["aug", 8], ["august", 8],
  ["sep", 9], ["sept", 9], ["september", 9],
  ["oct", 10], ["october", 10],
  ["nov", 11], ["november", 11],
  ["dec", 12], ["december", 12],
]);

const isValidCalendarYmd = (year, month, day) => {
  const currentYear = new Date().getUTCFullYear();
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > currentYear || month < 1 || month > 12 || day < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getTime() <= Date.now()
  );
};

const isValidDobInput = (rawDob) => {
  const trimmed = String(rawDob || "").trim();
  if (!trimmed) return true;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(trimmed);
  if (isoMatch) {
    return isValidCalendarYmd(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    return isValidCalendarYmd(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  const namedMatch = /^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/.exec(trimmed);
  if (!namedMatch) return false;
  const month = DOB_MONTH_MAP.get(namedMatch[2].toLowerCase());
  return Boolean(month) && isValidCalendarYmd(Number(namedMatch[3]), month, Number(namedMatch[1]));
};

const getEditButtonTitle = (canEdit, isEditableTab, tabName) => {
  if (!canEdit) return "Edit permission is required to modify student details";
  if (isEditableTab) return `Edit ${tabName}`;
  return "Select a profile section to edit";
};

const getDirtySectionPayload = (sectionForm, sectionBaseline) =>
  Object.entries(sectionForm).reduce((acc, [key, value]) => {
    if (String(value ?? "") !== String(sectionBaseline[key] ?? "")) {
      acc[key] = value;
    }
    return acc;
  }, {});

const resolveApiErrorMessage = (res, fallback) => {
  const errMsg = res?.error?.message;
  if (errMsg && errMsg !== "No response message") return errMsg;
  return res?.message || fallback;
};

function validateSectionForm(sectionForm) {
  if (sectionForm.name !== undefined) {
    const parts = String(sectionForm.name).trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2 || parts[0].length < 2 || parts.slice(1).join(" ").length < 2) {
      return "Full name must include first and last name (at least 2 characters each)";
    }
  }
  if (sectionForm.email !== undefined) {
    const trimmedEmail = String(sectionForm.email).trim();
    if (!trimmedEmail || !/^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+(?:\.[^\s@.]+)+$/.test(trimmedEmail)) {
      return "Please enter a valid email address";
    }
  }
  if (sectionForm.dob !== undefined && !isValidDobInput(sectionForm.dob)) {
    return "Please enter a valid Date of Birth (e.g. YYYY-MM-DD or DD/MM/YYYY)";
  }
  if (sectionForm.mobileNo !== undefined && String(sectionForm.mobileNo).trim() !== "") {
    if (!/^\d{10}$/.test(String(sectionForm.mobileNo).trim())) {
      return "Mobile number must be exactly 10 digits.";
    }
  }
  if (sectionForm.passingYear !== undefined && String(sectionForm.passingYear).trim() !== "") {
    const year = Number(sectionForm.passingYear);
    if (!Number.isInteger(year) || year < 1950 || year > 2100) {
      return "Please enter a valid passing year (1950-2100)";
    }
  }
  return null;
}

function buildSectionInitialValues(activeTab, ctx) {
  const {
    candidateName,
    candidateData,
    email,
    mobile,
    city,
    state,
    college,
    education,
    passingYear,
    lookingFor,
    preferredRole,
    workMode,
    isOpenToWork,
  } = ctx;

  const builders = {
    Overview: () => ({
      name: candidateName,
      opportunities: cleanDisplayValue(lookingFor),
      whichRoleLookingFor: cleanDisplayValue(preferredRole),
      workMode: cleanDisplayValue(workMode),
      openToWork: isOpenToWork ? "Yes" : "No",
      collegeName: cleanDisplayValue(college),
      passingYear: cleanDisplayValue(passingYear),
    }),
    "Personal Details": () => ({
      name: candidateName,
      dob: cleanDisplayValue(candidateData.dob),
      gender: resolveSelectInitialValue(candidateData.gender, ["Female", "Male", "Other"], "Female"),
      email: cleanDisplayValue(email),
      mobileNo: cleanDisplayValue(mobile),
      currentCity: cleanDisplayValue(city),
      currentState: cleanDisplayValue(state),
      birthplaceState: cleanDisplayValue(candidateData.birthplaceState) || cleanDisplayValue(state),
      address: cleanDisplayValue(candidateData.address),
    }),
    "Education Details": () => ({
      collegeName: cleanDisplayValue(college),
      degree: cleanDisplayValue(education),
      currentAcademicYear: cleanDisplayValue(candidateData.currentAcademicYear),
      passingYear: cleanDisplayValue(passingYear),
      tenthPercentage: resolveSelectInitialValue(
        resolveNormalizedPercentage(candidateData.tenthPercentage, ""),
        ["Above 60%", "Below 60%"],
        "Above 60%"
      ),
      twelfthPercentage: resolveSelectInitialValue(
        resolveNormalizedPercentage(candidateData.twelfthPercentage, ""),
        ["Above 60%", "Below 60%"],
        "Above 60%"
      ),
      collegeState: cleanDisplayValue(candidateData.collegeState) || cleanDisplayValue(state),
    }),
    "Work Experience & Resume": () => ({
      internshipExp: resolveSelectInitialValue(candidateData.internshipExp, ["Yes", "No"], "Yes"),
      fullTimeExp: resolveSelectInitialValue(candidateData.fullTimeExp, ["Yes", "No"], "No"),
      totalExp: cleanDisplayValue(candidateData.totalExp) || "Fresher",
    }),
    "Career Preferences": () => ({
      opportunities: cleanDisplayValue(lookingFor),
      whichRoleLookingFor: cleanDisplayValue(preferredRole),
      workMode: cleanDisplayValue(workMode),
      currentCity: cleanDisplayValue(city),
      openToWork: isOpenToWork ? "Yes" : "No",
      availability: cleanDisplayValue(candidateData.availability) || "Immediate",
    }),
  };

  return builders[activeTab]?.() || null;
}

function SectionEditActions({ onCancel, onSave, saving }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={() => { void onSave(); }}
        disabled={saving}
        className="px-3.5 py-1.5 bg-[#0A58D0] hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all inline-flex items-center gap-1.5 disabled:opacity-60"
      >
        <Check size={13} />
        <span>{saving ? "Saving..." : "Save"}</span>
      </button>
    </div>
  );
}

function EditableField({ id, label, type = "text", value, onChange, placeholder, options, maxLength, inputMode }) {
  const inputClasses =
    "w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500";

  return (
    <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80">
      <label htmlFor={id} className="text-[11px] font-medium text-slate-500 block mb-1">
        {label}
      </label>
      {type === "select" ? (
        <select id={id} value={value} onChange={onChange} className={inputClasses}>
          {(options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          maxLength={maxLength}
          inputMode={inputMode}
          className={inputClasses}
        />
      )}
    </div>
  );
}

function EditableFieldGrid({ sectionKey, fields, sectionForm, setSectionForm, gridClass }) {
  return (
    <div className={gridClass}>
      {fields.map((field) => {
        const isMobileField = field.key === "mobileNo";
        return (
          <EditableField
            key={field.key}
            id={`${sectionKey}-${field.key}`}
            label={field.label}
            type={field.type}
            value={sectionForm[field.key] ?? field.defaultValue ?? ""}
            placeholder={field.placeholder}
            options={field.options}
            maxLength={isMobileField ? 10 : undefined}
            inputMode={isMobileField ? "numeric" : undefined}
            onChange={(e) => {
              const nextValue = isMobileField
                ? e.target.value.replace(/\D/g, "").slice(0, 10)
                : e.target.value;
              setSectionForm((prev) => ({ ...prev, [field.key]: nextValue }));
            }}
          />
        );
      })}
    </div>
  );
}

function OverviewTabContent({
  editing,
  sectionForm,
  setSectionForm,
  savingSection,
  onCancel,
  onSave,
  candidateName,
  uniqueId,
  isBlocked,
  lookingFor,
  preferredRole,
  workMode,
  openToWorkDisplay,
  college,
  passingYear,
  accountCreated,
  programEnrollmentCount,
  programEnrollmentsLoading,
  programEnrollmentsError,
  paidServiceCount,
  totalPaidAmount,
  paidServicesLoading,
  paidServicesError,
}) {
  const updateField = (key) => (e) =>
    setSectionForm((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Candidate Overview</h4>
            <p className="text-xs text-slate-400 font-normal mt-0.5">
              Important candidate information and account summary.
            </p>
          </div>
          {editing && (
            <SectionEditActions onCancel={onCancel} onSave={onSave} saving={savingSection} />
          )}
        </div>

        {editing ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <EditableField id="overview-name" label="Full Name" value={sectionForm.name || ""} onChange={updateField("name")} />
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80">
              <span className="text-[11px] font-medium text-slate-400 block mb-1">Unique ID</span>
              <span className="text-xs font-bold text-slate-900 font-mono block py-1.5">{uniqueId}</span>
            </div>
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80">
              <span className="text-[11px] font-medium text-slate-400 block mb-1">Account Status</span>
              <span className="inline-flex items-center text-xs font-bold text-emerald-700 py-1.5">
                {isBlocked ? "Blocked" : "Active"}
              </span>
            </div>
            <EditableField id="overview-opportunities" label="Looking For" value={sectionForm.opportunities || ""} onChange={updateField("opportunities")} placeholder="Job, Internship" />
            <EditableField id="overview-role" label="Preferred Role" value={sectionForm.whichRoleLookingFor || ""} onChange={updateField("whichRoleLookingFor")} />
            <EditableField id="overview-workMode" label="Work Mode" value={sectionForm.workMode || ""} onChange={updateField("workMode")} placeholder="Remote, Hybrid, On-site" />
            <EditableField id="overview-openToWork" label="Open to Work" type="select" value={sectionForm.openToWork || "Yes"} onChange={updateField("openToWork")} options={["Yes", "No"]} />
            <EditableField id="overview-college" label="College" value={sectionForm.collegeName || ""} onChange={updateField("collegeName")} />
            <EditableField id="overview-passingYear" label="Passing Year" type="number" value={sectionForm.passingYear || ""} onChange={updateField("passingYear")} />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Full Name</span>
              <span className="text-xs font-bold text-slate-900 block">{candidateName}</span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Unique ID</span>
              <span className="text-xs font-bold text-slate-900 font-mono block">{uniqueId}</span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Account Status</span>
              <span className="inline-flex items-center text-xs font-bold text-emerald-700">
                {isBlocked ? "Blocked" : "Active"}
              </span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Looking For</span>
              <span className="text-xs font-bold text-slate-900 block">{lookingFor}</span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Preferred Role</span>
              <span className="text-xs font-bold text-slate-900 block">{preferredRole}</span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Work Mode</span>
              <span className="text-xs font-bold text-slate-900 block">{workMode}</span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Open to Work</span>
              <span className="text-xs font-bold text-slate-900 block">{openToWorkDisplay}</span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">College</span>
              <span className="text-xs font-bold text-slate-900 truncate block" title={college}>{college}</span>
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Passing Year</span>
              <span className="text-xs font-bold text-slate-900 block">{passingYear}</span>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900">Platform Activity Summary</h4>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          <div>
            <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Paid Services</span>
            <span
              className="text-xl font-bold text-slate-900 block"
              aria-label={
                paidServicesLoading
                  ? "Loading paid services"
                  : paidServicesError
                    ? "Paid services unavailable"
                    : `${paidServiceCount} paid services`
              }
            >
              {paidServicesLoading
                ? "..."
                : paidServicesError
                  ? "—"
                  : paidServiceCount}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">Successful payments</span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Program Enrollments</span>
            <span
              className="text-xl font-bold text-slate-900 block"
              aria-label={
                programEnrollmentsLoading
                  ? "Loading program enrollments"
                  : programEnrollmentsError
                    ? "Program enrollments unavailable"
                    : `${programEnrollmentCount} program enrollments`
              }
            >
              {programEnrollmentsLoading
                ? "..."
                : programEnrollmentsError
                  ? "—"
                  : programEnrollmentCount}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">Career + Internship</span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Total Paid Amount</span>
            <span
              className="text-xl font-bold text-slate-900 block"
              aria-label={
                paidServicesLoading
                  ? "Loading total paid amount"
                  : paidServicesError
                    ? "Total paid amount unavailable"
                    : `Total paid amount ${formatInrAmount(totalPaidAmount)}`
              }
            >
              {paidServicesLoading
                ? "..."
                : paidServicesError
                  ? "—"
                  : formatInrAmount(totalPaidAmount)}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">Successful payments</span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Account Created</span>
            <span className="text-sm font-bold text-slate-900 block mt-1">{accountCreated}</span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">Registration date</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileSectionCard({
  title,
  sectionKey,
  editing,
  sectionForm,
  setSectionForm,
  savingSection,
  onCancel,
  onSave,
  tiles,
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-bold text-slate-900">{title}</h4>
        {editing && (
          <SectionEditActions onCancel={onCancel} onSave={onSave} saving={savingSection} />
        )}
      </div>
      {editing ? (
        <EditableFieldGrid
          sectionKey={sectionKey}
          fields={SECTION_FIELD_CONFIGS[sectionKey]}
          sectionForm={sectionForm}
          setSectionForm={setSectionForm}
          gridClass="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tiles.map((tile) => (
            <InfoTile key={tile.label} label={tile.label} value={tile.value} />
          ))}
        </div>
      )}
    </div>
  );
}

function WorkExperienceResumeTab({
  editing,
  sectionForm,
  setSectionForm,
  savingSection,
  onCancel,
  onSave,
  candidateData,
  candidateName,
  openingResume,
  savingResume,
  isReplacingResume,
  resumeDraftUrl,
  setResumeDraftUrl,
  onViewResume,
  onOpenReplaceResume,
  onSaveResume,
  onCancelReplaceResume,
  resumePreviewUrl,
  onCloseResumePreview,
  canEdit = true,
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-bold text-slate-900">Work Experience & Attached Resume</h4>
        {editing && (
          <SectionEditActions onCancel={onCancel} onSave={onSave} saving={savingSection} />
        )}
      </div>

      {editing ? (
        <EditableFieldGrid
          sectionKey="experience"
          fields={SECTION_FIELD_CONFIGS.experience}
          sectionForm={sectionForm}
          setSectionForm={setSectionForm}
          gridClass="grid grid-cols-1 sm:grid-cols-3 gap-3"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <InfoTile label="Internship Experience" value={candidateData.internshipExp || "N/A"} />
          <InfoTile label="Full-Time Experience" value={candidateData.fullTimeExp || "N/A"} />
          <InfoTile label="Total Experience" value={candidateData.totalExp || "N/A"} />
        </div>
      )}

      <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/70 space-y-3 mt-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
              PDF
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">
                {candidateData.resumeName || `${candidateName.replace(/\s+/g, "_")}_Resume.pdf`}
              </p>
              <p className="text-[11px] text-slate-400">
                {candidateData.resumeUrl ? "Attached Candidate Resume" : "No resume file attached yet"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={candidateData.resumeUrl ? "#resume-preview" : "#"}
              onClick={(e) => { void onViewResume(e); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow-2xs transition-all inline-flex items-center gap-1.5 ${candidateData.resumeUrl
                  ? "bg-[#0A58D0] hover:bg-blue-700 text-white"
                  : "bg-slate-200 text-slate-500 cursor-not-allowed"
                } ${openingResume ? "opacity-70 pointer-events-none" : ""}`}
            >
              <ExternalLink size={13} />
              <span>{openingResume ? "Opening..." : "View Resume"}</span>
            </a>
            <button
              type="button"
              onClick={onOpenReplaceResume}
              disabled={savingResume || !canEdit}
              title={!canEdit ? "Edit permission is required to replace resume" : undefined}
              className="px-3.5 py-1.5 bg-white hover:bg-blue-50 text-[#0A58D0] border border-blue-200 rounded-lg text-xs font-semibold shadow-2xs transition-all inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Link2 size={13} />
              <span>{savingResume ? "Saving..." : "Replace"}</span>
            </button>
          </div>
        </div>

        {isReplacingResume && (
          <div className="pt-3 border-t border-slate-200/80 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="url"
                aria-label="Resume URL"
                value={resumeDraftUrl}
                onChange={(e) => setResumeDraftUrl(e.target.value)}
                placeholder="Paste resume URL (Google Drive, Google Docs, or PDF link)..."
                disabled={savingResume}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500 disabled:opacity-60"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => { void onSaveResume(); }}
                  disabled={savingResume}
                  className="px-3.5 py-1.5 bg-[#0A58D0] hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Check size={13} />
                  <span>{savingResume ? "Saving..." : "Save"}</span>
                </button>
                <button
                  type="button"
                  onClick={onCancelReplaceResume}
                  disabled={savingResume}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {resumePreviewUrl && (
          <div className="pt-3 border-t border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Inline Resume Preview
              </span>
              <button
                type="button"
                onClick={onCloseResumePreview}
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close Preview
              </button>
            </div>
            <iframe
              src={resumePreviewUrl}
              title="Candidate Resume Preview"
              className="w-full h-[460px] rounded-lg border border-slate-200 bg-white"
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Main CandidateViewModal Component (Pixel-perfect replica of Image 8)
 */
export const CandidateViewModal = memo(function CandidateViewModal({
  user,
  requireFullProfile = false,
  onClose,
  onBlock,
  onDelete,
  onUpdateUser,
}) {
  const scheduleTimeout = useSafeTimeout();
  const [activeTab, setActiveTab] = useState("Overview");
  const candidateIdentity = getCandidateIdentity(user);
  const [prevUserRef, setPrevUserRef] = useState(user);
  const [prevCandidateId, setPrevCandidateId] = useState(candidateIdentity);
  const [candidateData, setCandidateData] = useState(() => user || {});
  const [localBlocked, setLocalBlocked] = useState(
    Boolean(user?.isBlocked || user?.status === "Blocked")
  );
  const [editingSection, setEditingSection] = useState(null);
  const [sectionForm, setSectionForm] = useState({});
  const [sectionBaseline, setSectionBaseline] = useState({});
  const [savingSection, setSavingSection] = useState(false);

  const [paymentHistory, setPaymentHistory] = useState([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState("");

  const [programEnrollments, setProgramEnrollments] = useState([]);
  const [programEnrollmentsLoading, setProgramEnrollmentsLoading] = useState(
    Boolean(user?.candidateId || user?._id || user?.id)
  );
  const [programEnrollmentsError, setProgramEnrollmentsError] = useState("");

  const [paidServices, setPaidServices] = useState([]);
  const [paidServicesLoading, setPaidServicesLoading] = useState(
    Boolean(user?.candidateId || user?._id || user?.id)
  );
  const [paidServicesError, setPaidServicesError] = useState("");

  const [applications, setApplications] = useState(
    () => user?.applications || []
  );
  const [applicationsLoading, setApplicationsLoading] = useState(
    Boolean(user?.candidateId || user?._id || user?.id)
  );
  const [applicationsError, setApplicationsError] = useState("");
  const [profileLoadError, setProfileLoadError] = useState("");
  const [profileLoading, setProfileLoading] = useState(() =>
    shouldDeferToProfileFetch(user, requireFullProfile)
  );

  const [isReplacingResume, setIsReplacingResume] = useState(false);
  const [resumeDraftUrl, setResumeDraftUrl] = useState("");
  const [savingResume, setSavingResume] = useState(false);
  const [openingResume, setOpeningResume] = useState(false);
  const [resumePreviewUrl, setResumePreviewUrl] = useState("");

  if (user && user !== prevUserRef) {
    setPrevUserRef(user);
    const nextBlocked = Boolean(user.isBlocked || user.status === "Blocked");
    setLocalBlocked(nextBlocked);

    if (candidateIdentity !== prevCandidateId) {
      setPrevCandidateId(candidateIdentity);
      setCandidateData(user);
      setEditingSection(null);
      setSectionForm({});
      setSectionBaseline({});
      setIsReplacingResume(false);
      setResumeDraftUrl("");
      setResumePreviewUrl("");
      setPaymentHistory([]);
      setPaymentHistoryLoading(activeTab === "Payment History");
      setPaymentHistoryError("");
      setProgramEnrollments([]);
      setProgramEnrollmentsLoading(
        Boolean(candidateIdentity) &&
        (activeTab === "Overview" || activeTab === "Program Enrollments")
      );
      setProgramEnrollmentsError("");
      setPaidServices([]);
      setPaidServicesLoading(Boolean(candidateIdentity));
      setPaidServicesError("");
      setApplications(user.applications || []);
      setApplicationsLoading(Boolean(candidateIdentity));
      setApplicationsError("");
      setProfileLoadError("");
      setProfileLoading(shouldDeferToProfileFetch(user, requireFullProfile));
    } else {
      setCandidateData((prev) => ({
        ...prev,
        isBlocked: nextBlocked,
        status: nextBlocked
          ? "Blocked"
          : user.status && user.status !== "Blocked"
            ? user.status
            : prev.status === "Blocked"
              ? "Active"
              : prev.status,
      }));
    }
  }

  const resolvedCandidateId =
    getCandidateIdentity(candidateData) || candidateIdentity;

  useEffect(() => {
    if (!candidateIdentity) return;

    let cancelled = false;
    const applyLoadFailure = (msg) => {
      setProfileLoading(false);
      setProfileLoadError(msg || "Failed to load full student profile details");
      setProgramEnrollments([]);
      setProgramEnrollmentsError(msg || "Failed to load program enrollments");
      setProgramEnrollmentsLoading(false);
      setPaidServices([]);
      setPaidServicesError(msg || "Failed to load paid services");
      setPaidServicesLoading(false);
      setApplications([]);
      setApplicationsError(msg || "Failed to load applications");
      setApplicationsLoading(false);
    };

    getStudentById(candidateIdentity)
      .then((res) => {
        if (cancelled) return;
        if (!res?.success) {
          applyLoadFailure(res?.error?.message || res?.message);
          return;
        }
        const fullProfile = res.data?.data;
        if (fullProfile) {
          setProfileLoading(false);
          setProfileLoadError("");
          const profileBlocked =
            fullProfile.isBlocked ??
            fullProfile.userId?.isBlocked ??
            (fullProfile.status === "Blocked");
          if (profileBlocked !== undefined) {
            setLocalBlocked(Boolean(profileBlocked));
          }
          setCandidateData((prev) => normalizeProfileResponse(fullProfile, prev));
          const hasProgramEnrollments = Array.isArray(
            fullProfile.programEnrollments
          );
          setProgramEnrollments(
            hasProgramEnrollments ? fullProfile.programEnrollments : []
          );
          setProgramEnrollmentsError(
            hasProgramEnrollments
              ? ""
              : "Program enrollments are unavailable in the profile response"
          );
          const hasPaidServices = Array.isArray(fullProfile.paidServices);
          setPaidServices(hasPaidServices ? fullProfile.paidServices : []);
          setPaidServicesError(
            hasPaidServices
              ? ""
              : "Paid services are unavailable in the profile response"
          );
          const hasApplications = Array.isArray(fullProfile.applications);
          setApplications(hasApplications ? fullProfile.applications : []);
          setApplicationsError(
            hasApplications
              ? ""
              : "Applications are unavailable in the profile response"
          );
        } else {
          applyLoadFailure("Failed to load full student profile details");
        }
        setProgramEnrollmentsLoading(false);
        setPaidServicesLoading(false);
        setApplicationsLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Failed to load student profile details:", err);
          applyLoadFailure(err?.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [candidateIdentity]);

  useEffect(() => () => {
    if (resumePreviewUrl) {
      URL.revokeObjectURL(resumePreviewUrl);
    }
  }, [resumePreviewUrl]);

  const paymentCandidateId = candidateIdentity || resolvedCandidateId;

  useEffect(() => {
    if (activeTab !== "Payment History" || !paymentCandidateId) {
      return undefined;
    }

    let cancelled = false;

    getStudentPaymentHistory(paymentCandidateId)
      .then((res) => {
        if (cancelled) return;
        if (!res?.success) {
          setPaymentHistory([]);
          setPaymentHistoryError(
            res?.error?.message || "Failed to load payment history"
          );
          return;
        }
        const payload = res?.data?.data ?? res?.data?.payments ?? res?.data;
        setPaymentHistory(Array.isArray(payload) ? payload : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setPaymentHistory([]);
        setPaymentHistoryError(
          err?.message || "Failed to load payment history"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setPaymentHistoryLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, paymentCandidateId]);

  if (!user) return null;

  const isBlocked = localBlocked;
  const paidServiceCount = paidServices.length;
  const totalPaidAmount = paidServices.reduce((total, service) => {
    const amount = Number(service.amount);
    return total + (Number.isFinite(amount) ? amount : 0);
  }, 0);

  const handleBlockClick = () => {
    if (onBlock) {
      onBlock({
        ...candidateData,
        isBlocked,
        status: isBlocked
          ? "Blocked"
          : candidateData.status === "Blocked"
            ? "Active"
            : candidateData.status,
      });
    } else {
      const nextBlocked = !isBlocked;
      setLocalBlocked(nextBlocked);
      const updated = {
        ...candidateData,
        isBlocked: nextBlocked,
        status: nextBlocked ? "Blocked" : "Active",
      };
      setCandidateData(updated);
      if (onUpdateUser) {
        onUpdateUser(updated);
      }
      toast.success(
        nextBlocked
          ? "Account blocked successfully"
          : "Account unblocked successfully"
      );
    }
  };

  const persistProfileChanges = async (
    payload,
    localFallback = payload,
    { successMessage = "Candidate profile updated successfully" } = {}
  ) => {
    if (!resolvedCandidateId) {
      const merged = { ...candidateData, ...localFallback };
      setCandidateData(merged);
      if (onUpdateUser) onUpdateUser(merged);
      toast.success(successMessage);
      return true;
    }

    const res = await updateStudentProfile(resolvedCandidateId, payload);
    if (!res?.success) {
      toast.error(resolveApiErrorMessage(res, "Failed to update student profile"));
      return false;
    }

    const updatedProfile = res.data?.data;
    const merged = updatedProfile
      ? normalizeProfileResponse(updatedProfile, {
        ...candidateData,
        ...localFallback,
      })
      : { ...candidateData, ...localFallback };

    setCandidateData(merged);
    if (onUpdateUser) {
      onUpdateUser(merged);
    }
    toast.success(successMessage);
    return true;
  };

  const startSectionEdit = (section, initialValues, rawBaseline = {}) => {
    setEditingSection(section);
    setSectionForm(initialValues);
    setSectionBaseline(rawBaseline);
  };

  const cancelSectionEdit = () => {
    setEditingSection(null);
    setSectionForm({});
    setSectionBaseline({});
  };

  const saveSectionEdit = async () => {
    const dirtyPayload = getDirtySectionPayload(sectionForm, sectionBaseline);

    if (Object.keys(dirtyPayload).length === 0) {
      cancelSectionEdit();
      return;
    }

    const validationError = validateSectionForm(dirtyPayload);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setSavingSection(true);
    const ok = await persistProfileChanges(dirtyPayload, dirtyPayload);
    setSavingSection(false);
    if (ok) {
      cancelSectionEdit();
    }
  };

  const handleOpenReplaceResume = () => {
    if (savingResume || !canEditStudent) return;
    setResumeDraftUrl("");
    setIsReplacingResume(true);
  };

  const handleCancelReplaceResume = () => {
    if (savingResume) return;
    setIsReplacingResume(false);
    setResumeDraftUrl("");
  };

  const handleSaveResume = async () => {
    if (savingResume) return;

    const trimmedUrl = resumeDraftUrl.trim();
    if (!trimmedUrl) {
      toast.error("Please enter a valid resume URL");
      return;
    }

    if (/^[a-z][a-z0-9+.-]{1,}:/i.test(trimmedUrl) && !/^https?:\/\//i.test(trimmedUrl)) {
      toast.error("Resume URL must start with http:// or https://");
      return;
    }

    const validation = sanitizeAndValidateUrl(trimmedUrl);
    if (!validation.isValid) {
      toast.error(validation.message || "Please enter a valid resume URL");
      return;
    }

    const formattedUrl = validation.formatted;
    const nextName = resolveResumeName(
      formattedUrl,
      candidateData.resumeUrl,
      candidateData.resumeName
    );

    setSavingResume(true);
    const ok = await persistProfileChanges(
      { resumeUrl: formattedUrl },
      { resumeUrl: formattedUrl, resumeName: nextName },
      { successMessage: "Resume updated successfully" }
    );
    setSavingResume(false);

    if (ok) {
      setIsReplacingResume(false);
      setResumeDraftUrl("");
      if (resumePreviewUrl) {
        setResumePreviewUrl("");
      }
    }
  };

  const handleViewResume = async (e) => {
    const currentUrl = candidateData.resumeUrl;
    if (!currentUrl) {
      e.preventDefault();
      toast.error("No resume attached yet");
      return;
    }

    e.preventDefault();

    const safeUrl = safeExternalUrl(currentUrl);
    if (!safeUrl || isIpOrLocalhost(currentUrl)) {
      toast.error("Stored resume URL is invalid or uses an unsupported protocol");
      return;
    }

    if (!resolvedCandidateId) {
      toast.error("Candidate record ID is missing");
      return;
    }

    if (openingResume) return;

    setOpeningResume(true);
    const res = await fetchStudentResumeBlob(resolvedCandidateId);
    setOpeningResume(false);

    if (!res?.success || !res.data?.blob) {
      if (shouldOpenWebpageFallback(res, safeUrl)) {
        if (!openSafeExternalUrl(safeUrl)) {
          toast.error("Unable to open the stored resume URL");
        }
        return;
      }
      toast.error(res?.error?.message || "Failed to open resume");
      return;
    }

    const { blob, contentType, contentDisposition } = res.data;
    const isAttachment =
      /attachment/i.test(contentDisposition) ||
      (!contentType.includes("pdf") && /\.(doc|docx)(\?|$)/i.test(currentUrl));
    const isPdfPreview =
      !isAttachment &&
      (contentType.includes("pdf") ||
        blob.type?.includes("pdf") ||
        /\.pdf(\?|$)/i.test(currentUrl));
    const previewBlob =
      isPdfPreview && blob.type !== "application/pdf"
        ? new Blob([blob], { type: "application/pdf" })
        : blob;
    const blobUrl = URL.createObjectURL(previewBlob);

    if (isAttachment) {
      const match = /filename="?([^";]+)"?/i.exec(contentDisposition);
      const downloadName =
        match?.[1] || candidateData.resumeName || "Candidate_Resume.docx";
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      scheduleTimeout(() => {
        URL.revokeObjectURL(blobUrl);
      }, 60000);
    } else {
      setResumePreviewUrl(blobUrl);
      window.open(blobUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleCloseResumePreview = () => {
    if (resumePreviewUrl) {
      setResumePreviewUrl("");
    }
  };

  const candidateName =
    candidateData.name || candidateData.fullName || "Candidate";
  const rawRefId =
    (candidateData.userId && typeof candidateData.userId === "object" ? candidateData.userId._id : candidateData.userId) ||
    candidateData.candidateId ||
    candidateData._id ||
    candidateData.id;
  const uniqueId =
    (candidateData.uniqueId && candidateData.uniqueId !== "N/A" ? candidateData.uniqueId : null) ||
    candidateData.applicantId ||
    (rawRefId ? `HS${String(rawRefId).slice(-6).toUpperCase()}` : "N/A");

  const email = candidateData.email || "N/A";
  const mobile =
    candidateData.mobileNo || candidateData.phone || "N/A";
  const city = candidateData.currentCity || "N/A";
  const state = candidateData.currentState || "N/A";
  const college = candidateData.collegeName || "N/A";
  const education =
    candidateData.degree || candidateData.education || "N/A";
  const lookingFor =
    candidateData.opportunities ||
    candidateData.opportunity ||
    "N/A";
  const preferredRole =
    candidateData.whichRoleLookingFor ||
    candidateData.role ||
    candidateData.preferredProfile ||
    "N/A";
  const workMode = candidateData.workMode || candidateData.preferredWorkMode || "N/A";
  const passingYear = String(candidateData.passingYear || "N/A");
  const rawAccountCreated =
    candidateData.createdAt || candidateData.createdDate;
  const accountCreated = rawAccountCreated
    ? /^\d{4}-\d{2}-\d{2}T/.test(String(rawAccountCreated))
      ? String(rawAccountCreated).slice(0, 10)
      : rawAccountCreated
    : "N/A";
  const rawLastLoginVal =
    candidateData.lastLogin || candidateData.lastActivityAt || candidateData.lastActive;
  const lastLogin = rawLastLoginVal
    ? /^\d{4}-\d{2}-\d{2}T/.test(String(rawLastLoginVal))
      ? formatLastLogin(rawLastLoginVal)
      : rawLastLoginVal
    : "Never";
  const profileCompletion = resolveProfilePercentage(candidateData);
  const isProfileComplete = profileCompletion === 100;
  const hasFullTime = String(candidateData.fullTimeExp || "").toLowerCase() === "yes";
  const hasInternship = String(candidateData.internshipExp || "").toLowerCase() === "yes";
  const candidateType = hasFullTime ? "Experienced" : hasInternship ? "Internship Exp." : "Fresher";
  const candidateTypeSubtext = hasFullTime
    ? "Has full-time experience"
    : hasInternship
      ? "Has internship experience"
      : "No full-time experience listed";
  const isOpenToWork =
    String(candidateData.openToWork || "").trim().toLowerCase() !== "no" &&
    String(candidateData.openToWork || "").trim().toLowerCase() !== "false";
  const openToWorkDisplay = isProfileComplete ? (isOpenToWork ? "Yes" : "No") : "N/A";

  const canEditStudent = canCurrentUserEditModule("user_management");
  const isCurrentTabEditable = EDITABLE_TABS.has(activeTab);

  const handleEditActiveSection = () => {
    if (!canEditStudent) {
      toast.error("You do not have permission to edit student details");
      return;
    }
    const sectionKey = SECTION_TAB_KEY_MAP[activeTab];
    const initialValues = buildSectionInitialValues(activeTab, {
      candidateName,
      candidateData,
      email,
      mobile,
      city,
      state,
      college,
      education,
      passingYear,
      lookingFor,
      preferredRole,
      workMode,
      isOpenToWork,
    });
    if (!sectionKey || !initialValues) {
      toast.error("Editing is not available for this section");
      return;
    }
    startSectionEdit(sectionKey, initialValues, initialValues);
  };

  return (
    <>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs font-['Inter',sans-serif] animate-in fade-in duration-200">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-6xl h-[92vh] overflow-hidden flex flex-col font-['Inter',sans-serif] animate-in zoom-in-95 duration-200">

          {/* ================= MODAL TOP HEADER ================= */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white shrink-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Candidate Profile Details
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>

          {/* ================= MODAL SCROLLABLE BODY ================= */}
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs text-slate-600 bg-[#FAFBFD]/40">
            {profileLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="space-y-5 animate-pulse"
              >
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 rounded-full bg-slate-200 shrink-0" />
                      <div className="space-y-2 pt-1">
                        <div className="h-5 w-44 rounded bg-slate-200" />
                        <div className="h-3 w-64 rounded bg-slate-100" />
                        <div className="h-3 w-52 rounded bg-slate-100" />
                      </div>
                    </div>
                    <p className="text-xs font-medium text-slate-400">
                      Loading student profile details...
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => (
                      <div key={slot} className="space-y-2">
                        <div className="h-2.5 w-24 rounded bg-slate-100" />
                        <div className="h-3.5 w-32 rounded bg-slate-200" />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[1, 2, 3, 4].map((card) => (
                    <div key={card} className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs space-y-2">
                      <div className="h-2.5 w-28 rounded bg-slate-100" />
                      <div className="h-4 w-20 rounded bg-slate-200" />
                      <div className="h-2.5 w-32 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
                <div className="flex flex-col md:flex-row gap-5 items-start">
                  <div className="w-full md:w-56 shrink-0 bg-white rounded-xl border border-slate-200/80 p-3 space-y-2.5">
                    {[1, 2, 3, 4, 5, 6].map((tabSlot) => (
                      <div key={tabSlot} className="h-8 rounded-lg bg-slate-100" />
                    ))}
                  </div>
                  <div className="flex-1 w-full bg-white rounded-xl border border-slate-200/80 p-6 space-y-4">
                    <div className="h-4 w-40 rounded bg-slate-200" />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {[1, 2, 3, 4, 5, 6].map((tile) => (
                        <div key={tile} className="h-14 rounded-xl bg-slate-100" />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
            {profileLoadError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
              >
                Unable to load full student details: {profileLoadError}
              </div>
            )}

            {/* TOP CARD: PROFILE HERO & QUICK DETAILS (Exact Match to Screenshot 8) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
              {/* Top Row: Avatar + Name + Badges | Action Buttons */}
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  {/* Initials Avatar */}
                  <div className="w-14 h-14 rounded-full bg-blue-100/80 text-blue-700 font-bold text-base flex items-center justify-center shrink-0 border border-blue-200/60 shadow-2xs">
                    {getInitials(candidateName)}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                      {candidateName}
                    </h3>
                    <p className="text-xs text-slate-500 font-normal mt-1">
                      Unique ID: <span className="font-mono font-medium text-slate-700">{uniqueId}</span> · Candidate · {city}, {state}
                    </p>
                    <p className="text-xs text-slate-400 font-normal mt-0.5">
                      Account created: {accountCreated} · Last login: {lastLogin}
                    </p>

                    {/* Status Badges */}
                    <div className="flex items-center gap-2 mt-2.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${isBlocked
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                      >
                        {isBlocked ? "Blocked Account" : "Active Account"}
                      </span>
                      {isProfileComplete && isOpenToWork && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          Open to Work
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Top Right Action Buttons: Delete | Edit Profile | Block Account */}
                {canEditStudent && (
                  <div className="flex items-center gap-2.5 flex-wrap self-start">
                    <button
                      type="button"
                      onClick={() => onDelete?.(candidateData)}
                      className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={handleEditActiveSection}
                      disabled={!isCurrentTabEditable}
                      title={getEditButtonTitle(canEditStudent, isCurrentTabEditable, activeTab)}
                      className="px-4 py-2 bg-[#0A58D0] hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-2xs transition-all active:scale-95 cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Pencil size={13} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBlockClick}
                      className={`px-4 py-2 border text-xs font-semibold rounded-xl shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${isBlocked
                        ? "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-700"
                        : "bg-white hover:bg-rose-50 border-rose-200 text-rose-600"
                        }`}
                    >
                      {isBlocked ? "Unblock Account" : "Block Account"}
                    </button>
                  </div>
                )}
              </div>

              {/* 4-Column Grid: Contact & Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    EMAIL ADDRESS
                  </span>
                  <span className="text-xs font-semibold text-slate-800 break-all block">
                    {email}
                  </span>
                </div>

                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    MOBILE NUMBER
                  </span>
                  <span className="text-xs font-semibold text-slate-800 font-mono block">
                    {mobile}
                  </span>
                </div>

                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    COLLEGE / INSTITUTE
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate block" title={college}>
                    {college}
                  </span>
                </div>

                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    EDUCATION
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate block" title={education}>
                    {education}
                  </span>
                </div>

                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    LOOKING FOR
                  </span>
                  <span className="text-xs font-semibold text-slate-900 block">
                    {lookingFor}
                  </span>
                  <span className="text-[10px] text-slate-400">Opportunity preference</span>
                </div>

                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    PREFERRED ROLE
                  </span>
                  <span className="text-xs font-semibold text-slate-900 block">
                    {preferredRole}
                  </span>
                  <span className="text-[10px] text-slate-400">Desired job role</span>
                </div>

                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    WORK MODE
                  </span>
                  <span className="text-xs font-semibold text-slate-900 block">
                    {workMode}
                  </span>
                  <span className="text-[10px] text-slate-400">Preferred arrangement</span>
                </div>

                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    PASSING YEAR
                  </span>
                  <span className="text-xs font-semibold text-slate-900 block">
                    {passingYear}
                  </span>
                  <span className="text-[10px] text-slate-400">Fresher candidate</span>
                </div>
              </div>
            </div>

            {/* 4 KPI CARDS: Profile Completion | Candidate Type | Account Created | Last Login */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  PROFILE COMPLETION
                </span>
                <span className="text-sm font-bold text-slate-900 block">
                  {profileCompletion}%
                </span>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2.5">
                  <div
                    className="h-full bg-[#0A58D0] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, profileCompletion))}%` }}
                  />
                </div>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  CANDIDATE TYPE
                </span>
                <span className="text-sm font-bold text-slate-900 block">
                  {candidateType}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  {candidateTypeSubtext}
                </span>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  ACCOUNT CREATED
                </span>
                <span className="text-sm font-bold text-slate-900 block">
                  {accountCreated}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Registration date
                </span>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  LAST LOGIN
                </span>
                <span className="text-sm font-bold text-slate-900 block">
                  {lastLogin}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Most recent activity
                </span>
              </div>
            </div>

            {/* SPLIT SECTION: VERTICAL TABS NAV (LEFT) & CONTENT (RIGHT) */}
            <div className="flex flex-col md:flex-row gap-5 items-start">

              {/* LEFT NAVIGATION TABS (Matches Image 8 Left Sidebar) */}
              <div className="w-full md:w-56 shrink-0 bg-white rounded-xl border border-slate-200/80 p-2 shadow-2xs space-y-1">
                {TABS.map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab);
                        setEditingSection(null);
                        setSectionForm({});
                        if (tab === "Payment History") {
                          setPaymentHistoryLoading(true);
                          setPaymentHistoryError("");
                        }
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer block ${isActive
                        ? "bg-blue-50/80 text-[#0A58D0] font-bold"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                        }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              {/* RIGHT CONTENT PANEL */}
              <div className="flex-1 w-full space-y-4">

                {/* 1. OVERVIEW TAB */}
                {activeTab === "Overview" && (
                  <OverviewTabContent
                    editing={editingSection === "overview"}
                    sectionForm={sectionForm}
                    setSectionForm={setSectionForm}
                    savingSection={savingSection}
                    onCancel={cancelSectionEdit}
                    onSave={saveSectionEdit}
                    candidateName={candidateName}
                    uniqueId={uniqueId}
                    isBlocked={isBlocked}
                    lookingFor={lookingFor}
                    preferredRole={preferredRole}
                    workMode={workMode}
                    openToWorkDisplay={openToWorkDisplay}
                    college={college}
                    passingYear={passingYear}
                    accountCreated={accountCreated}
                    programEnrollmentCount={programEnrollments.length}
                    programEnrollmentsLoading={programEnrollmentsLoading}
                    programEnrollmentsError={programEnrollmentsError}
                    paidServiceCount={paidServiceCount}
                    totalPaidAmount={totalPaidAmount}
                    paidServicesLoading={paidServicesLoading}
                    paidServicesError={paidServicesError}
                  />
                )}

                {/* 2. PERSONAL DETAILS TAB */}
                {activeTab === "Personal Details" && (
                  <ProfileSectionCard
                    title="Personal & Contact Details"
                    sectionKey="personal"
                    editing={editingSection === "personal"}
                    sectionForm={sectionForm}
                    setSectionForm={setSectionForm}
                    savingSection={savingSection}
                    onCancel={cancelSectionEdit}
                    onSave={saveSectionEdit}
                    tiles={[
                      { label: "Full Name", value: candidateName },
                      { label: "Date of Birth", value: candidateData.dob || "N/A" },
                      { label: "Gender", value: candidateData.gender || "N/A" },
                      { label: "Email ID", value: email },
                      { label: "Mobile Number", value: mobile },
                      { label: "Current City", value: city },
                      { label: "Current State", value: state },
                      { label: "Birthplace State", value: candidateData.birthplaceState || state },
                      { label: "Full Address", value: candidateData.address || `${city}, ${state}` },
                    ]}
                  />
                )}

                {/* 3. EDUCATION DETAILS TAB */}
                {activeTab === "Education Details" && (
                  <ProfileSectionCard
                    title="Education Background"
                    sectionKey="education"
                    editing={editingSection === "education"}
                    sectionForm={sectionForm}
                    setSectionForm={setSectionForm}
                    savingSection={savingSection}
                    onCancel={cancelSectionEdit}
                    onSave={saveSectionEdit}
                    tiles={[
                      { label: "College / Institute", value: college },
                      { label: "Degree & Branch", value: education },
                      { label: "Current Academic Year", value: candidateData.currentAcademicYear || "N/A" },
                      { label: "Passing Year", value: passingYear },
                      { label: "10th Percentage", value: candidateData.tenthPercentage || "N/A" },
                      { label: "12th Percentage", value: candidateData.twelfthPercentage || "N/A" },
                      { label: "College State", value: candidateData.collegeState || state },
                    ]}
                  />
                )}

                {/* 4. WORK EXPERIENCE & RESUME TAB */}
                {activeTab === "Work Experience & Resume" && (
                  <WorkExperienceResumeTab
                    editing={editingSection === "experience"}
                    sectionForm={sectionForm}
                    setSectionForm={setSectionForm}
                    savingSection={savingSection}
                    onCancel={cancelSectionEdit}
                    onSave={saveSectionEdit}
                    candidateData={candidateData}
                    candidateName={candidateName}
                    openingResume={openingResume}
                    savingResume={savingResume}
                    isReplacingResume={isReplacingResume}
                    resumeDraftUrl={resumeDraftUrl}
                    setResumeDraftUrl={setResumeDraftUrl}
                    onViewResume={handleViewResume}
                    onOpenReplaceResume={handleOpenReplaceResume}
                    onSaveResume={handleSaveResume}
                    onCancelReplaceResume={handleCancelReplaceResume}
                    resumePreviewUrl={resumePreviewUrl}
                    onCloseResumePreview={handleCloseResumePreview}
                    canEdit={canEditStudent}
                  />
                )}

                {/* 5. CAREER PREFERENCES TAB */}
                {activeTab === "Career Preferences" && (
                  <ProfileSectionCard
                    title="Hiring & Placement Preferences"
                    sectionKey="preferences"
                    editing={editingSection === "preferences"}
                    sectionForm={sectionForm}
                    setSectionForm={setSectionForm}
                    savingSection={savingSection}
                    onCancel={cancelSectionEdit}
                    onSave={saveSectionEdit}
                    tiles={[
                      { label: "Looking For", value: lookingFor },
                      { label: "Preferred Role", value: preferredRole },
                      { label: "Preferred Work Mode", value: workMode },
                      { label: "Current City", value: city },
                      { label: "Open to Work", value: openToWorkDisplay },
                      { label: "Availability", value: candidateData.availability || "N/A" },
                    ]}
                  />
                )}

                {/* 6. APPLICATIONS TAB */}
                {activeTab === "Applications" && (
                  <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
                    <h4 className="text-sm font-bold text-slate-900">
                      Job & Internship Applications
                    </h4>
                    <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                      <table className="w-full text-left text-xs min-w-[680px]">
                        <thead className="bg-[#FAFBFD] border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          <tr>
                            <th className="px-4 py-3">APPLICATION ID</th>
                            <th className="px-4 py-3">ROLE</th>
                            <th className="px-4 py-3">COMPANY</th>
                            <th className="px-4 py-3">CHANNEL</th>
                            <th className="px-4 py-3">APPLIED ON</th>
                            <th className="px-4 py-3">STATUS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {applicationsLoading ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                                Loading applications...
                              </td>
                            </tr>
                          ) : applicationsError ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-6 text-center text-rose-600">
                                {applicationsError}
                              </td>
                            </tr>
                          ) : applications.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                                No job or internship applications found.
                              </td>
                            </tr>
                          ) : (
                            applications.map((row) => (
                              <tr key={row.applicationId} className="hover:bg-slate-50/60">
                                <td className="px-4 py-3 font-mono font-medium text-slate-800">{row.applicationId || "N/A"}</td>
                                <td className="px-4 py-3 font-medium text-slate-800">{row.role || "N/A"}</td>
                                <td className="px-4 py-3 text-slate-700">{row.company || "N/A"}</td>
                                <td className="px-4 py-3 text-slate-600">{row.channel || "N/A"}</td>
                                <td className="px-4 py-3 text-slate-600">{formatRecordDate(row.appliedAt) || "N/A"}</td>
                                <td className="px-4 py-3">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                    {row.statusLabel || "N/A"}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 7. PAYMENT HISTORY TAB */}
                {activeTab === "Payment History" && (
                  <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
                    <h4 className="text-sm font-bold text-slate-900">
                      Payment History & Transactions
                    </h4>
                    <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                      <table className="w-full text-left text-xs min-w-[600px]">
                        <thead className="bg-[#FAFBFD] border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          <tr>
                            <th className="px-4 py-3">TRANSACTION ID</th>
                            <th className="px-4 py-3">SERVICE / PRODUCT</th>
                            <th className="px-4 py-3">AMOUNT</th>
                            <th className="px-4 py-3">STATUS</th>
                            <th className="px-4 py-3">DATE</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paymentHistoryLoading ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-6 text-center text-slate-500"
                              >
                                Loading payment history...
                              </td>
                            </tr>
                          ) : paymentHistoryError ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-6 text-center text-rose-600"
                              >
                                {paymentHistoryError}
                              </td>
                            </tr>
                          ) : paymentHistory.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-6 text-center text-slate-500"
                              >
                                No payment history available.
                              </td>
                            </tr>
                          ) : (
                            paymentHistory.map((row, index) => (
                              <tr
                                key={`${row.id || row.transactionId || "payment"}-${index}`}
                                className="hover:bg-slate-50/60"
                              >
                                <td className="px-4 py-3 font-mono font-medium text-slate-800">
                                  {row.transactionId || "â€”"}
                                </td>
                                <td className="px-4 py-3 text-slate-700">
                                  {row.serviceName || row.enrollmentType || "â€”"}
                                </td>
                                <td className="px-4 py-3 font-mono font-bold text-slate-900">
                                  {row.formattedAmount || "â€”"}
                                </td>
                                <td className="px-4 py-3">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {row.paymentStatus || row.status || "Success"}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                  {row.paymentDate || "â€”"}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 8. PROGRAM ENROLLMENTS TAB */}
                {activeTab === "Program Enrollments" && (
                  <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
                    <h4 className="text-sm font-bold text-slate-900">
                      Program Enrollments
                    </h4>
                    {programEnrollmentsLoading ? (
                      <p className="py-6 text-center text-slate-500">
                        Loading program enrollments...
                      </p>
                    ) : programEnrollmentsError ? (
                      <p className="py-6 text-center text-rose-600">
                        {programEnrollmentsError}
                      </p>
                    ) : programEnrollments.length === 0 ? (
                      <p className="py-6 text-center text-slate-500">
                        No program enrollments available.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {programEnrollments.map((program) => (
                          <div
                            key={program.id}
                            className={`p-4 rounded-xl border space-y-2 ${getProgramCardTone(program.type)}`}
                          >
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getProgramStatusTone(program.rawStatus)}`}
                            >
                              {program.statusLabel || program.status}
                            </span>
                            <h5 className="text-sm font-bold text-slate-900">
                              {program.programName}
                            </h5>
                            <p className="text-xs text-slate-500">
                              {program.planName || program.description}
                            </p>
                            {program.validUntil && (
                              <p className="text-xs text-slate-500">
                                Valid till {formatRecordDate(program.validUntil)}
                              </p>
                            )}
                            {program.formattedAmountPaid && (
                              <p className="text-xs font-mono font-semibold text-slate-700">
                                Paid: {program.formattedAmountPaid}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 9. PAID SERVICES & ACTIVITIES TAB */}
                {activeTab === "Paid Services & Activities" && (
                  <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
                    <h4 className="text-sm font-bold text-slate-900">
                      Paid Services & Platform Activities
                    </h4>
                    {paidServicesLoading ? (
                      <p className="py-6 text-center text-slate-500">
                        Loading paid services...
                      </p>
                    ) : paidServicesError ? (
                      <p className="py-6 text-center text-rose-600">
                        {paidServicesError}
                      </p>
                    ) : paidServices.length === 0 ? (
                      <p className="py-6 text-center text-slate-500">
                        No paid services or activities available.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {paidServices.map((item) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5 shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <h5 className="text-xs font-bold text-slate-900">
                                {item.title || item.serviceName}
                              </h5>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${item.kind === "ACTIVITY"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  }`}
                              >
                                {item.statusLabel || item.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {item.description}
                            </p>
                            <p
                              className={`text-xs font-semibold ${item.formattedAmount
                                  ? "text-emerald-600"
                                  : "text-blue-600"
                                }`}
                            >
                              {item.formattedAmount
                                ? `Fee: ${item.formattedAmount} (Paid)`
                                : item.statusLabel || item.status}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
                              {item.dateLabel && <span>{item.dateLabel}</span>}
                              {item.transactionId && (
                                <span className="font-mono">
                                  {item.transactionId}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
              <CandidateFeedbackSection
                candidateId={candidateData?.candidateId || candidateData?._id || candidateData?.id}
                userId={candidateData?.userId}
                email={candidateData?.email}
                initialFeedback={candidateData?.adminFeedback || candidateData?.feedbackNotes || ""}
              />
            </div>
              </>
            )}

          </div>
        </div>
      </div>
    </>
  );
});

export default CandidateViewModal;
