import jwt from "jsonwebtoken";
import logger from "../../../config/logger.config.js";
import jwtConfig from "../../../config/jwt.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import { SECURITY_PORTALS, SECURITY_SEVERITIES } from "../constants/security.constants.js";
import {
  APP_ATTACK_LIMITS,
  APP_ATTACK_REDIS_KEYS,
  APP_ATTACK_RULES,
  APP_ATTACK_THRESHOLDS,
} from "../constants/applicationAttackDetection.constants.js";
import { recordSecurityEventBestEffort } from "./securityEvent.service.js";
import { sanitizeSecurityText, sha256Hex } from "../utils/canonicalize.util.js";
import {
  extractRequestContext,
  hmacCorrelationHash,
  resolvePortalFromRole,
} from "../utils/detectionContext.util.js";
import {
  acquireDetectionDedup,
  incrementDetectionCounter,
} from "../utils/detectionRedis.util.js";
import { getSecurityRequestContext } from "../utils/requestContext.util.js";
import {
  inspectRequestPayload,
  inspectUploadFileMetadata,
  isPrototypeKey,
  sanitizeUrlTargetForEvent,
} from "../utils/applicationAttackDetection.util.js";

const APP_ATTACK_TRACKED_KEY = Symbol("appAttackTrackedRules");

const tryExtractVerifiedActorFromToken = (req) => {
  try {
    if (!req || typeof req !== "object" || !jwtConfig?.secret) return null;
    const authHeader = req.headers?.authorization || req.get?.("authorization");
    let token = null;
    if (typeof authHeader === "string" && /^Bearer\s+(\S+)/i.test(authHeader.trim())) {
      token = authHeader.trim().replace(/^Bearer\s+/i, "").trim();
    } else if (typeof req.cookies?.accessToken === "string" && req.cookies.accessToken.trim()) {
      token = req.cookies.accessToken.trim();
    }
    if (!token) return null;

    const decoded = jwt.verify(token, jwtConfig.secret);
    const id = decoded?.id || decoded?._id || decoded?.userId || null;
    if (!id) return null;
    return {
      _id: String(id),
      role: decoded?.role ? String(decoded.role) : null,
      isManagedHiring: Boolean(decoded?.isManagedHiring || decoded?.isManagedHiringHr),
    };
  } catch {
    return null;
  }
};

const resolvePortalFromRequest = (req, resolvedUser = null) => {
  const user = resolvedUser || req?.user || null;
  if (user?.role) {
    return resolvePortalFromRole(user.role, {
      isManagedHiring: Boolean(user.isManagedHiring || user.isManagedHiringHr),
    });
  }
  const path = String(req?.originalUrl || req?.path || "").toLowerCase();
  if (path.includes("/admin")) return SECURITY_PORTALS.ADMIN;
  if (path.includes("/sub-admin") || path.includes("/subadmin")) return SECURITY_PORTALS.SUB_ADMIN;
  if (path.includes("/manager")) return SECURITY_PORTALS.MANAGER_PORTAL;
  if (path.includes("/recruiter")) return SECURITY_PORTALS.RECRUITER;
  if (path.includes("/candidate") || path.includes("/student")) return SECURITY_PORTALS.STUDENT;
  return SECURITY_PORTALS.PUBLIC;
};

const getPerRequestTrackedSet = (req) => {
  if (!req || typeof req !== "object") return null;
  if (!req[APP_ATTACK_TRACKED_KEY]) {
    req[APP_ATTACK_TRACKED_KEY] = new Set();
  }
  return req[APP_ATTACK_TRACKED_KEY];
};

const buildActorFromReq = (req) => {
  const user = req?.user || tryExtractVerifiedActorFromToken(req) || null;
  const userId = user?._id || user?.id || null;
  const portal = resolvePortalFromRequest(req, user);
  return {
    userId: userId ? String(userId) : null,
    role: user?.role ? sanitizeSecurityText(user.role, 40) : null,
    portal,
    emailMasked: null,
    accountRef: userId ? `user:${String(userId)}` : null,
    isAuthenticated: Boolean(userId),
  };
};

