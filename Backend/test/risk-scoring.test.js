import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "task8-risk-scoring-test-secret-32-chars";

import {
  INCIDENT_SOURCES,
  INCIDENT_STATUSES,
  INVESTIGATION_NOTE_ACTIONS,
  RISK_BUCKET_SECONDS,
  RISK_LEVELS,
  SECURITY_CATEGORIES,
  SECURITY_CATEGORY_VALUES,
  SECURITY_PORTALS,
  SECURITY_SEVERITIES,
  buildRiskScopeKey,
  classifyRiskLevel,
  clampRiskScore,
  computeScopeScoreFromBuckets,
  extractRiskScopes,
  getRiskMemoryStats,
  getScopeRiskSummary,
  recordSecurityEventBestEffort,
  resetRiskMemoryFallbackForTest,
  resolveSignalContribution,
  scoreRecordedSecurityEvent,
} from "../src/modules/security/index.js";
import {
  MAX_BUCKET_EVENT_MARKERS,
  MAX_BUCKET_SIGNAL_FIELDS,
  getRiskBucketId,
  recordBucketContribution,
} from "../src/modules/security/utils/riskScoring.util.js";

/**
 * Stateful mock Redis implementing NX SET, HGETALL, and atomic Lua 2-key bucket upsert
 * matching UPSERT_SCOPE_BUCKET_LUA (separate score hash KEYS[1] + bounded marker hash KEYS[2]).
 */
const createMockReadyRedis = () => {
  const kv = new Map();
  const hashes = new Map();
  const ttls = new Map();

  const client = {
    isOpen: true,
    isReady: true,
    kv,
    hashes,
    ttls,
    get: async (key) => (kv.has(key) ? kv.get(key) : null),
    set: async (key, value, opts = {}) => {
      if (opts?.NX && kv.has(key)) return null;
      kv.set(key, String(value));
      if (opts?.EX) ttls.set(key, opts.EX);
      return "OK";
    },
    hGetAll: async (key) => {
      const m = hashes.get(key);
      if (!m) return {};
      return Object.fromEntries(m.entries());
    },
    eval: async (_script, { keys, arguments: args }) => {
      const [key, markerKey] = keys;
      const [
        signalField,
        eventMarkerField,
        incomingRaw,
        maxBucketRaw,
        ttlRaw,
        maxMarkersRaw,
        maxSignalsRaw,
      ] = args;
      const incoming = Number(incomingRaw) || 0;
      const maxBucket = Number(maxBucketRaw) || incoming;
      const ttl = Number(ttlRaw) || 2100;
      const maxMarkers = Number(maxMarkersRaw) || MAX_BUCKET_EVENT_MARKERS;
      const maxSignals = Number(maxSignalsRaw) || MAX_BUCKET_SIGNAL_FIELDS;

      if (!hashes.has(key)) hashes.set(key, new Map());
      if (!hashes.has(markerKey)) hashes.set(markerKey, new Map());
      const scoreHash = hashes.get(key);
      const markerHash = hashes.get(markerKey);

      if (markerHash.has(eventMarkerField)) {
        const cur = Number(scoreHash.get(signalField) || 0);
        return [cur, cur, 0, 0];
      }

      const hasExistingSignal = scoreHash.has(signalField);
      const currentVal = Number(scoreHash.get(signalField) || 0);

      if (markerHash.size >= maxMarkers) {
        if (!hasExistingSignal && scoreHash.size < maxSignals) {
          const firstVal = Math.min(maxBucket, incoming);
          scoreHash.set(signalField, String(firstVal));
          if (!ttls.has(key)) ttls.set(key, ttl);
          return [firstVal, 0, 1, 1];
        }
        return [currentVal, currentVal, 0, 1];
      }

      if (!hasExistingSignal && scoreHash.size >= maxSignals) {
        return [0, 0, 0, 1];
      }

      const nextVal =
        currentVal === 0
          ? Math.min(maxBucket, incoming)
          : Math.max(currentVal, Math.min(maxBucket, currentVal + Math.floor(incoming * 0.5 + 0.5)));
      scoreHash.set(signalField, String(nextVal));
      markerHash.set(eventMarkerField, "1");
      if (!ttls.has(key)) ttls.set(key, ttl);
      if (!ttls.has(markerKey)) ttls.set(markerKey, ttl);
      return [nextVal, currentVal, 1, 0];
    },
  };
  return client;
};

const createInMemoryIncidentStores = () => {
  const incidents = [];
  const notes = [];

  const toComparable = (val) => (val instanceof Date ? val.getTime() : val);

  const matchCondition = (inc, k, v) => {
    if (k === "$or" && Array.isArray(v)) {
      return v.some((branch) => matchQuery(inc, branch));
    }
    const actual = k.includes(".")
      ? k.split(".").reduce((acc, part) => (acc ? acc[part] : undefined), inc)
      : inc[k];
    if (v === null) return actual === null || actual === undefined;
    if (v && typeof v === "object" && !(v instanceof Date)) {
      if ("$exists" in v) return v.$exists ? actual !== undefined : actual === undefined;
      if ("$ne" in v) return toComparable(actual) !== toComparable(v.$ne) && actual !== undefined;
      if ("$in" in v) return v.$in.includes(actual);
      if ("$lt" in v) {
        if (actual === null || actual === undefined) return false;
        return toComparable(actual) < toComparable(v.$lt);
      }
    }
    if (actual instanceof Date || v instanceof Date) {
      if (!(actual instanceof Date) || !(v instanceof Date)) return false;
      return actual.getTime() === v.getTime();
    }
    return String(actual) === String(v);
  };

  const matchQuery = (inc, query = {}) =>
    Object.entries(query).every(([k, v]) => matchCondition(inc, k, v));

  const applyUpdate = (inc, update) => {
    if (update.$set && update.$set.dedupKey !== undefined) {
      const nextDedup = update.$set.dedupKey;
      const collision = incidents.find((other) => other._id !== inc._id && other.dedupKey === nextDedup);
      if (collision) {
        const dupErr = new Error("E11000 duplicate key error collection: security_incidents index: dedupKey_1");
        dupErr.code = 11000;
        throw dupErr;
      }
    }
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        inc[k] = Number(inc[k] || 0) + v;
      }
    }
    if (update.$set) {
      Object.assign(inc, update.$set);
    }
    if (update.$max) {
      for (const [k, v] of Object.entries(update.$max)) {
        const cur = inc[k];
        if (cur === undefined || cur === null || toComparable(v) > toComparable(cur)) {
          inc[k] = v;
        }
      }
    }
    inc.updatedAt = new Date();
  };

  const SecurityIncidentModel = {
    incidents,
    findOne: (query = {}) => {
      const match = incidents.find((inc) => matchQuery(inc, query)) || null;
      const p = Promise.resolve(match);
      p.session = async () => incidents.find((inc) => matchQuery(inc, query)) || null;
      return p;
    },
    create: async (docOrArr) => {
      const items = Array.isArray(docOrArr) ? docOrArr : [docOrArr];
      const out = [];
      for (const doc of items) {
        if (incidents.some((inc) => inc.dedupKey === doc.dedupKey)) {
          const dupErr = new Error("E11000 duplicate key error collection: security_incidents index: dedupKey_1");
          dupErr.code = 11000;
          throw dupErr;
        }
        const created = {
          _id: new mongoose.Types.ObjectId(),
          status: INCIDENT_STATUSES.OPEN,
          assignedTo: null,
          legalHold: false,
          reEscalationCount: 0,
          eventCount: 1,
          ...doc,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        incidents.push(created);
        out.push(created);
      }
      return Array.isArray(docOrArr) ? out : out[0];
    },
    updateOne: async (query, update) => {
      const inc = incidents.find((i) => matchQuery(i, query));
      if (!inc) return { modifiedCount: 0 };
      applyUpdate(inc, update);
      return { modifiedCount: 1 };
    },
    findOneAndUpdate: async (query, update) => {
      const inc = incidents.find((i) => matchQuery(i, query));
      if (!inc) return null;
      applyUpdate(inc, update);
      return { ...inc };
    },
  };

  const SecurityInvestigationNoteModel = {
    notes,
    create: async (docOrArr) => {
      const items = Array.isArray(docOrArr) ? docOrArr : [docOrArr];
      const out = items.map((doc) => {
        const created = { _id: new mongoose.Types.ObjectId(), ...doc, createdAt: new Date() };
        notes.push(created);
        return created;
      });
      return Array.isArray(docOrArr) ? out : out[0];
    },
  };

  return { incidents, notes, models: { SecurityIncident: SecurityIncidentModel, SecurityInvestigationNote: SecurityInvestigationNoteModel } };
};

