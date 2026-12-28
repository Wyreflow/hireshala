import logger from "../../../config/logger.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import { SECURITY_CATEGORIES, SECURITY_SEVERITIES } from "../constants/security.constants.js";
import {
  EMAIL_ELIGIBLE_SEVERITIES,
  SECURITY_ALERT_TYPES,
  SSE_ELIGIBLE_SEVERITIES,
} from "../constants/securityAlerts.constants.js";
import { dispatchSecurityAlertEmail } from "./securityAlertEmail.service.js";
import { publishSecurityAlertSse } from "./securityAlertSse.service.js";

const buildRiskAlertType = (escalation) => {
  if (escalation?.action === "RE_ESCALATED") {
    return SECURITY_ALERT_TYPES.RISK_INCIDENT_REESCALATED;
  }
  if (escalation?.levelUpgraded) {
    return SECURITY_ALERT_TYPES.RISK_INCIDENT_UPGRADED;
  }
  return SECURITY_ALERT_TYPES.RISK_INCIDENT_ESCALATED;
};

/**
 * Passive coordinator called after Task 8 incident creation, re-escalation, or risk-level upgrade.
 * Error-isolated: failures are logged safely and never disrupt scoring or request handling.
 */
export const dispatchSecurityAlertForRiskOutcome = async (
  { event, primaryScope, escalation } = {},
  options = {},
) => {
  try {
    if (!escalation || !primaryScope) {
      return { dispatched: false, reason: "MISSING_CONTEXT" };
    }

    const isActionableTransition =
      escalation.action === "CREATED" ||
      escalation.action === "RE_ESCALATED" ||
      Boolean(escalation.levelUpgraded);

    if (!isActionableTransition) {
      return { dispatched: false, reason: "NON_ESCALATING_UPDATE" };
    }

    const effectiveSeverity = String(
      escalation.riskLevel || primaryScope.riskLevel || "LOW",
    ).toUpperCase();

    if (!SSE_ELIGIBLE_SEVERITIES.has(effectiveSeverity)) {
      return { dispatched: false, reason: "BELOW_ALERT_THRESHOLD" };
    }

    const alertType = buildRiskAlertType(escalation);
    const portal = event?.actor?.portal || "public";
    const signals = Array.isArray(primaryScope.contributingSignals)
      ? primaryScope.contributingSignals
      : [];
    const correlations = Array.isArray(primaryScope.correlationPatterns)
      ? primaryScope.correlationPatterns
      : [];

    const payload = {
      alertType,
      severity: effectiveSeverity,
      riskLevel: primaryScope.riskLevel || effectiveSeverity,
      score: primaryScope.score,
      category: event?.category || SECURITY_CATEGORIES.AUTH,
      eventType: event?.eventType || "RISK_ESCALATION",
      portal,
      incidentId: escalation.incidentId ? String(escalation.incidentId) : null,
      dedupKey: escalation.dedupKey || null,
      title: `${alertType.replaceAll("_", " ")} (${effectiveSeverity}) on ${portal}`,
      summary: `Risk score ${primaryScope.score}/100 on scope ${primaryScope.scopeType}. Signals: ${signals.slice(0, 5).join(", ") || "N/A"}.`,
      contributingSignals: signals,
      correlationPatterns: correlations,
      occurredAt: event?.occurredAt || new Date(),
    };

    const redisClientProvider = options.redisClientProvider || getRedisClient;
    const ssePromise = publishSecurityAlertSse(payload, {
      redisClientProvider,
      cooldownAction: escalation.action || "ESCALATE",
      force: Boolean(
        escalation.action === "RE_ESCALATED" ||
          escalation.levelUpgraded ||
          effectiveSeverity === SECURITY_SEVERITIES.CRITICAL,
      ),
    });

    const emailPromise = EMAIL_ELIGIBLE_SEVERITIES.has(effectiveSeverity)
      ? dispatchSecurityAlertEmail(payload, {
          redisClientProvider,
          UserModel: options.UserModel,
          adminEmailEnv: options.adminEmailEnv,
          recipientOverride: options.recipientOverride,
          mailSender: options.mailSender,
          maxPerHour: options.maxPerHour,
          retryDelaysMs: options.retryDelaysMs,
          maxAttempts: options.maxAttempts,
          frontendBaseUrl: options.frontendBaseUrl,
        })
      : Promise.resolve({ sent: false, skipped: true, reason: "BELOW_EMAIL_SEVERITY_THRESHOLD" });

    const [sse, email] = await Promise.all([ssePromise, emailPromise]);
    return { dispatched: true, sse, email };
  } catch (error) {
    logger.warn("Security risk alert dispatch suppressed error", {
      message: error?.message,
    });
    return { dispatched: false, error: error?.message || "ALERT_DISPATCH_FAILED" };
  }
};

