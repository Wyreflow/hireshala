import { RISK_LEVELS, SECURITY_CATEGORIES, SECURITY_SEVERITIES } from "./security.constants.js";

export const RISK_SCORING_VERSION = 1;

export const RISK_SCORING_WINDOW_SECONDS = 30 * 60; // 30 minutes sliding bucketed window
export const RISK_BUCKET_SECONDS = 5 * 60; // 5-minute time buckets
export const RISK_REDIS_TTL_SECONDS = 35 * 60; // Window + buffer cleanup TTL
export const RISK_IDEMPOTENCY_TTL_SECONDS = 35 * 60;
export const RISK_ACTIVE_BUCKET_COUNT = 6; // 6 x 5m = 30m

// Linear/stepped decay multipliers by bucket age (0 = current 0-5m bucket)
export const RISK_DECAY_WEIGHTS = Object.freeze([1.0, 0.85, 0.7, 0.5, 0.35, 0.2]);

export const RISK_LEVEL_THRESHOLDS = Object.freeze([
  { level: RISK_LEVELS.CRITICAL, minScore: 80 },
  { level: RISK_LEVELS.HIGH, minScore: 60 },
  { level: RISK_LEVELS.ELEVATED, minScore: 40 },
  { level: RISK_LEVELS.GUARDED, minScore: 20 },
  { level: RISK_LEVELS.LOW, minScore: 0 },
]);

export const RISK_ESCALATION_CONFIG = Object.freeze({
  MIN_ESCALATION_SCORE: 40, // ELEVATED+
  MIN_REESCALATION_SCORE: 40,
  REESCALATION_COOLDOWN_AFTER_RESOLVED_SECONDS: 30 * 60, // 30m unless HIGH/CRITICAL
  FALSE_POSITIVE_SUPPRESS_SECONDS: 6 * 60 * 60, // 6h suppression unless CRITICAL >= 80
});

export const RISK_SCOPES = Object.freeze({
  ACTOR: "actor",
  IP: "ip",
  RESOURCE: "resource",
  SESSION: "session",
  ACTOR_IP: "actor_ip",
});

export const RISK_REDIS_PREFIX = "sec:risk:v1";

export const RISK_REDIS_KEYS = Object.freeze({
  eventIdempotency: (eventHash) => `${RISK_REDIS_PREFIX}:evt:${eventHash}`,
  scopeBucket: (scopeType, scopeHash, bucketId) =>
    `${RISK_REDIS_PREFIX}:s:${scopeType}:${scopeHash}:b:${bucketId}`,
  escalationState: (dedupKey) => `${RISK_REDIS_PREFIX}:esc:${dedupKey}`,
});

/**
 * Signal contribution definitions mapped directly to Tasks 4-7B rule IDs and
 * existing category fallbacks.
 *
 * `weight`: base contribution per fresh bucket occurrence.
 * `maxWindowTotal`: cap on total points this single rule can contribute across the 30m window
 * so repeated identical noise cannot trivially escalate to CRITICAL without diverse signals.
 */