const makeEvent = ({
  eventId = `evt-${Math.random().toString(36).slice(2, 12)}`,
  category = SECURITY_CATEGORIES.AUTH,
  subcategory = null,
  eventType = "AUTH_LOGIN_ACCOUNT_BRUTE_FORCE",
  severity = SECURITY_SEVERITIES.MEDIUM,
  ruleId = "RULE_AUTH_ACCOUNT_BRUTE_FORCE",
  userId = "65f1a2b3c4d5e6f708090f01",
  ipHash = "iphash_203_0_113_10",
  resource = null,
  accountRef = null,
  metadata = {},
  occurredAt = new Date(),
} = {}) => ({
  eventId,
  category,
  subcategory,
  eventType,
  severity,
  actor: {
    userId,
    role: "student",
    portal: SECURITY_PORTALS.STUDENT,
    accountRef: accountRef || (userId ? `user:${userId}` : null),
    isAuthenticated: Boolean(userId),
  },
  request: {
    requestId: `req-${eventId}`,
    method: "POST",
    path: "/api/v1/auth/login",
    ipHash,
  },
  resource: resource || { type: null, id: null, summary: null },
  evidence: {
    ruleId,
    signals: [ruleId.toLowerCase()],
    metadata,
  },
  occurredAt,
});

/* -------------------------------------------------------------------------- */
/*                       1. Scoring Model & Boundaries                        */
/* -------------------------------------------------------------------------- */

test("1. Risk thresholds, clamping, and category fallback weights cover all 12 categories", () => {
  assert.equal(clampRiskScore(-15), 0);
  assert.equal(clampRiskScore(140), 100);
  assert.equal(clampRiskScore(NaN), 0);

  const expectedBands = [
    [0, RISK_LEVELS.LOW],
    [19, RISK_LEVELS.LOW],
    [20, RISK_LEVELS.GUARDED],
    [39, RISK_LEVELS.GUARDED],
    [40, RISK_LEVELS.ELEVATED],
    [59, RISK_LEVELS.ELEVATED],
    [60, RISK_LEVELS.HIGH],
    [79, RISK_LEVELS.HIGH],
    [80, RISK_LEVELS.CRITICAL],
    [100, RISK_LEVELS.CRITICAL],
  ];
  for (const [score, level] of expectedBands) {
    assert.equal(classifyRiskLevel(score), level);
  }

  for (const category of SECURITY_CATEGORY_VALUES) {
    const resolved = resolveSignalContribution({
      category,
      eventType: `GENERIC_${category}`,
      severity: SECURITY_SEVERITIES.MEDIUM,
      evidence: { ruleId: `UNLISTED_RULE_${category}` },
    });
    assert.ok(resolved.weight > 0, `Category ${category} must produce positive weight`);
    assert.ok(resolved.maxWindowTotal >= resolved.weight);
  }

  // Admin accountability rule scales smoothly with outcome vs routine operations
  const routineAdmin = resolveSignalContribution({
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "ADMIN_SENSITIVE_ACTION",
    severity: SECURITY_SEVERITIES.LOW,
    evidence: { ruleId: "RULE_ADMIN_MANAGER_TARGET_SET", metadata: { outcome: "SUCCESS" } },
  });
  const rejectedAdmin = resolveSignalContribution({
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "ADMIN_ACTION_REJECTED",
    severity: SECURITY_SEVERITIES.MEDIUM,
    evidence: { ruleId: "RULE_ADMIN_SUBADMIN_CREATE", metadata: { outcome: "REJECTED" } },
  });
  assert.ok(rejectedAdmin.weight > routineAdmin.weight);
});

test("2. Time-window decay, expiry after 30m, rule caps, and Geo+Device overlap suppression", () => {
  const currentRes = computeScopeScoreFromBuckets([
    { age: 0, decay: 1.0, entries: [["AUTH:RULE_AUTH_ACCOUNT_BRUTE_FORCE", 30]] },
  ]);
  const agedRes = computeScopeScoreFromBuckets([
    { age: 5, decay: 0.2, entries: [["AUTH:RULE_AUTH_ACCOUNT_BRUTE_FORCE", 30]] },
  ]);
  const expiredRes = computeScopeScoreFromBuckets([
    { age: 6, decay: 0, entries: [["AUTH:RULE_AUTH_ACCOUNT_BRUTE_FORCE", 30]] },
  ]);

  assert.equal(currentRes.score, 30);
  assert.equal(agedRes.score, 6);
  assert.equal(expiredRes.score, 0);

  // Repeated low/medium noise for a single rule stays capped at maxWindowTotal (42)
  const spammed = computeScopeScoreFromBuckets([
    { age: 0, decay: 1.0, entries: [["AUTH:RULE_AUTH_ACCOUNT_BRUTE_FORCE", 40]] },
    { age: 1, decay: 0.85, entries: [["AUTH:RULE_AUTH_ACCOUNT_BRUTE_FORCE", 40]] },
    { age: 2, decay: 0.7, entries: [["AUTH:RULE_AUTH_ACCOUNT_BRUTE_FORCE", 40]] },
  ]);
  assert.equal(spammed.score, 42);

  // Combined Geo+Device rule suppresses stacking NEW_COUNTRY and FIRST_SEEN
  const combo = computeScopeScoreFromBuckets([
    {
      age: 0,
      decay: 1.0,
      entries: [
        ["AUTH:RULE_DEVICE_LOCATION_COMBINATION", 38],
        ["AUTH:RULE_GEO_NEW_COUNTRY", 12],
        ["SESSION:RULE_DEVICE_FIRST_SEEN", 10],
      ],
    },
  ]);
  assert.equal(combo.score, 46); // 38 + 4 + 4 instead of 38 + 12 + 10
});

test("3. Scope keys never leak raw emails, raw IPs, tokens, or OTPs", () => {
  const evt = makeEvent({
    userId: "65f1a2b3c4d5e6f708090f01",
    ipHash: null,
    metadata: { sessionId: "sess_987654321" },
  });
  evt.request.ipAddress = "198.51.100.77";
  evt.actor.emailMasked = "user@secret.com";

  const scopes = extractRiskScopes(evt);
  assert.ok(scopes.actorKey);
  assert.ok(scopes.ipKey);
  assert.ok(scopes.sessionKey);
  assert.ok(scopes.actorIpKey);

  for (const val of [scopes.actorKey, scopes.ipKey, scopes.sessionKey, scopes.actorIpKey]) {
    assert.ok(!val.includes("198.51.100.77"));
    assert.ok(!val.includes("65f1a2b3c4d5e6f708090f01"));
    assert.ok(!val.includes("sess_987654321"));
    assert.ok(!val.includes("user@secret.com"));
  }

  assert.equal(
    buildRiskScopeKey("actor", "65f1a2b3c4d5e6f708090f01"),
    scopes.actorKey,
  );
});

/* -------------------------------------------------------------------------- */
/*                     2. Multi-Signal Correlation Suite                      */
/* -------------------------------------------------------------------------- */

