import mongoose from "mongoose";
import ROLES from "../../../constants/roles.constant.js";
import { SECURITY_SEVERITIES } from "../constants/security.constants.js";
import { AUTH_DETECTION_REDIS_KEYS } from "../constants/authDetection.constants.js";
import {
  ACCESS_CONTROL_DEDUP_COOLDOWN_SECONDS,
  ACCESS_CONTROL_REDIS_KEYS,
  ACCESS_CONTROL_RULES,
  ACCESS_CONTROL_THRESHOLDS,
  ACCESS_CONTROL_WINDOW_SECONDS,
  PRIVILEGED_ADMIN_MODULES,
} from "../constants/accessControlDetection.constants.js";
import {
  acquireDetectionDedup,
  addToDetectionSet,
  incrementDetectionCounter,
} from "../utils/detectionRedis.util.js";
import {
  extractRequestContext,
  hmacCorrelationHash,
  maskIdentifier,
  resolvePortalFromRole,
} from "../utils/detectionContext.util.js";
import {
  getSecurityRequestContext,
  isAccessControlTrackedForRequest,
  markAccessControlTrackedForRequest,
} from "../utils/requestContext.util.js";
import { sanitizeSecurityText, sha256Hex } from "../utils/canonicalize.util.js";
import { recordSecurityEventBestEffort } from "./securityEvent.service.js";

const normalizeSafeUserId = (rawId) => {
  if (!rawId) return null;
  if (rawId instanceof mongoose.Types.ObjectId) return rawId;
  const str = String(rawId).trim();
  return /^[a-f0-9]{24}$/i.test(str) ? str : null;
};

const mergeRequestMeta = (req, explicitMeta = {}) => {
  const asyncCtx = getSecurityRequestContext();
  const base = {
    requestId: req?.headers?.["x-request-id"] || asyncCtx?.requestId,
    method: req?.method || asyncCtx?.method,
    path: req?.originalUrl || req?.path || req?.url || asyncCtx?.path,
    ipAddress: req?.ip || req?.socket?.remoteAddress || asyncCtx?.ipAddress,
    userAgent: req?.headers?.["user-agent"] || asyncCtx?.userAgent,
    origin: req?.headers?.origin || req?.headers?.referer || asyncCtx?.origin,
    statusCode: 403,
    ...explicitMeta,
  };
  return extractRequestContext(base);
};

const buildActor = (user, reqCtx, { isManagedHiring = false } = {}) => {
  const rawUserId = user?.id || user?._id || null;
  const role = user?.role || null;
  return {
    userId: normalizeSafeUserId(rawUserId),
    role: role ? sanitizeSecurityText(role, 40) : null,
    portal: resolvePortalFromRole(role, { isManagedHiring }),
    emailMasked: maskIdentifier(user?.email),
    accountRef: rawUserId ? String(rawUserId) : reqCtx.ipHash ? reqCtx.ipHash.slice(0, 16) : null,
    isAuthenticated: Boolean(rawUserId),
  };
};

const getActorCorrelationKey = (user, reqCtx) => {
  const rawId = user?.id || user?._id;
  if (rawId) return `u:${hmacCorrelationHash("ac_user", String(rawId))}`;
  if (reqCtx.ipHash) return `ip:${reqCtx.ipHash}`;
  return "anon";
};

