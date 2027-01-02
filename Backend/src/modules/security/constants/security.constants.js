export const SECURITY_CATEGORIES = Object.freeze({
  AUTH: "AUTH",
  SESSION: "SESSION",
  OTP: "OTP",
  RBAC: "RBAC",
  INJECTION: "INJECTION",
  RATE_LIMIT: "RATE_LIMIT",
  PAYMENT: "PAYMENT",
  WEBHOOK: "WEBHOOK",
  UPLOAD: "UPLOAD",
  SSRF: "SSRF",
  DATA_EXPORT: "DATA_EXPORT",
  INTEGRITY: "INTEGRITY",
});

export const SECURITY_CATEGORY_VALUES = Object.freeze(
  Object.values(SECURITY_CATEGORIES),
);

export const SECURITY_SEVERITIES = Object.freeze({
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
});

export const SECURITY_SEVERITY_VALUES = Object.freeze(
  Object.values(SECURITY_SEVERITIES),
);

export const SECURITY_SEVERITY_RANK = Object.freeze({
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
});

export const RISK_LEVELS = Object.freeze({
  LOW: "LOW",
  GUARDED: "GUARDED",
  ELEVATED: "ELEVATED",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
});

export const RISK_LEVEL_VALUES = Object.freeze(Object.values(RISK_LEVELS));

export const RISK_LEVEL_TO_SEVERITY = Object.freeze({
  LOW: SECURITY_SEVERITIES.LOW,
  GUARDED: SECURITY_SEVERITIES.LOW,
  ELEVATED: SECURITY_SEVERITIES.MEDIUM,
  HIGH: SECURITY_SEVERITIES.HIGH,
  CRITICAL: SECURITY_SEVERITIES.CRITICAL,
});

export const INCIDENT_SOURCES = Object.freeze({
  EVENT_THRESHOLD: "EVENT_THRESHOLD",
  RISK_ESCALATION: "RISK_ESCALATION",
});

export const INCIDENT_SOURCE_VALUES = Object.freeze(Object.values(INCIDENT_SOURCES));

export const SECURITY_PORTALS = Object.freeze({
  STUDENT: "student",
  RECRUITER: "recruiter",
  SUB_ADMIN: "sub_admin",
  MANAGER_PORTAL: "manager_portal",
  PREMIUM_HR_MANAGER_PORTAL: "premium_hr_manager_portal",
  ADMIN: "admin",
  PUBLIC: "public",
});

export const SECURITY_PORTAL_VALUES = Object.freeze(
  Object.values(SECURITY_PORTALS),
);

export const INCIDENT_STATUSES = Object.freeze({
  OPEN: "OPEN",
  INVESTIGATING: "INVESTIGATING",
  MITIGATED: "MITIGATED",
  RESOLVED: "RESOLVED",
  FALSE_POSITIVE: "FALSE_POSITIVE",
});

export const INCIDENT_STATUS_VALUES = Object.freeze(
  Object.values(INCIDENT_STATUSES),
);

export const INVESTIGATION_NOTE_ACTIONS = Object.freeze({
  INCIDENT_CREATED: "INCIDENT_CREATED",
  ASSIGNED: "ASSIGNED",
  STATUS_CHANGED: "STATUS_CHANGED",
  NOTE_ADDED: "NOTE_ADDED",
  LEGAL_HOLD_CHANGED: "LEGAL_HOLD_CHANGED",
  CONTAINMENT_REFERENCED: "CONTAINMENT_REFERENCED",
  RISK_ESCALATED: "RISK_ESCALATED",
  RISK_REESCALATED: "RISK_REESCALATED",
});

export const INVESTIGATION_NOTE_ACTION_VALUES = Object.freeze(
  Object.values(INVESTIGATION_NOTE_ACTIONS),
);

export const RETENTION_DAYS_BY_SEVERITY = Object.freeze({
  LOW: 30,
  MEDIUM: 90,
  HIGH: 365,
  CRITICAL: 730,
});

export const CANONICAL_VERSION = 1;
export const CHECKPOINT_VERSION = 1;
export const GENESIS_HASH = "GENESIS";

export const FORBIDDEN_SECURITY_KEY_PATTERN =
  /^(password|newpassword|confirmpassword|otp|otpcode|token|accesstoken|refreshtoken|idtoken|authorization|cookie|cookies|set-cookie|razorpaysecret|razorpay_signature|key_secret|webhooksecret|secret|rawbody|body)$/i;

export const ALLOWED_CANONICAL_EVENT_FIELDS = Object.freeze([
  "canonicalVersion",
  "eventId",
  "partitionKey",
  "sequence",
  "category",
  "subcategory",
  "eventType",
  "severity",
  "riskScore",
  "incidentId",
  "dedupKey",
  "actor",
  "request",
  "resource",
  "evidence",
  "occurredAt",
]);
