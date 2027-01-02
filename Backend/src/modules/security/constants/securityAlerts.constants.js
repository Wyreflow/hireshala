import { SECURITY_SEVERITIES } from "./security.constants.js";

export const SECURITY_ALERT_TYPES = Object.freeze({
  RISK_INCIDENT_ESCALATED: "RISK_INCIDENT_ESCALATED",
  RISK_INCIDENT_UPGRADED: "RISK_INCIDENT_UPGRADED",
  RISK_INCIDENT_REESCALATED: "RISK_INCIDENT_REESCALATED",
  CRITICAL_SECURITY_EVENT: "CRITICAL_SECURITY_EVENT",
  CHAIN_INTEGRITY_TAMPERED: "CHAIN_INTEGRITY_TAMPERED",
  EXTERNAL_CHECKPOINT_SINK_FAILED: "EXTERNAL_CHECKPOINT_SINK_FAILED",
});

export const SECURITY_ALERT_TYPE_VALUES = Object.freeze(
  Object.values(SECURITY_ALERT_TYPES),
);

export const SECURITY_SSE_EVENT_NAMES = Object.freeze({
  CONNECTED: "connected",
  ALERT: "security-alert",
});

export const SECURITY_ALERT_PUBSUB_CHANNEL = "sec:alert:v1:pubsub";

export const SECURITY_ALERT_REDIS_KEYS = Object.freeze({
  emailCooldown: (dedupKeyPrefix, severity) =>
    `sec:alert:v1:email:cd:${dedupKeyPrefix}:${severity}`,
  emailHourlyQuota: (hourBucket) => `sec:alert:v1:email:hr:${hourBucket}`,
  sseCooldown: (dedupKeyPrefix, severity, action) =>
    `sec:alert:v1:sse:cd:${dedupKeyPrefix}:${severity}:${action}`,
  recentBuffer: "sec:alert:v1:recent",
});

export const EMAIL_ALERT_COOLDOWN_SECONDS = Object.freeze({
  [SECURITY_SEVERITIES.HIGH]: 3600,
  [SECURITY_SEVERITIES.CRITICAL]: 900,
});

export const SSE_ALERT_COOLDOWN_SECONDS = 30;
export const MAX_EMAIL_ALERTS_PER_HOUR = 30;
export const MAX_ALERT_MEMORY_ENTRIES = 2000;

export const EMAIL_RETRY_MAX_ATTEMPTS = 3;
export const EMAIL_RETRY_DEFAULT_DELAYS_MS = Object.freeze([150, 400]);

export const EMAIL_ELIGIBLE_SEVERITIES = new Set([
  SECURITY_SEVERITIES.HIGH,
  SECURITY_SEVERITIES.CRITICAL,
]);

export const SSE_ELIGIBLE_SEVERITIES = new Set([
  "ELEVATED",
  SECURITY_SEVERITIES.HIGH,
  SECURITY_SEVERITIES.CRITICAL,
]);

export const TRANSIENT_SMTP_ERROR_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "EPIPE",
  "ESOCKET",
  "EAI_AGAIN",
  "EDNS",
]);

export const SECURITY_SSE_LIMITS = Object.freeze({
  MAX_CLIENTS_PER_USER: 3,
  MAX_TOTAL_CLIENTS: 200,
  HEARTBEAT_INTERVAL_MS: 25000,
  RETRY_MS: 5000,
  RECENT_BUFFER_MAX: 50,
  RECENT_BUFFER_TTL_SECONDS: 86400,
});
