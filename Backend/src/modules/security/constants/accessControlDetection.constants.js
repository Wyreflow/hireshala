import {
  SECURITY_CATEGORIES,
  SECURITY_SEVERITIES,
} from "./security.constants.js";

export const ACCESS_CONTROL_WINDOW_SECONDS = 15 * 60; // 15 minutes
export const ACCESS_CONTROL_DEDUP_COOLDOWN_SECONDS = 5 * 60; // 5 minutes

export const ACCESS_CONTROL_THRESHOLDS = Object.freeze({
  RBAC_DENIAL_MEDIUM: 3,
  RBAC_DENIAL_HIGH: 8,
  RBAC_PRIVILEGED_ABUSE_HIGH: 2,
  RBAC_SUBADMIN_DISTINCT_MODULES: 3,

  IDOR_OWNERSHIP_MEDIUM: 3,
  IDOR_OWNERSHIP_HIGH: 6,
  IDOR_DISTINCT_TARGETS_HIGH: 4,
  IDOR_DISTINCT_TYPES_HIGH: 2,

  CROSS_TENANT_ATTEMPT_HIGH: 2,
  CROSS_TENANT_DISTINCT_TENANTS: 2,

  CSRF_UNTRUSTED_ORIGIN_MEDIUM: 2,
  CSRF_UNTRUSTED_ORIGIN_HIGH: 5,
  CSRF_MISSING_ORIGIN_LOW: 5,
  CSRF_MISSING_ORIGIN_MEDIUM: 10,
});

export const ACCESS_CONTROL_REDIS_KEYS = Object.freeze({
  RBAC_DENIAL: "sec:detect:ac:rbac_fail",
  RBAC_PRIVILEGED: "sec:detect:ac:priv_fail",
  SUBADMIN_MODULES: "sec:detect:ac:subadmin_mods",

  IDOR_FAIL: "sec:detect:ac:idor_fail",
  IDOR_TARGETS: "sec:detect:ac:idor_targets",
  IDOR_TYPES: "sec:detect:ac:idor_types",

  CROSS_TENANT_FAIL: "sec:detect:ac:tenant_fail",
  CROSS_TENANT_TARGETS: "sec:detect:ac:tenant_targets",

  CSRF_UNTRUSTED: "sec:detect:ac:csrf_untrusted",
  CSRF_MISSING: "sec:detect:ac:csrf_missing",
});

export const ACCESS_CONTROL_RULES = Object.freeze({
  RBAC_DENIAL_BURST: {
    ruleId: "RULE_RBAC_DENIAL_BURST",
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "RBAC_PERMISSION_DENIED_BURST",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
  },
  RBAC_PRIVILEGED_ESCALATION: {
    ruleId: "RULE_RBAC_PRIVILEGED_ESCALATION",
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "RBAC_PRIVILEGED_PORTAL_ABUSE",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
  },
  RBAC_SUBADMIN_BOUNDARY_PROBE: {
    ruleId: "RULE_RBAC_SUBADMIN_BOUNDARY_PROBE",
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "RBAC_SUBADMIN_SCOPE_PROBE",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
  },
  IDOR_OWNERSHIP_VIOLATION: {
    ruleId: "RULE_IDOR_OWNERSHIP_VIOLATION",
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "RBAC_IDOR_OWNERSHIP_VIOLATION",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
  },
  IDOR_RESOURCE_ENUMERATION: {
    ruleId: "RULE_IDOR_RESOURCE_ENUMERATION",
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "RBAC_RESOURCE_ENUMERATION",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
  },
  CROSS_TENANT_ATTEMPT: {
    ruleId: "RULE_TENANT_CROSS_ORG_ACCESS",
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "RBAC_CROSS_TENANT_ATTEMPT",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
  },
  CSRF_ORIGIN_FAILURE_BURST: {
    ruleId: "RULE_CSRF_ORIGIN_FAILURE_BURST",
    category: SECURITY_CATEGORIES.INJECTION,
    eventType: "CSRF_ORIGIN_VALIDATION_FAILED",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
  },
});

export const PRIVILEGED_ADMIN_MODULES = new Set([
  "roles-and-permissions",
  "audit-logs",
  "settings",
  "manager-management",
  "payment-management",
  "recruiter-account-management",
  "content-management",
]);