test("4. Correlation patterns trigger deterministically across related signals", async () => {
  const baseNow = new Date(Math.floor(Date.now() / (RISK_BUCKET_SECONDS * 1000)) * (RISK_BUCKET_SECONDS * 1000));

  const runPair = async (events) => {
    const redis = createMockReadyRedis();
    const { models } = createInMemoryIncidentStores();
    let lastRes = null;
    for (const evt of events) {
      lastRes = await scoreRecordedSecurityEvent(
        { ...evt, occurredAt: evt.occurredAt || baseNow },
        { redisClientProvider: () => redis, models },
      );
    }
    return lastRes;
  };

  // A. Failed login followed by success
  const authCombo = await runPair([
    makeEvent({ eventType: "AUTH_LOGIN_ACCOUNT_BRUTE_FORCE", ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE" }),
    makeEvent({ eventType: "AUTH_SUCCESS_AFTER_BRUTE_FORCE", ruleId: "RULE_AUTH_SUCCESS_AFTER_FAILURES", severity: SECURITY_SEVERITIES.HIGH }),
  ]);
  assert.ok(authCombo.scopeEvaluations[0].correlationPatterns.includes("CORR_AUTH_FAIL_THEN_SUCCESS"));

  // B. OTP + Auth correlation
  const otpCombo = await runPair([
    makeEvent({ category: SECURITY_CATEGORIES.OTP, eventType: "OTP_LOCKOUT_EXCEEDED", ruleId: "RULE_OTP_LOCKOUT_EXCEEDED", severity: SECURITY_SEVERITIES.HIGH }),
    makeEvent({ category: SECURITY_CATEGORIES.AUTH, eventType: "AUTH_PASSWORD_SPRAY", ruleId: "RULE_AUTH_PASSWORD_SPRAY", severity: SECURITY_SEVERITIES.HIGH }),
  ]);
  assert.ok(otpCombo.scopeEvaluations[0].correlationPatterns.includes("CORR_OTP_PLUS_AUTH"));

  // C. Refresh replay cluster
  const replayCombo = await runPair([
    makeEvent({ category: SECURITY_CATEGORIES.SESSION, eventType: "SESSION_REFRESH_REPLAY_DETECTED", ruleId: "RULE_SESSION_REFRESH_REPLAY", severity: SECURITY_SEVERITIES.CRITICAL, accountRef: "sess-1" }),
    makeEvent({ category: SECURITY_CATEGORIES.SESSION, eventType: "SESSION_REVOKED_ACCESS_ATTEMPT", ruleId: "RULE_SESSION_REVOKED_ACCESS", severity: SECURITY_SEVERITIES.MEDIUM, accountRef: "sess-1" }),
  ]);
  assert.ok(replayCombo.scopeEvaluations[0].correlationPatterns.includes("CORR_REFRESH_REPLAY_CLUSTER"));
  assert.equal(replayCombo.highestRiskLevel, RISK_LEVELS.CRITICAL);

  // D. RBAC + Resource enumeration
  const rbacEnum = await runPair([
    makeEvent({ category: SECURITY_CATEGORIES.RBAC, eventType: "RBAC_PERMISSION_DENIED_BURST", ruleId: "RULE_RBAC_DENIAL_BURST" }),
    makeEvent({ category: SECURITY_CATEGORIES.RBAC, eventType: "RBAC_RESOURCE_ENUMERATION", ruleId: "RULE_IDOR_RESOURCE_ENUMERATION", severity: SECURITY_SEVERITIES.HIGH }),
  ]);
  assert.ok(rbacEnum.scopeEvaluations[0].correlationPatterns.includes("CORR_RBAC_PLUS_ENUMERATION"));

  // E. IDOR + Cross-tenant
  const idorTenant = await runPair([
    makeEvent({ category: SECURITY_CATEGORIES.RBAC, eventType: "RBAC_IDOR_OWNERSHIP_VIOLATION", ruleId: "RULE_IDOR_OWNERSHIP_VIOLATION" }),
    makeEvent({ category: SECURITY_CATEGORIES.RBAC, eventType: "RBAC_CROSS_TENANT_ATTEMPT", ruleId: "RULE_TENANT_CROSS_ORG_ACCESS", severity: SECURITY_SEVERITIES.HIGH }),
  ]);
  assert.ok(idorTenant.scopeEvaluations[0].correlationPatterns.includes("CORR_IDOR_PLUS_CROSS_TENANT"));

  // F. Injection + SSRF or Upload
  const injSsrf = await runPair([
    makeEvent({ category: SECURITY_CATEGORIES.INJECTION, eventType: "NOSQL_INJECTION_ATTEMPT", ruleId: "APP_NOSQL_OPERATOR_REJECTED" }),
    makeEvent({ category: SECURITY_CATEGORIES.SSRF, eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT", ruleId: "APP_SSRF_RESTRICTED_TARGET", severity: SECURITY_SEVERITIES.HIGH }),
  ]);
  assert.ok(injSsrf.scopeEvaluations[0].correlationPatterns.includes("CORR_INJECTION_PLUS_SSRF_OR_UPLOAD"));

  // G. Geo/Device + Auth
  const geoAuth = await runPair([
    makeEvent({ category: SECURITY_CATEGORIES.AUTH, eventType: "GEO_COUNTRY_CHANGE", ruleId: "RULE_GEO_COUNTRY_CHANGE" }),
    makeEvent({ category: SECURITY_CATEGORIES.AUTH, eventType: "AUTH_LOGIN_ACCOUNT_BRUTE_FORCE", ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE" }),
  ]);
  assert.ok(geoAuth.scopeEvaluations[0].correlationPatterns.includes("CORR_GEO_DEVICE_PLUS_AUTH"));

  // H. Admin privilege escalation cluster (>=3 admin signals)
  const adminBurst = await runPair([
    makeEvent({ category: SECURITY_CATEGORIES.RBAC, eventType: "ADMIN_PRIVILEGE_CHANGE", ruleId: "RULE_ADMIN_SUBADMIN_CREATE", severity: SECURITY_SEVERITIES.HIGH, userId: "65f1a2b3c4d5e6f708090a99" }),
    makeEvent({ category: SECURITY_CATEGORIES.RBAC, eventType: "ADMIN_PRIVILEGE_CHANGE", ruleId: "RULE_ADMIN_ROLE_UPDATE", severity: SECURITY_SEVERITIES.HIGH, userId: "65f1a2b3c4d5e6f708090a99" }),
    makeEvent({ category: SECURITY_CATEGORIES.RBAC, eventType: "ADMIN_ACCOUNT_STATUS_CHANGE", ruleId: "RULE_ADMIN_MANAGER_STATUS_CHANGE", severity: SECURITY_SEVERITIES.HIGH, userId: "65f1a2b3c4d5e6f708090a99" }),
  ]);
  assert.ok(adminBurst.scopeEvaluations[0].correlationPatterns.includes("CORR_ADMIN_PRIVILEGE_ESCALATION_BURST"));
});

test("5. Unrelated actors & duplicate eventIds never cross-correlate or double-count", async () => {
  const redis = createMockReadyRedis();
  const { models } = createInMemoryIncidentStores();

  const fixedEvent = makeEvent({
    eventId: "evt-idempotent-1",
    userId: "65f1a2b3c4d5e6f708090111",
    ipHash: "ip_a",
    ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE",
  });

  const first = await scoreRecordedSecurityEvent(fixedEvent, {
    redisClientProvider: () => redis,
    models,
  });
  const second = await scoreRecordedSecurityEvent(fixedEvent, {
    redisClientProvider: () => redis,
    models,
  });

  assert.equal(first.scored, true);
  assert.equal(second.scored, false);
  assert.equal(second.duplicate, true);

  // Distinct actor + distinct IP does not inherit actor 1's signals
  const otherActor = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "evt-other-2",
      userId: "65f1a2b3c4d5e6f708090222",
      ipHash: "ip_b",
      ruleId: "RULE_AUTH_SUCCESS_AFTER_FAILURES",
      severity: SECURITY_SEVERITIES.HIGH,
    }),
    { redisClientProvider: () => redis, models },
  );
  assert.ok(
    !otherActor.scopeEvaluations[0].correlationPatterns.includes("CORR_AUTH_FAIL_THEN_SUCCESS"),
  );
});

/* -------------------------------------------------------------------------- */
/*                     3. Redis Concurrency & Degradation                     */
/* -------------------------------------------------------------------------- */

test("6. Concurrent event scoring across shared Redis produces consistent deterministic state", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents } = createInMemoryIncidentStores();

  const concurrent = await Promise.all([
    scoreRecordedSecurityEvent(
      makeEvent({ eventId: "conc-1", ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE", userId: "65f1a2b3c4d5e6f708090c01" }),
      { redisClientProvider: () => redis, models },
    ),
    scoreRecordedSecurityEvent(
      makeEvent({ eventId: "conc-2", category: SECURITY_CATEGORIES.OTP, eventType: "OTP_LOCKOUT_EXCEEDED", ruleId: "RULE_OTP_LOCKOUT_EXCEEDED", severity: SECURITY_SEVERITIES.HIGH, userId: "65f1a2b3c4d5e6f708090c01" }),
      { redisClientProvider: () => redis, models },
    ),
    scoreRecordedSecurityEvent(
      makeEvent({ eventId: "conc-3", category: SECURITY_CATEGORIES.INJECTION, eventType: "XSS_ATTACK_INDICATOR", ruleId: "APP_XSS_INDICATOR", severity: SECURITY_SEVERITIES.MEDIUM, userId: "65f1a2b3c4d5e6f708090c01" }),
      { redisClientProvider: () => redis, models },
    ),
  ]);

  assert.ok(concurrent.every((r) => r.scored === true && r.authoritative === true));
  const summary = await getScopeRiskSummary(
    { scopeType: "actor", rawIdentifier: "65f1a2b3c4d5e6f708090c01" },
    { redisClientProvider: () => redis },
  );
  assert.equal(summary.authoritative, true);
  assert.ok(summary.score >= 80 && summary.riskLevel === RISK_LEVELS.CRITICAL);
  assert.equal(incidents.length, 1); // Single deduplicated incident despite concurrency
});

test("7. Redis unavailable/unready marks result degraded/non-authoritative, recovers when ready, and bounds memory", async () => {
  resetRiskMemoryFallbackForTest();
  const { models, incidents } = createInMemoryIncidentStores();

  const unreadyClient = { isOpen: true, isReady: false };
  const degradedRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "deg-1",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: "65f1a2b3c4d5e6f708090d01",
    }),
    { redisClientProvider: () => unreadyClient, models },
  );

  assert.equal(degradedRes.scored, true);
  assert.equal(degradedRes.authority, "local_degraded");
  assert.equal(degradedRes.authoritative, false);
  assert.equal(degradedRes.degraded, true);
  assert.equal(degradedRes.degradedReason, "REDIS_UNAVAILABLE_LOCAL_FALLBACK");
  // Degraded local score must not blindly escalate into shared multi-instance incident table
  assert.equal(degradedRes.escalation.action, "DEFERRED_DEGRADED_AUTHORITY");
  assert.equal(incidents.length, 0);

  // Recovery when Redis flips ready
  const readyRedis = createMockReadyRedis();
  const recoveredRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "rec-1",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: "65f1a2b3c4d5e6f708090d01",
    }),
    { redisClientProvider: () => readyRedis, models },
  );
  assert.equal(recoveredRes.authority, "redis");
  assert.equal(recoveredRes.authoritative, true);
  assert.equal(recoveredRes.escalation.escalated, true);
  assert.equal(incidents.length, 1);

  // Memory fallback stays strictly bounded under churn
  for (let i = 0; i < 5020; i += 1) {
    await scoreRecordedSecurityEvent(
      makeEvent({ eventId: `mem-churn-${i}`, userId: null, ipHash: `ip-${i}`, ruleId: "RULE_OTP_EXPIRED_ATTEMPTS", severity: SECURITY_SEVERITIES.LOW }),
      { redisClientProvider: () => null },
    );
  }
  const stats = getRiskMemoryStats();
  assert.ok(stats.idempotency <= 5000);
  assert.ok(stats.buckets <= 5000);
});

