import mongoose from "mongoose";
import { SECURITY_SEVERITIES } from "../constants/security.constants.js";
import {
  AUTH_DETECTION_REDIS_KEYS,
  AUTH_DETECTION_RULES,
  AUTH_DETECTION_THRESHOLDS,
  AUTH_DETECTION_WINDOW_SECONDS,
  CONCURRENT_REFRESH_GRACE_SECONDS,
  DETECTION_DEDUP_COOLDOWN_SECONDS,
  OTP_BURST_WINDOW_SECONDS,
} from "../constants/authDetection.constants.js";
import {
  acquireDetectionDedup,
  addToDetectionSet,
  clearDetectionKey,
  getDetectionCounter,
  getGraceValue,
  incrementDetectionCounter,
  setGraceValue,
} from "../utils/detectionRedis.util.js";
import {
  extractRequestContext,
  hashTokenFingerprint,
  hmacCorrelationHash,
  maskIdentifier,
  resolvePortalFromRole,
} from "../utils/detectionContext.util.js";
import { sanitizeSecurityText, sha256Hex } from "../utils/canonicalize.util.js";
import { recordSecurityEventBestEffort } from "./securityEvent.service.js";

const normalizeSafeUserId = (rawId) => {
  if (!rawId) return null;
  if (rawId instanceof mongoose.Types.ObjectId) return rawId;
  const str = String(rawId).trim();
  return /^[a-f0-9]{24}$/i.test(str) ? str : null;
};

const buildDedupBucket = (seconds = DETECTION_DEDUP_COOLDOWN_SECONDS) =>
  Math.floor(Date.now() / (seconds * 1000));

