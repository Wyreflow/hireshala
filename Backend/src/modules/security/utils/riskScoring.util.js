import { getRedisClient } from "../../../config/redis.config.js";
import logger from "../../../config/logger.config.js";
import { RISK_LEVELS, SECURITY_CATEGORIES, SECURITY_SEVERITIES } from "../constants/security.constants.js";
import {
  ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS,
  CATEGORY_SEVERITY_FALLBACK_WEIGHTS,
  CORRELATION_RULES,
  RISK_ACTIVE_BUCKET_COUNT,
  RISK_BUCKET_SECONDS,
  RISK_DECAY_WEIGHTS,
  RISK_IDEMPOTENCY_TTL_SECONDS,
  RISK_LEVEL_THRESHOLDS,
  RISK_REDIS_KEYS,
  RISK_REDIS_TTL_SECONDS,
  RISK_SCOPES,
  RISK_SIGNAL_RULES,
  RULE_ID_ALIASES,
} from "../constants/riskScoring.constants.js";
import { isDetectionRedisReady } from "./detectionRedis.util.js";
import { hmacCorrelationHash } from "./detectionContext.util.js";
import { sanitizeSecurityText, sha256Hex } from "./canonicalize.util.js";

export const MAX_RISK_MEMORY_ENTRIES = 5000;
export const MAX_BUCKET_SIGNAL_FIELDS = 64;
export const MAX_BUCKET_EVENT_MARKERS = 250;
const UNATTRIBUTED_ACTOR_SENTINELS = new Set(["anon", "anonymous", "unknown"]);
const EVENT_MARKER_PREFIX = "EVT:";

const getScopeBucketMarkerKey = (scopeType, scopeKey, bucketId) =>
  `${RISK_REDIS_KEYS.scopeBucket(scopeType, scopeKey, bucketId)}:m`;

/**
 * Atomic Lua update for a time-bucketed scope score hash (KEYS[1]) and
 * bounded per-bucket idempotency marker hash (KEYS[2]):
 * - KEYS[1] holds ONLY signal score fields (<= MAX_BUCKET_SIGNAL_FIELDS) so HGETALL stays small.
 * - KEYS[2] holds ONLY EVT: markers (capped at MAX_BUCKET_EVENT_MARKERS).
 * - ARGV[1]: signalField (e.g. AUTH:RULE_AUTH_ACCOUNT_BRUTE_FORCE)
 * - ARGV[2]: eventMarkerField (EVT:<hash(eventId)>)
 * - ARGV[3]: incoming weight
 * - ARGV[4]: maxBucket cap
 * - ARGV[5]: ttlSeconds
 * - ARGV[6]: maxBucketMarkers
 * - ARGV[7]: maxBucketSignals
 * Returns { appliedValue, previousValue, appliedThisCall (1 | 0), markerCapExhausted (1 | 0) }
 */
const UPSERT_SCOPE_BUCKET_LUA = `
  local seen = redis.call("HGET", KEYS[2], ARGV[2])
  if seen then
    local existingVal = tonumber(redis.call("HGET", KEYS[1], ARGV[1])) or 0
    return { existingVal, existingVal, 0, 0 }
  end
  local currentRaw = redis.call("HGET", KEYS[1], ARGV[1])
  local currentVal = tonumber(currentRaw) or 0
  local incoming = tonumber(ARGV[3]) or 0
  local maxBucket = tonumber(ARGV[4]) or incoming
  local ttlSeconds = tonumber(ARGV[5]) or 2100
  local maxMarkers = tonumber(ARGV[6]) or 250
  local maxSignals = tonumber(ARGV[7]) or 64
  local markerCount = tonumber(redis.call("HLEN", KEYS[2])) or 0
  local signalCount = tonumber(redis.call("HLEN", KEYS[1])) or 0

  if markerCount >= maxMarkers then
    -- Marker hash reached its deterministic cap; preserve first-seen unseen signals safely
    -- without double-counting retries or bloating KEYS[2] / KEYS[1].
    if (not currentRaw) and signalCount < maxSignals then
      local firstVal = math.min(maxBucket, incoming)
      redis.call("HSET", KEYS[1], ARGV[1], tostring(firstVal))
      local ttl1 = redis.call("TTL", KEYS[1])
      if ttl1 < 0 then
        redis.call("EXPIRE", KEYS[1], ttlSeconds)
      end
      return { firstVal, 0, 1, 1 }
    end
    return { currentVal, currentVal, 0, 1 }
  end

  if (not currentRaw) and signalCount >= maxSignals then
    return { 0, 0, 0, 1 }
  end

  local nextVal = currentVal
  if currentVal == 0 then
    nextVal = math.min(maxBucket, incoming)
  else
    nextVal = math.max(currentVal, math.min(maxBucket, currentVal + math.floor(incoming * 0.5 + 0.5)))
  end
  redis.call("HSET", KEYS[1], ARGV[1], tostring(nextVal))
  redis.call("HSET", KEYS[2], ARGV[2], "1")
  local ttl1 = redis.call("TTL", KEYS[1])
  if ttl1 < 0 then
    redis.call("EXPIRE", KEYS[1], ttlSeconds)
  end
  local ttl2 = redis.call("TTL", KEYS[2])
  if ttl2 < 0 then
    redis.call("EXPIRE", KEYS[2], ttlSeconds)
  end
  return { nextVal, currentVal, 1, 0 }
`;