export const RISK_SIGNAL_RULES = Object.freeze({
  // Task 4: Authentication brute force & spray
  RULE_AUTH_ACCOUNT_BRUTE_FORCE: {
    weight: 26,
    maxWindowTotal: 42,
    family: "AUTH_BRUTE_FORCE",
    explanation: "Repeated failed logins targeting a single account",
  },
  RULE_AUTH_SOURCE_BRUTE_FORCE: {
    weight: 24,
    maxWindowTotal: 40,
    family: "AUTH_BRUTE_FORCE",
    explanation: "Repeated failed logins originating from one IP",
  },
  RULE_AUTH_DISTRIBUTED_TARGETING: {
    weight: 34,
    maxWindowTotal: 55,
    family: "AUTH_DISTRIBUTED",
    explanation: "Multiple distinct IPs failing login for one account",
  },
  RULE_AUTH_PASSWORD_SPRAY: {
    weight: 36,
    maxWindowTotal: 58,
    family: "AUTH_SPRAY",
    explanation: "Single IP probing multiple distinct accounts",
  },
  RULE_AUTH_SUCCESS_AFTER_FAILURES: {
    weight: 42,
    maxWindowTotal: 60,
    family: "AUTH_COMPROMISE",
    explanation: "Successful authentication shortly after brute-force failures",
  },

  // Task 4: OTP abuse
  RULE_OTP_VERIFY_FAIL_BURST: {
    weight: 24,
    maxWindowTotal: 40,
    family: "OTP_ABUSE",
    explanation: "Burst of incorrect OTP verification attempts",
  },
  RULE_OTP_LOCKOUT_EXCEEDED: {
    weight: 35,
    maxWindowTotal: 55,
    family: "OTP_ABUSE",
    explanation: "Maximum OTP verification attempt threshold reached",
  },
  RULE_OTP_EXPIRED_ATTEMPTS: {
    weight: 12,
    maxWindowTotal: 26,
    family: "OTP_LOW",
    explanation: "Repeated verification against expired OTPs",
  },
  RULE_OTP_GENERATION_ABUSE: {
    weight: 25,
    maxWindowTotal: 45,
    family: "OTP_ABUSE",
    explanation: "Excessive OTP generation or resend cooldown abuse",
  },
  RULE_OTP_MULTI_CONTACT_ABUSE: {
    weight: 36,
    maxWindowTotal: 58,
    family: "OTP_SPRAY",
    explanation: "Multiple accounts targeted via OTP from one source",
  },
  RULE_OTP_AUTOMATION_BURST: {
    weight: 36,
    maxWindowTotal: 58,
    family: "OTP_ABUSE",
    explanation: "High-velocity automated OTP verification burst",
  },

  // Task 4: Session & JWT replay/reuse
  RULE_SESSION_REFRESH_REPLAY: {
    weight: 68,
    maxWindowTotal: 90,
    family: "SESSION_REPLAY",
    explanation: "Confirmed refresh token replay outside concurrent grace window",
  },
  RULE_SESSION_CONCURRENT_REFRESH_RACE: {
    weight: 8,
    maxWindowTotal: 16,
    family: "SESSION_RACE",
    explanation: "Multi-tab concurrent refresh within grace window",
  },
  RULE_SESSION_REVOKED_REFRESH_REUSE: {
    weight: 44,
    maxWindowTotal: 68,
    family: "SESSION_REVOKE_ABUSE",
    explanation: "Reuse attempt of previously revoked refresh token",
  },
  RULE_SESSION_REVOKED_ACCESS: {
    weight: 28,
    maxWindowTotal: 48,
    family: "SESSION_REVOKE_ABUSE",
    explanation: "Access attempts against a revoked admin/subadmin session",
  },
  RULE_JWT_INVALID_SIGNATURE_BURST: {
    weight: 26,
    maxWindowTotal: 46,
    family: "JWT_ABUSE",
    explanation: "Repeated invalid or malformed access JWT submissions",
  },
  RULE_JWT_EXPIRED_REFRESH_LOOP: {
    weight: 10,
    maxWindowTotal: 22,
    family: "SESSION_RACE",
    explanation: "Persistent refresh loop using expired refresh tokens",
  },

  // Task 5: RBAC, IDOR, Cross-Tenant & CSRF
  RULE_RBAC_DENIAL_BURST: {
    weight: 24,
    maxWindowTotal: 44,
    family: "RBAC_VIOLATION",
    explanation: "Repeated authorization permission denials",
  },
  RULE_RBAC_PRIVILEGED_PORTAL_ABUSE: {
    weight: 42,
    maxWindowTotal: 66,
    family: "RBAC_ESCALATION",
    explanation: "Unauthorized access targeting privileged admin modules",
  },
  RULE_RBAC_SUBADMIN_BOUNDARY_PROBE: {
    weight: 30,
    maxWindowTotal: 52,
    family: "RBAC_PROBE",
    explanation: "Sub-admin probing multiple ungranted administrative modules",
  },
  RULE_IDOR_OWNERSHIP_VIOLATION: {
    weight: 28,
    maxWindowTotal: 48,
    family: "IDOR",
    explanation: "Repeated ownership violations accessing another user's resource",
  },
  RULE_IDOR_RESOURCE_ENUMERATION: {
    weight: 40,
    maxWindowTotal: 65,
    family: "RESOURCE_ENUM",
    explanation: "High-cardinality unauthorized resource ID probing",
  },
  RULE_TENANT_CROSS_ORG_ACCESS: {
    weight: 42,
    maxWindowTotal: 68,
    family: "CROSS_TENANT",
    explanation: "Cross-tenant access attempt across company or manager boundaries",
  },
  RULE_CSRF_ORIGIN_FAILURE_BURST: {
    weight: 26,
    maxWindowTotal: 46,
    family: "CSRF_ORIGIN",
    explanation: "Repeated requests from untrusted or suspicious origins",
  },

  // Task 6: Application Attack, Upload & SSRF
  APP_NOSQL_OPERATOR_REJECTED: {
    weight: 34,
    maxWindowTotal: 60,
    family: "INJECTION",
    explanation: "MongoDB operator or bracket injection rejected",
  },
  APP_PROTOTYPE_POLLUTION_REJECTED: {
    weight: 46,
    maxWindowTotal: 75,
    family: "INJECTION",
    explanation: "Prototype pollution payload rejected",
  },
  APP_SQL_INJECTION_INDICATOR: {
    weight: 30,
    maxWindowTotal: 55,
    family: "INJECTION",
    explanation: "SQL injection indicator detected in input",
  },
  APP_COMMAND_INJECTION_INDICATOR: {
    weight: 42,
    maxWindowTotal: 70,
    family: "INJECTION",
    explanation: "OS command injection indicator detected",
  },
  APP_TEMPLATE_OR_JS_INJECTION: {
    weight: 34,
    maxWindowTotal: 60,
    family: "INJECTION",
    explanation: "Server template or JavaScript injection indicator",
  },
  APP_XSS_INDICATOR: {
    weight: 32,
    maxWindowTotal: 58,
    family: "INJECTION",
    explanation: "Cross-site scripting payload indicator",
  },
  APP_PATH_TRAVERSAL_INDICATOR: {
    weight: 34,
    maxWindowTotal: 60,
    family: "INJECTION",
    explanation: "Path traversal attempt detected",
  },
  APP_REQUEST_MANIPULATION: {
    weight: 18,
    maxWindowTotal: 38,
    family: "MANIPULATION",
    explanation: "Malformed payload or HTTP parameter pollution indicator",
  },
  APP_UPLOAD_SUSPICIOUS_FILENAME: {
    weight: 30,
    maxWindowTotal: 54,
    family: "UPLOAD",
    explanation: "Suspicious upload filename or traversal pattern",
  },
  APP_UPLOAD_MIME_MISMATCH: {
    weight: 42,
    maxWindowTotal: 70,
    family: "UPLOAD",
    explanation: "Uploaded file magic-bytes mismatched declared MIME type",
  },
  APP_UPLOAD_INVALID_CONTENT: {
    weight: 28,
    maxWindowTotal: 52,
    family: "UPLOAD",
    explanation: "Invalid or potentially hazardous upload content rejected",
  },
  APP_SSRF_RESTRICTED_TARGET: {
    weight: 48,
    maxWindowTotal: 78,
    family: "SSRF",
    explanation: "External URL fetch targeted private, loopback, or cloud metadata host",
  },
  APP_SSRF_REDIRECT_ABUSE: {
    weight: 32,
    maxWindowTotal: 56,
    family: "SSRF",
    explanation: "External URL fetch exceeded redirect limit",
  },

  // Task 7: GeoIP & Device anomalies
  RULE_GEO_NEW_COUNTRY: {
    weight: 12,
    maxWindowTotal: 22,
    family: "GEO_ANOMALY",
    explanation: "Login from previously unseen country",
  },
  RULE_GEO_COUNTRY_CHANGE: {
    weight: 26,
    maxWindowTotal: 42,
    family: "GEO_ANOMALY",
    explanation: "Rapid country shift between authenticated logins",
  },
  RULE_GEO_IMPOSSIBLE_TRAVEL: {
    weight: 38,
    maxWindowTotal: 60,
    family: "GEO_ANOMALY",
    explanation: "Approximate distance/time implies implausible travel speed",
  },
  RULE_GEO_UNUSUAL_NETWORK: {
    weight: 15,
    maxWindowTotal: 26,
    family: "GEO_ANOMALY",
    explanation: "Transition from residential network to hosting ASN",
  },
  RULE_GEO_REPEATED_ANOMALY: {
    weight: 40,
    maxWindowTotal: 62,
    family: "GEO_ANOMALY",
    explanation: "Repeated geographic login anomalies within 24h",
  },
  RULE_DEVICE_FIRST_SEEN: {
    weight: 10,
    maxWindowTotal: 18,
    family: "DEVICE_ANOMALY",
    explanation: "First-seen browser/OS profile fingerprint",
  },
  RULE_DEVICE_BROWSER_CHANGE: {
    weight: 14,
    maxWindowTotal: 24,
    family: "DEVICE_ANOMALY",
    explanation: "Browser family transition on authenticated login",
  },
  RULE_DEVICE_OS_CHANGE: {
    weight: 22,
    maxWindowTotal: 36,
    family: "DEVICE_ANOMALY",
    explanation: "Operating system transition on authenticated login",
  },
  RULE_DEVICE_CATEGORY_CHANGE: {
    weight: 24,
    maxWindowTotal: 38,
    family: "DEVICE_ANOMALY",
    explanation: "Device category shift (e.g. desktop to mobile)",
  },
  RULE_DEVICE_LOCATION_COMBINATION: {
    weight: 38,
    maxWindowTotal: 56,
    family: "DEVICE_GEO_COMBO",
    explanation: "Simultaneous unseen device profile and new location",
  },
  RULE_DEVICE_REPEATED_CHANGES: {
    weight: 36,
    maxWindowTotal: 58,
    family: "DEVICE_ANOMALY",
    explanation: "High device-profile churn within 24h",
  },
});

