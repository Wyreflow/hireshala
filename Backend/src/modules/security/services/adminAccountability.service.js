import logger from "../../../config/logger.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import { SECURITY_PORTALS, SECURITY_SEVERITIES } from "../constants/security.constants.js";
import {
  ADMIN_ACCOUNTABILITY_DEDUP_SECONDS,
  ADMIN_ACCOUNTABILITY_RULES,
  ADMIN_ACTION_OUTCOMES,
  ALLOWLISTED_ADMIN_CHANGE_KEYS,
} from "../constants/adminAccountability.constants.js";
import { recordSecurityEventBestEffort } from "./securityEvent.service.js";
import { lookupGeoIp } from "./geoIp.service.js";
import { sanitizeSecurityText, sha256Hex } from "../utils/canonicalize.util.js";
import {
  extractRequestContext,
  maskEmail,
  resolvePortalFromRole,
} from "../utils/detectionContext.util.js";
import { acquireDetectionDedup } from "../utils/detectionRedis.util.js";
import { formatApproximateLocationSummary } from "../utils/geoIp.util.js";

const ADMIN_ACCOUNTABILITY_TRACKED_KEY = Symbol("adminAccountabilityTracked");

export const classifyAdminAccountabilityAction = (req) => {
  const method = String(req?.method || "").toUpperCase();
  const rawUrl = String(req?.originalUrl || req?.baseUrl || req?.path || "");
  const cleanPath = rawUrl.split("?")[0];

  for (const rule of ADMIN_ACCOUNTABILITY_RULES) {
    if (!rule.methods.includes(method)) continue;
    const match = cleanPath.match(rule.pathPattern);
    if (match) {
      const targetId = match[1] || match[2] || extractParamTargetId(req?.params) || null;
      return {
        rule,
        cleanPath,
        targetId: targetId ? sanitizeSecurityText(targetId, 128) : null,
      };
    }
  }
  return null;
};

const extractParamTargetId = (params = {}) => {
  if (!params || typeof params !== "object") return null;
  const candidateKeys = [
    "roleId",
    "subAdminId",
    "sessionId",
    "recruiterId",
    "jobId",
    "pricingId",
    "hrId",
    "id",
  ];
  for (const key of candidateKeys) {
    if (params[key]) return String(params[key]);
  }
  return null;
};

const FREE_TEXT_REASON_KEYS = new Set(["reason", "rejectionReason"]);

const scrubFreeTextPii = (text) =>
  String(text || "")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email-redacted]")
    .replace(/\+?\d[\d\s()-]{6,}\d/g, "[phone-redacted]");

/**
 * Extracts strictly allowlisted scalar summaries and modified key names without
 * ever storing raw bodies, personal details, passwords, emails, or tokens.
 */
export const buildSanitizedAdminChangeSummary = (body = {}) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { changedKeys: [], safeFields: {} };
  }

  const keys = Object.keys(body)
    .filter((k) => !/password|token|secret|otp|cookie|auth|signature|email|mobile|phone|address/i.test(k))
    .slice(0, 20);

  const safeFields = {};
  for (const allowKey of ALLOWLISTED_ADMIN_CHANGE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(body, allowKey) && body[allowKey] !== undefined) {
      const val = body[allowKey];
      if (typeof val === "boolean" || typeof val === "number") {
        safeFields[allowKey] = val;
      } else if (typeof val === "string") {
        const cleanVal = FREE_TEXT_REASON_KEYS.has(allowKey) ? scrubFreeTextPii(val) : val;
        safeFields[allowKey] = sanitizeSecurityText(cleanVal, 80);
      }
    }
  }

  return {
    changedKeys: keys.map((k) => sanitizeSecurityText(k, 40)),
    safeFields,
  };
};

export const resolveOutcomeFromStatus = (statusCode) => {
  if (!Number.isFinite(statusCode)) return ADMIN_ACTION_OUTCOMES.FAILED;
  if (statusCode < 400) return ADMIN_ACTION_OUTCOMES.SUCCESS;
  if (statusCode < 500) return ADMIN_ACTION_OUTCOMES.REJECTED;
  return ADMIN_ACTION_OUTCOMES.FAILED;
};

/**
 * Records an immutable SecurityEvent for a sensitive administrative action
 * after its actual outcome (SUCCESS / REJECTED / FAILED) is known.
 */