/* -------------------------------------------------------------------------- */
/*                  4. Incident Escalation & State Preservation               */
/* -------------------------------------------------------------------------- */

test("8. Escalation reuses open incidents, preserves analyst state, and follows re-escalation rules", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents, notes } = createInMemoryIncidentStores();
  const uid = "65f1a2b3c4d5e6f708090e01";

  // Step 1: Below threshold (GUARDED = 26): no incident created
  const guarded = await scoreRecordedSecurityEvent(
    makeEvent({ eventId: "inc-low-1", userId: uid, ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE" }),
    { redisClientProvider: () => redis, models },
  );
  assert.equal(guarded.highestRiskLevel, RISK_LEVELS.GUARDED);
  assert.equal(incidents.length, 0);

  // Step 2: Crosses ELEVATED/HIGH -> opens single incident + RISK_ESCALATED note
  const escalated = await scoreRecordedSecurityEvent(
    makeEvent({ eventId: "inc-high-2", userId: uid, ruleId: "RULE_AUTH_SUCCESS_AFTER_FAILURES", severity: SECURITY_SEVERITIES.HIGH }),
    { redisClientProvider: () => redis, models },
  );
  assert.equal(escalated.escalation.action, "CREATED");
  assert.equal(incidents.length, 1);
  assert.equal(incidents[0].incidentSource, INCIDENT_SOURCES.RISK_ESCALATION);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].actionType, INVESTIGATION_NOTE_ACTIONS.RISK_ESCALATED);

  // Simulate analyst triage
  const analystId = new mongoose.Types.ObjectId();
  incidents[0].status = INCIDENT_STATUSES.INVESTIGATING;
  incidents[0].assignedTo = analystId;
  incidents[0].legalHold = true;

  // Step 3: Additional event reuses existing incident and preserves analyst state
  const updated = await scoreRecordedSecurityEvent(
    makeEvent({ eventId: "inc-crit-3", userId: uid, category: SECURITY_CATEGORIES.OTP, eventType: "OTP_LOCKOUT_EXCEEDED", ruleId: "RULE_OTP_LOCKOUT_EXCEEDED", severity: SECURITY_SEVERITIES.HIGH }),
    { redisClientProvider: () => redis, models },
  );
  assert.equal(updated.escalation.action, "UPDATED_EXISTING");
  assert.equal(incidents.length, 1);
  assert.equal(incidents[0].status, INCIDENT_STATUSES.INVESTIGATING);
  assert.equal(incidents[0].assignedTo, analystId);
  assert.equal(incidents[0].legalHold, true);

  // Step 4: Analyst marks RESOLVED; new HIGH/CRITICAL threat re-escalates safely preserving assignee & legalHold
  incidents[0].status = INCIDENT_STATUSES.RESOLVED;
  incidents[0].resolvedAt = new Date();
  const reEscalated = await scoreRecordedSecurityEvent(
    makeEvent({ eventId: "inc-re-4", userId: uid, category: SECURITY_CATEGORIES.SESSION, eventType: "SESSION_REFRESH_REPLAY_DETECTED", ruleId: "RULE_SESSION_REFRESH_REPLAY", severity: SECURITY_SEVERITIES.CRITICAL }),
    { redisClientProvider: () => redis, models },
  );
  assert.equal(reEscalated.escalation.action, "RE_ESCALATED");
  assert.equal(incidents[0].status, INCIDENT_STATUSES.OPEN);
  assert.equal(incidents[0].reEscalationCount, 1);
  assert.equal(incidents[0].assignedTo, analystId);
  assert.equal(incidents[0].legalHold, true);
  assert.equal(notes[notes.length - 1].actionType, INVESTIGATION_NOTE_ACTIONS.RISK_REESCALATED);
});

/* -------------------------------------------------------------------------- */
/*                    5. Pipeline Integration & Failure Isolation             */
/* -------------------------------------------------------------------------- */

test("9. Centralized recordSecurityEventBestEffort invokes risk scoring strictly non-blockingly and isolates failures", async () => {
  const { models } = createInMemoryIncidentStores();
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);

  let releaseHang;
  const hungEval = new Promise((resolve) => {
    releaseHang = resolve;
  });
  let scoringStarted = false;
  let scoringCompleted = false;

  const hangingRedis = {
    isOpen: true,
    isReady: true,
    get: async () => null,
    set: async () => "OK",
    hGetAll: async () => ({}),
    eval: async () => {
      scoringStarted = true;
      await hungEval;
      scoringCompleted = true;
      return [52, 0, 1];
    },
  };

  const fakeConnection = {
    readyState: 1,
    startSession: async () => ({
      withTransaction: async (fn) => fn(),
      endSession: async () => {},
    }),
  };

  const mockEventModel = {
    findOne: () => ({ session: async () => null }),
    create: async ([doc]) => [doc],
  };
  const mockChainHeadModel = {
    findById: () => ({ session: async () => ({ _id: "2026-12", lastSeq: 0, lastHash: "GENESIS" }) }),
    create: async ([doc]) => [doc],
    updateOne: async () => ({ modifiedCount: 1 }),
  };

  try {
    // Call MUST return before background Redis risk scoring resolves
    const res = await recordSecurityEventBestEffort(
      makeEvent({
        eventId: "pipeline-nonblock-1",
        category: SECURITY_CATEGORIES.SSRF,
        eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
        ruleId: "APP_SSRF_RESTRICTED_TARGET",
        severity: SECURITY_SEVERITIES.HIGH,
        userId: "65f1a2b3c4d5e6f708090f99",
      }),
      {
        connection: fakeConnection,
        transactionSupportChecker: async () => ({ supported: true }),
        models: {
          SecurityEvent: mockEventModel,
          SecurityChainHead: mockChainHeadModel,
          SecurityIncident: models.SecurityIncident,
          SecurityInvestigationNote: models.SecurityInvestigationNote,
        },
        redisClientProvider: () => hangingRedis,
      },
    );

    assert.equal(res.durablyRecorded, true);
    assert.equal(res.riskScoring, undefined, "recordSecurityEventBestEffort must not await scoring");
    assert.equal(scoringCompleted, false);

    // Release hanging Redis promise cleanly and drain background promise continuations before test exits
    releaseHang();
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    assert.equal(scoringStarted, true);

    // Throwing sync redisClientProvider + async rejecting SecurityIncident inside central hook never crashes caller
    const rejectModels = {
      SecurityEvent: mockEventModel,
      SecurityChainHead: mockChainHeadModel,
      SecurityIncident: {
        findOne: () => {
          const p = Promise.reject(new Error("Async incident DB failure"));
          p.session = async () => null;
          p.catch(() => {});
          return p;
        },
        create: async () => {
          throw new Error("Async incident DB create failure");
        },
      },
      SecurityInvestigationNote: models.SecurityInvestigationNote,
    };

    const failRes = await recordSecurityEventBestEffort(
      {
        ...makeEvent({
          eventId: "pipeline-sync-throw-1",
          category: SECURITY_CATEGORIES.SSRF,
          eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
          ruleId: "APP_SSRF_RESTRICTED_TARGET",
          severity: SECURITY_SEVERITIES.HIGH,
          userId: "65f1a2b3c4d5e6f708090f98",
        }),
        associateIncident: false,
      },
      {
        connection: fakeConnection,
        transactionSupportChecker: async () => ({ supported: true }),
        models: rejectModels,
        redisClientProvider: () => {
          throw new Error("Unexpected risk scoring redis failure");
        },
      },
    );
    assert.equal(failRes.durablyRecorded, true);

    // Rejecting async Redis + rejecting MongoDB inside scorer never creates unhandledRejection
    const asyncRejectRedis = {
      isOpen: true,
      isReady: true,
      get: async () => {
        throw new Error("Async redis get boom");
      },
      set: async () => {
        throw new Error("Async redis set boom");
      },
      eval: async () => {
        throw new Error("Async redis eval boom");
      },
      hGetAll: async () => {
        throw new Error("Async redis hGetAll boom");
      },
    };
    const brokenDirect = await scoreRecordedSecurityEvent(
      makeEvent({ eventId: "fail-iso-direct-1" }),
      {
        redisClientProvider: () => asyncRejectRedis,
        models: rejectModels,
      },
    );
    assert.equal(brokenDirect.degraded, true);
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    assert.equal(unhandled.length, 0);
  } finally {
    releaseHang?.();
    process.off("unhandledRejection", onUnhandled);
  }
});