const memoryIdempotency = new Map();
const memoryScopeBuckets = new Map();

const pruneExpiredRiskMap = (map, now) => {
  for (const [k, v] of map.entries()) {
    if (v.expiresAt <= now) map.delete(k);
  }
  while (map.size >= MAX_RISK_MEMORY_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
};

export const resetRiskMemoryFallbackForTest = () => {
  memoryIdempotency.clear();
  memoryScopeBuckets.clear();
};

export const getRiskMemoryStats = () => ({
  idempotency: memoryIdempotency.size,
  buckets: memoryScopeBuckets.size,
});

export const clampRiskScore = (score) => {
  const num = Number(score);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
};

export const classifyRiskLevel = (score) => {
  const clamped = clampRiskScore(score);
  for (const band of RISK_LEVEL_THRESHOLDS) {
    if (clamped >= band.minScore) {
      return band.level;
    }
  }
  return RISK_LEVELS.LOW;
};

export const getRiskBucketId = (occurredAtMs = Date.now()) =>
  Math.floor(Number(occurredAtMs) / (RISK_BUCKET_SECONDS * 1000));

/**
 * Resolve weight, cap, and human-readable explanation for any SecurityEvent.
 */
export const resolveSignalContribution = (event) => {
  const rawRuleId = sanitizeSecurityText(event?.evidence?.ruleId || "", 100);
  const canonicalRuleId = RULE_ID_ALIASES[rawRuleId] || rawRuleId;
  const severity = event?.severity || SECURITY_SEVERITIES.LOW;
  const category = event?.category || SECURITY_CATEGORIES.AUTH;

  const knownRule = RISK_SIGNAL_RULES[canonicalRuleId];
  if (knownRule) {
    // Allow minor upward adjustment only when event severity is higher than typical rule weight
    const severityBoost =
      severity === SECURITY_SEVERITIES.CRITICAL ? 12 : severity === SECURITY_SEVERITIES.HIGH ? 4 : 0;
    const weight = Math.min(knownRule.maxWindowTotal, knownRule.weight + severityBoost);
    return {
      ruleId: canonicalRuleId,
      bucketField: `${category}:${canonicalRuleId}`,
      category,
      subcategory: event?.subcategory || null,
      weight,
      maxBucket: Math.min(knownRule.maxWindowTotal, Math.round(weight * 1.45)),
      maxWindowTotal: knownRule.maxWindowTotal,
      family: knownRule.family,
      explanation: knownRule.explanation,
    };
  }

  // Admin Accountability rules (RULE_ADMIN_*)
  if (canonicalRuleId.startsWith("RULE_ADMIN_")) {
    const outcome = String(event?.evidence?.metadata?.outcome || "").toUpperCase();
    let weight = ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS.LOW_ROUTINE_ACTION_WEIGHT;
    if (outcome === "REJECTED") {
      weight = ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS.REJECTED_ACTION_WEIGHT;
    } else if (outcome === "FAILED") {
      weight = ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS.FAILED_ACTION_WEIGHT;
    } else if (severity === SECURITY_SEVERITIES.HIGH || severity === SECURITY_SEVERITIES.CRITICAL) {
      weight = ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS.HIGH_PRIVILEGE_ACTION_WEIGHT;
    } else if (severity === SECURITY_SEVERITIES.MEDIUM) {
      weight = ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS.MEDIUM_SENSITIVE_ACTION_WEIGHT;
    }

    return {
      ruleId: canonicalRuleId,
      bucketField: `${category}:${canonicalRuleId}:${outcome || "SUCCESS"}`,
      category,
      subcategory: event?.subcategory || "ADMIN_ACTIVITY",
      weight,
      maxBucket: Math.round(weight * 1.4),
      maxWindowTotal: ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS.MAX_ADMIN_SINGLE_RULE_TOTAL,
      family: "ADMIN_ACCOUNTABILITY",
      explanation: `Administrative activity rule ${canonicalRuleId} (${outcome || "SUCCESS"})`,
    };
  }

  const categoryFallback =
    CATEGORY_SEVERITY_FALLBACK_WEIGHTS[category] ||
    CATEGORY_SEVERITY_FALLBACK_WEIGHTS[SECURITY_CATEGORIES.AUTH];
  const fallbackWeight = categoryFallback[severity] ?? categoryFallback.LOW;

  return {
    ruleId: canonicalRuleId || `RULE_${category}`,
    bucketField: `${category}:${canonicalRuleId || event?.eventType || category}`,
    category,
    subcategory: event?.subcategory || null,
    weight: fallbackWeight,
    maxBucket: Math.min(categoryFallback.maxWindowTotal, Math.round(fallbackWeight * 1.4)),
    maxWindowTotal: categoryFallback.maxWindowTotal,
    family: category,
    explanation: `Security event ${event?.eventType || category} (${severity})`,
  };
};

export const buildRiskScopeKey = (namespace, value) => {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const digest = hmacCorrelationHash(namespace, trimmed);
  return digest ? digest.slice(0, 32) : sha256Hex(`${namespace}:${trimmed}`).slice(0, 32);
};

const normalizeAttributableActorRef = (raw) => {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (UNATTRIBUTED_ACTOR_SENTINELS.has(trimmed.toLowerCase())) return null;
  return trimmed;
};

/**
 * Derive safe, bounded, PII-free risk scopes from a SecurityEvent.
 */
export const extractRiskScopes = (event) => {
  const userActor = normalizeAttributableActorRef(event?.actor?.userId);
  const accountRefActor = normalizeAttributableActorRef(event?.actor?.accountRef);
  const actorRaw = userActor || accountRefActor || null;

  // Prefer already hashed ipHash from request context; hash raw ip only via keyed HMAC
  const rawIp = normalizeAttributableActorRef(event?.request?.ipAddress);
  const ipHash = event?.request?.ipHash
    ? buildRiskScopeKey("ip", event.request.ipHash)
    : rawIp
      ? buildRiskScopeKey("ip", rawIp)
      : null;

  const actorKey = actorRaw ? buildRiskScopeKey("actor", actorRaw) : null;
  const ipKey = ipHash;

  const resourceType = event?.resource?.type ? sanitizeSecurityText(event.resource.type, 40) : null;
  const resourceId = event?.resource?.id ? String(event.resource.id).trim() : null;
  // Do not treat generic geo/device/auth resource placeholders as resource risk targets
  const ignoredResourceTypes = new Set(["AUTH_LOCATION", "AUTH_DEVICE", "OTP_SOURCE"]);
  const resourceKey =
    resourceType && resourceId && !ignoredResourceTypes.has(resourceType)
      ? buildRiskScopeKey("resource", `${resourceType}:${resourceId}`)
      : null;

  // Safe session key: ONLY when accountRef or metadata explicitly provides sessionId (never raw JWT)
  const metaSession = event?.evidence?.metadata?.sessionId || null;
  const sessionRaw =
    metaSession ||
    (event?.category === SECURITY_CATEGORIES.SESSION &&
    event?.actor?.accountRef &&
    !String(event.actor.accountRef).startsWith("user:")
      ? event.actor.accountRef
      : null);
  const sessionKey = sessionRaw ? buildRiskScopeKey("session", sessionRaw) : null;

  const actorIpKey =
    actorKey && ipKey ? buildRiskScopeKey("actor_ip", `${actorKey}:${ipKey}`) : null;

  const activeScopes = [];
  if (actorIpKey) activeScopes.push({ type: RISK_SCOPES.ACTOR_IP, key: actorIpKey });
  if (actorKey) activeScopes.push({ type: RISK_SCOPES.ACTOR, key: actorKey });
  if (ipKey) activeScopes.push({ type: RISK_SCOPES.IP, key: ipKey });
  if (sessionKey) activeScopes.push({ type: RISK_SCOPES.SESSION, key: sessionKey });
  if (resourceKey) activeScopes.push({ type: RISK_SCOPES.RESOURCE, key: resourceKey });

  return {
    actorKey,
    ipKey,
    resourceKey,
    sessionKey,
    actorIpKey,
    activeScopes,
  };
};

export const getEventRiskMarkerField = (eventId) => {
  const hash = sha256Hex(`risk-evt-marker:${String(eventId || "")}`).slice(0, 24);
  return `${EVENT_MARKER_PREFIX}${hash}`;
};

export const checkGlobalEventRiskScored = async (
  eventId,
  { redisClientProvider = getRedisClient } = {},
) => {
  if (!eventId) return { alreadyScored: true, authority: "invalid" };
  const eventHash = sha256Hex(`risk-evt:${String(eventId)}`).slice(0, 32);
  const key = RISK_REDIS_KEYS.eventIdempotency(eventHash);
  const now = Date.now();

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      const val = await redis.get(key);
      return { alreadyScored: val === "1", authority: "redis" };
    }
  } catch (error) {
    logger.warn("Risk idempotency check Redis error; falling back to local memory", {
      message: error?.message,
    });
  }

  pruneExpiredRiskMap(memoryIdempotency, now);
  const existing = memoryIdempotency.get(key);
  return {
    alreadyScored: Boolean(existing && existing.expiresAt > now),
    authority: "local_degraded",
  };
};