const emitAppAttackFinding = async ({
  req,
  rule,
  indicator,
  statusCode = null,
  resource = null,
  metadata = {},
  escalationThreshold = APP_ATTACK_THRESHOLDS.REPEATED_ATTACK_ESCALATION_COUNT,
  dedupDetail = "",
  eventRecorder = recordSecurityEventBestEffort,
  redisClientProvider = getRedisClient,
} = {}) => {
  try {
    const requestTracked = getPerRequestTrackedSet(req);
    const perRequestKey = `${rule.ruleId}:${indicator}`;
    if (requestTracked?.has(perRequestKey)) {
      return { recorded: false, skipped: "already_tracked_for_request" };
    }
    requestTracked?.add(perRequestKey);

    const asyncCtx = getSecurityRequestContext();
    const resolvedStatus =
      typeof statusCode === "number"
        ? statusCode
        : typeof req?.res?.statusCode === "number"
          ? req.res.statusCode
          : null;
    const requestContext = extractRequestContext({
      requestId: req?.requestId || asyncCtx?.requestId || null,
      method: req?.method || asyncCtx?.method || null,
      path: req?.baseUrl
        ? `${req.baseUrl}${req.route?.path || req.path || ""}`
        : req?.path || req?.originalUrl || asyncCtx?.path || null,
      statusCode: resolvedStatus,
      ipAddress: req?.ip || req?.socket?.remoteAddress || asyncCtx?.ipAddress || null,
      userAgent: req?.get?.("user-agent") || req?.headers?.["user-agent"] || asyncCtx?.userAgent || null,
      origin: req?.get?.("origin") || req?.headers?.origin || asyncCtx?.origin || null,
    });

    const actor = buildActorFromReq(req);
    const correlationSource = actor.userId || requestContext.ipHash || hmacCorrelationHash("req", requestContext.requestId || "anon");
    const correlationKey = sha256Hex(`${correlationSource}`).slice(0, 24);

    const counterKey = APP_ATTACK_REDIS_KEYS.actorRuleCount(rule.ruleId, correlationKey);
    const countState = await incrementDetectionCounter(
      counterKey,
      APP_ATTACK_THRESHOLDS.WINDOW_SECONDS,
      { redisClientProvider },
    );

    const detailHash = sha256Hex(`${indicator}:${dedupDetail}`).slice(0, 16);
    const dedupRedisKey = APP_ATTACK_REDIS_KEYS.dedup(rule.ruleId, correlationKey, detailHash);
    const isFresh = await acquireDetectionDedup(
      dedupRedisKey,
      APP_ATTACK_THRESHOLDS.DEDUP_COOLDOWN_SECONDS,
      { redisClientProvider },
    );

    const shouldEscalate = countState.count >= escalationThreshold;
    if (!isFresh && !shouldEscalate) {
      return { recorded: false, skipped: "dedup_cooldown", observedCount: countState.count };
    }
    // Avoid recording every single repeated hit after escalation inside cooldown
    if (!isFresh && countState.count !== escalationThreshold) {
      return { recorded: false, skipped: "dedup_cooldown_post_escalation", observedCount: countState.count };
    }

    const severity = shouldEscalate ? rule.escalatedSeverity : rule.defaultSeverity;
    const riskScore = shouldEscalate ? rule.escalatedRiskScore : rule.defaultRiskScore;

    const result = await eventRecorder({
      category: rule.category,
      subcategory: rule.subcategory,
      eventType: rule.eventType,
      severity,
      riskScore,
      associateIncident: severity === SECURITY_SEVERITIES.HIGH || severity === SECURITY_SEVERITIES.CRITICAL,
      actor,
      request: requestContext,
      resource: resource || {
        type: "HTTP_REQUEST",
        id: null,
        summary: sanitizeSecurityText(`${requestContext.method || "REQ"} ${requestContext.path || "/"}`, 160),
      },
      evidence: {
        ruleId: rule.ruleId,
        threshold: escalationThreshold,
        observedCount: countState.count,
        windowSeconds: APP_ATTACK_THRESHOLDS.WINDOW_SECONDS,
        signals: [indicator, `counter:${countState.backend}`].filter(Boolean),
        metadata,
      },
    });

    return {
      recorded: Boolean(result?.durablyRecorded),
      ruleId: rule.ruleId,
      severity,
      observedCount: countState.count,
      persistenceResult: result,
    };
  } catch (error) {
    logger.warn("Application attack detection helper suppressed non-fatal error", {
      ruleId: rule?.ruleId,
      message: error?.message,
    });
    return { recorded: false, error: error?.message };
  }
};

/**
 * Passive telemetry hook for NoSQL operator / prototype-pollution key rejections.
 * Designed to be called fire-and-forget from rejectNoSqlOperators so synchronous next(err) is never delayed.
 */
