import {
  Users,
  Heart,
  Clock,
  Zap,
  Gift,
  BookOpen,
  Home,
  Wifi,
  UtensilsCrossed,
  Truck,
  Car,
  TrendingUp,
} from "lucide-react";
import { sanitizeHtml as sanitizeDomHtml, stripHtmlTags } from "../../../utils/helper/sanitizeHtml";

// --- STATIC DROPDOWN & SELECTION CONSTANTS ---
export { INDIAN_CITIES } from "../../Candidate/Onboarding/constants/onboarding";

export const EXPERIENCE_LEVEL_OPTIONS = [
  "Fresher",
  "0-1 Years",
  "1-2 Years",
  "2-4 Years",
  "5+ Years",
];

export const JOB_CATEGORY_OPTIONS = [
  "Engineering",
  "Design",
  "Product",
  "Marketing",
  "Sales",
  "HR & Operations",
  "Finance & Accounting",
  "Customer Support",
  "Operations",
  "Legal",
  "Business Development",
  "Content & Communications",
  "Quality Assurance",
  "Supply Chain & Logistics",
  "Research & Development",
  "Administration",
];

export const DOMAIN_OPTIONS = [
  "Quantum Computing",
  "AR/VR (Augmented & Virtual Reality)",
  "Internet of Things (IoT)",
  "Network Engineering",
  "Cloud Computing",
  "Data Analytics",
  "Software Development",
  "Web Development",
  "Mobile App Development",
  "Artificial Intelligence (AI)",
  "Machine Learning (ML)",
  "Data Science",
  "Ethical Hacking",
  "System Administration",
  "Database Administration",
  "Data Engineering",
  "DevOps",
  "Cybersecurity",
  "Blockchain",
  "UI/UX Design",
  "Game Development",
  "Embedded Systems",
  "Robotics",
  "Big Data",
  "Natural Language Processing (NLP)",
  "Computer Vision",
  "E-commerce",
  "FinTech",
  "EdTech",
  "HealthTech",
];

export const WORK_MODE_OPTIONS = ["On-site", "Remote", "Hybrid", "Open to all"];

export const AVAILABLE_HIGHLIGHTS = [
  "Fast Hiring",
  "Immediate Joiners Preferred",
  "Flexible Culture",
  "Career Growth",
  "Startup Environment",
  "Product Company",
  "MNC",
];

export const DEPARTMENT_OPTIONS = [
  "Engineering",
  "Marketing",
  "Design",
  "Sales",
  "HR",
  "Finance",
  "Operations",
  "Customer Support",
  "Legal",
  "Business Development",
  "Content & Communications",
  "Quality Assurance",
  "Supply Chain & Logistics",
  "Research & Development",
  "Administration",
];

export const CATEGORY_OPTIONS = DOMAIN_OPTIONS;

export const DURATION_OPTIONS = [
  "1 Month",
  "2 Months",
  "3 Months",
  "6 Months",
  "Other",
];

export const INTERNSHIP_TYPE_OPTIONS = ["Paid", "Unpaid"];

export const BENEFITS_LIST = [
  { key: "healthInsurance", label: "Health Insurance", icon: Heart },
  { key: "flexibleHours", label: "Flexible Hours", icon: Clock },
  { key: "performanceBonus", label: "Performance Bonus", icon: Zap },
  { key: "paidTimeOff", label: "Paid Time Off", icon: Gift },
  { key: "learningAndDevelopment", label: "Learning & Development", icon: BookOpen },
  { key: "workFromHome", label: "Work From Home", icon: Home },
  { key: "internetAllowance", label: "Internet Allowance", icon: Wifi },
  { key: "freeFood", label: "Free Food & Snacks", icon: UtensilsCrossed },
  { key: "relocationAssistance", label: "Relocation Assistance", icon: Truck },
  { key: "transportation", label: "Cab / Transportation", icon: Car },
  { key: "stockOptions", label: "Stock Options / ESOPs", icon: TrendingUp },
  { key: "teamOutings", label: "Team Outings", icon: Users },
];

export const INITIAL_JOB_BENEFITS = {
  healthInsurance: false,
  flexibleHours: false,
  performanceBonus: false,
  paidTimeOff: false,
  learningAndDevelopment: false,
  workFromHome: false,
  internetAllowance: false,
  freeFood: false,
  relocationAssistance: false,
  transportation: false,
  stockOptions: false,
  teamOutings: false,
};

