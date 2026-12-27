import { SECURITY_CATEGORIES, SECURITY_SEVERITIES } from "./security.constants.js";

export const DEVICE_CONFIDENCE = Object.freeze({
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
  NONE: "NONE",
});

export const DEVICE_THRESHOLDS = Object.freeze({
  HISTORY_TTL_SECONDS: 30 * 24 * 60 * 60, // 30 days
  REPEATED_WINDOW_SECONDS: 24 * 60 * 60, // 24 hours
  DEDUP_COOLDOWN_SECONDS: 30 * 60, // 30 minutes
  SHORT_TRANSITION_SECONDS: 60 * 60, // 1 hour
  REPEATED_DISTINCT_DEVICES: 4,
  SAFE_MAJOR_VERSION_DELTA: 3, // Routine automatic Chrome/Firefox/Edge major updates
  MAX_STORED_DEVICE_HASHES: 12,
});

export const DEVICE_REDIS_KEYS = Object.freeze({
  userDeviceHistory: (userHash) => `sec:hist:auth:dev:${userHash}`,
  distinctDevices24h: (userHash) => `sec:detect:dev:distinct24:${userHash}`,
  dedup: (ruleId, userHash, detailHash) =>
    `sec:detect:dev:dedup:${ruleId}:${userHash}:${detailHash}`,
});

export const DEVICE_RULES = Object.freeze({
  FIRST_SEEN: {
    ruleId: "RULE_DEVICE_FIRST_SEEN",
    category: SECURITY_CATEGORIES.SESSION,
    subcategory: "DEVICE_FIRST_SEEN",
    eventType: "DEVICE_FIRST_SEEN",
    defaultSeverity: SECURITY_SEVERITIES.LOW,
    defaultRiskScore: 22,
  },
  BROWSER_CHANGE: {
    ruleId: "RULE_DEVICE_BROWSER_CHANGE",
    category: SECURITY_CATEGORIES.SESSION,
    subcategory: "DEVICE_BROWSER_CHANGE",
    eventType: "DEVICE_BROWSER_CHANGE",
    defaultSeverity: SECURITY_SEVERITIES.LOW,
    defaultRiskScore: 30,
  },
  OS_CHANGE: {
    ruleId: "RULE_DEVICE_OS_CHANGE",
    category: SECURITY_CATEGORIES.SESSION,
    subcategory: "DEVICE_OS_CHANGE",
    eventType: "DEVICE_OS_CHANGE",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    defaultRiskScore: 45,
  },
  CATEGORY_CHANGE: {
    ruleId: "RULE_DEVICE_CATEGORY_CHANGE",
    category: SECURITY_CATEGORIES.SESSION,
    subcategory: "DEVICE_CATEGORY_CHANGE",
    eventType: "DEVICE_CATEGORY_CHANGE",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    defaultRiskScore: 48,
  },
  DEVICE_LOCATION_COMBINATION: {
    ruleId: "RULE_DEVICE_LOCATION_COMBINATION",
    category: SECURITY_CATEGORIES.AUTH,
    subcategory: "DEVICE_LOCATION_COMBINATION",
    eventType: "DEVICE_LOCATION_COMBINATION",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 74,
  },
  REPEATED_CHANGES: {
    ruleId: "RULE_DEVICE_REPEATED_CHANGES",
    category: SECURITY_CATEGORIES.SESSION,
    subcategory: "DEVICE_REPEATED_CHANGES",
    eventType: "DEVICE_REPEATED_CHANGES",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 70,
  },
});