export const detectNoSqlOrPrototypeRejection = async (
  { req, partName, unsafeKey } = {},
  deps = {},
) => {
  try {
    const isProto = isPrototypeKey(String(unsafeKey || ""));
    const rule = isProto
      ? APP_ATTACK_RULES.PROTOTYPE_POLLUTION_REJECTED
      : APP_ATTACK_RULES.NOSQL_OPERATOR_REJECTED;

    return await emitAppAttackFinding({
      req,
      rule,
      indicator: isProto ? "disallowed_prototype_key" : "disallowed_nosql_operator_key",
      statusCode: 400,
      dedupDetail: `${partName}:${unsafeKey}`,
      metadata: {
        requestPart: sanitizeSecurityText(partName || "unknown", 24),
        rejectedKey: sanitizeSecurityText(unsafeKey || "unknown", 64),
        enforcedOutcome: "rejected_400",
      },
      ...deps,
    });
  } catch (error) {
    logger.warn("NoSQL/prototype rejection telemetry suppressed error", {
      message: error?.message,
    });
    return { recorded: false, error: error?.message };
  }
};

const emitPayloadFindings = async (req, findings, deps = {}, res = null) => {
  const outcomes = [];
  const statusCode = typeof res?.statusCode === "number" ? res.statusCode : null;

  for (const finding of findings.slice(0, APP_ATTACK_LIMITS.MAX_FINDINGS_PER_REQUEST)) {
    const outcome = await emitAppAttackFinding({
      req,
      rule: finding.rule,
      indicator: finding.indicator,
      statusCode,
      dedupDetail: `${finding.location}:${finding.fieldKey}`,
      escalationThreshold:
        finding.rule.ruleId === APP_ATTACK_RULES.REQUEST_MANIPULATION_INDICATOR.ruleId
          ? APP_ATTACK_THRESHOLDS.REPEATED_MANIPULATION_ESCALATION_COUNT
          : APP_ATTACK_THRESHOLDS.REPEATED_ATTACK_ESCALATION_COUNT,
      metadata: {
        requestPart: finding.location,
        fieldName: finding.fieldKey,
        isEncoded: Boolean(finding.isEncoded),
        ...(statusCode ? { responseStatus: statusCode } : {}),
        ...(finding.snippetHash ? { snippetHash: finding.snippetHash } : {}),
        ...(finding.observedLength ? { observedLength: finding.observedLength } : {}),
        ...(finding.arrayPollutionKeys ? { arrayPollutionKeys: finding.arrayPollutionKeys } : {}),
      },
      ...deps,
    });
    outcomes.push(outcome);
  }
  return outcomes;
};

/**
 * Passive bounded request payload inspector for SQLi, Command Injection, XSS, SSTI, Path Traversal,
 * and Request Manipulation indicators.
 */
