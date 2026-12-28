import { SECURITY_CATEGORIES, SECURITY_SEVERITIES } from "./security.constants.js";

export const IP_CLASSIFICATIONS = Object.freeze({
  PUBLIC_V4: "PUBLIC_V4",
  PUBLIC_V6: "PUBLIC_V6",
  LOOPBACK: "LOOPBACK",
  PRIVATE: "PRIVATE",
  CGNAT_OR_LINK_LOCAL: "CGNAT_OR_LINK_LOCAL",
  MULTICAST_OR_RESERVED: "MULTICAST_OR_RESERVED",
  INVALID: "INVALID",
});

export const GEO_CONFIDENCE = Object.freeze({
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
  NONE: "NONE",
});

export const GEO_THRESHOLDS = Object.freeze({
  CACHE_TTL_SECONDS: 6 * 60 * 60, // 6 hours
  HISTORY_TTL_SECONDS: 30 * 24 * 60 * 60, // 30 days
  ANOMALY_WINDOW_SECONDS: 24 * 60 * 60, // 24 hours
  DEDUP_COOLDOWN_SECONDS: 30 * 60, // 30 minutes
  MIN_IMPOSSIBLE_TRAVEL_DISTANCE_KM: 500,
  MAX_PLAUSIBLE_TRAVEL_SPEED_KMH: 900,
  IMPOSSIBLE_TRAVEL_WINDOW_HOURS: 24,
  RAPID_COUNTRY_CHANGE_HOURS: 6,
  REPEATED_GEO_ANOMALY_COUNT: 3,
  DB_HISTORY_LOOKBACK_DAYS: 30,
});

export const GEO_REDIS_KEYS = Object.freeze({
  ipCache: (ipHash) => `sec:geoip:v1:${ipHash}`,
  userGeoHistory: (userHash) => `sec:hist:auth:geo:${userHash}`,
  anomalyCount: (userHash) => `sec:detect:geo:anom:${userHash}`,
  dedup: (ruleId, userHash, detailHash) =>
    `sec:detect:geo:dedup:${ruleId}:${userHash}:${detailHash}`,
});

export const GEO_RULES = Object.freeze({
  NEW_COUNTRY: {
    ruleId: "RULE_GEO_NEW_COUNTRY",
    category: SECURITY_CATEGORIES.AUTH,
    subcategory: "GEO_NEW_COUNTRY",
    eventType: "GEO_NEW_COUNTRY",
    defaultSeverity: SECURITY_SEVERITIES.LOW,
    defaultRiskScore: 25,
  },
  COUNTRY_CHANGE: {
    ruleId: "RULE_GEO_COUNTRY_CHANGE",
    category: SECURITY_CATEGORIES.AUTH,
    subcategory: "GEO_COUNTRY_CHANGE",
    eventType: "GEO_COUNTRY_CHANGE",
    defaultSeverity: SECURITY_SEVERITIES.MEDIUM,
    defaultRiskScore: 50,
  },
  IMPOSSIBLE_TRAVEL: {
    ruleId: "RULE_GEO_IMPOSSIBLE_TRAVEL",
    category: SECURITY_CATEGORIES.AUTH,
    subcategory: "GEO_IMPOSSIBLE_TRAVEL",
    eventType: "GEO_IMPOSSIBLE_TRAVEL",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    lowConfidenceSeverity: SECURITY_SEVERITIES.MEDIUM,
    defaultRiskScore: 72,
    lowConfidenceRiskScore: 52,
  },
  UNUSUAL_NETWORK: {
    ruleId: "RULE_GEO_UNUSUAL_NETWORK",
    category: SECURITY_CATEGORIES.AUTH,
    subcategory: "GEO_UNUSUAL_NETWORK",
    eventType: "GEO_UNUSUAL_NETWORK",
    defaultSeverity: SECURITY_SEVERITIES.LOW,
    defaultRiskScore: 30,
  },
  REPEATED_ANOMALY: {
    ruleId: "RULE_GEO_REPEATED_ANOMALY",
    category: SECURITY_CATEGORIES.AUTH,
    subcategory: "GEO_REPEATED_ANOMALY",
    eventType: "GEO_REPEATED_ANOMALY",
    defaultSeverity: SECURITY_SEVERITIES.HIGH,
    defaultRiskScore: 76,
  },
});