export const INTERNSHIP_PERKS_OPTIONS = [
  { key: "certificate", label: "Internship Certificate" },
  { key: "letterOfRec", label: "Letter of Recommendation" },
  { key: "flexibleHours", label: "Flexible Hours" },
  { key: "mentorship", label: "Mentorship" },
  { key: "ppo", label: "Pre-placement Offer" },
  { key: "wfh", label: "Work-from-Home Option" },
  { key: "bonus", label: "Performance Bonus" },
  { key: "realWorldProjects", label: "Real-world Projects" },
];

export const INITIAL_INTERNSHIP_PERKS = {
  certificate: false,
  letterOfRec: false,
  flexibleHours: false,
  mentorship: false,
  ppo: false,
  wfh: false,
  bonus: false,
  realWorldProjects: false,
};

export const INITIAL_INTERNSHIP_INCENTIVES = {
  ...INITIAL_INTERNSHIP_PERKS,
  informalDressCode: false,
  fiveDaysAWeek: false,
  freeSnacks: false,
};

// --- DATA NORMALIZATION & SANITIZATION HELPERS ---

export const safeParse = (val) => {
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
};

export const parseLocationString = (loc) => {
  if (!loc) return "";
  if (typeof loc === "string") return loc;
  const city = typeof loc.city === "string" ? loc.city.trim() : loc.city;
  const state = typeof loc.state === "string" ? loc.state.trim() : loc.state;
  const parts = [];
  if (city) parts.push(city);
  if (state && String(state).toLowerCase() !== String(city || "").toLowerCase()) {
    parts.push(state);
  }
  return parts.join(", ") || loc.country || "";
};

export const parseLocationObject = (locationStr) => {
  const [cityPart = "", ...stateParts] = String(locationStr || "").split(",");
  const city = cityPart.trim();
  const state = stateParts.join(",").trim();
  return {
    city,
    ...(city && state ? { state } : {}),
    country: "India",
  };
};

export const WORK_MODE_ORDER = ["Remote", "On-site", "Hybrid"];

const WORK_MODE_TOKEN_TO_UI = Object.assign(Object.create(null), {
  REMOTE: "Remote",
  "WORK FROM HOME": "Remote",
  WORK_FROM_HOME: "Remote",
  WFH: "Remote",
  HYBRID: "Hybrid",
  ONSITE: "On-site",
  "ON-SITE": "On-site",
  ON_SITE: "On-site",
  "IN OFFICE": "On-site",
  IN_OFFICE: "On-site",
  OFFICE: "On-site",
  "WORK FROM OFFICE": "On-site",
  WORK_FROM_OFFICE: "On-site",
});

export const mapWorkModesToFrontend = (
  workMode,
  workModes,
  defaultModes = [],
) => {
  const source =
    Array.isArray(workModes) && workModes.length > 0 ? workModes : workMode;
  const rawItems = Array.isArray(source)
    ? source
    : typeof source === "string"
      ? source.split(",")
      : [];

  const collected = [];
  const seen = new Set();

  for (const rawItem of rawItems) {
    for (const part of String(rawItem || "").split(",")) {
      const upper = part.trim().toUpperCase();
      if (!upper) continue;
      if (upper === "OPEN TO ALL" || upper === "OPEN_TO_ALL") {
        for (const mode of WORK_MODE_ORDER) {
          if (!seen.has(mode)) {
            seen.add(mode);
            collected.push(mode);
          }
        }
        continue;
      }
      const mapped = Object.hasOwn(WORK_MODE_TOKEN_TO_UI, upper)
        ? WORK_MODE_TOKEN_TO_UI[upper]
        : null;
      if (mapped && !seen.has(mapped)) {
        seen.add(mapped);
        collected.push(mapped);
      }
    }
  }

  return collected.length > 0 ? collected : [...defaultModes];
};

export const mapWorkModesToBackend = (workModes, { type = "job" } = {}) => {
  const onsiteCode = type === "internship" ? "ONSITE" : "WORK_FROM_OFFICE";
  const uiModes = mapWorkModesToFrontend(workModes);
  const backendModes = uiModes.map((mode) => {
    if (mode === "Remote") return "REMOTE";
    if (mode === "Hybrid") return "HYBRID";
    return onsiteCode;
  });

  return {
    workModes: backendModes,
    workMode: backendModes.join(", "),
  };
};

