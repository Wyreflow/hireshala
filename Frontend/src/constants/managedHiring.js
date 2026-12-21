export const HIRING_MODEL_OPTIONS = Object.freeze([
  { value: "PERMANENT_RECRUITMENT", label: "Permanent Recruitment – 12%" },
  { value: "BULK_HIRING", label: "Bulk Hiring – ₹6,000 per joining" },
  { value: "EXECUTIVE_SEARCH", label: "Executive Search – 20%" },
  { value: "RPO", label: "RPO – Custom Pricing" },
]);

export const HIRING_MODEL_LABELS = Object.freeze(
  Object.fromEntries(HIRING_MODEL_OPTIONS.map(({ value, label }) => [value, label]))
);

export const HIRING_MODEL_VALUE_BY_LABEL = Object.freeze(
  Object.fromEntries(HIRING_MODEL_OPTIONS.map(({ value, label }) => [label, value]))
);