export const markGlobalEventRiskScored = async (
  eventId,
  { redisClientProvider = getRedisClient, targetAuthority = "redis" } = {},
) => {
  if (!eventId) return false;
  const eventHash = sha256Hex(`risk-evt:${String(eventId)}`).slice(0, 32);
  const key = RISK_REDIS_KEYS.eventIdempotency(eventHash);
  const now = Date.now();

  if (targetAuthority === "redis") {
    try {
      const redis = redisClientProvider?.();
      if (isDetectionRedisReady(redis)) {
        const res = await redis.set(key, "1", { EX: RISK_IDEMPOTENCY_TTL_SECONDS, NX: true });
        return res === "OK";
      }
    } catch (error) {
      logger.warn("Risk global completion Redis write failed; not marking global key", {
        message: error?.message,
      });
    }
    return false;
  }

  pruneExpiredRiskMap(memoryIdempotency, now);
  if (memoryIdempotency.has(key) && memoryIdempotency.get(key).expiresAt > now) {
    return false;
  }
  memoryIdempotency.set(key, { value: "1", expiresAt: now + RISK_IDEMPOTENCY_TTL_SECONDS * 1000 });
  return true;
};

export const recordBucketContribution = async (
  scopeType,
  scopeKey,
  bucketId,
  contribution,
  eventId,
  { redisClientProvider = getRedisClient } = {},
) => {
  const key = RISK_REDIS_KEYS.scopeBucket(scopeType, scopeKey, bucketId);
  const markerKey = getScopeBucketMarkerKey(scopeType, scopeKey, bucketId);
  const eventMarkerField = getEventRiskMarkerField(eventId);
  const now = Date.now();

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      const res = await redis.eval(UPSERT_SCOPE_BUCKET_LUA, {
        keys: [key, markerKey],
        arguments: [
          contribution.bucketField,
          eventMarkerField,
          String(contribution.weight),
          String(contribution.maxBucket),
          String(RISK_REDIS_TTL_SECONDS),
          String(MAX_BUCKET_EVENT_MARKERS),
          String(MAX_BUCKET_SIGNAL_FIELDS),
        ],
      });
      return {
        applied: Number(res?.[0] || 0),
        previous: Number(res?.[1] || 0),
        appliedThisCall: Number(res?.[2] ?? 1) === 1,
        markerCapExhausted: Number(res?.[3] || 0) === 1,
        authority: "redis",
      };
    }
  } catch (error) {
    logger.warn("Risk bucket Redis write error; falling back to local memory", {
      message: error?.message,
    });
  }

  pruneExpiredRiskMap(memoryScopeBuckets, now);
  let bucket = memoryScopeBuckets.get(key);
  if (!bucket || bucket.expiresAt <= now) {
    bucket = {
      signals: new Map(),
      markers: new Map(),
      expiresAt: now + RISK_REDIS_TTL_SECONDS * 1000,
    };
    memoryScopeBuckets.set(key, bucket);
  }
  const hasExistingSignal = bucket.signals.has(contribution.bucketField);
  const existingVal = Number(bucket.signals.get(contribution.bucketField) || 0);
  if (bucket.markers.has(eventMarkerField)) {
    return {
      applied: existingVal,
      previous: existingVal,
      appliedThisCall: false,
      markerCapExhausted: false,
      authority: "local_degraded",
    };
  }
  if (bucket.markers.size >= MAX_BUCKET_EVENT_MARKERS) {
    if (!hasExistingSignal && bucket.signals.size < MAX_BUCKET_SIGNAL_FIELDS) {
      const firstVal = Math.min(contribution.maxBucket, contribution.weight);
      bucket.signals.set(contribution.bucketField, firstVal);
      return {
        applied: firstVal,
        previous: 0,
        appliedThisCall: true,
        markerCapExhausted: true,
        authority: "local_degraded",
      };
    }
    return {
      applied: existingVal,
      previous: existingVal,
      appliedThisCall: false,
      markerCapExhausted: true,
      authority: "local_degraded",
    };
  }
  if (!hasExistingSignal && bucket.signals.size >= MAX_BUCKET_SIGNAL_FIELDS) {
    return {
      applied: 0,
      previous: 0,
      appliedThisCall: false,
      markerCapExhausted: true,
      authority: "local_degraded",
    };
  }
  const applied =
    existingVal === 0
      ? Math.min(contribution.maxBucket, contribution.weight)
      : Math.max(
          existingVal,
          Math.min(contribution.maxBucket, existingVal + Math.round(contribution.weight * 0.5)),
        );
  bucket.signals.set(contribution.bucketField, applied);
  bucket.markers.set(eventMarkerField, "1");
  return {
    applied,
    previous: existingVal,
    appliedThisCall: true,
    markerCapExhausted: false,
    authority: "local_degraded",
  };
};