/* -------------------------------------------------------------------------- */
/*       6. Task 8C Hardening: Per-Scope Idempotency, Partial Failure & Races */
/* -------------------------------------------------------------------------- */

test("10. Partial Redis failure leaves global key unset; retry completes missing scopes without double-counting completed scopes", async () => {
  resetRiskMemoryFallbackForTest();
  const baseRedis = createMockReadyRedis();
  const { models } = createInMemoryIncidentStores();

  let evalCount = 0;
  const partialFailRedis = {
    ...baseRedis,
    eval: async (script, params) => {
      evalCount += 1;
      // Scope 1 (actor_ip) succeeds on Redis; Scope 2 (actor) & Scope 3 (ip) fail midway!
      if (evalCount >= 2) {
        throw new Error("Mid-flight Redis failure on second scope");
      }
      return baseRedis.eval(script, params);
    },
  };

  const evt = makeEvent({
    eventId: "partial-evt-1",
    userId: "65f1a2b3c4d5e6f708090701",
    ipHash: "ip_partial_1",
    ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE",
  });

  const partialRes = await scoreRecordedSecurityEvent(evt, {
    redisClientProvider: () => partialFailRedis,
    models,
  });

  // Marked degraded, NOT globally completed in Redis
  assert.equal(partialRes.scored, true);
  assert.equal(partialRes.authoritative, false);
  assert.equal(partialRes.degraded, true);
  assert.equal(baseRedis.kv.size, 0, "Global Redis event key must NOT be set on partial failure");

  // Retry after Redis recovers: scope 1 skips re-adding, scopes 2 & 3 complete cleanly
  const retryRes = await scoreRecordedSecurityEvent(evt, {
    redisClientProvider: () => baseRedis,
    models,
  });
  assert.equal(retryRes.scored, true);
  assert.equal(retryRes.authoritative, true);
  assert.equal(retryRes.degraded, false);
  assert.equal(baseRedis.kv.size, 1, "Global Redis event key is set ONLY after all scopes succeed");

  const actorIpEval = retryRes.scopeEvaluations.find((s) => s.scopeType === "actor_ip");
  const actorEval = retryRes.scopeEvaluations.find((s) => s.scopeType === "actor");
  const ipEval = retryRes.scopeEvaluations.find((s) => s.scopeType === "ip");
  assert.equal(actorIpEval.appliedThisCall, false);
  assert.equal(actorEval.appliedThisCall, true);
  assert.equal(ipEval.appliedThisCall, true);
  // Zero double-counting: actor_ip, actor, and ip all reflect exact single-event score (26)
  assert.equal(actorIpEval.score, 26);
  assert.equal(actorEval.score, 26);
  assert.equal(ipEval.score, 26);

  // Subsequent retry is rejected globally as duplicate
  const dupRes = await scoreRecordedSecurityEvent(evt, {
    redisClientProvider: () => baseRedis,
    models,
  });
  assert.equal(dupRes.scored, false);
  assert.equal(dupRes.duplicate, true);
});

test("11. Concurrent workers scoring identical eventId never double-count any scope", async () => {
  const redis = createMockReadyRedis();
  const { models } = createInMemoryIncidentStores();

  const sameEvt = makeEvent({
    eventId: "dup-race-evt-99",
    userId: "65f1a2b3c4d5e6f708090702",
    ipHash: "ip_dup_race",
    ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE",
  });

  const [w1, w2] = await Promise.all([
    scoreRecordedSecurityEvent(sameEvt, { redisClientProvider: () => redis, models }),
    scoreRecordedSecurityEvent(sameEvt, { redisClientProvider: () => redis, models }),
  ]);

  const appliedCount = [w1, w2].filter((r) => r.scored === true).length;
  assert.equal(appliedCount, 1);

  const summary = await getScopeRiskSummary(
    { scopeType: "actor", rawIdentifier: "65f1a2b3c4d5e6f708090702" },
    { redisClientProvider: () => redis },
  );
  assert.equal(summary.score, 26);
});

test("12. Redis recovery never merges local degraded scores into shared Redis scores", async () => {
  resetRiskMemoryFallbackForTest();
  const sharedRedis = createMockReadyRedis();
  const { models } = createInMemoryIncidentStores();
  const uid = "65f1a2b3c4d5e6f708090703";

  // Offline event recorded into local memory only (score 52 HIGH-level SSRF)
  await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "offline-only-evt",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: uid,
      ipHash: "ip_recov",
    }),
    { redisClientProvider: () => ({ isOpen: true, isReady: false }), models },
  );

  assert.ok(getRiskMemoryStats().buckets >= 1);

  // Redis comes back online with zero prior data for this user; a LOW event (12) is scored on Redis
  const onlineRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "online-fresh-evt",
      category: SECURITY_CATEGORIES.OTP,
      eventType: "OTP_EXPIRED_ATTEMPT_BURST",
      ruleId: "RULE_OTP_EXPIRED_ATTEMPTS",
      severity: SECURITY_SEVERITIES.LOW,
      userId: uid,
      ipHash: "ip_recov",
    }),
    { redisClientProvider: () => sharedRedis, models },
  );

  assert.equal(onlineRes.authoritative, true);
  assert.equal(onlineRes.highestScore, 12, "Local degraded SSRF score must NOT merge into Redis score");
  const summary = await getScopeRiskSummary(
    { scopeType: "actor", rawIdentifier: uid },
    { redisClientProvider: () => sharedRedis },
  );
  assert.equal(summary.score, 12);
});

test("13. Concurrent risk-level upgrades emit exactly one RISK_ESCALATED note & concurrent first-time escalations converge on one canonical incident", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents, notes } = createInMemoryIncidentStores();
  const uid = "65f1a2b3c4d5e6f708090704";

  // Seed two separate Task 3 threshold incidents for this actor+IP
  const thresholdIncA = await models.SecurityIncident.create({
    dedupKey: "task3-threshold-ruleA-bucket",
    title: "Threshold Incident A",
    category: SECURITY_CATEGORIES.SSRF,
    eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
    severity: SECURITY_SEVERITIES.HIGH,
    portal: SECURITY_PORTALS.STUDENT,
    actorUserId: uid,
    primaryIpHash: "ip_conv_1",
    incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });
  const thresholdIncB = await models.SecurityIncident.create({
    dedupKey: "task3-threshold-ruleB-bucket",
    title: "Threshold Incident B",
    category: SECURITY_CATEGORIES.INJECTION,
    eventType: "XSS_ATTACK_INDICATOR",
    severity: SECURITY_SEVERITIES.MEDIUM,
    portal: SECURITY_PORTALS.STUDENT,
    actorUserId: uid,
    primaryIpHash: "ip_conv_1",
    incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });

  // Two concurrent first-time escalations carrying DIFFERENT Task 3 incidentIds
  await Promise.all([
    scoreRecordedSecurityEvent(
      makeEvent({
        eventId: "conv-evt-1",
        category: SECURITY_CATEGORIES.SSRF,
        eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
        ruleId: "APP_SSRF_RESTRICTED_TARGET",
        severity: SECURITY_SEVERITIES.HIGH,
        userId: uid,
        ipHash: "ip_conv_1",
      }),
      { redisClientProvider: () => redis, models, incidentIdFromEvent: thresholdIncA._id },
    ),
    scoreRecordedSecurityEvent(
      makeEvent({
        eventId: "conv-evt-2",
        category: SECURITY_CATEGORIES.RBAC,
        eventType: "RBAC_PRIVILEGED_PORTAL_ABUSE",
        ruleId: "RULE_RBAC_PRIVILEGED_PORTAL_ABUSE",
        severity: SECURITY_SEVERITIES.HIGH,
        userId: uid,
        ipHash: "ip_conv_1",
      }),
      { redisClientProvider: () => redis, models, incidentIdFromEvent: thresholdIncB._id },
    ),
  ]);

  const riskIncidents = incidents.filter((i) => i.incidentSource === INCIDENT_SOURCES.RISK_ESCALATION);
  assert.equal(riskIncidents.length, 1, "Concurrent first-time escalations must converge onto ONE canonical incident");
  assert.equal(thresholdIncA.incidentSource, INCIDENT_SOURCES.EVENT_THRESHOLD);
  assert.equal(thresholdIncB.incidentSource, INCIDENT_SOURCES.EVENT_THRESHOLD);
  assert.equal(notes.filter((n) => n.actionType === INVESTIGATION_NOTE_ACTIONS.RISK_ESCALATED).length >= 1, true);

  // Now force incident down to ELEVATED and fire two concurrent HIGH/CRITICAL upgrades:
  // atomic findOneAndUpdate must emit EXACTLY ONE upgrade transition note.
  const notesBeforeUpgrade = notes.length;
  riskIncidents[0].riskLevel = RISK_LEVELS.ELEVATED;

  const [u1, u2] = await Promise.all([
    scoreRecordedSecurityEvent(
      makeEvent({
        eventId: "upg-evt-1",
        category: SECURITY_CATEGORIES.SESSION,
        eventType: "SESSION_REFRESH_REPLAY_DETECTED",
        ruleId: "RULE_SESSION_REFRESH_REPLAY",
        severity: SECURITY_SEVERITIES.CRITICAL,
        userId: uid,
        ipHash: "ip_conv_1",
      }),
      { redisClientProvider: () => redis, models },
    ),
    scoreRecordedSecurityEvent(
      makeEvent({
        eventId: "upg-evt-2",
        category: SECURITY_CATEGORIES.INJECTION,
        eventType: "PROTOTYPE_POLLUTION_ATTEMPT",
        ruleId: "APP_PROTOTYPE_POLLUTION_REJECTED",
        severity: SECURITY_SEVERITIES.HIGH,
        userId: uid,
        ipHash: "ip_conv_1",
      }),
      { redisClientProvider: () => redis, models },
    ),
  ]);

  assert.equal([u1, u2].filter((u) => u.escalation.levelUpgraded === true).length, 1);
  assert.equal(notes.length - notesBeforeUpgrade, 1, "Concurrent level upgrades must emit exactly 1 note");
});