export const recordAdminAccountabilityEvent = async (
  {
    req,
    res = null,
    classified = null,
    actionMeta = null,
    outcome = null,
    statusCode = null,
  } = {},
  deps = {},
) => {
  const {
    eventRecorder = recordSecurityEventBestEffort,
    geoLookupFn = lookupGeoIp,
    redisClientProvider = getRedisClient,
  } = deps;

  try {
    const resolvedClass = classified || classifyAdminAccountabilityAction(req);
    const rule = actionMeta || resolvedClass?.rule;
    if (!rule) return { recorded: false, skipped: "untracked_admin_route" };

    if (req && typeof req === "object") {
      if (req[ADMIN_ACCOUNTABILITY_TRACKED_KEY]) {
        return { recorded: false, skipped: "already_tracked_for_request" };
      }
      req[ADMIN_ACCOUNTABILITY_TRACKED_KEY] = true;
    }

    const effectiveStatusCode =
      typeof statusCode === "number"
        ? statusCode
        : typeof res?.statusCode === "number"
          ? res.statusCode
          : 500;

    const effectiveOutcome = outcome || resolveOutcomeFromStatus(effectiveStatusCode);
    const requestContext = extractRequestContext({
      requestId: req?.requestId || req?.headers?.["x-request-id"] || null,
      method: req?.method || null,
      path: resolvedClass?.cleanPath || req?.originalUrl || req?.path || null,
      statusCode: effectiveStatusCode,
      ipAddress: req?.ip || req?.socket?.remoteAddress || null,
      userAgent: null, // Minimize UA in admin accountability events
      origin: req?.headers?.origin || null,
    });

    const user = req?.user || null;
    const actorId = user?.id || user?._id || null;
    const actorRole = user?.role ? sanitizeSecurityText(user.role, 40) : null;
    const actorPortal = user?.role
      ? resolvePortalFromRole(user.role)
      : SECURITY_PORTALS.ADMIN;

    const dedupKeyId = sha256Hex(
      `${actorId || requestContext.ipHash || "anon"}:${rule.actionId}:${effectiveOutcome}:${resolvedClass?.targetId || "none"}:${requestContext.requestId || ""}`,
    ).slice(0, 24);
    const isFresh = await acquireDetectionDedup(
      `sec:detect:admin:dedup:${dedupKeyId}`,
      ADMIN_ACCOUNTABILITY_DEDUP_SECONDS,
      { redisClientProvider },
    );
    if (!isFresh) {
      return { recorded: false, skipped: "dedup_cooldown" };
    }

    const geoResult = await geoLookupFn(req?.ip || req?.socket?.remoteAddress);
    const { changedKeys, safeFields } = buildSanitizedAdminChangeSummary(req?.body);

    let eventType = rule.eventType;
    let severity = rule.severity;
    let riskScore = rule.riskScore;

    if (effectiveOutcome === ADMIN_ACTION_OUTCOMES.REJECTED) {
      eventType = "ADMIN_ACTION_REJECTED";
      severity = effectiveStatusCode === 403 ? SECURITY_SEVERITIES.MEDIUM : SECURITY_SEVERITIES.LOW;
      riskScore = effectiveStatusCode === 403 ? 48 : 25;
    } else if (effectiveOutcome === ADMIN_ACTION_OUTCOMES.FAILED) {
      eventType = "ADMIN_ACTION_FAILURE";
      severity = SECURITY_SEVERITIES.MEDIUM;
      riskScore = 40;
    }

    const resRecord = await eventRecorder({
      category: rule.category,
      subcategory: rule.subcategory,
      eventType,
      severity,
      riskScore,
      associateIncident:
        effectiveOutcome === ADMIN_ACTION_OUTCOMES.SUCCESS &&
        severity === SECURITY_SEVERITIES.HIGH &&
        rule.subcategory === "ADMIN_PRIVILEGE_CHANGE",
      actor: {
        userId: actorId ? String(actorId) : null,
        role: actorRole,
        portal: actorPortal,
        emailMasked: maskEmail(user?.email),
        accountRef: actorId ? `user:${String(actorId)}` : null,
        isAuthenticated: Boolean(actorId),
      },
      request: requestContext,
      resource: {
        type: rule.targetType,
        id: resolvedClass?.targetId || null,
        summary: `${rule.actionId}:${effectiveOutcome}`,
      },
      evidence: {
        ruleId: `RULE_${rule.actionId}`,
        threshold: 1,
        observedCount: 1,
        windowSeconds: 0,
        signals: [
          `action:${rule.actionId}`,
          `outcome:${effectiveOutcome}`,
          `status:${effectiveStatusCode}`,
          ...(res?.locals?.adminAuditContext?.existingAuditLogUsed ? ["auditlog_present"] : []),
        ].slice(0, 20),
        metadata: {
          actionId: rule.actionId,
          outcome: effectiveOutcome,
          httpStatus: effectiveStatusCode,
          targetType: rule.targetType,
          targetId: resolvedClass?.targetId || null,
          changedKeys,
          safeChanges: safeFields,
          geoCountry: geoResult?.country || null,
          geoSummary: geoResult?.available ? formatApproximateLocationSummary(geoResult) : null,
        },
      },
    });

    return {
      recorded: Boolean(resRecord?.durablyRecorded),
      actionId: rule.actionId,
      outcome: effectiveOutcome,
      eventType,
      severity,
      persistenceResult: resRecord,
    };
  } catch (error) {
    logger.warn("Admin accountability telemetry suppressed non-fatal error", {
      message: error?.message,
    });
    return { recorded: false, error: error?.message };
  }
};

/**
 * Passive response-finish middleware capturing actual administrative action outcomes
 * without interrupting, delaying, or altering admin controllers or existing AuditLog behavior.
 */
export const createPassiveAdminAccountabilityMiddleware =
  (deps = {}) =>
  (req, res, next) => {
    try {
      const classified = classifyAdminAccountabilityAction(req);
      if (classified) {
        if (res && typeof res.once === "function") {
          res.once("finish", () => {
            void Promise.resolve(
              recordAdminAccountabilityEvent({ req, res, classified }, deps),
            ).catch(() => {});
          });
        } else {
          void Promise.resolve(
            recordAdminAccountabilityEvent({ req, res, classified }, deps),
          ).catch(() => {});
        }
      }
    } catch {
      // Passive accountability must never interfere with admin workflows
    }
    return next();
  };

export const passiveAdminAccountabilityMiddleware =
  createPassiveAdminAccountabilityMiddleware();