export const readScopeWindowBuckets = async (
  scopeType,
  scopeKey,
  currentBucketId,
  { redisClientProvider = getRedisClient } = {},
) => {
  const bucketIds = [];
  for (let age = 0; age < RISK_ACTIVE_BUCKET_COUNT; age += 1) {
    bucketIds.push({ age, bucketId: currentBucketId - age });
  }

  let usedMemoryFallback = false;
  let redis = null;
  try {
    redis = redisClientProvider?.();
  } catch {
    redis = null;
  }

  const ready = isDetectionRedisReady(redis);
  const snapshots = [];

  for (const { age, bucketId } of bucketIds) {
    const key = RISK_REDIS_KEYS.scopeBucket(scopeType, scopeKey, bucketId);
    let entries = null;

    if (ready) {
      try {
        const hashObj = await redis.hGetAll(key);
        if (hashObj && typeof hashObj === "object") {
          entries = Object.entries(hashObj)
            .filter(([k]) => !String(k).startsWith(EVENT_MARKER_PREFIX))
            .map(([k, v]) => [k, Number(v) || 0]);
        }
      } catch {
        usedMemoryFallback = true;
      }
    } else {
      usedMemoryFallback = true;
    }

    if (entries === null) {
      const memBucket = memoryScopeBuckets.get(key);
      if (memBucket && memBucket.expiresAt > Date.now()) {
        entries = Array.from(memBucket.signals.entries());
      } else {
        entries = [];
      }
    }

    if (entries.length > 0) {
      snapshots.push({
        age,
        decay: RISK_DECAY_WEIGHTS[age] ?? 0,
        entries,
      });
    }
  }

  return {
    snapshots,
    authority: usedMemoryFallback ? "local_degraded" : "redis",
  };
};