test("14. Existing owned threshold incident can be legitimately reused ONLY when explicitly enabled and owner matches", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents } = createInMemoryIncidentStores();
  const realOwner = "65f1a2b3c4d5e6f708090705";
  const otherUser = "65f1a2b3c4d5e6f708090799";

  const ownedThreshold = await models.SecurityIncident.create({
    dedupKey: "owned-threshold-1",
    title: "Existing threshold incident",
    category: SECURITY_CATEGORIES.SSRF,
    eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
    severity: SECURITY_SEVERITIES.HIGH,
    portal: SECURITY_PORTALS.STUDENT,
    status: INCIDENT_STATUSES.INVESTIGATING,
    assignedTo: new mongoose.Types.ObjectId(),
    legalHold: true,
    actorUserId: realOwner,
    primaryIpHash: "ip_own_1",
    incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });

  // Unowned threshold incident (belonging to otherUser) is NOT reused
  const wrongUserRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "wrong-owner-evt",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: otherUser,
      ipHash: "ip_other_1",
    }),
    {
      redisClientProvider: () => redis,
      models,
      incidentIdFromEvent: ownedThreshold._id,
      reuseOwnedThresholdIncident: true,
    },
  );
  assert.equal(wrongUserRes.escalation.action, "CREATED");
  assert.equal(incidents.length, 2);

  // Owned threshold incident IS reused cleanly while preserving analyst state
  const rightUserRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "right-owner-evt",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: realOwner,
      ipHash: "ip_own_1",
    }),
    {
      redisClientProvider: () => redis,
      models,
      incidentIdFromEvent: ownedThreshold._id,
      reuseOwnedThresholdIncident: true,
    },
  );
  assert.equal(rightUserRes.escalation.action, "UPDATED_EXISTING");
  assert.equal(String(rightUserRes.escalation.incidentId), String(ownedThreshold._id));
  assert.equal(ownedThreshold.status, INCIDENT_STATUSES.INVESTIGATING);
  assert.equal(ownedThreshold.legalHold, true);
  assert.equal(incidents.length, 2);
});

test("15. Sentinel actor strings (anon, anonymous, unknown) never create actor or actor_ip correlation scopes", () => {
  for (const sentinel of ["anon", "Anon", "ANONYMOUS", "  unknown ", ""]) {
    const scopes = extractRiskScopes(
      makeEvent({
        userId: null,
        accountRef: sentinel,
        ipHash: "iphash_shared_office",
      }),
    );
    assert.equal(scopes.actorKey, null, `Sentinel "${sentinel}" must not generate actorKey`);
    assert.equal(scopes.actorIpKey, null, `Sentinel "${sentinel}" must not generate actorIpKey`);
    assert.ok(scopes.ipKey);
  }
});

test("16. Redis EVT: marker cap exhaustion keeps score hashes small while preserving unseen signal contributions without retry double-counting", async () => {
  const redis = createMockReadyRedis();
  const scopeKey = buildRiskScopeKey("ip", "ip_cap_flood_test");
  const bucketId = getRiskBucketId(Date.now());
  const otpContribution = resolveSignalContribution(
    makeEvent({
      category: SECURITY_CATEGORIES.OTP,
      eventType: "OTP_EXPIRED_ATTEMPT_BURST",
      ruleId: "RULE_OTP_EXPIRED_ATTEMPTS",
      severity: SECURITY_SEVERITIES.LOW,
    }),
  );

  // Fill up the per-bucket marker hash exactly to MAX_BUCKET_EVENT_MARKERS
  for (let i = 0; i < MAX_BUCKET_EVENT_MARKERS; i += 1) {
    const res = await recordBucketContribution(
      "ip",
      scopeKey,
      bucketId,
      otpContribution,
      `cap-otp-evt-${i}`,
      { redisClientProvider: () => redis },
    );
    assert.equal(res.markerCapExhausted, false);
  }

  const scoreKey = `sec:risk:v1:s:ip:${scopeKey}:b:${bucketId}`;
  const markerKey = `${scoreKey}:m`;
  assert.equal(redis.hashes.get(markerKey).size, MAX_BUCKET_EVENT_MARKERS);
  assert.equal(redis.hashes.get(scoreKey).size, 1, "Score hash holds ONLY signal fields, keeping HGETALL tiny");

  // Overflow event with DIFFERENT high-risk unseen rule (SSRF) still contributes once safely
  const ssrfContribution = resolveSignalContribution(
    makeEvent({
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
    }),
  );

  const unseenAfterCap = await recordBucketContribution(
    "ip",
    scopeKey,
    bucketId,
    ssrfContribution,
    "cap-ssrf-after-full",
    { redisClientProvider: () => redis },
  );
  assert.equal(unseenAfterCap.markerCapExhausted, true);
  assert.equal(unseenAfterCap.appliedThisCall, true);
  assert.equal(unseenAfterCap.applied, ssrfContribution.weight);

  // Retry of the same SSRF event (or another overflow event on already-seen rule) does NOT double-count or exceed cap
  const retryAfterCap = await recordBucketContribution(
    "ip",
    scopeKey,
    bucketId,
    ssrfContribution,
    "cap-ssrf-after-full",
    { redisClientProvider: () => redis },
  );
  assert.equal(retryAfterCap.markerCapExhausted, true);
  assert.equal(retryAfterCap.appliedThisCall, false);
  assert.equal(retryAfterCap.applied, ssrfContribution.weight);
  assert.equal(redis.hashes.get(markerKey).size, MAX_BUCKET_EVENT_MARKERS, "Marker hash never exceeds deterministic cap");
  assert.equal(redis.hashes.get(scoreKey).size, 2, "Score hash stays bounded to signal fields only");
});