const emitThresholdEvent = async (
  {
    rule,
    dedupScope,
    cooldownSeconds = DETECTION_DEDUP_COOLDOWN_SECONDS,
    severity = rule.defaultSeverity,
    riskScore,
    actor,
    requestContext,
    resource,
    threshold,
    observedCount,
    windowSeconds,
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

  const bucket = buildDedupBucket(cooldownSeconds);
  const stableDedupKey = sha256Hex(`${rule.ruleId}:${dedupScope}:${bucket}`);

  const recordResult = await eventRecorder({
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
    ...recordResult,
  };
};

/* -------------------------------------------------------------------------- */
/*                      1. Brute-Force Login Detection                        */
/* -------------------------------------------------------------------------- */

export const detectFailedLoginAttempt = async (
  { email, user = null, reason = "INVALID_CREDENTIALS", requestMeta = {} } = {},
  deps = {},
) => {
  const reqCtx = extractRequestContext({ statusCode: 401, ...requestMeta });
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const contactHash = hmacCorrelationHash("acct", normalizedEmail);
  const portal = resolvePortalFromRole(user?.role);

  const actor = {
    userId: normalizeSafeUserId(user?._id),
    role: user?.role || null,
    portal,
    emailMasked: maskIdentifier(normalizedEmail),
    accountRef: contactHash ? contactHash.slice(0, 16) : null,
    isAuthenticated: false,
  };

  const results = [];
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  let acctFailCount = 0;
  if (contactHash) {
    const acctRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.LOGIN_ACCT_FAIL}:${contactHash}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    acctFailCount = acctRes.count;

    if (acctFailCount >= AUTH_DETECTION_THRESHOLDS.LOGIN_ACCOUNT_FAIL_MEDIUM) {
      const severity =
        acctFailCount >= AUTH_DETECTION_THRESHOLDS.LOGIN_ACCOUNT_FAIL_HIGH
          ? SECURITY_SEVERITIES.HIGH
          : SECURITY_SEVERITIES.MEDIUM;
      const riskScore = Math.min(90, 35 + acctFailCount * 4);
      results.push(
        await emitThresholdEvent(
          {
            rule: AUTH_DETECTION_RULES.LOGIN_ACCOUNT_BRUTE_FORCE,
            dedupScope: contactHash,
            severity,
            riskScore,
            actor,
            requestContext: reqCtx,
            resource: {
              type: "AUTH_ACCOUNT",
              id: contactHash.slice(0, 24),
              summary: "Repeated failed password login attempts against account",
            },
            threshold: AUTH_DETECTION_THRESHOLDS.LOGIN_ACCOUNT_FAIL_MEDIUM,
            observedCount: acctFailCount,
            windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
            signals: ["failed_login_burst", "account_targeting"],
            metadata: { reason: sanitizeSecurityText(reason, 64), portal },
          },
          deps,
        ),
      );
    }

    if (reqCtx.ipHash) {
      const ipsSet = await (deps.setAdder || addToDetectionSet)(
        `${AUTH_DETECTION_REDIS_KEYS.LOGIN_ACCT_IPS}:${contactHash}`,
        reqCtx.ipHash,
        AUTH_DETECTION_WINDOW_SECONDS,
        redisOpts,
      );
      if (ipsSet.cardinality >= AUTH_DETECTION_THRESHOLDS.LOGIN_DISTRIBUTED_DISTINCT_IPS) {
        results.push(
          await emitThresholdEvent(
            {
              rule: AUTH_DETECTION_RULES.LOGIN_DISTRIBUTED_TARGETING,
              dedupScope: contactHash,
              severity: SECURITY_SEVERITIES.HIGH,
              riskScore: Math.min(95, 55 + ipsSet.cardinality * 5),
              actor,
              requestContext: reqCtx,
              resource: {
                type: "AUTH_ACCOUNT",
                id: contactHash.slice(0, 24),
                summary: "Distributed failed login attempts against account from multiple IPs",
              },
              threshold: AUTH_DETECTION_THRESHOLDS.LOGIN_DISTRIBUTED_DISTINCT_IPS,
              observedCount: ipsSet.cardinality,
              windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
              signals: ["distributed_ip_targeting", "credential_stuffing"],
              metadata: {
                distinctIps: ipsSet.cardinality,
                acctFailCount,
                reason: sanitizeSecurityText(reason, 64),
              },
            },
            deps,
          ),
        );
      }
    }
  }

  if (reqCtx.ipHash) {
    const ipRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.LOGIN_IP_FAIL}:${reqCtx.ipHash}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );

    if (ipRes.count >= AUTH_DETECTION_THRESHOLDS.LOGIN_IP_FAIL_MEDIUM) {
      const severity =
        ipRes.count >= AUTH_DETECTION_THRESHOLDS.LOGIN_IP_FAIL_HIGH
          ? SECURITY_SEVERITIES.HIGH
          : SECURITY_SEVERITIES.MEDIUM;
      results.push(
        await emitThresholdEvent(
          {
            rule: AUTH_DETECTION_RULES.LOGIN_SOURCE_BRUTE_FORCE,
            dedupScope: reqCtx.ipHash,
            severity,
            riskScore: Math.min(85, 30 + ipRes.count * 2),
            actor: { ...actor, userId: null },
            requestContext: reqCtx,
            resource: {
              type: "AUTH_SOURCE",
              id: reqCtx.ipHash.slice(0, 24),
              summary: "High volume of failed login attempts from one source IP",
            },
            threshold: AUTH_DETECTION_THRESHOLDS.LOGIN_IP_FAIL_MEDIUM,
            observedCount: ipRes.count,
            windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
            signals: ["source_ip_velocity"],
            metadata: { ipFailCount: ipRes.count },
          },
          deps,
        ),
      );
    }

    if (contactHash) {
      const acctsSet = await (deps.setAdder || addToDetectionSet)(
        `${AUTH_DETECTION_REDIS_KEYS.LOGIN_IP_ACCTS}:${reqCtx.ipHash}`,
        contactHash,
        AUTH_DETECTION_WINDOW_SECONDS,
        redisOpts,
      );
      if (acctsSet.cardinality >= AUTH_DETECTION_THRESHOLDS.LOGIN_SPRAY_DISTINCT_ACCOUNTS) {
        results.push(
          await emitThresholdEvent(
            {
              rule: AUTH_DETECTION_RULES.LOGIN_PASSWORD_SPRAY,
              dedupScope: reqCtx.ipHash,
              severity: SECURITY_SEVERITIES.HIGH,
              riskScore: Math.min(95, 55 + acctsSet.cardinality * 5),
              actor: { ...actor, userId: null, emailMasked: null, accountRef: null },
              requestContext: reqCtx,
              resource: {
                type: "AUTH_SOURCE",
                id: reqCtx.ipHash.slice(0, 24),
                summary: "Multiple accounts targeted with failed logins from single source",
              },
              threshold: AUTH_DETECTION_THRESHOLDS.LOGIN_SPRAY_DISTINCT_ACCOUNTS,
              observedCount: acctsSet.cardinality,
              windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
              signals: ["password_spray", "multi_account_targeting"],
              metadata: { distinctAccounts: acctsSet.cardinality, ipFailCount: ipRes.count },
            },
            deps,
          ),
        );
      }
    }
  }

  return results;
};