export const ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS = Object.freeze({
  HIGH_PRIVILEGE_ACTION_WEIGHT: 22,
  MEDIUM_SENSITIVE_ACTION_WEIGHT: 12,
  LOW_ROUTINE_ACTION_WEIGHT: 4,
  REJECTED_ACTION_WEIGHT: 26,
  FAILED_ACTION_WEIGHT: 18,
  MAX_ADMIN_SINGLE_RULE_TOTAL: 45,
});

export const CATEGORY_SEVERITY_FALLBACK_WEIGHTS = Object.freeze({
  [SECURITY_CATEGORIES.AUTH]: { LOW: 12, MEDIUM: 24, HIGH: 38, CRITICAL: 55, maxWindowTotal: 65 },
  [SECURITY_CATEGORIES.OTP]: { LOW: 12, MEDIUM: 24, HIGH: 36, CRITICAL: 52, maxWindowTotal: 60 },
  [SECURITY_CATEGORIES.SESSION]: { LOW: 10, MEDIUM: 26, HIGH: 42, CRITICAL: 68, maxWindowTotal: 80 },
  [SECURITY_CATEGORIES.RBAC]: { LOW: 14, MEDIUM: 24, HIGH: 40, CRITICAL: 60, maxWindowTotal: 70 },
  [SECURITY_CATEGORIES.INJECTION]: { LOW: 18, MEDIUM: 32, HIGH: 46, CRITICAL: 65, maxWindowTotal: 78 },
  [SECURITY_CATEGORIES.RATE_LIMIT]: { LOW: 10, MEDIUM: 22, HIGH: 35, CRITICAL: 50, maxWindowTotal: 55 },
  [SECURITY_CATEGORIES.PAYMENT]: { LOW: 15, MEDIUM: 30, HIGH: 50, CRITICAL: 72, maxWindowTotal: 82 },
  [SECURITY_CATEGORIES.WEBHOOK]: { LOW: 15, MEDIUM: 30, HIGH: 48, CRITICAL: 70, maxWindowTotal: 80 },
  [SECURITY_CATEGORIES.UPLOAD]: { LOW: 14, MEDIUM: 28, HIGH: 42, CRITICAL: 62, maxWindowTotal: 72 },
  [SECURITY_CATEGORIES.SSRF]: { LOW: 18, MEDIUM: 32, HIGH: 48, CRITICAL: 70, maxWindowTotal: 82 },
  [SECURITY_CATEGORIES.DATA_EXPORT]: { LOW: 10, MEDIUM: 20, HIGH: 34, CRITICAL: 50, maxWindowTotal: 55 },
  [SECURITY_CATEGORIES.INTEGRITY]: { LOW: 25, MEDIUM: 40, HIGH: 60, CRITICAL: 85, maxWindowTotal: 95 },
});