test("17. Local memory fallback bounds both markers and signal fields per individual bucket", async () => {
  resetRiskMemoryFallbackForTest();
  const offlineRedis = { isOpen: false, isReady: false };
  const scopeKey = buildRiskScopeKey("ip", "ip_mem_bucket_bound");
  const bucketId = getRiskBucketId(Date.now());

  // 1. Test signal field bound (<= MAX_BUCKET_SIGNAL_FIELDS) in memory bucket
  for (let i = 0; i < MAX_BUCKET_SIGNAL_FIELDS + 10; i += 1) {
    const res = await recordBucketContribution(
      "ip",
      scopeKey,
      bucketId,
      { bucketField: `SYNTHETIC:SIG_${i}`, weight: 10, maxBucket: 20 },
      `mem-sig-evt-${i}`,
      { redisClientProvider: () => offlineRedis },
    );
    if (i < MAX_BUCKET_SIGNAL_FIELDS) {
      assert.equal(res.appliedThisCall, true);
      assert.equal(res.markerCapExhausted, false);
    } else {
      assert.equal(res.appliedThisCall, false);
      assert.equal(res.markerCapExhausted, true);
    }
  }

  // 2. Test marker count bound (<= MAX_BUCKET_EVENT_MARKERS) in a second memory bucket
  const scopeKey2 = buildRiskScopeKey("ip", "ip_mem_marker_bound");
  const sig = { bucketField: "OTP:RULE_OTP_EXPIRED_ATTEMPTS", weight: 12, maxBucket: 26 };
  for (let i = 0; i < MAX_BUCKET_EVENT_MARKERS + 5; i += 1) {
    const res = await recordBucketContribution(
      "ip",
      scopeKey2,
      bucketId,
      sig,
      `mem-mark-evt-${i}`,
      { redisClientProvider: () => offlineRedis },
    );
    if (i < MAX_BUCKET_EVENT_MARKERS) {
      assert.equal(res.markerCapExhausted, false);
    } else {
      assert.equal(res.markerCapExhausted, true);
      assert.equal(res.appliedThisCall, false);
    }
  }
});

test("18. Owned threshold reuse for actor_ip scope requires BOTH matching actorId AND matching primaryIpHash", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents } = createInMemoryIncidentStores();
  const realOwner = "65f1a2b3c4d5e6f708090801";

  const ownedThreshold = await models.SecurityIncident.create({
    dedupKey: "owned-threshold-actor-ip",
    title: "Threshold incident for owner+ipA",
    category: SECURITY_CATEGORIES.SSRF,
    eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
    severity: SECURITY_SEVERITIES.HIGH,
    portal: SECURITY_PORTALS.STUDENT,
    status: INCIDENT_STATUSES.INVESTIGATING,
    actorUserId: realOwner,
    primaryIpHash: "ip_expected_A",
    incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });

  // Same userId, DIFFERENT ipHash => must NOT reuse (opens separate canonical incident)
  const ipMismatchRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "actor-ip-mismatch-evt",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: realOwner,
      ipHash: "ip_different_B",
    }),
    {
      redisClientProvider: () => redis,
      models,
      incidentIdFromEvent: ownedThreshold._id,
      reuseOwnedThresholdIncident: true,
    },
  );
  assert.equal(ipMismatchRes.escalation.action, "CREATED");
  assert.notEqual(String(ipMismatchRes.escalation.incidentId), String(ownedThreshold._id));
  assert.equal(incidents.length, 2);

  // Same userId AND same ipHash => eligible for reuse
  const exactMatchRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "actor-ip-exact-match-evt",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: realOwner,
      ipHash: "ip_expected_A",
    }),
    {
      redisClientProvider: () => redis,
      models,
      incidentIdFromEvent: ownedThreshold._id,
      reuseOwnedThresholdIncident: true,
    },
  );
  assert.equal(String(exactMatchRes.escalation.incidentId), String(ownedThreshold._id));
  assert.equal(ownedThreshold.status, INCIDENT_STATUSES.INVESTIGATING);
  assert.equal(incidents.length, 2);
});

test("19. Concurrent threshold adoption with reuseOwnedThresholdIncident=true converges on ONE incident via atomic dedupKey claim", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents } = createInMemoryIncidentStores();
  const uid = "65f1a2b3c4d5e6f708090802";

  const thresholdA = await models.SecurityIncident.create({
    dedupKey: "threshold-conc-A",
    title: "Threshold A",
    category: SECURITY_CATEGORIES.SSRF,
    eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
    severity: SECURITY_SEVERITIES.HIGH,
    portal: SECURITY_PORTALS.STUDENT,
    actorUserId: uid,
    primaryIpHash: "ip_adopt_1",
    incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });
  const thresholdB = await models.SecurityIncident.create({
    dedupKey: "threshold-conc-B",
    title: "Threshold B",
    category: SECURITY_CATEGORIES.RBAC,
    eventType: "RBAC_PRIVILEGED_PORTAL_ABUSE",
    severity: SECURITY_SEVERITIES.HIGH,
    portal: SECURITY_PORTALS.STUDENT,
    actorUserId: uid,
    primaryIpHash: "ip_adopt_1",
    incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });

  const [r1, r2] = await Promise.all([
    scoreRecordedSecurityEvent(
      makeEvent({
        eventId: "adopt-conc-1",
        category: SECURITY_CATEGORIES.SSRF,
        eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
        ruleId: "APP_SSRF_RESTRICTED_TARGET",
        severity: SECURITY_SEVERITIES.HIGH,
        userId: uid,
        ipHash: "ip_adopt_1",
      }),
      {
        redisClientProvider: () => redis,
        models,
        incidentIdFromEvent: thresholdA._id,
        reuseOwnedThresholdIncident: true,
      },
    ),
    scoreRecordedSecurityEvent(
      makeEvent({
        eventId: "adopt-conc-2",
        category: SECURITY_CATEGORIES.RBAC,
        eventType: "RBAC_PRIVILEGED_PORTAL_ABUSE",
        ruleId: "RULE_RBAC_PRIVILEGED_PORTAL_ABUSE",
        severity: SECURITY_SEVERITIES.HIGH,
        userId: uid,
        ipHash: "ip_adopt_1",
      }),
      {
        redisClientProvider: () => redis,
        models,
        incidentIdFromEvent: thresholdB._id,
        reuseOwnedThresholdIncident: true,
      },
    ),
  ]);

  assert.equal(incidents.length, 2, "Must not create any third split incident");
  assert.equal(String(r1.escalation.incidentId), String(r2.escalation.incidentId), "Both writers must converge onto the single adopted incident");
  const riskEscalatedIncidents = incidents.filter((i) => i.incidentSource === INCIDENT_SOURCES.RISK_ESCALATION);
  assert.equal(riskEscalatedIncidents.length, 1, "Only ONE threshold incident may be promoted to canonical RISK_ESCALATION");
  assert.equal(thresholdB.incidentSource, INCIDENT_SOURCES.EVENT_THRESHOLD);
});

test("20. Stale concurrent currentRiskScore cannot regress a newer higher score, while genuinely newer evaluations still allow decay", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents } = createInMemoryIncidentStores();
  const uid = "65f1a2b3c4d5e6f708090803";
  // Pin timestamps strictly inside the same 5-minute bucket so tStale evaluates the same bucket window
  const bucketStartMs = Math.floor(Date.now() / (RISK_BUCKET_SECONDS * 1000)) * (RISK_BUCKET_SECONDS * 1000) + 60000;
  const tLater = new Date(bucketStartMs);
  const tStale = new Date(bucketStartMs - 5000);
  const tDecayedFuture = new Date(bucketStartMs + 25 * 60 * 1000);

  // Event 1 + Event 2 escalate actor_ip to CRITICAL/HIGH (~86) at tLater
  await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "score-order-high-1",
      category: SECURITY_CATEGORIES.SESSION,
      eventType: "SESSION_REFRESH_REPLAY_DETECTED",
      ruleId: "RULE_SESSION_REFRESH_REPLAY",
      severity: SECURITY_SEVERITIES.CRITICAL,
      userId: uid,
      ipHash: "ip_score_order",
      occurredAt: tLater,
    }),
    { redisClientProvider: () => redis, models },
  );
  const highRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "score-order-high-2",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: uid,
      ipHash: "ip_score_order",
      occurredAt: tLater,
    }),
    { redisClientProvider: () => redis, models },
  );
  assert.equal(incidents.length, 1);
  const canonical = incidents[0];
  const highScore = canonical.currentRiskScore;
  assert.ok(highScore >= 70 && highRes.escalation.score >= 70);

  // Drop SESSION signal from all scopes in this bucket so a stale concurrent evaluation computes lower score (52)
  const bId = getRiskBucketId(tLater.getTime());
  for (const [k, m] of redis.hashes.entries()) {
    if (k.endsWith(`:b:${bId}`)) {
      m.delete("SESSION:RULE_SESSION_REFRESH_REPLAY");
    }
  }

  const staleRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "score-order-stale",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: uid,
      ipHash: "ip_score_order",
      occurredAt: tStale,
    }),
    { redisClientProvider: () => redis, models },
  );
  assert.equal(staleRes.escalation.action, "UPDATED_EXISTING");
  assert.equal(staleRes.escalation.scoreUpdated, false);
  assert.equal(canonical.currentRiskScore, highScore, "Stale evaluation must NOT overwrite higher score");
  assert.equal(canonical.maxRiskScore, highScore);

  // Genuinely NEWER decayed evaluation (25m later, lower score ~52) MUST lower currentRiskScore while keeping maxRiskScore intact
  const decayedRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "score-order-decayed-future",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: uid,
      ipHash: "ip_score_order",
      occurredAt: tDecayedFuture,
    }),
    { redisClientProvider: () => redis, models },
  );
  assert.equal(decayedRes.escalation.action, "UPDATED_EXISTING");
  assert.equal(decayedRes.escalation.scoreUpdated, true);
  assert.ok(canonical.currentRiskScore < highScore, "Genuinely newer decayed evaluation must update currentRiskScore downward");
  assert.equal(canonical.maxRiskScore, highScore, "maxRiskScore watermark remains untouched");
});