/**
 * Passive alert for standalone CRITICAL security events (e.g., when risk scoring
 * is skipped or a critical event occurs immediately before multi-signal correlation).
 */
export const dispatchSecurityAlertForCriticalEvent = async (event, options = {}) => {
  try {
    if (!event || event.severity !== SECURITY_SEVERITIES.CRITICAL) {
      return { dispatched: false, reason: "NOT_CRITICAL_EVENT" };
    }

    const portal = event?.actor?.portal || "public";
    const ruleId = event?.evidence?.ruleId || event?.eventType || "CRITICAL_EVENT";
    const payload = {
      alertType: SECURITY_ALERT_TYPES.CRITICAL_SECURITY_EVENT,
      severity: SECURITY_SEVERITIES.CRITICAL,
      riskLevel: null,
      score: event?.riskScore ?? null,
      category: event?.category || SECURITY_CATEGORIES.AUTH,
      eventType: event?.eventType || "CRITICAL_SECURITY_EVENT",
      portal,
      incidentId: event?.incidentId ? String(event.incidentId) : null,
      dedupKey: event?.dedupKey || event?.eventId || null,
      title: `Critical Security Event: ${event.eventType} on ${portal}`,
      summary: `Critical security signal (${ruleId}) recorded on ${portal} portal. Review incident trail in Admin Security Logs.`,
      contributingSignals: [ruleId],
      correlationPatterns: [],
      occurredAt: event?.occurredAt || new Date(),
    };

    const redisClientProvider = options.redisClientProvider || getRedisClient;
    const [sse, email] = await Promise.all([
      publishSecurityAlertSse(payload, {
        redisClientProvider,
        cooldownAction: "CRITICAL_EVT",
      }),
      dispatchSecurityAlertEmail(payload, {
        redisClientProvider,
        UserModel: options.UserModel,
        adminEmailEnv: options.adminEmailEnv,
        recipientOverride: options.recipientOverride,
        mailSender: options.mailSender,
        maxPerHour: options.maxPerHour,
        retryDelaysMs: options.retryDelaysMs,
        maxAttempts: options.maxAttempts,
        frontendBaseUrl: options.frontendBaseUrl,
      }),
    ]);

    return { dispatched: true, sse, email };
  } catch (error) {
    logger.warn("Critical event alert dispatch suppressed error", {
      message: error?.message,
    });
    return { dispatched: false, error: error?.message || "CRITICAL_ALERT_FAILED" };
  }
};

/**
 * Passive alert when Task 3 audit chain verification detects tampering or checkpoint anchor failure.
 */
export const dispatchSecurityAlertForIntegrityAnomaly = async (
  {
    alertType = SECURITY_ALERT_TYPES.CHAIN_INTEGRITY_TAMPERED,
    partitionKey = "unknown",
    message = "Security log integrity verification reported an anomaly.",
    severity = SECURITY_SEVERITIES.CRITICAL,
    checkpointId = null,
    anomalyCount = 1,
  } = {},
  options = {},
) => {
  try {
    const payload = {
      alertType,
      severity,
      riskLevel: severity,
      score: severity === SECURITY_SEVERITIES.CRITICAL ? 100 : 80,
      category: SECURITY_CATEGORIES.INTEGRITY,
      eventType: alertType,
      portal: "admin",
      incidentId: checkpointId ? String(checkpointId) : null,
      dedupKey: `integrity:${alertType}:${partitionKey}`,
      title: `Audit Chain Integrity Alert (${partitionKey})`,
      summary: `${message} Partition: ${partitionKey}. Anomalies: ${anomalyCount}.`,
      contributingSignals: [alertType],
      correlationPatterns: [],
      occurredAt: new Date(),
    };

    const redisClientProvider = options.redisClientProvider || getRedisClient;
    const [sse, email] = await Promise.all([
      publishSecurityAlertSse(payload, {
        redisClientProvider,
        cooldownAction: "INTEGRITY",
        force: true,
      }),
      dispatchSecurityAlertEmail(payload, {
        redisClientProvider,
        UserModel: options.UserModel,
        adminEmailEnv: options.adminEmailEnv,
        recipientOverride: options.recipientOverride,
        mailSender: options.mailSender,
        maxPerHour: options.maxPerHour,
        retryDelaysMs: options.retryDelaysMs,
        maxAttempts: options.maxAttempts,
        frontendBaseUrl: options.frontendBaseUrl,
      }),
    ]);

    return { dispatched: true, sse, email };
  } catch (error) {
    logger.warn("Integrity alert dispatch suppressed error", {
      message: error?.message,
    });
    return { dispatched: false, error: error?.message || "INTEGRITY_ALERT_FAILED" };
  }
};