const emitAccessControlEvent = async (
  {
    rule,
    dedupScope,
    cooldownSeconds = ACCESS_CONTROL_DEDUP_COOLDOWN_SECONDS,
    severity = rule.defaultSeverity,
    riskScore,
    actor,
    requestContext,
    resource,
    threshold,
    observedCount,
    windowSeconds = ACCESS_CONTROL_WINDOW_SECONDS,
    signals,
    metadata,
  },
  deps = {},
) => {
  const {
    dedupAcquirer = acquireDetectionDedup,
    eventRecorder = recordSecurityEventBestEffort,
    redisClientProvider,
  } = deps;

  const dedupRedisKey = `${AUTH_DETECTION_REDIS_KEYS.DEDUP_COOLDOWN}:${rule.ruleId}:${dedupScope}`;
  const acquired = await dedupAcquirer(dedupRedisKey, cooldownSeconds, {
    redisClientProvider,
  });
  if (!acquired) {
    return { emitted: false, deduplicated: true, durablyRecorded: false };
  }

  const bucket = Math.floor(Date.now() / (cooldownSeconds * 1000));
  const stableDedupKey = sha256Hex(`${rule.ruleId}:${dedupScope}:${bucket}`);

  const res = await eventRecorder({
    category: rule.category,
    eventType: rule.eventType,
    severity,
    riskScore,
    dedupKey: stableDedupKey,
    associateIncident: true,
    actor,
    request: {
      requestId: requestContext.requestId,
      method: requestContext.method,
      path: requestContext.path,
      statusCode: requestContext.statusCode,
      ipHash: requestContext.ipHash,
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
      deviceFingerprint: requestContext.deviceFingerprint,
      origin: requestContext.origin,
    },
    resource,
    evidence: {
      ruleId: rule.ruleId,
      threshold,
      observedCount,
      windowSeconds,
      signals,
      metadata,
    },
    occurredAt: new Date(),
  });

  return {
    emitted: true,
    deduplicated: false,
    ...res,
  };
};

/* -------------------------------------------------------------------------- */
/*                     1. RBAC Permission Violation Detection                 */
/* -------------------------------------------------------------------------- */