export const toggleWorkModeSelection = (selectedModes, modeId) => {
  const current = Array.isArray(selectedModes) ? selectedModes : [];
  const exists = current.includes(modeId);
  const next = exists
    ? current.filter((item) => item !== modeId)
    : [...current, modeId];

  return WORK_MODE_ORDER.filter((mode) => next.includes(mode));
};

export const mapWorkModeToBackend = (workMode) => {
  if (workMode === "Open to all") return "REMOTE";
  if (Array.isArray(workMode) || String(workMode || "").includes(",")) {
    const { workMode: joined } = mapWorkModesToBackend(workMode, { type: "job" });
    return joined || "WORK_FROM_OFFICE";
  }
  if (workMode === "Remote" || workMode === "REMOTE") return "REMOTE";
  if (workMode === "Hybrid" || workMode === "HYBRID") return "HYBRID";
  return "WORK_FROM_OFFICE";
};

export const mapWorkModeToFrontend = (workMode, workModes) => {
  const modes = mapWorkModesToFrontend(workMode, workModes, ["On-site"]);
  return modes.join(", ");
};

export const sanitizeHtml = (htmlStr) => {
  if (!htmlStr || typeof htmlStr !== "string") return htmlStr || "";
  const trimmed = htmlStr.trim();
  if (trimmed === "<p></p>" || trimmed === "<p><br></p>") return "";
  return sanitizeDomHtml(trimmed);
};

export const cleanSingleText = (htmlStr) => {
  if (!htmlStr || typeof htmlStr !== "string") return htmlStr || "";
  return sanitizeHtml(htmlStr);
};