test("21. Scope read failure leaves global completion marker unset in Redis so retry completes evaluation without double-counting", async () => {
  const baseRedis = createMockReadyRedis();
  const { models, incidents } = createInMemoryIncidentStores();
  const uid = "65f1a2b3c4d5e6f708090804";

  const readFailRedis = {
    ...baseRedis,
    hGetAll: async () => {
      throw new Error("Simulated Redis HGETALL read timeout");
    },
  };

  const evt = makeEvent({
    eventId: "read-fail-retry-evt-1",
    category: SECURITY_CATEGORIES.SSRF,
    eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
    ruleId: "APP_SSRF_RESTRICTED_TARGET",
    severity: SECURITY_SEVERITIES.HIGH,
    userId: uid,
    ipHash: "ip_read_fail_1",
  });

  // Attempt 1: Redis writes succeed, but scope read fails -> global completion marker must NOT be written
  const firstRes = await scoreRecordedSecurityEvent(evt, {
    redisClientProvider: () => readFailRedis,
    models,
  });
  assert.equal(firstRes.authoritative, false);
  assert.equal(firstRes.degraded, true);
  assert.equal(firstRes.escalation.escalated, false);
  assert.equal(baseRedis.kv.size, 0, "Global Redis event completion marker MUST stay unset when any scope read fails");
  assert.equal(incidents.length, 0);

  // Attempt 2: Redis reads recover -> EVT: markers prevent double-counting, true score (52) is read, incident escalates, and global key is marked
  const retryRes = await scoreRecordedSecurityEvent(evt, {
    redisClientProvider: () => baseRedis,
    models,
  });
  assert.equal(retryRes.scored, true);
  assert.equal(retryRes.authoritative, true);
  assert.equal(retryRes.degraded, false);
  assert.equal(retryRes.highestScore, 52, "Retry must NOT double-count already-written Redis bucket contributions");
  assert.equal(retryRes.escalation.action, "CREATED");
  assert.equal(incidents.length, 1);
  assert.equal(
    Array.from(baseRedis.kv.keys()).filter((k) => k.startsWith("sec:risk:v1:evt:")).length,
    1,
    "Global Redis event completion marker is written only after BOTH writes and reads succeed",
  );

  // Attempt 3: Subsequent delivery is rejected globally as duplicate
  const thirdRes = await scoreRecordedSecurityEvent(evt, {
    redisClientProvider: () => baseRedis,
    models,
  });
  assert.equal(thirdRes.scored, false);
  assert.equal(thirdRes.duplicate, true);
});

test("22. Stale evaluation cannot win risk-level upgrade or overwrite newer higher score/lastEvaluatedAt; newer evaluation still upgrades", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents, notes } = createInMemoryIncidentStores();
  const uid = "65f1a2b3c4d5e6f708090805";
  const bucketStartMs = Math.floor(Date.now() / (RISK_BUCKET_SECONDS * 1000)) * (RISK_BUCKET_SECONDS * 1000) + 60000;
  const tNewer = new Date(bucketStartMs);
  const tStale = new Date(bucketStartMs - 10000);
  const tEvenNewer = new Date(bucketStartMs + 10000);

  // Establish active canonical incident at tNewer with high score (~86)
  await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "upg-stale-seed-1",
      category: SECURITY_CATEGORIES.SESSION,
      eventType: "SESSION_REFRESH_REPLAY_DETECTED",
      ruleId: "RULE_SESSION_REFRESH_REPLAY",
      severity: SECURITY_SEVERITIES.CRITICAL,
      userId: uid,
      ipHash: "ip_upg_stale",
      occurredAt: tNewer,
    }),
    { redisClientProvider: () => redis, models },
  );
  await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "upg-stale-seed-2",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: uid,
      ipHash: "ip_upg_stale",
      occurredAt: tNewer,
    }),
    { redisClientProvider: () => redis, models },
  );

  assert.equal(incidents.length, 1);
  const canonical = incidents[0];
  const newerScore = canonical.currentRiskScore;
  assert.ok(newerScore >= 70);

  // Model an un-upgraded lower riskLevel (LOW) while newerScore & tNewer are already recorded,
  // and drop SESSION signal so the incoming stale event produces ELEVATED (52, targetRank > LOW)
  canonical.riskLevel = RISK_LEVELS.LOW;
  const bId = getRiskBucketId(tNewer.getTime());
  for (const [k, m] of redis.hashes.entries()) {
    if (k.endsWith(`:b:${bId}`)) {
      m.delete("SESSION:RULE_SESSION_REFRESH_REPLAY");
    }
  }
  const notesBeforeStale = notes.length;

  // Stale evaluation at tStale (< tNewer) computes ELEVATED (52 > LOW -> targetRank > prevRank)
  const staleUpgradeRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "upg-stale-attempt",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: uid,
      ipHash: "ip_upg_stale",
      occurredAt: tStale,
    }),
    { redisClientProvider: () => redis, models },
  );

  assert.equal(staleUpgradeRes.escalation.action, "UPDATED_EXISTING");
  assert.equal(staleUpgradeRes.escalation.levelUpgraded, false, "Stale evaluation must NOT upgrade riskLevel");
  assert.equal(staleUpgradeRes.escalation.scoreUpdated, false, "Stale evaluation must NOT overwrite currentRiskScore");
  assert.equal(canonical.riskLevel, RISK_LEVELS.LOW);
  assert.equal(canonical.currentRiskScore, newerScore);
  assert.equal(canonical.lastEvaluatedAt.getTime(), tNewer.getTime());
  assert.equal(notes.length, notesBeforeStale, "Stale evaluation must NOT append RISK_ESCALATED note");

  // Genuinely newer evaluation at tEvenNewer (> tNewer) CAN still win upgrade cleanly
  const newerUpgradeRes = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "upg-newer-attempt",
      category: SECURITY_CATEGORIES.SESSION,
      eventType: "SESSION_REFRESH_REPLAY_DETECTED",
      ruleId: "RULE_SESSION_REFRESH_REPLAY",
      severity: SECURITY_SEVERITIES.CRITICAL,
      userId: uid,
      ipHash: "ip_upg_stale",
      occurredAt: tEvenNewer,
    }),
    { redisClientProvider: () => redis, models },
  );

  assert.equal(newerUpgradeRes.escalation.levelUpgraded, true);
  assert.equal(canonical.riskLevel, RISK_LEVELS.CRITICAL);
  assert.equal(canonical.lastEvaluatedAt.getTime(), tEvenNewer.getTime());
  assert.equal(notes.length, notesBeforeStale + 1);
});

test("23. Atomic threshold adoption filter rejects adoption if candidate ownership changes before update", async () => {
  const redis = createMockReadyRedis();
  const { models, incidents } = createInMemoryIncidentStores();
  const ownerA = "65f1a2b3c4d5e6f708090806";

  const candidate = await models.SecurityIncident.create({
    dedupKey: "threshold-mutate-race",
    title: "Threshold race",
    category: SECURITY_CATEGORIES.SSRF,
    eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
    severity: SECURITY_SEVERITIES.HIGH,
    portal: SECURITY_PORTALS.STUDENT,
    actorUserId: ownerA,
    primaryIpHash: "ip_race_orig",
    incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });

  // Simulate another writer mutating primaryIpHash between findOne and findOneAndUpdate
  const origFindOneAndUpdate = models.SecurityIncident.findOneAndUpdate;
  let mutatedOnce = false;
  models.SecurityIncident.findOneAndUpdate = async (query, update, opts) => {
    if (!mutatedOnce && String(query?._id) === String(candidate._id)) {
      mutatedOnce = true;
      candidate.primaryIpHash = "ip_race_other";
    }
    return origFindOneAndUpdate(query, update, opts);
  };

  const res = await scoreRecordedSecurityEvent(
    makeEvent({
      eventId: "adopt-atomic-owner-guard",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      ruleId: "APP_SSRF_RESTRICTED_TARGET",
      severity: SECURITY_SEVERITIES.HIGH,
      userId: ownerA,
      ipHash: "ip_race_orig",
    }),
    {
      redisClientProvider: () => redis,
      models,
      incidentIdFromEvent: candidate._id,
      reuseOwnedThresholdIncident: true,
    },
  );

  assert.equal(res.escalation.action, "CREATED");
  assert.notEqual(String(res.escalation.incidentId), String(candidate._id));
  assert.equal(candidate.incidentSource, INCIDENT_SOURCES.EVENT_THRESHOLD);
  assert.equal(incidents.length, 2);
});
