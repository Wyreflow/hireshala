export { HIRING_MODEL_OPTIONS, HIRING_MODEL_LABELS } from "../../../constants/managedHiring";

export const STATUS_OPTIONS = [
  { value: "NEW", label: "New" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const STATUS_LABELS = Object.fromEntries(
  STATUS_OPTIONS.map((option) => [option.value, option.label])
);

export const STATUS_BADGE_CLASSES = {
  NEW: "bg-blue-50 text-blue-600 border-blue-200",
  CONTACTED: "bg-indigo-50 text-indigo-600 border-indigo-200",
  IN_PROGRESS: "bg-amber-50 text-amber-600 border-amber-200",
  COMPLETED: "bg-emerald-50 text-emerald-600 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-600 border-rose-200",
};

export const HIRING_TYPE_LABELS = {
  FULL_TIME: "Full-time",
  INTERNSHIP: "Internship",
  CONTRACT: "Contract",
  PART_TIME: "Part-time",
};

export const WORK_LOCATION_LABELS = {
  ONSITE: "Onsite",
  HYBRID: "Hybrid",
  REMOTE: "Remote",
};

export const EXPERIENCE_LABELS = {
  FRESHER: "Fresher",
  "1-2_YEARS": "1–2 years",
  "2-5_YEARS": "2–5 years",
  "5_PLUS_YEARS": "5+ years",
};

export const TIMELINE_LABELS = {
  WITHIN_7_DAYS: "Within 7 days",
  WITHIN_15_DAYS: "Within 15 days",
  WITHIN_30_DAYS: "Within 30 days",
  MORE_THAN_30_DAYS: "More than 30 days",
};

export const CANDIDATE_TYPE_LABELS = {
  FRESHER: "Fresher",
  EXPERIENCED: "Experienced",
  BOTH: "Both",
};