export const detectSuccessfulLoginAfterFailures = async (
  { email, user, extraPortalMeta = {}, requestMeta = {} } = {},
  deps = {},
) => {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const contactHash = hmacCorrelationHash("acct", normalizedEmail || String(user?._id || ""));
  if (!contactHash) return { emitted: false, skipped: true };

  const redisOpts = { redisClientProvider: deps.redisClientProvider };
  const acctFailKey = `${AUTH_DETECTION_REDIS_KEYS.LOGIN_ACCT_FAIL}:${contactHash}`;
  const previousFailures = await (deps.counterGetter || getDetectionCounter)(
    acctFailKey,
    redisOpts,
  );

  if (previousFailures < AUTH_DETECTION_THRESHOLDS.LOGIN_SUCCESS_AFTER_FAILURES) {
    return { emitted: false, previousFailures };
  }

  const reqCtx = extractRequestContext({ statusCode: 200, ...requestMeta });
  const portal = resolvePortalFromRole(user?.role, extraPortalMeta);
  const severity =
    previousFailures >= AUTH_DETECTION_THRESHOLDS.LOGIN_ACCOUNT_FAIL_HIGH
      ? SECURITY_SEVERITIES.HIGH
      : SECURITY_SEVERITIES.MEDIUM;

  const outcome = await emitThresholdEvent(
    {
      rule: AUTH_DETECTION_RULES.LOGIN_SUCCESS_AFTER_FAILURES,
      dedupScope: contactHash,
      severity,
      riskScore: Math.min(90, 45 + previousFailures * 4),
      actor: {
        userId: normalizeSafeUserId(user?._id),
        role: user?.role || null,
        portal,
        emailMasked: maskIdentifier(normalizedEmail || user?.email),
        accountRef: contactHash.slice(0, 16),
        isAuthenticated: true,
      },
      requestContext: reqCtx,
      resource: {
        type: "USER",
        id: user?._id ? String(user._id) : contactHash.slice(0, 24),
        summary: "Successful authentication preceded by repeated login failures",
      },
      threshold: AUTH_DETECTION_THRESHOLDS.LOGIN_SUCCESS_AFTER_FAILURES,
      observedCount: previousFailures,
      windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
      signals: ["success_after_brute_force"],
      metadata: { previousFailures, portal },
    },
    deps,
  );

  await (deps.keyClearer || clearDetectionKey)(acctFailKey, redisOpts);
  return outcome;
};

/* -------------------------------------------------------------------------- */
/*                      2. OTP Abuse & Verification Detection                 */
/* -------------------------------------------------------------------------- */