const parseBucketField = (field) => {
  const parts = String(field || "").split(":");
  return {
    category: parts[0] || "UNKNOWN",
    ruleId: parts[1] || field,
    suffix: parts[2] || null,
  };
};

/**
 * Evaluate multi-signal correlation rules against all active signals within a single scope.
 */
export const evaluateCorrelationsForSignals = (signalStatsMap) => {
  const ruleIds = new Set();
  const categories = new Set();
  let adminSensitiveCount = 0;
  let highImpactCategorySet = new Set();

  for (const info of signalStatsMap.values()) {
    ruleIds.add(info.ruleId);
    categories.add(info.category);
    if (info.ruleId.startsWith("RULE_ADMIN_")) {
      adminSensitiveCount += 1;
    }
    if (info.decayedScore >= 24) {
      highImpactCategorySet.add(info.category);
    }
  }

  const matched = [];
  let bonus = 0;

  const hasAuthFailure =
    ruleIds.has("RULE_AUTH_ACCOUNT_BRUTE_FORCE") ||
    ruleIds.has("RULE_AUTH_SOURCE_BRUTE_FORCE") ||
    ruleIds.has("RULE_AUTH_DISTRIBUTED_TARGETING") ||
    ruleIds.has("RULE_AUTH_PASSWORD_SPRAY");

  const hasAnyAuthThreat = hasAuthFailure || ruleIds.has("RULE_AUTH_SUCCESS_AFTER_FAILURES");

  const hasAnyOtp = Array.from(ruleIds).some(
    (r) => r.startsWith("RULE_OTP_") && r !== "RULE_OTP_EXPIRED_ATTEMPTS",
  );

  if (hasAuthFailure && ruleIds.has("RULE_AUTH_SUCCESS_AFTER_FAILURES")) {
    matched.push(CORRELATION_RULES.AUTH_FAIL_THEN_SUCCESS);
    bonus += CORRELATION_RULES.AUTH_FAIL_THEN_SUCCESS.bonus;
  }

  if (hasAnyOtp && hasAnyAuthThreat) {
    matched.push(CORRELATION_RULES.OTP_PLUS_AUTH);
    bonus += CORRELATION_RULES.OTP_PLUS_AUTH.bonus;
  }

  const hasReplayOrRevoked =
    ruleIds.has("RULE_SESSION_REFRESH_REPLAY") || ruleIds.has("RULE_SESSION_REVOKED_REFRESH_REUSE");
  const hasOtherSessionThreat =
    ruleIds.has("RULE_SESSION_REVOKED_ACCESS") ||
    ruleIds.has("RULE_JWT_INVALID_SIGNATURE_BURST") ||
    ruleIds.has("RULE_JWT_EXPIRED_REFRESH_LOOP");
  if (hasReplayOrRevoked && (hasOtherSessionThreat || ruleIds.has("RULE_SESSION_REFRESH_REPLAY"))) {
    matched.push(CORRELATION_RULES.REFRESH_REPLAY_CLUSTER);
    bonus += CORRELATION_RULES.REFRESH_REPLAY_CLUSTER.bonus;
  }

  const hasRbac =
    ruleIds.has("RULE_RBAC_DENIAL_BURST") || ruleIds.has("RULE_RBAC_PRIVILEGED_PORTAL_ABUSE");
  const hasEnumeration =
    ruleIds.has("RULE_IDOR_RESOURCE_ENUMERATION") || ruleIds.has("RULE_RBAC_SUBADMIN_BOUNDARY_PROBE");
  if (hasRbac && hasEnumeration) {
    matched.push(CORRELATION_RULES.RBAC_PLUS_ENUMERATION);
    bonus += CORRELATION_RULES.RBAC_PLUS_ENUMERATION.bonus;
  }

  if (ruleIds.has("RULE_IDOR_OWNERSHIP_VIOLATION") && ruleIds.has("RULE_TENANT_CROSS_ORG_ACCESS")) {
    matched.push(CORRELATION_RULES.IDOR_PLUS_CROSS_TENANT);
    bonus += CORRELATION_RULES.IDOR_PLUS_CROSS_TENANT.bonus;
  }

  const hasInjection = Array.from(categories).includes(SECURITY_CATEGORIES.INJECTION);
  const hasUploadOrSsrf =
    Array.from(categories).includes(SECURITY_CATEGORIES.UPLOAD) ||
    Array.from(categories).includes(SECURITY_CATEGORIES.SSRF);
  if (hasInjection && hasUploadOrSsrf) {
    matched.push(CORRELATION_RULES.INJECTION_PLUS_SSRF_OR_UPLOAD);
    bonus += CORRELATION_RULES.INJECTION_PLUS_SSRF_OR_UPLOAD.bonus;
  }

  const hasGeoOrDevice = Array.from(ruleIds).some(
    (r) => r.startsWith("RULE_GEO_") || r.startsWith("RULE_DEVICE_"),
  );
  const hasSessionOrAuthSuspicion = hasAnyAuthThreat || hasAnyOtp || hasReplayOrRevoked;
  if (hasGeoOrDevice && hasSessionOrAuthSuspicion) {
    matched.push(CORRELATION_RULES.GEO_DEVICE_PLUS_AUTH);
    bonus += CORRELATION_RULES.GEO_DEVICE_PLUS_AUTH.bonus;
  }

  if (adminSensitiveCount >= 3 || (adminSensitiveCount >= 2 && hasRbac)) {
    matched.push(CORRELATION_RULES.ADMIN_PRIVILEGE_ESCALATION_BURST);
    bonus += CORRELATION_RULES.ADMIN_PRIVILEGE_ESCALATION_BURST.bonus;
  }

  if (highImpactCategorySet.size >= 3) {
    matched.push(CORRELATION_RULES.MULTI_SIGNAL_HIGH_BURST);
    bonus += CORRELATION_RULES.MULTI_SIGNAL_HIGH_BURST.bonus;
  }

  return {
    patterns: matched.map((m) => m.id),
    explanations: matched.map((m) => m.explanation),
    correlationBonus: Math.min(45, bonus),
  };
};