export const detectRbacViolation = async (
  {
    user = null,
    requiredRole = null,
    requiredModule = null,
    requiredModules = null,
    requiredAction = null,
    decisionSource = "middleware",
    reason = "FORBIDDEN",
    skipDuplicateRequestGuard = false,
    req = null,
    requestMeta = {},
  } = {},
  deps = {},
) => {
  if (!skipDuplicateRequestGuard && isAccessControlTrackedForRequest(req)) {
    return { emitted: false, alreadyTrackedInRequest: true };
  }
  markAccessControlTrackedForRequest(req);

  const reqCtx = mergeRequestMeta(req, requestMeta);
  const resolvedUser = user || req?.user || null;
  const actor = buildActor(resolvedUser, reqCtx);
  const actorKey = getActorCorrelationKey(resolvedUser, reqCtx);
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  const results = [];
  const scopeLabel = requiredModule || (Array.isArray(requiredModules) ? requiredModules.join(",") : null) || requiredRole || decisionSource;

  const denialRes = await (deps.counterIncrementer || incrementDetectionCounter)(
    `${ACCESS_CONTROL_REDIS_KEYS.RBAC_DENIAL}:${actorKey}`,
    ACCESS_CONTROL_WINDOW_SECONDS,
    redisOpts,
  );

  if (denialRes.count >= ACCESS_CONTROL_THRESHOLDS.RBAC_DENIAL_MEDIUM) {
    const severity =
      denialRes.count >= ACCESS_CONTROL_THRESHOLDS.RBAC_DENIAL_HIGH
        ? SECURITY_SEVERITIES.HIGH
        : SECURITY_SEVERITIES.MEDIUM;
    results.push(
      await emitAccessControlEvent(
        {
          rule: ACCESS_CONTROL_RULES.RBAC_DENIAL_BURST,
          dedupScope: actorKey,
          severity,
          riskScore: Math.min(85, 35 + denialRes.count * 5),
          actor,
          requestContext: reqCtx,
          resource: {
            type: "RBAC_ENDPOINT",
            id: sanitizeSecurityText(scopeLabel, 80),
            summary: "Repeated permission or role denials",
          },
          threshold: ACCESS_CONTROL_THRESHOLDS.RBAC_DENIAL_MEDIUM,
          observedCount: denialRes.count,
          signals: ["rbac_permission_denied_burst"],
          metadata: {
            decisionSource: sanitizeSecurityText(decisionSource, 64),
            requiredRole: requiredRole ? sanitizeSecurityText(requiredRole, 64) : null,
            requiredModule: requiredModule ? sanitizeSecurityText(requiredModule, 64) : null,
            requiredAction: requiredAction ? sanitizeSecurityText(requiredAction, 32) : null,
            reason: sanitizeSecurityText(reason, 80),
          },
        },
        deps,
      ),
    );
  }

  // Non-admin/subadmin targeting privileged admin operations or privilege-escalation boundaries
  const normalizedRole = String(resolvedUser?.role || "").toLowerCase().replace(/[-_]/g, "");
  const targetsPrivilegedOp =
    reason === "PRIVILEGE_ESCALATION_ATTEMPT" ||
    PRIVILEGED_ADMIN_MODULES.has(String(requiredModule || "")) ||
    (Array.isArray(requiredModules) && requiredModules.some((m) => PRIVILEGED_ADMIN_MODULES.has(m))) ||
    (requiredRole && ["admin", "superadmin", "manager", "admin_or_manager"].includes(String(requiredRole).toLowerCase()) &&
      ![ROLES.ADMIN, "superadmin"].includes(normalizedRole));

  if (targetsPrivilegedOp) {
    const privRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${ACCESS_CONTROL_REDIS_KEYS.RBAC_PRIVILEGED}:${actorKey}`,
      ACCESS_CONTROL_WINDOW_SECONDS,
      redisOpts,
    );
    if (privRes.count >= ACCESS_CONTROL_THRESHOLDS.RBAC_PRIVILEGED_ABUSE_HIGH) {
      results.push(
        await emitAccessControlEvent(
          {
            rule: ACCESS_CONTROL_RULES.RBAC_PRIVILEGED_ESCALATION,
            dedupScope: actorKey,
            severity: SECURITY_SEVERITIES.HIGH,
            riskScore: Math.min(90, 55 + privRes.count * 8),
            actor,
            requestContext: reqCtx,
            resource: {
              type: "PRIVILEGED_OPERATION",
              id: sanitizeSecurityText(scopeLabel, 80),
              summary: "Repeated unauthorized attempts against privileged admin or manager operation",
            },
            threshold: ACCESS_CONTROL_THRESHOLDS.RBAC_PRIVILEGED_ABUSE_HIGH,
            observedCount: privRes.count,
            signals: ["privileged_operation_probe", sanitizeSecurityText(reason, 64)],
            metadata: {
              decisionSource: sanitizeSecurityText(decisionSource, 64),
              requiredModule: requiredModule ? sanitizeSecurityText(requiredModule, 64) : null,
              requiredRole: requiredRole ? sanitizeSecurityText(requiredRole, 64) : null,
            },
          },
          deps,
        ),
      );
    }
  }

  // Sub-admin probing multiple distinct ungranted admin modules
  if (normalizedRole === ROLES.SUB_ADMIN && requiredModule) {
    const modSet = await (deps.setAdder || addToDetectionSet)(
      `${ACCESS_CONTROL_REDIS_KEYS.SUBADMIN_MODULES}:${actorKey}`,
      String(requiredModule),
      ACCESS_CONTROL_WINDOW_SECONDS,
      redisOpts,
    );
    if (modSet.cardinality >= ACCESS_CONTROL_THRESHOLDS.RBAC_SUBADMIN_DISTINCT_MODULES) {
      results.push(
        await emitAccessControlEvent(
          {
            rule: ACCESS_CONTROL_RULES.RBAC_SUBADMIN_BOUNDARY_PROBE,
            dedupScope: actorKey,
            severity: SECURITY_SEVERITIES.MEDIUM,
            riskScore: Math.min(80, 45 + modSet.cardinality * 6),
            actor,
            requestContext: reqCtx,
            resource: {
              type: "SUBADMIN_MODULE_SCOPE",
              id: sanitizeSecurityText(String(requiredModule), 80),
              summary: "Sub-admin attempted multiple ungranted admin modules",
            },
            threshold: ACCESS_CONTROL_THRESHOLDS.RBAC_SUBADMIN_DISTINCT_MODULES,
            observedCount: modSet.cardinality,
            signals: ["subadmin_scope_enumeration"],
            metadata: {
              distinctModulesProbed: modSet.cardinality,
              latestModule: sanitizeSecurityText(requiredModule, 64),
              requiredAction: requiredAction ? sanitizeSecurityText(requiredAction, 32) : null,
            },
          },
          deps,
        ),
      );
    }
  }

  return results;
};

/* -------------------------------------------------------------------------- */
/*              2. IDOR, Ownership & Cross-Tenant Violation Detection         */
/* -------------------------------------------------------------------------- */

export const detectOwnershipViolation = async (
  {
    user = null,
    resourceType,
    resourceId = null,
    ownerExists = true, // false -> missing/deleted/unassigned; must NOT count as IDOR or cross-tenant
    isCrossTenant = false,
    actorTenantId = null,
    targetTenantId = null,
    decisionSource = "service",
    reason = "NOT_OWNER",
    skipDuplicateRequestGuard = false,
    req = null,
    requestMeta = {},
  } = {},
  deps = {},
) => {
  // Missing / deleted / unassigned resources must never trigger false-positive IDOR or cross-tenant alerts.
  if (!ownerExists) {
    return { emitted: false, skippedMissingOrUnassigned: true };
  }

  if (!skipDuplicateRequestGuard && isAccessControlTrackedForRequest(req)) {
    return { emitted: false, alreadyTrackedInRequest: true };
  }
  markAccessControlTrackedForRequest(req);

  const reqCtx = mergeRequestMeta(req, requestMeta);
  const resolvedUser = user || req?.user || null;
  const actor = buildActor(resolvedUser, reqCtx);
  const actorKey = getActorCorrelationKey(resolvedUser, reqCtx);
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  const safeType = sanitizeSecurityText(resourceType || "RESOURCE", 40).toUpperCase();
  // Never store raw target IDs if they could leak existence; hash consistently for correlation.
  const targetRefHash = resourceId
    ? sha256Hex(`ac_target:${safeType}:${String(resourceId)}`).slice(0, 20)
    : sha256Hex(`ac_target:${safeType}:none`).slice(0, 20);

  const results = [];

  // A. IDOR / Ownership violations
  const idorCountRes = await (deps.counterIncrementer || incrementDetectionCounter)(
    `${ACCESS_CONTROL_REDIS_KEYS.IDOR_FAIL}:${actorKey}`,
    ACCESS_CONTROL_WINDOW_SECONDS,
    redisOpts,
  );
  if (idorCountRes.count >= ACCESS_CONTROL_THRESHOLDS.IDOR_OWNERSHIP_MEDIUM) {
    const severity =
      idorCountRes.count >= ACCESS_CONTROL_THRESHOLDS.IDOR_OWNERSHIP_HIGH
        ? SECURITY_SEVERITIES.HIGH
        : SECURITY_SEVERITIES.MEDIUM;
    results.push(
      await emitAccessControlEvent(
        {
          rule: ACCESS_CONTROL_RULES.IDOR_OWNERSHIP_VIOLATION,
          dedupScope: `${actorKey}:${safeType}`,
          severity,
          riskScore: Math.min(90, 45 + idorCountRes.count * 6),
          actor,
          requestContext: reqCtx,
          resource: {
            type: safeType,
            id: targetRefHash,
            summary: `Repeated unauthorized ownership checks on ${safeType}`,
          },
          threshold: ACCESS_CONTROL_THRESHOLDS.IDOR_OWNERSHIP_MEDIUM,
          observedCount: idorCountRes.count,
          signals: ["idor_ownership_denied"],
          metadata: {
            resourceType: safeType,
            decisionSource: sanitizeSecurityText(decisionSource, 64),
            reason: sanitizeSecurityText(reason, 64),
          },
        },
        deps,
      ),
    );
  }

  // B. Resource ID / type enumeration across foreign objects
  const [targetSetRes, typeSetRes] = await Promise.all([
    (deps.setAdder || addToDetectionSet)(
      `${ACCESS_CONTROL_REDIS_KEYS.IDOR_TARGETS}:${actorKey}`,
      targetRefHash,
      ACCESS_CONTROL_WINDOW_SECONDS,
      redisOpts,
    ),
    (deps.setAdder || addToDetectionSet)(
      `${ACCESS_CONTROL_REDIS_KEYS.IDOR_TYPES}:${actorKey}`,
      safeType,
      ACCESS_CONTROL_WINDOW_SECONDS,
      redisOpts,
    ),
  ]);

  if (
    targetSetRes.cardinality >= ACCESS_CONTROL_THRESHOLDS.IDOR_DISTINCT_TARGETS_HIGH ||
    (typeSetRes.cardinality >= ACCESS_CONTROL_THRESHOLDS.IDOR_DISTINCT_TYPES_HIGH &&
      idorCountRes.count >= ACCESS_CONTROL_THRESHOLDS.IDOR_OWNERSHIP_MEDIUM)
  ) {
    results.push(
      await emitAccessControlEvent(
        {
          rule: ACCESS_CONTROL_RULES.IDOR_RESOURCE_ENUMERATION,
          dedupScope: actorKey,
          severity: SECURITY_SEVERITIES.HIGH,
          riskScore: Math.min(95, 60 + targetSetRes.cardinality * 4),
          actor,
          requestContext: reqCtx,
          resource: {
            type: safeType,
            id: targetRefHash,
            summary: "Multiple foreign resource identifiers targeted across ownership denials",
          },
          threshold: ACCESS_CONTROL_THRESHOLDS.IDOR_DISTINCT_TARGETS_HIGH,
          observedCount: targetSetRes.cardinality,
          signals: ["resource_enumeration", "multi_target_idor"],
          metadata: {
            distinctTargets: targetSetRes.cardinality,
            distinctResourceTypes: typeSetRes.cardinality,
            latestType: safeType,
          },
        },
        deps,
      ),
    );
  }

  // C. Cross-tenant boundary attempt (requires genuine foreign targetTenantId !== actorTenantId)
  const validCrossTenant =
    Boolean(isCrossTenant) &&
    Boolean(targetTenantId) &&
    (!actorTenantId || String(actorTenantId) !== String(targetTenantId));

  if (validCrossTenant) {
    const hashedForeignTenant = sha256Hex(`tenant:${String(targetTenantId)}`).slice(0, 16);
    const [tenantCountRes, tenantSetRes] = await Promise.all([
      (deps.counterIncrementer || incrementDetectionCounter)(
        `${ACCESS_CONTROL_REDIS_KEYS.CROSS_TENANT_FAIL}:${actorKey}`,
        ACCESS_CONTROL_WINDOW_SECONDS,
        redisOpts,
      ),
      (deps.setAdder || addToDetectionSet)(
        `${ACCESS_CONTROL_REDIS_KEYS.CROSS_TENANT_TARGETS}:${actorKey}`,
        hashedForeignTenant,
        ACCESS_CONTROL_WINDOW_SECONDS,
        redisOpts,
      ),
    ]);

    if (
      tenantCountRes.count >= ACCESS_CONTROL_THRESHOLDS.CROSS_TENANT_ATTEMPT_HIGH ||
      tenantSetRes.cardinality >= ACCESS_CONTROL_THRESHOLDS.CROSS_TENANT_DISTINCT_TENANTS
    ) {
      results.push(
        await emitAccessControlEvent(
          {
            rule: ACCESS_CONTROL_RULES.CROSS_TENANT_ATTEMPT,
            dedupScope: actorKey,
            severity: SECURITY_SEVERITIES.HIGH,
            riskScore: Math.min(95, 65 + tenantCountRes.count * 6),
            actor,
            requestContext: reqCtx,
            resource: {
              type: safeType,
              id: targetRefHash,
              summary: `Cross-tenant access attempt against foreign ${safeType} boundary`,
            },
            threshold: ACCESS_CONTROL_THRESHOLDS.CROSS_TENANT_ATTEMPT_HIGH,
            observedCount: tenantCountRes.count,
            signals: ["cross_tenant_boundary_violation"],
            metadata: {
              resourceType: safeType,
              distinctTargetTenants: tenantSetRes.cardinality,
              decisionSource: sanitizeSecurityText(decisionSource, 64),
            },
          },
          deps,
        ),
      );
    }
  }

  return results;
};

/* -------------------------------------------------------------------------- */
/*               3. CSRF & Suspicious Request-Origin Detection                */
/* -------------------------------------------------------------------------- */

export const detectCsrfOriginViolation = async (
  {
    user = null,
    originState = "MISSING_ORIGIN", // MISSING_ORIGIN | UNTRUSTED_ORIGIN
    observedOrigin = null,
    req = null,
    requestMeta = {},
  } = {},
  deps = {},
) => {
  if (isAccessControlTrackedForRequest(req)) {
    return { emitted: false, alreadyTrackedInRequest: true };
  }
  markAccessControlTrackedForRequest(req);

  const reqCtx = mergeRequestMeta(req, { statusCode: 403, ...requestMeta });
  const resolvedUser = user || req?.user || null;
  const actor = buildActor(resolvedUser, reqCtx);
  const sourceKey = reqCtx.ipHash || getActorCorrelationKey(resolvedUser, reqCtx);
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  const isUntrusted = originState === "UNTRUSTED_ORIGIN";
  const redisKey = isUntrusted
    ? `${ACCESS_CONTROL_REDIS_KEYS.CSRF_UNTRUSTED}:${sourceKey}`
    : `${ACCESS_CONTROL_REDIS_KEYS.CSRF_MISSING}:${sourceKey}`;

  const threshold = isUntrusted
    ? ACCESS_CONTROL_THRESHOLDS.CSRF_UNTRUSTED_ORIGIN_MEDIUM
    : ACCESS_CONTROL_THRESHOLDS.CSRF_MISSING_ORIGIN_LOW;

  const hitRes = await (deps.counterIncrementer || incrementDetectionCounter)(
    redisKey,
    ACCESS_CONTROL_WINDOW_SECONDS,
    redisOpts,
  );

  if (hitRes.count < threshold) {
    return { emitted: false, belowThreshold: true, count: hitRes.count, originState };
  }

  let severity = SECURITY_SEVERITIES.LOW;
  if (isUntrusted) {
    severity =
      hitRes.count >= ACCESS_CONTROL_THRESHOLDS.CSRF_UNTRUSTED_ORIGIN_HIGH
        ? SECURITY_SEVERITIES.HIGH
        : SECURITY_SEVERITIES.MEDIUM;
  } else if (hitRes.count >= ACCESS_CONTROL_THRESHOLDS.CSRF_MISSING_ORIGIN_MEDIUM) {
    severity = SECURITY_SEVERITIES.MEDIUM;
  }

  let safeOriginHost = null;
  if (observedOrigin) {
    try {
      safeOriginHost = new URL(String(observedOrigin)).origin;
    } catch {
      safeOriginHost = sanitizeSecurityText(String(observedOrigin), 128);
    }
  }

  return emitAccessControlEvent(
    {
      rule: ACCESS_CONTROL_RULES.CSRF_ORIGIN_FAILURE_BURST,
      dedupScope: `${originState}:${sourceKey}`,
      severity,
      riskScore: isUntrusted ? Math.min(85, 50 + hitRes.count * 6) : Math.min(55, 20 + hitRes.count * 3),
      actor,
      requestContext: reqCtx,
      resource: {
        type: "CSRF_GUARD",
        id: sanitizeSecurityText(reqCtx.path || "/", 128),
        summary: `Cookie-authenticated state change rejected (${originState})`,
      },
      threshold,
      observedCount: hitRes.count,
      signals: [isUntrusted ? "untrusted_cross_site_origin" : "missing_origin_cookie_mutation"],
      metadata: {
        originState,
        observedOrigin: safeOriginHost,
        method: reqCtx.method,
      },
    },
    deps,
  );
};