// Aliases mapping minor naming variants to canonical rule entries
export const RULE_ID_ALIASES = Object.freeze({
  RULE_RBAC_PRIVILEGED_ESCALATION: "RULE_RBAC_PRIVILEGED_PORTAL_ABUSE",
  RULE_SESSION_REVOKED_ACCESS_ATTEMPT: "RULE_SESSION_REVOKED_ACCESS",
});

export const CORRELATION_RULES = Object.freeze({
  AUTH_FAIL_THEN_SUCCESS: {
    id: "CORR_AUTH_FAIL_THEN_SUCCESS",
    bonus: 20,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "Repeated failed login signals followed by successful login in same scope",
  },
  OTP_PLUS_AUTH: {
    id: "CORR_OTP_PLUS_AUTH",
    bonus: 18,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "OTP abuse combined with authentication threat in same scope",
  },
  REFRESH_REPLAY_CLUSTER: {
    id: "CORR_REFRESH_REPLAY_CLUSTER",
    bonus: 25,
    minSeverity: SECURITY_SEVERITIES.CRITICAL,
    explanation: "Refresh-token replay or revoked reuse paired with session/JWT abuse",
  },
  RBAC_PLUS_ENUMERATION: {
    id: "CORR_RBAC_PLUS_ENUMERATION",
    bonus: 18,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "RBAC permission denials combined with resource/module probing",
  },
  IDOR_PLUS_CROSS_TENANT: {
    id: "CORR_IDOR_PLUS_CROSS_TENANT",
    bonus: 22,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "IDOR ownership probing combined with cross-tenant access attempts",
  },
  INJECTION_PLUS_SSRF_OR_UPLOAD: {
    id: "CORR_INJECTION_PLUS_SSRF_OR_UPLOAD",
    bonus: 24,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "Application injection combined with suspicious upload or SSRF activity",
  },
  GEO_DEVICE_PLUS_AUTH: {
    id: "CORR_GEO_DEVICE_PLUS_AUTH",
    bonus: 20,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "Geographic or device anomaly paired with suspicious auth/OTP/session signal",
  },
  ADMIN_PRIVILEGE_ESCALATION_BURST: {
    id: "CORR_ADMIN_PRIVILEGE_ESCALATION_BURST",
    bonus: 20,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "Cluster of sensitive admin privilege, status, or rejected actions",
  },
  MULTI_SIGNAL_HIGH_BURST: {
    id: "CORR_MULTI_SIGNAL_HIGH_BURST",
    bonus: 18,
    minSeverity: SECURITY_SEVERITIES.HIGH,
    explanation: "Three or more distinct high-impact security categories active in a short window",
  },
});