/**
 * Computes bounded 0-100 risk score and riskLevel from window buckets.
 * Enforces per-rule maxWindowTotal caps and prevents overlapping Geo+Device double-counting.
 */
export const computeScopeScoreFromBuckets = (snapshots = []) => {
  const perRuleTotals = new Map();

  for (const bucket of snapshots) {
    const decay = bucket.decay ?? 1;
    if (decay <= 0) continue;

    for (const [field, rawPoints] of bucket.entries) {
      const { category, ruleId } = parseBucketField(field);
      const knownRule = RISK_SIGNAL_RULES[ruleId];
      const fallbackCfg = CATEGORY_SEVERITY_FALLBACK_WEIGHTS[category];
      const cap =
        knownRule?.maxWindowTotal ??
        (ruleId.startsWith("RULE_ADMIN_")
          ? ADMIN_ACCOUNTABILITY_SCORING_DEFAULTS.MAX_ADMIN_SINGLE_RULE_TOTAL
          : fallbackCfg?.maxWindowTotal ?? 60);

      const prev = perRuleTotals.get(ruleId) || {
        ruleId,
        category,
        decayedScore: 0,
        cap,
      };
      prev.decayedScore = Math.min(cap, prev.decayedScore + rawPoints * decay);
      perRuleTotals.set(ruleId, prev);
    }
  }

  // Overlap safeguard: if DEVICE_LOCATION_COMBINATION already covers a simultaneous geo+device hit,
  // avoid stacking both NEW_COUNTRY/FIRST_SEEN on top for extra points.
  if (perRuleTotals.has("RULE_DEVICE_LOCATION_COMBINATION")) {
    if (perRuleTotals.has("RULE_GEO_NEW_COUNTRY")) {
      const nc = perRuleTotals.get("RULE_GEO_NEW_COUNTRY");
      nc.decayedScore = Math.min(nc.decayedScore, 4);
    }
    if (perRuleTotals.has("RULE_DEVICE_FIRST_SEEN")) {
      const fd = perRuleTotals.get("RULE_DEVICE_FIRST_SEEN");
      fd.decayedScore = Math.min(fd.decayedScore, 4);
    }
  }

  let baseScore = 0;
  for (const entry of perRuleTotals.values()) {
    baseScore += entry.decayedScore;
  }

  const correlations = evaluateCorrelationsForSignals(perRuleTotals);
  const finalScore = clampRiskScore(baseScore + correlations.correlationBonus);
  const riskLevel = classifyRiskLevel(finalScore);

  return {
    score: finalScore,
    baseScore: Math.round(baseScore),
    correlationBonus: correlations.correlationBonus,
    riskLevel,
    contributingSignals: Array.from(perRuleTotals.keys()).slice(0, 30),
    correlationPatterns: correlations.patterns.slice(0, 15),
    correlationExplanations: correlations.explanations,
  };
};
