import crypto from "crypto";
import { sanitizeSecurityText } from "./canonicalize.util.js";

const EMAIL_IN_TEXT_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const JWT_IN_TEXT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]{6,})?/g;
const IPV4_IN_TEXT_PATTERN = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

/**
 * Scrub accidental PII, JWTs, or raw IP literals from alert text before SSE or email delivery.
 */
export const scrubAlertDisplayText = (value, maxLength = 240) => {
  const base = sanitizeSecurityText(value, maxLength * 2);
  if (!base) return "";

  const scrubbed = base
    .replace(JWT_IN_TEXT_PATTERN, "[REDACTED_TOKEN]")
    .replace(EMAIL_IN_TEXT_PATTERN, "[REDACTED_EMAIL]")
    .replace(IPV4_IN_TEXT_PATTERN, "[REDACTED_IP]");

  return sanitizeSecurityText(scrubbed, maxLength);
};

const sanitizeRuleList = (items, maxCount, maxItemLen = 80) => {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const clean = scrubAlertDisplayText(item, maxItemLen);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxCount) break;
  }
  return out;
};

/**
 * Canonical PII-free alert payload shared identically by SSE streams and alert emails.
 */
export const sanitizeSecurityAlertPayload = (raw = {}) => {
  const occurredDate = raw.occurredAt ? new Date(raw.occurredAt) : new Date();
  const occurredAt = Number.isNaN(occurredDate.getTime())
    ? new Date().toISOString()
    : occurredDate.toISOString();

  const numericScore =
    raw.score === null || raw.score === undefined ? null : Number(raw.score);
  const score =
    numericScore !== null && Number.isFinite(numericScore)
      ? Math.max(0, Math.min(100, Math.round(numericScore)))
      : null;

  const rawDedup = raw.dedupKey ? String(raw.dedupKey) : "";
  const dedupKeyPrefix = raw.dedupKeyPrefix
    ? scrubAlertDisplayText(raw.dedupKeyPrefix, 16)
    : rawDedup
      ? rawDedup.slice(0, 12)
      : null;

  return {
    alertId: raw.alertId ? scrubAlertDisplayText(raw.alertId, 64) : crypto.randomUUID(),
    alertType: scrubAlertDisplayText(raw.alertType || "RISK_INCIDENT_ESCALATED", 64),
    severity: scrubAlertDisplayText(raw.severity || "HIGH", 20).toUpperCase(),
    riskLevel: raw.riskLevel ? scrubAlertDisplayText(raw.riskLevel, 20).toUpperCase() : null,
    score,
    category: scrubAlertDisplayText(raw.category || "AUTH", 40).toUpperCase(),
    eventType: scrubAlertDisplayText(raw.eventType || "SECURITY_ALERT", 80).toUpperCase(),
    portal: scrubAlertDisplayText(raw.portal || "public", 40).toLowerCase(),
    incidentId: raw.incidentId ? scrubAlertDisplayText(String(raw.incidentId), 64) : null,
    dedupKeyPrefix,
    title: scrubAlertDisplayText(raw.title || "Security alert detected", 180),
    summary: scrubAlertDisplayText(
      raw.summary ||
        "Review incident details in Admin Security Logs; manual verification is required before any containment action.",
      320,
    ),
    contributingSignals: sanitizeRuleList(raw.contributingSignals, 10, 80),
    correlationPatterns: sanitizeRuleList(raw.correlationPatterns, 5, 80),
    actionRequired:
      "Inspect incident in Admin Security Logs. Automated account or IP blocking is disabled; manual admin review is required.",
    occurredAt,
  };
};
