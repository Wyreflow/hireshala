import { SECURITY_CATEGORIES, SECURITY_SEVERITIES } from "./security.constants.js";

export const APP_ATTACK_LIMITS = Object.freeze({
  MAX_INSPECTION_DEPTH: 8,
  MAX_INSPECTED_NODES: 250,
  MAX_STRING_INSPECT_LENGTH: 4096,
  MAX_BODY_APPROX_BYTES: 32768,
  MAX_DECODE_PASSES: 2,
  MAX_QUERY_PARAM_POLLUTION_KEYS: 25,
  MAX_PARAM_ARRAY_LENGTH: 15,
  MAX_FINDINGS_PER_REQUEST: 5,
  EVIDENCE_SNIPPET_MAX_LEN: 96,
  MAX_FILENAME_LENGTH: 180,
});

export const APP_ATTACK_THRESHOLDS = Object.freeze({
  WINDOW_SECONDS: 15 * 60, // 15 minutes
  DEDUP_COOLDOWN_SECONDS: 5 * 60, // 5 minutes
  REPEATED_ATTACK_ESCALATION_COUNT: 5,
  REPEATED_UPLOAD_ANOMALY_COUNT: 3,
  REPEATED_MANIPULATION_ESCALATION_COUNT: 5,
});

export const APP_ATTACK_REDIS_PREFIX = "sec:detect:app";

export const APP_ATTACK_REDIS_KEYS = Object.freeze({
  actorRuleCount: (ruleId, correlationKey) =>
    `${APP_ATTACK_REDIS_PREFIX}:cnt:${ruleId}:${correlationKey}`,
  dedup: (ruleId, correlationKey, detailHash) =>
    `${APP_ATTACK_REDIS_PREFIX}:dedup:${ruleId}:${correlationKey}:${detailHash}`,
});

export const APP_ATTACK_RULES = Object.freeze({
  NOSQL_OPERATOR_REJECTED: {
    ruleId: "APP_NOSQL_OPERATOR_REJECTED",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "NOSQL_OPERATOR_INJECTION",
    eventType: "NOSQL_INJECTION_ATTEMPT",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 55,
    escalatedRiskScore: 78,
  },
  PROTOTYPE_POLLUTION_REJECTED: {
    ruleId: "APP_PROTOTYPE_POLLUTION_REJECTED",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "PROTOTYPE_POLLUTION",
    eventType: "PROTOTYPE_POLLUTION_ATTEMPT",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 75,
    escalatedRiskScore: 85,
  },
  SQL_INJECTION_INDICATOR: {
    ruleId: "APP_SQL_INJECTION_INDICATOR",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "SQL_INJECTION",
    eventType: "SQL_INJECTION_INDICATOR",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 50,
    escalatedRiskScore: 75,
  },
  COMMAND_INJECTION_INDICATOR: {
    ruleId: "APP_COMMAND_INJECTION_INDICATOR",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "COMMAND_INJECTION",
    eventType: "COMMAND_INJECTION_INDICATOR",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 70,
    escalatedRiskScore: 85,
  },
  TEMPLATE_OR_JS_INJECTION_INDICATOR: {
    ruleId: "APP_TEMPLATE_OR_JS_INJECTION",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "TEMPLATE_JS_INJECTION",
    eventType: "TEMPLATE_OR_JS_INJECTION_INDICATOR",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 55,
    escalatedRiskScore: 78,
  },
  XSS_ATTACK_INDICATOR: {
    ruleId: "APP_XSS_INDICATOR",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "XSS",
    eventType: "XSS_ATTACK_INDICATOR",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 52,
    escalatedRiskScore: 76,
  },
  PATH_TRAVERSAL_INDICATOR: {
    ruleId: "APP_PATH_TRAVERSAL_INDICATOR",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "PATH_TRAVERSAL",
    eventType: "PATH_TRAVERSAL_INDICATOR",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 55,
    escalatedRiskScore: 78,
  },
  REQUEST_MANIPULATION_INDICATOR: {
    ruleId: "APP_REQUEST_MANIPULATION",
    category: SECURITY_CATEGORIES.INJECTION,
    subcategory: "REQUEST_MANIPULATION",
    eventType: "REQUEST_MANIPULATION_INDICATOR",
    defaultSeverity: SECURITY_SEVERITIES.LOW,
    escalatedSeverity: SECURITY_SEVERITIES.MEDIUM,
    defaultRiskScore: 30,
    escalatedRiskScore: 55,
  },
  UPLOAD_SUSPICIOUS_FILENAME: {
    ruleId: "APP_UPLOAD_SUSPICIOUS_FILENAME",
    category: SECURITY_CATEGORIES.UPLOAD,
    subcategory: "UPLOAD_FILENAME_ANOMALY",
    eventType: "SUSPICIOUS_UPLOAD_FILENAME",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 55,
    escalatedRiskScore: 78,
  },
  UPLOAD_MIME_MISMATCH: {
    ruleId: "APP_UPLOAD_MIME_MISMATCH",
    category: SECURITY_CATEGORIES.UPLOAD,
    subcategory: "UPLOAD_MIME_MISMATCH",
    eventType: "SUSPICIOUS_UPLOAD_MIME_MISMATCH",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 72,
    escalatedRiskScore: 84,
  },
  UPLOAD_INVALID_CONTENT: {
    ruleId: "APP_UPLOAD_INVALID_CONTENT",
    category: SECURITY_CATEGORIES.UPLOAD,
    subcategory: "UPLOAD_INVALID_CONTENT",
    eventType: "SUSPICIOUS_UPLOAD_CONTENT",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 50,
    escalatedRiskScore: 74,
  },
  SSRF_RESTRICTED_TARGET: {
    ruleId: "APP_SSRF_RESTRICTED_TARGET",
    category: SECURITY_CATEGORIES.SSRF,
    subcategory: "SSRF_PRIVATE_OR_RESTRICTED_HOST",
    eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    escalatedSeverity: SECURITY_SEVERITIES.CRITICAL,
    defaultRiskScore: 75,
    escalatedRiskScore: 90,
  },
  SSRF_REDIRECT_ABUSE: {
    ruleId: "APP_SSRF_REDIRECT_ABUSE",
    category: SECURITY_CATEGORIES.SSRF,
    subcategory: "SSRF_REDIRECT_ABUSE",
    eventType: "SSRF_REDIRECT_LIMIT_EXCEEDED",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    escalatedSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 55,
    escalatedRiskScore: 78,
  },
});

/**
 * Rich-text / narrative form fields where benign HTML formatting tags (<p>, <ul>, <li>, <strong>, etc.)
 * are legitimately submitted by recruiters and candidates.
 */
export const RICH_TEXT_FIELD_NAMES = new Set([
  "abouttherole",
  "roleresponsibilities",
  "responsibilities",
  "requirements",
  "qualifications",
  "description",
  "jobdescription",
  "internshipdescription",
  "aboutcompany",
  "companydescription",
  "summary",
  "bio",
  "coverletter",
  "notes",
  "message",
  "answer",
  "projectdescription",
]);