export const detectOtpSendEvent = async (
  {
    identifier,
    isPhone = false,
    purpose = "UNKNOWN",
    user = null,
    outcome = "SENT", // SENT | COOLDOWN | RATE_LIMITED
    requestMeta = {},
  } = {},
  deps = {},
) => {
  const normalizedId = typeof identifier === "string" ? identifier.trim().toLowerCase() : "";
  const contactHash = hmacCorrelationHash("otp_contact", normalizedId);
  const reqCtx = extractRequestContext({
    statusCode: outcome === "SENT" ? 200 : 429,
    ...requestMeta,
  });
  const portal = resolvePortalFromRole(user?.role);
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  const actor = {
    userId: normalizeSafeUserId(user?._id),
    role: user?.role || null,
    portal,
    emailMasked: maskIdentifier(normalizedId, { isPhone }),
    accountRef: contactHash ? contactHash.slice(0, 16) : null,
    isAuthenticated: Boolean(user?._id && outcome === "SENT"),
  };

  const results = [];

  if (contactHash) {
    if (outcome === "COOLDOWN" || outcome === "RATE_LIMITED") {
      const abuseRes = await (deps.counterIncrementer || incrementDetectionCounter)(
        `${AUTH_DETECTION_REDIS_KEYS.OTP_COOLDOWN_ABUSE}:${purpose}:${contactHash}`,
        AUTH_DETECTION_WINDOW_SECONDS,
        redisOpts,
      );
      if (abuseRes.count >= AUTH_DETECTION_THRESHOLDS.OTP_COOLDOWN_ABUSE_MEDIUM) {
        results.push(
          await emitThresholdEvent(
            {
              rule: AUTH_DETECTION_RULES.OTP_GENERATION_ABUSE,
              dedupScope: `${purpose}:${contactHash}:cooldown`,
              severity: SECURITY_SEVERITIES.MEDIUM,
              riskScore: Math.min(80, 40 + abuseRes.count * 8),
              actor,
              requestContext: reqCtx,
              resource: {
                type: "OTP_FLOW",
                id: `${purpose}:${contactHash.slice(0, 16)}`,
                summary: `Repeated OTP ${outcome.toLowerCase()} hits`,
              },
              threshold: AUTH_DETECTION_THRESHOLDS.OTP_COOLDOWN_ABUSE_MEDIUM,
              observedCount: abuseRes.count,
              windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
              signals: ["otp_resend_cooldown_abuse"],
              metadata: { purpose, outcome },
            },
            deps,
          ),
        );
      }
    } else {
      const sendRes = await (deps.counterIncrementer || incrementDetectionCounter)(
        `${AUTH_DETECTION_REDIS_KEYS.OTP_SEND_COUNT}:${purpose}:${contactHash}`,
        AUTH_DETECTION_WINDOW_SECONDS,
        redisOpts,
      );
      if (sendRes.count >= AUTH_DETECTION_THRESHOLDS.OTP_SEND_EXCESSIVE_MEDIUM) {
        results.push(
          await emitThresholdEvent(
            {
              rule: AUTH_DETECTION_RULES.OTP_GENERATION_ABUSE,
              dedupScope: `${purpose}:${contactHash}:send`,
              severity: SECURITY_SEVERITIES.MEDIUM,
              riskScore: Math.min(80, 35 + sendRes.count * 7),
              actor,
              requestContext: reqCtx,
              resource: {
                type: "OTP_FLOW",
                id: `${purpose}:${contactHash.slice(0, 16)}`,
                summary: "Excessive OTP generation/resend requests",
              },
              threshold: AUTH_DETECTION_THRESHOLDS.OTP_SEND_EXCESSIVE_MEDIUM,
              observedCount: sendRes.count,
              windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
              signals: ["otp_excessive_generation"],
              metadata: { purpose, sendCount: sendRes.count },
            },
            deps,
          ),
        );
      }
    }
  }

  if (reqCtx.ipHash && contactHash) {
    const contactSet = await (deps.setAdder || addToDetectionSet)(
      `${AUTH_DETECTION_REDIS_KEYS.OTP_IP_CONTACTS}:${reqCtx.ipHash}`,
      contactHash,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (
      contactSet.cardinality >= AUTH_DETECTION_THRESHOLDS.OTP_SOURCE_SPRAY_DISTINCT_CONTACTS
    ) {
      results.push(
        await emitThresholdEvent(
          {
            rule: AUTH_DETECTION_RULES.OTP_MULTI_CONTACT_ABUSE,
            dedupScope: reqCtx.ipHash,
            severity: SECURITY_SEVERITIES.HIGH,
            riskScore: Math.min(90, 50 + contactSet.cardinality * 6),
            actor: { ...actor, userId: null, emailMasked: null, accountRef: null },
            requestContext: reqCtx,
            resource: {
              type: "OTP_SOURCE",
              id: reqCtx.ipHash.slice(0, 24),
              summary: "Multiple contact identifiers targeted with OTP requests from one IP",
            },
            threshold: AUTH_DETECTION_THRESHOLDS.OTP_SOURCE_SPRAY_DISTINCT_CONTACTS,
            observedCount: contactSet.cardinality,
            windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
            signals: ["otp_multi_contact_spray"],
            metadata: { purpose, distinctContacts: contactSet.cardinality },
          },
          deps,
        ),
      );
    }
  }

  return results;
};

export const detectOtpVerificationOutcome = async (
  {
    identifier,
    isPhone = false,
    purpose = "UNKNOWN",
    outcome = "INVALID", // INVALID | EXPIRED | LOCKED | SUCCESS
    attempts = null,
    user = null,
    requestMeta = {},
  } = {},
  deps = {},
) => {
  if (outcome === "SUCCESS") {
    return [];
  }

  const normalizedId = typeof identifier === "string" ? identifier.trim().toLowerCase() : "";
  const contactHash = hmacCorrelationHash("otp_contact", normalizedId);
  const reqCtx = extractRequestContext({
    statusCode: outcome === "LOCKED" ? 429 : 400,
    ...requestMeta,
  });
  const portal = resolvePortalFromRole(user?.role);
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  const actor = {
    userId: normalizeSafeUserId(user?._id),
    role: user?.role || null,
    portal,
    emailMasked: maskIdentifier(normalizedId, { isPhone }),
    accountRef: contactHash ? contactHash.slice(0, 16) : null,
    isAuthenticated: false,
  };

  const results = [];

  if (outcome === "LOCKED" && contactHash) {
    results.push(
      await emitThresholdEvent(
        {
          rule: AUTH_DETECTION_RULES.OTP_LOCKOUT_EXCEEDED,
          dedupScope: `${purpose}:${contactHash}:locked`,
          severity: SECURITY_SEVERITIES.HIGH,
          riskScore: 70,
          actor,
          requestContext: reqCtx,
          resource: {
            type: "OTP_FLOW",
            id: `${purpose}:${contactHash.slice(0, 16)}`,
            summary: "OTP maximum verification attempts reached or exceeded",
          },
          threshold: AUTH_DETECTION_THRESHOLDS.OTP_VERIFY_FAIL_HIGH,
          observedCount: attempts ?? AUTH_DETECTION_THRESHOLDS.OTP_VERIFY_FAIL_HIGH,
          windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
          signals: ["otp_attempt_lockout"],
          metadata: { purpose, attempts: attempts ?? null },
        },
        deps,
      ),
    );
  } else if (outcome === "EXPIRED" && contactHash) {
    const expRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.OTP_EXPIRED_FAIL}:${purpose}:${contactHash}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (expRes.count >= AUTH_DETECTION_THRESHOLDS.OTP_EXPIRED_ATTEMPT_MEDIUM) {
      results.push(
        await emitThresholdEvent(
          {
            rule: AUTH_DETECTION_RULES.OTP_EXPIRED_ATTEMPTS,
            dedupScope: `${purpose}:${contactHash}:expired`,
            severity: expRes.count >= 6 ? SECURITY_SEVERITIES.MEDIUM : SECURITY_SEVERITIES.LOW,
            riskScore: Math.min(60, 20 + expRes.count * 5),
            actor,
            requestContext: reqCtx,
            resource: {
              type: "OTP_FLOW",
              id: `${purpose}:${contactHash.slice(0, 16)}`,
              summary: "Repeated verification attempts with expired/missing OTP",
            },
            threshold: AUTH_DETECTION_THRESHOLDS.OTP_EXPIRED_ATTEMPT_MEDIUM,
            observedCount: expRes.count,
            windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
            signals: ["otp_expired_attempt_burst"],
            metadata: { purpose },
          },
          deps,
        ),
      );
    }
  } else if (outcome === "INVALID" && contactHash) {
    const failRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.OTP_VERIFY_FAIL}:${purpose}:${contactHash}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (failRes.count >= AUTH_DETECTION_THRESHOLDS.OTP_VERIFY_FAIL_MEDIUM) {
      const severity =
        failRes.count >= AUTH_DETECTION_THRESHOLDS.OTP_VERIFY_FAIL_HIGH
          ? SECURITY_SEVERITIES.HIGH
          : SECURITY_SEVERITIES.MEDIUM;
      results.push(
        await emitThresholdEvent(
          {
            rule: AUTH_DETECTION_RULES.OTP_VERIFY_FAIL_BURST,
            dedupScope: `${purpose}:${contactHash}:invalid`,
            severity,
            riskScore: Math.min(85, 35 + failRes.count * 8),
            actor,
            requestContext: reqCtx,
            resource: {
              type: "OTP_FLOW",
              id: `${purpose}:${contactHash.slice(0, 16)}`,
              summary: "Repeated invalid OTP verification attempts",
            },
            threshold: AUTH_DETECTION_THRESHOLDS.OTP_VERIFY_FAIL_MEDIUM,
            observedCount: failRes.count,
            windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
            signals: ["otp_invalid_code_burst"],
            metadata: { purpose, attempts: attempts ?? failRes.count },
          },
          deps,
        ),
      );
    }
  }

  // Short-window automation velocity check (60s)
  const autoScope = reqCtx.ipHash || contactHash;
  if (autoScope) {
    const burstRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.OTP_AUTOMATION_BURST}:${autoScope}`,
      OTP_BURST_WINDOW_SECONDS,
      redisOpts,
    );
    if (burstRes.count >= AUTH_DETECTION_THRESHOLDS.OTP_AUTOMATION_BURST_COUNT) {
      results.push(
        await emitThresholdEvent(
          {
            rule: AUTH_DETECTION_RULES.OTP_AUTOMATION_BURST,
            dedupScope: autoScope,
            severity: SECURITY_SEVERITIES.HIGH,
            riskScore: Math.min(90, 55 + burstRes.count * 4),
            actor,
            requestContext: reqCtx,
            resource: {
              type: "OTP_FLOW",
              id: String(autoScope).slice(0, 24),
              summary: "High-velocity OTP verification burst suggesting automation",
            },
            threshold: AUTH_DETECTION_THRESHOLDS.OTP_AUTOMATION_BURST_COUNT,
            observedCount: burstRes.count,
            windowSeconds: OTP_BURST_WINDOW_SECONDS,
            signals: ["otp_automation_velocity"],
            metadata: { purpose, outcome },
          },
          deps,
        ),
      );
    }
  }

  if (reqCtx.ipHash && contactHash) {
    const contactSet = await (deps.setAdder || addToDetectionSet)(
      `${AUTH_DETECTION_REDIS_KEYS.OTP_IP_CONTACTS}:${reqCtx.ipHash}`,
      contactHash,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (
      contactSet.cardinality >= AUTH_DETECTION_THRESHOLDS.OTP_SOURCE_SPRAY_DISTINCT_CONTACTS
    ) {
      results.push(
        await emitThresholdEvent(
          {
            rule: AUTH_DETECTION_RULES.OTP_MULTI_CONTACT_ABUSE,
            dedupScope: reqCtx.ipHash,
            severity: SECURITY_SEVERITIES.HIGH,
            riskScore: Math.min(90, 50 + contactSet.cardinality * 6),
            actor: { ...actor, userId: null, emailMasked: null, accountRef: null },
            requestContext: reqCtx,
            resource: {
              type: "OTP_SOURCE",
              id: reqCtx.ipHash.slice(0, 24),
              summary: "Multiple accounts targeted during OTP verification from one IP",
            },
            threshold: AUTH_DETECTION_THRESHOLDS.OTP_SOURCE_SPRAY_DISTINCT_CONTACTS,
            observedCount: contactSet.cardinality,
            windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
            signals: ["otp_multi_contact_spray"],
            metadata: { purpose, outcome, distinctContacts: contactSet.cardinality },
          },
          deps,
        ),
      );
    }
  }

  return results;
};

/* -------------------------------------------------------------------------- */
/*             3. JWT & Refresh-Token Replay / Reuse Detection                */
/* -------------------------------------------------------------------------- */

export const recordRefreshRotationGrace = async (
  { scopeKey, previousToken, requestMeta = {} } = {},
  deps = {},
) => {
  const tokenFp = hashTokenFingerprint(previousToken);
  if (!scopeKey || !tokenFp) return false;
  const reqCtx = extractRequestContext(requestMeta);
  const key = `${AUTH_DETECTION_REDIS_KEYS.REFRESH_GRACE}:${scopeKey}:${tokenFp}`;

  return (deps.graceSetter || setGraceValue)(
    key,
    {
      ipHash: reqCtx.ipHash,
      deviceFingerprint: reqCtx.deviceFingerprint,
      rotatedAt: Date.now(),
    },
    CONCURRENT_REFRESH_GRACE_SECONDS,
    { redisClientProvider: deps.redisClientProvider },
  );
};

export const detectRefreshTokenThreat = async (
  {
    reason, // REPLAY_OR_MISMATCH | REVOKED_REFRESH_REUSE | SESSION_INACTIVE_OR_REVOKED | EXPIRED_REFRESH | INVALID_REFRESH_JWT | PASSWORD_CHANGED
    user = null,
    session = null,
    scopeKey = null,
    incomingToken = null,
    requestMeta = {},
  } = {},
  deps = {},
) => {
  const reqCtx = extractRequestContext({ statusCode: 401, ...requestMeta });
  const portal = resolvePortalFromRole(user?.role);
  const tokenFp = hashTokenFingerprint(incomingToken);
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  const actor = {
    userId: normalizeSafeUserId(user?._id),
    role: user?.role || null,
    portal,
    emailMasked: maskIdentifier(user?.email),
    accountRef: session?._id ? String(session._id) : user?._id ? String(user._id) : null,
    isAuthenticated: false,
  };

  // Legitimate expiry is normal unless looped aggressively
  if (reason === "EXPIRED_REFRESH") {
    const scope = reqCtx.ipHash || (user?._id ? String(user._id) : "anon");
    const loopRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.EXPIRED_REFRESH_IP}:${scope}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (loopRes.count < AUTH_DETECTION_THRESHOLDS.EXPIRED_REFRESH_LOOP_LOW) {
      return { emitted: false, benignExpiry: true, count: loopRes.count };
    }
    return emitThresholdEvent(
      {
        rule: AUTH_DETECTION_RULES.EXPIRED_REFRESH_LOOP,
        dedupScope: scope,
        severity: SECURITY_SEVERITIES.LOW,
        riskScore: 20,
        actor,
        requestContext: reqCtx,
        resource: {
          type: "REFRESH_TOKEN",
          id: tokenFp || scope.slice(0, 24),
          summary: "Repeated refresh attempts using expired refresh tokens",
        },
        threshold: AUTH_DETECTION_THRESHOLDS.EXPIRED_REFRESH_LOOP_LOW,
        observedCount: loopRes.count,
        windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
        signals: ["expired_refresh_loop"],
        metadata: { tokenFingerprint: tokenFp },
      },
      deps,
    );
  }

  if (reason === "INVALID_REFRESH_JWT") {
    const scope = reqCtx.ipHash || "unknown";
    const invRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.INVALID_JWT_IP}:${scope}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (invRes.count < AUTH_DETECTION_THRESHOLDS.INVALID_JWT_BURST_MEDIUM) {
      return { emitted: false, belowThreshold: true, count: invRes.count };
    }
    return emitThresholdEvent(
      {
        rule: AUTH_DETECTION_RULES.INVALID_JWT_BURST,
        dedupScope: `rt:${scope}`,
        severity: SECURITY_SEVERITIES.MEDIUM,
        riskScore: Math.min(75, 35 + invRes.count * 4),
        actor: { ...actor, userId: null },
        requestContext: reqCtx,
        resource: {
          type: "JWT",
          id: tokenFp || scope.slice(0, 24),
          summary: "Repeated invalid or malformed refresh JWT presentations",
        },
        threshold: AUTH_DETECTION_THRESHOLDS.INVALID_JWT_BURST_MEDIUM,
        observedCount: invRes.count,
        windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
        signals: ["invalid_jwt_signature_burst"],
        metadata: { tokenType: "refresh", tokenFingerprint: tokenFp },
      },
      deps,
    );
  }

  if (reason === "REPLAY_OR_MISMATCH") {
    const resolvedScope =
      scopeKey || (session?._id ? `admin:${session._id}` : user?._id ? `user:${user._id}` : null);
    let graceMatch = null;
    if (resolvedScope && tokenFp) {
      graceMatch = await (deps.graceGetter || getGraceValue)(
        `${AUTH_DETECTION_REDIS_KEYS.REFRESH_GRACE}:${resolvedScope}:${tokenFp}`,
        redisOpts,
      );
    }

    // Same IP within 10s grace after rotation -> likely concurrent tab refresh, not confirmed attack
    const isSameIpGrace =
      graceMatch &&
      (!graceMatch.ipHash || !reqCtx.ipHash || graceMatch.ipHash === reqCtx.ipHash);

    if (isSameIpGrace) {
      return emitThresholdEvent(
        {
          rule: AUTH_DETECTION_RULES.CONCURRENT_REFRESH_RACE,
          dedupScope: `${resolvedScope}:${tokenFp}`,
          severity: SECURITY_SEVERITIES.LOW,
          riskScore: 10,
          actor,
          requestContext: reqCtx,
          resource: {
            type: "SESSION",
            id: resolvedScope,
            summary: "Concurrent refresh request presented recently-rotated token within grace window",
          },
          threshold: 1,
          observedCount: 1,
          windowSeconds: CONCURRENT_REFRESH_GRACE_SECONDS,
          signals: ["concurrent_refresh_grace_window"],
          metadata: { tokenFingerprint: tokenFp, withinGraceWindow: true },
        },
        deps,
      );
    }

    return emitThresholdEvent(
      {
        rule: AUTH_DETECTION_RULES.REFRESH_TOKEN_REPLAY,
        dedupScope: `${resolvedScope || "unknown"}:${tokenFp || "none"}`,
        severity: SECURITY_SEVERITIES.CRITICAL,
        riskScore: 95,
        actor,
        requestContext: reqCtx,
        resource: {
          type: "SESSION",
          id: resolvedScope || "unknown",
          summary: "Confirmed refresh token replay or mismatch after rotation",
        },
        threshold: 1,
        observedCount: 1,
        windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
        signals: ["refresh_token_replay", graceMatch ? "cross_ip_grace_mismatch" : "rotated_token_reused"],
        metadata: {
          tokenFingerprint: tokenFp,
          sessionId: session?._id ? String(session._id) : null,
          portal,
        },
      },
      deps,
    );
  }

  if (reason === "REVOKED_REFRESH_REUSE") {
    const userScope = user?._id ? String(user._id) : "unknown";
    const reuseRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.REVOKED_REFRESH_USER}:${userScope}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    return emitThresholdEvent(
      {
        rule: AUTH_DETECTION_RULES.REVOKED_REFRESH_REUSE,
        dedupScope: `${userScope}:${tokenFp || "revoked"}`,
        severity: SECURITY_SEVERITIES.HIGH,
        riskScore: Math.min(95, 70 + reuseRes.count * 5),
        actor,
        requestContext: reqCtx,
        resource: {
          type: "SESSION",
          id: userScope,
          summary: "Attempted refresh using a previously revoked persistent refresh token",
        },
        threshold: AUTH_DETECTION_THRESHOLDS.REVOKED_REFRESH_REUSE_MEDIUM,
        observedCount: reuseRes.count,
        windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
        signals: ["revoked_refresh_token_reuse"],
        metadata: { tokenFingerprint: tokenFp, portal },
      },
      deps,
    );
  }

  if (reason === "SESSION_INACTIVE_OR_REVOKED" || reason === "PASSWORD_CHANGED") {
    const scope = session?._id ? String(session._id) : user?._id ? String(user._id) : "unknown";
    const revRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.REVOKED_ACCESS_USER}:${scope}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (revRes.count < AUTH_DETECTION_THRESHOLDS.REVOKED_SESSION_ACCESS_MEDIUM) {
      return { emitted: false, belowThreshold: true, count: revRes.count };
    }
    return emitThresholdEvent(
      {
        rule: AUTH_DETECTION_RULES.REVOKED_SESSION_ACCESS,
        dedupScope: scope,
        severity:
          revRes.count >= AUTH_DETECTION_THRESHOLDS.REVOKED_SESSION_ACCESS_HIGH
            ? SECURITY_SEVERITIES.HIGH
            : SECURITY_SEVERITIES.MEDIUM,
        riskScore: Math.min(85, 45 + revRes.count * 6),
        actor,
        requestContext: reqCtx,
        resource: {
          type: "SESSION",
          id: scope,
          summary: "Repeated refresh attempts against a revoked or password-invalidated session",
        },
        threshold: AUTH_DETECTION_THRESHOLDS.REVOKED_SESSION_ACCESS_MEDIUM,
        observedCount: revRes.count,
        windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
        signals: ["revoked_session_reuse"],
        metadata: { reason, tokenFingerprint: tokenFp, portal },
      },
      deps,
    );
  }

  return { emitted: false, ignored: true };
};

export const detectAccessTokenThreat = async (
  { reason, user = null, sessionId = null, token = null, requestMeta = {} } = {},
  deps = {},
) => {
  // Normal expired access token is never logged as a security threat.
  if (reason === "EXPIRED_JWT") {
    return { emitted: false, benignExpiry: true };
  }

  const reqCtx = extractRequestContext({ statusCode: 401, ...requestMeta });
  const portal = resolvePortalFromRole(user?.role);
  const tokenFp = hashTokenFingerprint(token);
  const redisOpts = { redisClientProvider: deps.redisClientProvider };

  if (reason === "INVALID_JWT") {
    const scope = reqCtx.ipHash || "unknown";
    const invRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.INVALID_JWT_IP}:${scope}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (invRes.count < AUTH_DETECTION_THRESHOLDS.INVALID_JWT_BURST_MEDIUM) {
      return { emitted: false, belowThreshold: true, count: invRes.count };
    }
    return emitThresholdEvent(
      {
        rule: AUTH_DETECTION_RULES.INVALID_JWT_BURST,
        dedupScope: `at:${scope}`,
        severity: SECURITY_SEVERITIES.MEDIUM,
        riskScore: Math.min(75, 35 + invRes.count * 4),
        actor: {
          userId: null,
          role: null,
          portal,
          emailMasked: null,
          accountRef: null,
          isAuthenticated: false,
        },
        requestContext: reqCtx,
        resource: {
          type: "JWT",
          id: tokenFp || scope.slice(0, 24),
          summary: "Repeated invalid access JWT signature or malformed bearer token attempts",
        },
        threshold: AUTH_DETECTION_THRESHOLDS.INVALID_JWT_BURST_MEDIUM,
        observedCount: invRes.count,
        windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
        signals: ["invalid_jwt_signature_burst"],
        metadata: { tokenType: "access", tokenFingerprint: tokenFp },
      },
      deps,
    );
  }

  if (reason === "SESSION_REVOKED" || reason === "PASSWORD_CHANGED") {
    const scope = sessionId ? String(sessionId) : user?._id ? String(user._id) : "unknown";
    const revRes = await (deps.counterIncrementer || incrementDetectionCounter)(
      `${AUTH_DETECTION_REDIS_KEYS.REVOKED_ACCESS_USER}:${scope}`,
      AUTH_DETECTION_WINDOW_SECONDS,
      redisOpts,
    );
    if (revRes.count < AUTH_DETECTION_THRESHOLDS.REVOKED_SESSION_ACCESS_MEDIUM) {
      return { emitted: false, belowThreshold: true, count: revRes.count };
    }
    return emitThresholdEvent(
      {
        rule: AUTH_DETECTION_RULES.REVOKED_SESSION_ACCESS,
        dedupScope: `at:${scope}`,
        severity:
          revRes.count >= AUTH_DETECTION_THRESHOLDS.REVOKED_SESSION_ACCESS_HIGH
            ? SECURITY_SEVERITIES.HIGH
            : SECURITY_SEVERITIES.MEDIUM,
        riskScore: Math.min(85, 45 + revRes.count * 6),
        actor: {
          userId: normalizeSafeUserId(user?._id),
          role: user?.role || null,
          portal,
          emailMasked: maskIdentifier(user?.email),
          accountRef: sessionId ? String(sessionId) : user?._id ? String(user._id) : null,
          isAuthenticated: false,
        },
        requestContext: reqCtx,
        resource: {
          type: "SESSION",
          id: scope,
          summary: "Repeated API requests using revoked session or pre-password-change JWT",
        },
        threshold: AUTH_DETECTION_THRESHOLDS.REVOKED_SESSION_ACCESS_MEDIUM,
        observedCount: revRes.count,
        windowSeconds: AUTH_DETECTION_WINDOW_SECONDS,
        signals: ["revoked_session_reuse"],
        metadata: { reason, tokenFingerprint: tokenFp, portal },
      },
      deps,
    );
  }

  return { emitted: false, ignored: true };
};