export const inspectRequestForApplicationAttacks = async (req, deps = {}) => {
  try {
    const findings = inspectRequestPayload(req);
    if (!findings || findings.length === 0) return [];
    return await emitPayloadFindings(req, findings, deps);
  } catch (error) {
    logger.warn("Request application attack inspection suppressed error", {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Express middleware mounted passively in app.js after auth/CSRF context initialization.
 * Captures bounded findings immediately (before downstream mutation), then defers telemetry emission
 * until `finish` so route-level req.user and req.route are populated without delaying next() or responses.
 */
export const createPassiveApplicationAttackMiddleware =
  (deps = {}) =>
  (req, res, next) => {
    try {
      const findings = inspectRequestPayload(req);
      if (findings && findings.length > 0) {
        if (res && typeof res.once === "function") {
          res.once("finish", () => {
            void Promise.resolve(emitPayloadFindings(req, findings, deps, res)).catch(() => {});
          });
        } else {
          void Promise.resolve(emitPayloadFindings(req, findings, deps, res)).catch(() => {});
        }
      }
    } catch {
      // Passive inspection must never interrupt request flow
    }
    return next();
  };

export const passiveApplicationAttackInspectionMiddleware =
  createPassiveApplicationAttackMiddleware();

/**
 * Passive telemetry hook for suspicious upload filenames, MIME/magic-byte mismatches, and invalid upload payloads.
 */
export const detectSuspiciousUpload = async (
  { req, file = null, errorCode = null, reason = null } = {},
  deps = {},
) => {
  try {
    const tasks = [];

    if (file) {
      const { findings, metaSummary } = inspectUploadFileMetadata(file);
      for (const f of findings) {
        tasks.push(
          emitAppAttackFinding({
            req,
            rule: f.rule,
            indicator: f.indicator,
            statusCode: 400,
            dedupDetail: `${f.filenameHash}:${f.terminalExt || "none"}`,
            escalationThreshold: APP_ATTACK_THRESHOLDS.REPEATED_UPLOAD_ANOMALY_COUNT,
            resource: {
              type: "UPLOAD_FILE",
              id: f.filenameHash,
              summary: `mime:${f.declaredMimeType || "unknown"} ext:${f.terminalExt || "none"}`,
            },
            metadata: {
              declaredMimeType: f.declaredMimeType,
              terminalExt: f.terminalExt,
              filenameHash: f.filenameHash,
              filenameLength: f.filenameLength,
              sizeBytes: metaSummary.sizeBytes,
            },
            ...deps,
          }),
        );
      }
    }

    if (errorCode === "MIME_TYPE_MISMATCH" || errorCode === "INVALID_FILE_CONTENT" || errorCode === "INVALID_CSV_CONTENT") {
      const isMimeMismatch = errorCode === "MIME_TYPE_MISMATCH";
      const rule = isMimeMismatch
        ? APP_ATTACK_RULES.UPLOAD_MIME_MISMATCH
        : APP_ATTACK_RULES.UPLOAD_INVALID_CONTENT;
      const fileMeta = file ? inspectUploadFileMetadata(file).metaSummary : {};

      tasks.push(
        emitAppAttackFinding({
          req,
          rule,
          indicator: isMimeMismatch ? "magic_byte_mime_mismatch" : sanitizeSecurityText(errorCode.toLowerCase(), 48),
          statusCode: 400,
          dedupDetail: `${errorCode}:${fileMeta.filenameHash || "none"}`,
          escalationThreshold: APP_ATTACK_THRESHOLDS.REPEATED_UPLOAD_ANOMALY_COUNT,
          resource: {
            type: "UPLOAD_FILE",
            id: fileMeta.filenameHash || null,
            summary: sanitizeSecurityText(reason || errorCode, 120),
          },
          metadata: {
            errorCode,
            declaredMimeType: fileMeta.declaredMimeType || sanitizeSecurityText(file?.mimetype || "unknown", 64),
            terminalExt: fileMeta.terminalExt || null,
            filenameHash: fileMeta.filenameHash || null,
            enforcedOutcome: "rejected_400",
          },
          ...deps,
        }),
      );
    }

    if (tasks.length === 0) return [];
    return await Promise.all(tasks);
  } catch (error) {
    logger.warn("Upload security telemetry suppressed error", {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Passive telemetry hook for SSRF protection triggers (private/loopback/metadata targets,
 * embedded credentials, dangerous protocols, DNS private IP resolution, and redirect abuse).
 */
export const detectSsrfAttempt = async (
  { req = null, rawUrl = "", reason = "restricted_target", hopCount = null } = {},
  deps = {},
) => {
  try {
    const ctxReq = req || getSecurityRequestContext()?.reqRef || null;
    const sanitizedTarget = sanitizeUrlTargetForEvent(rawUrl);
    const isRedirect = reason === "redirect_limit_exceeded" || reason === "redirect_target_blocked";
    const rule = isRedirect
      ? APP_ATTACK_RULES.SSRF_REDIRECT_ABUSE
      : APP_ATTACK_RULES.SSRF_RESTRICTED_TARGET;

    const indicator = sanitizedTarget.hasEmbeddedCredentials
      ? "url_embedded_credentials"
      : sanitizedTarget.isDangerousScheme
        ? "disallowed_url_scheme"
        : sanitizeSecurityText(reason, 64);

    return await emitAppAttackFinding({
      req: ctxReq,
      rule,
      indicator,
      statusCode: isRedirect ? 502 : 400,
      dedupDetail: `${sanitizedTarget.hostHash || "none"}:${indicator}`,
      resource: {
        type: "EXTERNAL_URL",
        id: sanitizedTarget.hostHash,
        summary: sanitizedTarget.targetSummary,
      },
      metadata: {
        scheme: sanitizedTarget.scheme,
        hostHash: sanitizedTarget.hostHash,
        hasEmbeddedCredentials: sanitizedTarget.hasEmbeddedCredentials,
        ...(typeof hopCount === "number" ? { hopCount } : {}),
        enforcedOutcome: isRedirect ? "blocked_502" : "blocked_400",
      },
      ...deps,
    });
  } catch (error) {
    logger.warn("SSRF security telemetry suppressed error", {
      message: error?.message,
    });
    return { recorded: false, error: error?.message };
  }
};