export const hasRichTextContent = (htmlStr) => {
  const cleaned = cleanSingleText(htmlStr);
  return stripHtmlTags(cleaned)
    .replace(/&nbsp;|&#160;/gi, " ")
    .trim().length > 0;
};

export const skillsArrayToRichText = (skills) => {
  if (!Array.isArray(skills)) return "";
  const items = skills
    .map((skill) => String(skill || "").replace(/<[^>]*>/g, "").trim())
    .filter(Boolean);
  if (!items.length) return "";

  const escapeHtml = (value) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
};

export const richTextToSkillsArray = (htmlStr) => {
  if (!htmlStr || typeof htmlStr !== "string") return [];
  const cleaned = cleanSingleText(htmlStr);
  const text = stripHtmlTags(cleaned, {
    newlineTags: new Set(["li", "p", "div", "br", "h1", "h2", "h3", "h4", "h5", "h6"]),
  });
  return Array.from(
    new Set(
      text
        .replace(/&nbsp;|&#160;/gi, " ")
        .split(/\n+/)
        .map((item) => item.replace(/\uFFFC/g, "").trim())
        .filter(Boolean),
    ),
  );
};

export const cleanArrayText = (val, defaultVal) => {
  if (!val) return [defaultVal];
  if (Array.isArray(val)) {
    const cleaned = val.map(sanitizeHtml).filter(Boolean);
    return cleaned.length ? cleaned : [defaultVal];
  }
  if (typeof val === "string" && val.trim()) {
    const sanitized = sanitizeHtml(val);
    return sanitized ? [sanitized] : [defaultVal];
  }
  return [defaultVal];
};

export const cleanItemStr = (val) => {
  if (Array.isArray(val)) {
    return val
      .map((s) => (typeof s === "string" ? stripHtmlTags(s).trim() : s))
      .filter(Boolean)
      .join("\n");
  }
  if (typeof val === "string" && val.trim()) {
    if (val.includes("<p>") || val.includes("<li>")) {
      return val
        .split(/<\/(?:p|li)>/i)
        .map((s) => stripHtmlTags(s).trim())
        .filter(Boolean)
        .join("\n");
    }
    return val;
  }
  return "";
};

export const joinArr = (primary, fallback) => {
  return cleanItemStr(primary) || cleanItemStr(fallback) || "";
};

export const formatDeadlineDate = (deadlineVal) => {
  if (!deadlineVal) return "";
  try {
    return new Date(deadlineVal).toISOString().split("T")[0];
  } catch {
    return String(deadlineVal).split("T")[0];
  }
};

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

export const isObjectIdString = (val) =>
  typeof val === "string" && OBJECT_ID_PATTERN.test(val.trim());

/**
 * Resolves the MongoDB ObjectId for a job response/record without picking custom jobId codes like "HSPJ64".
 */
export const resolveJobObjectId = (editingJobId, rawData = {}) => {
  const candidates = [
    editingJobId,
    rawData?.jobObjectId,
    rawData?._id,
    rawData?.id,
    rawData?.job?._id,
    rawData?.job?.id,
  ];
  const objectIdMatch = candidates.find(isObjectIdString);
  if (objectIdMatch) {
    return objectIdMatch.trim();
  }
  if (isObjectIdString(rawData?.jobId)) {
    return rawData.jobId.trim();
  }
  return candidates.find((val) => typeof val === "string" && val.trim() !== "")?.trim() || null;
};

export const MAX_OPENINGS = 100000;
export const MAX_OPENINGS_LENGTH = String(MAX_OPENINGS).length;
export const MAX_OPENINGS_ERROR = "Number of Openings cannot exceed 100,000.";

export const sanitizeOpeningsInput = (value) =>
  String(value ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "")
    .slice(0, MAX_OPENINGS_LENGTH);

export const getOpeningsError = (value) => {
  if (!value || Number(value) <= 0) {
    return "Number of Openings must be at least 1.";
  }
  if (!Number.isInteger(Number(value)) || Number(value) > MAX_OPENINGS) {
    return MAX_OPENINGS_ERROR;
  }
  return "";
};
export const getExperienceError = (value) => {
  const experience = String(value || "").trim();

  if (!experience) {
    return "Experience Level is required.";
  }

  if (experience.length > 50) {
    return "Experience Level cannot exceed 50 characters.";
  }

  return "";
};

export const normalizeOpeningsPayload = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(MAX_OPENINGS, Math.trunc(parsed));
};

export const getOpportunityApiError = (res, fallback = "An error occurred. Please try again.") => {
  const rawErrors =
    Array.isArray(res?.fieldErrors) && res.fieldErrors.length > 0
      ? res.fieldErrors
      : Array.isArray(res?.errors) && res.errors.length > 0
        ? res.errors
        : null;
  const firstErr = rawErrors?.[0];
  if (typeof firstErr === "string" && firstErr.trim()) return firstErr;
  if (firstErr && typeof firstErr === "object" && typeof firstErr.message === "string" && firstErr.message.trim()) {
    return firstErr.message;
  }
  return res?.message || res?.error?.message || fallback;
};

export const getLocalDateString = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const resolveFreeActiveDays = (freeJobPost) => {
  const raw = Number(freeJobPost?.postLiveDuration);
  return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 30;
};

export const getMaxFreeDeadlineDate = (activeDays, baseDate = new Date()) => {
  const days = Number.isFinite(Number(activeDays)) && Number(activeDays) > 0
    ? Math.trunc(Number(activeDays))
    : 30;
  const maxDate = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + days
  );
  return getLocalDateString(maxDate);
};

export const isDeadlineWithinFreeLimit = (deadlineStr, activeDays, baseDate = new Date()) => {
  if (!deadlineStr) return true;
  const normalized = String(deadlineStr).split("T")[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return true;
  return normalized <= getMaxFreeDeadlineDate(activeDays, baseDate);
};

export const getFreeDeadlineConfig = ({ isManagedHiring, postingPlan, freeJobPost }) => {
  const isFreeDeadlineLimited = !isManagedHiring && postingPlan === "free";
  const freeActiveDays = resolveFreeActiveDays(freeJobPost);
  return {
    isFreeDeadlineLimited,
    freeActiveDays,
    minDeadlineDate: getLocalDateString(),
    maxDeadlineDate: isFreeDeadlineLimited ? getMaxFreeDeadlineDate(freeActiveDays) : undefined,
  };
};

export const getFreeDeadlineError = (deadline, { isFreeDeadlineLimited, freeActiveDays }) => {
  if (isFreeDeadlineLimited && deadline && !isDeadlineWithinFreeLimit(deadline, freeActiveDays)) {
    return `Free plan application deadline cannot exceed ${freeActiveDays} days from today.`;
  }
  return "";
};
