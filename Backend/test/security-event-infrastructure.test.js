import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import mongoose from "mongoose";

import {
  CANONICAL_VERSION,
  GENESIS_HASH,
  INCIDENT_STATUSES,
  INVESTIGATION_NOTE_ACTIONS,
  SECURITY_CATEGORIES,
  SECURITY_PORTALS,
  SECURITY_SEVERITIES,
  SecurityCheckpoint,
  SecurityEvent,
  SecurityEventPersistenceError,
  SecurityInvestigationNote,
  appendInvestigationNote,
  appendSecurityEvent,
  buildCanonicalCheckpointPayload,
  buildCanonicalSecurityEventPayload,
  canonicalStringify,
  canonicalizeValue,
  computeSecurityEventHash,
  createExternalCheckpointSink,
  createSecurityCheckpoint,
  getSecurityPersistenceHealth,
  getUtcPartitionKey,
  recordSecurityEventBestEffort,
  resolveCheckpointHmacSecret,
  sanitizeEvidenceMetadata,
  signCheckpoint,
  verifyCheckpointSignature,
  verifySecurityChain,
} from "../src/modules/security/index.js";
import { resetSecurityPersistenceHealthForTest } from "../src/modules/security/services/securityEvent.service.js";

const TEST_HMAC_SECRET = "hs-audit-checkpoint-secret-key-at-least-32-chars-long";
const TEST_JWT_SECRET = "hs-jwt-secret-different-from-audit-checkpoint-secret";

/**
 * Deterministic in-memory transactional store simulating MongoDB Replica Set
 * snapshot isolation, majority writeConcern, optimistic WriteConflicts (code 112),
 * atomic commit/rollback, and unique indexes.
 */
function createTransactionalStoreHarness({ injectConflictOnce = false, failOnEventCreate = false } = {}) {
  const committed = {
    events: new Map(), // _id -> doc
    heads: new Map(), // _id -> doc
    incidents: new Map(), // _id -> doc
    notes: new Map(), // _id -> doc
    checkpoints: new Map(), // _id -> doc
  };

  let txDepthLock = Promise.resolve();
  let remainingInjectedConflicts = injectConflictOnce ? 2 : 0;

  const clone = (val) => {
    if (val === null || val === undefined) return val;
    if (val instanceof Date) return new Date(val.getTime());
    if (val instanceof mongoose.Types.ObjectId) return new mongoose.Types.ObjectId(val.toHexString());
    if (Array.isArray(val)) return val.map(clone);
    if (typeof val === "object") {
      const out = {};
      for (const k of Object.keys(val)) out[k] = clone(val[k]);
      return out;
    }
    return val;
  };

  const getStoreForSession = (session) => (session?._staging ? session._staging : committed);

  const makeQuery = (resolver) => {
    const queryObj = {
      _session: null,
      _sort: null,
      session(s) {
        this._session = s;
        return this;
      },
      sort(spec) {
        this._sort = spec;
        return this;
      },
      then(onFulfilled, onRejected) {
        return Promise.resolve()
          .then(() => resolver(this._session, this._sort))
          .then(onFulfilled, onRejected);
      },
    };
    return queryObj;
  };

  const applySort = (arr, sortSpec) => {
    if (!sortSpec) return arr;
    const [[field, dir]] = Object.entries(sortSpec);
    return [...arr].sort((a, b) => (Number(a[field]) - Number(b[field])) * (dir >= 0 ? 1 : -1));
  };

  const SecurityEventModel = {
    findOne(filter) {
      return makeQuery((session) => {
        const store = getStoreForSession(session);
        for (const doc of store.events.values()) {
          if (filter.eventId && doc.eventId === filter.eventId) return clone(doc);
          if (
            filter.partitionKey &&
            filter.sequence !== undefined &&
            doc.partitionKey === filter.partitionKey &&
            Number(doc.sequence) === Number(filter.sequence)
          ) {
            return clone(doc);
          }
        }
        return null;
      });
    },
    find(filter = {}) {
      return makeQuery((session, sortSpec) => {
        const store = getStoreForSession(session);
        const matches = [...store.events.values()].filter((doc) => {
          if (filter.partitionKey && doc.partitionKey !== filter.partitionKey) return false;
          if (filter.sequence && typeof filter.sequence === "object") {
            const seq = Number(doc.sequence);
            if (filter.sequence.$gte !== undefined && seq < filter.sequence.$gte) return false;
            if (filter.sequence.$lte !== undefined && seq > filter.sequence.$lte) return false;
          }
          return true;
        });
        return applySort(matches, sortSpec).map(clone);
      });
    },
    async countDocuments(filter = {}) {
      const list = await SecurityEventModel.find(filter);
      return list.length;
    },
    async create(docs, { session } = {}) {
      if (failOnEventCreate) {
        const err = new Error("Injected MongoDB write failure on SecurityEvent.create");
        err.code = 112;
        throw err;
      }
      const store = getStoreForSession(session);
      const created = [];
      for (const raw of docs) {
        const modelDoc = new SecurityEvent(raw);
        await modelDoc.validate();
        const plain = clone(modelDoc.toObject());
        for (const existing of store.events.values()) {
          if (existing.eventId === plain.eventId) {
            const dup = new Error("E11000 duplicate key eventId");
            dup.code = 11000;
            throw dup;
          }
          if (
            existing.partitionKey === plain.partitionKey &&
            Number(existing.sequence) === Number(plain.sequence)
          ) {
            const dup = new Error("E11000 duplicate key partitionKey_sequence");
            dup.code = 11000;
            throw dup;
          }
        }
        store.events.set(plain._id.toHexString(), plain);
        created.push(clone(plain));
      }
      return created;
    },
  };

  const SecurityChainHeadModel = {
    findById(id) {
      return makeQuery((session) => {
        const store = getStoreForSession(session);
        const found = store.heads.get(String(id));
        return found ? clone(found) : null;
      });
    },
    async create(docs, { session } = {}) {
      const store = getStoreForSession(session);
      const out = [];
      for (const doc of docs) {
        if (store.heads.has(String(doc._id))) {
          const dup = new Error("E11000 duplicate key SecurityChainHead");
          dup.code = 11000;
          throw dup;
        }
        const saved = { ...clone(doc), updatedAt: new Date() };
        store.heads.set(String(doc._id), saved);
        out.push(clone(saved));
      }
      return out;
    },
    async updateOne(filter, update, { session } = {}) {
      const store = getStoreForSession(session);
      const existing = store.heads.get(String(filter._id));
      if (!existing || Number(existing.lastSeq) !== Number(filter.lastSeq)) {
        return { modifiedCount: 0 };
      }
      if (remainingInjectedConflicts > 0) {
        remainingInjectedConflicts -= 1;
        const conflict = new Error("WriteConflict during SecurityChainHead update");
        conflict.code = 112;
        throw conflict;
      }
      store.heads.set(String(filter._id), {
        ...existing,
        ...clone(update.$set),
        updatedAt: new Date(),
      });
      return { modifiedCount: 1 };
    },
  };

  const SecurityIncidentModel = {
    findOne(filter) {
      return makeQuery((session) => {
        const store = getStoreForSession(session);
        for (const doc of store.incidents.values()) {
          if (filter.dedupKey && doc.dedupKey === filter.dedupKey) return clone(doc);
        }
        return null;
      });
    },
    async create(docs, { session } = {}) {
      const store = getStoreForSession(session);
      const out = [];
      for (const raw of docs) {
        const _id = new mongoose.Types.ObjectId();
        for (const existing of store.incidents.values()) {
          if (existing.dedupKey === raw.dedupKey) {
            const dup = new Error("E11000 duplicate dedupKey");
            dup.code = 11000;
            throw dup;
          }
        }
        const saved = { _id, status: INCIDENT_STATUSES.OPEN, legalHold: false, ...clone(raw) };
        store.incidents.set(_id.toHexString(), saved);
        out.push(clone(saved));
      }
      return out;
    },
    async updateOne(filter, update, { session } = {}) {
      const store = getStoreForSession(session);
      const key = String(filter._id);
      const current = store.incidents.get(key);
      if (!current) return { modifiedCount: 0 };
      const next = clone(current);
      if (update.$inc?.eventCount) next.eventCount += update.$inc.eventCount;
      if (update.$max?.maxRiskScore !== undefined) {
        next.maxRiskScore = Math.max(next.maxRiskScore, update.$max.maxRiskScore);
      }
      if (update.$max?.lastSeenAt) {
        next.lastSeenAt =
          new Date(update.$max.lastSeenAt) > new Date(next.lastSeenAt)
            ? new Date(update.$max.lastSeenAt)
            : next.lastSeenAt;
      }
      if (update.$set) Object.assign(next, clone(update.$set));
      store.incidents.set(key, next);
      return { modifiedCount: 1 };
    },
  };

  const SecurityInvestigationNoteModel = {
    async create(docs, { session } = {}) {
      const store = getStoreForSession(session);
      const list = Array.isArray(docs) ? docs : [docs];
      const out = [];
      for (const raw of list) {
        const _id = new mongoose.Types.ObjectId();
        const saved = { _id, createdAt: new Date(), ...clone(raw) };
        store.notes.set(_id.toHexString(), saved);
        out.push(clone(saved));
      }
      return Array.isArray(docs) ? out : out[0];
    },
  };

  const SecurityCheckpointModel = {
    findOne(filter = {}) {
      return makeQuery((session, sortSpec) => {
        const store = getStoreForSession(session);
        const matches = [...store.checkpoints.values()].filter(
          (cp) => !filter.partitionKey || cp.partitionKey === filter.partitionKey,
        );
        const sorted = applySort(matches, sortSpec);
        return sorted[0] ? clone(sorted[0]) : null;
      });
    },
    find(filter = {}) {
      return makeQuery((session, sortSpec) => {
        const store = getStoreForSession(session);
        const matches = [...store.checkpoints.values()].filter(
          (cp) => !filter.partitionKey || cp.partitionKey === filter.partitionKey,
        );
        return applySort(matches, sortSpec).map(clone);
      });
    },
    async create(raw) {
      const doc = new SecurityCheckpoint(raw);
      await doc.validate();
      const plain = clone(doc.toObject());
      committed.checkpoints.set(plain._id.toHexString(), plain);
      return clone(plain);
    },
  };

  const connection = {
    readyState: 1,
    client: { topology: { description: { type: "ReplicaSetWithPrimary" } } },
    async startSession() {
      const session = {
        _staging: null,
        async withTransaction(fn) {
          const run = txDepthLock.then(async () => {
            session._staging = {
              events: new Map([...committed.events.entries()].map(([k, v]) => [k, clone(v)])),
              heads: new Map([...committed.heads.entries()].map(([k, v]) => [k, clone(v)])),
              incidents: new Map([...committed.incidents.entries()].map(([k, v]) => [k, clone(v)])),
              notes: new Map([...committed.notes.entries()].map(([k, v]) => [k, clone(v)])),
              checkpoints: new Map([...committed.checkpoints.entries()].map(([k, v]) => [k, clone(v)])),
            };
            try {
              await fn();
              committed.events = session._staging.events;
              committed.heads = session._staging.heads;
              committed.incidents = session._staging.incidents;
              committed.notes = session._staging.notes;
              committed.checkpoints = session._staging.checkpoints;
            } finally {
              session._staging = null;
            }
          });
          txDepthLock = run.catch(() => {});
          return run;
        },
        async endSession() {},
      };
      return session;
    },
  };

  return {
    committed,
    connection,
    models: {
      SecurityEvent: SecurityEventModel,
      SecurityChainHead: SecurityChainHeadModel,
      SecurityIncident: SecurityIncidentModel,
      SecurityInvestigationNote: SecurityInvestigationNoteModel,
      SecurityCheckpoint: SecurityCheckpointModel,
    },
    transactionSupportChecker: async () => ({ supported: true, reason: null }),
  };
}

const sampleBaseEvent = (overrides = {}) => ({
  category: SECURITY_CATEGORIES.AUTH,
  eventType: "AUTH_LOGIN_FAILED",
  severity: SECURITY_SEVERITIES.MEDIUM,
  riskScore: 40,
  actor: {
    userId: new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090a01"),
    role: "recruiter",
    portal: SECURITY_PORTALS.RECRUITER,
    emailMasked: "r***@company.com",
    accountRef: "HSR001",
    isAuthenticated: false,
  },
  request: {
    requestId: "req-123",
    method: "POST",
    path: "/api/v1/auth/login",
    statusCode: 401,
    ipHash: "iphash_abc",
    ipAddress: "203.0.113.10",
    userAgent: "Mozilla/5.0",
    deviceFingerprint: "fp_xyz",
  },
  resource: {
    type: "USER",
    id: "65f1a2b3c4d5e6f708090a01",
    summary: "Invalid password login attempt",
  },
  evidence: {
    ruleId: "RULE_LOGIN_FAIL",
    threshold: 5,
    observedCount: 3,
    windowSeconds: 900,
    signals: ["auth_fail_burst"],
    metadata: { portal: "recruiter", provider: "LOCAL" },
  },
  occurredAt: new Date("2026-12-27T18:00:00.000Z"),
  ...overrides,
});

test("1. canonicalization determinism across key ordering, nested objects, Dates, ObjectIds and omitted undefined", () => {
  const oid = new mongoose.Types.ObjectId("65F1A2B3C4D5E6F708090A01");
  const date = new Date("2026-12-27T18:00:00.123Z");

  const a = canonicalStringify({
    z: { b: 2, a: undefined, c: oid },
    a: date,
    m: [{ y: 1, x: 2 }, undefined],
  });
  const b = canonicalStringify({
    m: [{ x: 2, y: 1 }, null],
    a: new Date("2026-12-27T18:00:00.123Z"),
    z: { c: new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090a01"), b: 2 },
  });

  assert.equal(a, b);
  assert.equal(
    a,
    '{"a":"2026-12-27T18:00:00.123Z","m":[{"x":2,"y":1},null],"z":{"b":2,"c":"65f1a2b3c4d5e6f708090a01"}}',
  );

  // Mutable workflow state must NOT alter event hash
  const coreA = {
    ...sampleBaseEvent({ eventId: "evt-canon-1", occurredAt: date }),
    partitionKey: "2026-12",
    sequence: 1,
    incidentId: oid,
    investigationStatus: "OPEN",
  };
  const coreB = {
    ...coreA,
    investigationStatus: "RESOLVED",
    assignedTo: oid,
    legalHold: true,
    notes: "mutated",
  };

  assert.equal(
    canonicalStringify(buildCanonicalSecurityEventPayload(coreA)),
    canonicalStringify(buildCanonicalSecurityEventPayload(coreB)),
  );
  assert.equal(
    computeSecurityEventHash(coreA, GENESIS_HASH),
    computeSecurityEventHash(coreB, GENESIS_HASH),
  );
  assert.equal(getUtcPartitionKey("2026-12-31T23:59:59.000Z"), "2026-12");
  assert.equal(canonicalizeValue(undefined), undefined);
});

test("2. schema validation forbids sensitive secrets, raw bodies, unsafe keys, and enforces append-only immutability", async () => {
  await assert.rejects(
    () => appendSecurityEvent(sampleBaseEvent({ password: "secret" })),
    (err) => err.code === "VALIDATION_ERROR",
  );

  assert.throws(
    () => sanitizeEvidenceMetadata({ accessToken: "eyJabc.def.ghi" }),
    (err) => err.code === "FORBIDDEN_SECURITY_FIELD",
  );

  const sanitizedMeta = sanitizeEvidenceMetadata({
    authHeaderNote: "Bearer eyJaaaaaaaa.bbbbbbbb.cccccccc",
  });
  assert.ok(!sanitizedMeta.authHeaderNote.includes("eyJaaaaaaaa"));

  const validHash = crypto.createHash("sha256").update("ok").digest("hex");
  const badMetaDoc = new SecurityEvent({
    ...sampleBaseEvent({ eventId: "evt-bad-meta" }),
    partitionKey: "2026-12",
    sequence: 1,
    retentionExpiresAt: new Date("2027-03-01T00:00:00.000Z"),
    integrity: { prevHash: GENESIS_HASH, eventHash: validHash, canonicalVersion: CANONICAL_VERSION },
    evidence: { ruleId: "R1", metadata: { otp: "123456" } },
  });
  await assert.rejects(() => badMetaDoc.validate(), /sanitized object without sensitive keys/i);

  await assert.rejects(() => SecurityEvent.updateOne({}, { severity: "LOW" }), {
    code: "SECURITY_EVENT_IMMUTABLE",
  });
  await assert.rejects(() => SecurityEvent.deleteMany({}), {
    code: "SECURITY_EVENT_IMMUTABLE",
  });
  await assert.rejects(() => SecurityInvestigationNote.updateOne({}, { note: "x" }), {
    code: "SECURITY_NOTE_IMMUTABLE",
  });
  await assert.rejects(() => SecurityCheckpoint.deleteOne({}), {
    code: "SECURITY_CHECKPOINT_IMMUTABLE",
  });
});

test("3. eventId idempotency skips duplicate chain append and never double-increments incident count", async () => {
  resetSecurityPersistenceHealthForTest();
  const harness = createTransactionalStoreHarness();

  const payload = sampleBaseEvent({
    eventId: "evt-idempotent-001",
    dedupKey: "dedup-login-burst-1",
  });

  const first = await appendSecurityEvent(payload, harness);
  const second = await appendSecurityEvent(payload, harness);

  assert.equal(first.durablyRecorded, true);
  assert.equal(first.created, true);
  assert.equal(first.duplicate, false);

  assert.equal(second.durablyRecorded, true);
  assert.equal(second.created, false);
  assert.equal(second.duplicate, true);
  assert.equal(String(second.incidentId), String(first.incidentId));

  assert.equal(harness.committed.events.size, 1);
  assert.equal(harness.committed.heads.get("2026-12").lastSeq, 1);

  const incident = [...harness.committed.incidents.values()][0];
  assert.equal(incident.eventCount, 1);
  assert.equal(harness.committed.notes.size, 1);
});

test("4. transaction rollback leaves zero chain heads, incidents, notes, or sequence gaps on failure", async () => {
  resetSecurityPersistenceHealthForTest();
  const harness = createTransactionalStoreHarness({ failOnEventCreate: true });

  await assert.rejects(
    () =>
      appendSecurityEvent(
        sampleBaseEvent({ eventId: "evt-rollback-001", dedupKey: "dedup-rb" }),
        { ...harness, maxRetries: 2 },
      ),
    (err) => err instanceof SecurityEventPersistenceError && err.code === "TRANSACTION_CONFLICT_EXHAUSTED",
  );

  assert.equal(harness.committed.events.size, 0);
  assert.equal(harness.committed.heads.size, 0);
  assert.equal(harness.committed.incidents.size, 0);
  assert.equal(harness.committed.notes.size, 0);
});

test("5. concurrent appends with transient conflicts maintain strict sequence order and verify cleanly", async () => {
  resetSecurityPersistenceHealthForTest();
  const harness = createTransactionalStoreHarness({ injectConflictOnce: true });

  const results = await Promise.all(
    Array.from({ length: 12 }, (_, idx) =>
      appendSecurityEvent(
        sampleBaseEvent({
          eventId: `evt-concurrent-${String(idx + 1).padStart(3, "0")}`,
          dedupKey: "dedup-concurrent-incident",
          riskScore: 30 + idx,
          occurredAt: new Date("2026-12-27T18:10:00.000Z"),
        }),
        harness,
      ),
    ),
  );

  assert.equal(results.length, 12);
  assert.ok(results.every((r) => r.durablyRecorded && r.created));

  const sequences = [...harness.committed.events.values()]
    .map((e) => e.sequence)
    .sort((a, b) => a - b);
  assert.deepEqual(sequences, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

  const incident = [...harness.committed.incidents.values()][0];
  assert.equal(incident.eventCount, 12);
  assert.equal(incident.maxRiskScore, 41);

  const verify = await verifySecurityChain({
    partitionKey: "2026-12",
    connection: harness.connection,
    models: harness.models,
    transactionSupportChecker: harness.transactionSupportChecker,
  });

  assert.equal(verify.status, "VERIFIED");
  assert.equal(verify.verifiedCount, 12);
  assert.deepEqual(verify.anomalies, []);
});

test("6. hash-chain verification detects tampered event fields, missing sequence gaps, and prevHash mismatches", async () => {
  const harness = createTransactionalStoreHarness();
  for (let i = 1; i <= 3; i += 1) {
    await appendSecurityEvent(
      sampleBaseEvent({
        eventId: `evt-chain-${i}`,
        associateIncident: false,
        severity: SECURITY_SEVERITIES.LOW,
        occurredAt: new Date("2026-12-27T18:20:00.000Z"),
      }),
      harness,
    );
  }

  // 6a. Tamper event #2's riskScore
  const evt2Entry = [...harness.committed.events.entries()].find(([, v]) => v.sequence === 2);
  const originalRisk = evt2Entry[1].riskScore;
  evt2Entry[1].riskScore = 99;
  const tamperedRes = await verifySecurityChain({
    partitionKey: "2026-12",
    ...harness,
  });
  assert.equal(tamperedRes.status, "TAMPERED");
  assert.ok(tamperedRes.anomalies.some((a) => a.type === "EVENT_HASH_TAMPERED" && a.sequence === 2));
  evt2Entry[1].riskScore = originalRisk;

  // 6b. Break prevHash on event #3
  const evt3Entry = [...harness.committed.events.entries()].find(([, v]) => v.sequence === 3);
  const originalPrev = evt3Entry[1].integrity.prevHash;
  evt3Entry[1].integrity.prevHash = "0".repeat(64);
  const prevMismatchRes = await verifySecurityChain({
    partitionKey: "2026-12",
    ...harness,
  });
  assert.equal(prevMismatchRes.status, "TAMPERED");
  assert.ok(prevMismatchRes.anomalies.some((a) => a.type === "PREV_HASH_MISMATCH" && a.sequence === 3));
  evt3Entry[1].integrity.prevHash = originalPrev;

  // 6c. Delete middle sequence #2 to create sequence gap
  harness.committed.events.delete(evt2Entry[0]);
  const gapRes = await verifySecurityChain({
    partitionKey: "2026-12",
    ...harness,
  });
  assert.equal(gapRes.status, "TAMPERED");
  assert.ok(gapRes.anomalies.some((a) => a.type === "MISSING_SEQUENCE" && a.sequence === 2));
});

test("7. checkpoint signing, secret separation, invalid signatures, and external sink anchor verification", async () => {
  assert.throws(
    () => resolveCheckpointHmacSecret({ secretOverride: TEST_JWT_SECRET, jwtSecret: TEST_JWT_SECRET }),
    (err) => err.code === "AUDIT_CHECKPOINT_SECRET_REUSE",
  );
  assert.throws(
    () =>
      resolveCheckpointHmacSecret({
        secretOverride: "too-short",
        nodeEnv: "production",
        jwtSecret: TEST_JWT_SECRET,
      }),
    (err) => err.code === "AUDIT_CHECKPOINT_SECRET_WEAK",
  );

  const harness = createTransactionalStoreHarness();
  for (let i = 1; i <= 3; i += 1) {
    await appendSecurityEvent(
      sampleBaseEvent({
        eventId: `evt-cp-${i}`,
        associateIncident: false,
        severity: SECURITY_SEVERITIES.LOW,
        occurredAt: new Date("2026-12-27T18:30:00.000Z"),
      }),
      harness,
    );
  }

  // Without external sink: honest NOT_CONFIGURED, fails requireExternalAnchor=true
  const cpLocal = await createSecurityCheckpoint({
    partitionKey: "2026-12",
    secretOptions: { secretOverride: TEST_HMAC_SECRET, jwtSecret: TEST_JWT_SECRET },
    ...harness,
  });
  assert.equal(cpLocal.externalAnchor.configured, false);
  assert.equal(cpLocal.externalAnchor.status, "NOT_CONFIGURED");
  assert.equal(
    verifyCheckpointSignature(cpLocal, {
      secretOverride: TEST_HMAC_SECRET,
      jwtSecret: TEST_JWT_SECRET,
    }).valid,
    true,
  );

  const strictVerifyWithoutSink = await verifySecurityChain({
    partitionKey: "2026-12",
    secretOptions: { secretOverride: TEST_HMAC_SECRET, jwtSecret: TEST_JWT_SECRET },
    requireExternalAnchor: true,
    ...harness,
  });
  assert.equal(strictVerifyWithoutSink.status, "UNVERIFIED");
  assert.ok(
    strictVerifyWithoutSink.anomalies.some(
      (a) => a.type === "EXTERNAL_ANCHOR_REQUIRED_NOT_CONFIGURED",
    ),
  );

  // Tampered checkpoint signature must be caught
  const cpStored = [...harness.committed.checkpoints.values()][0];
  cpStored.hmacSignature = "f".repeat(64);
  const invalidSigRes = await verifySecurityChain({
    partitionKey: "2026-12",
    secretOptions: { secretOverride: TEST_HMAC_SECRET, jwtSecret: TEST_JWT_SECRET },
    ...harness,
  });
  assert.equal(invalidSigRes.status, "TAMPERED");
  assert.ok(invalidSigRes.anomalies.some((a) => a.type === "INVALID_CHECKPOINT_SIGNATURE"));

  // Re-restore valid signature and test configured external sink verification
  cpStored.hmacSignature = signCheckpoint(buildCanonicalCheckpointPayload(cpStored), {
    secretOverride: TEST_HMAC_SECRET,
    jwtSecret: TEST_JWT_SECRET,
  });
  const remoteAnchorStore = new Map();
  remoteAnchorStore.set(cpStored.checkpointId, { ...cpStored });
  const customSink = {
    sinkType: "MEMORY_WORM",
    isConfigured: () => true,
    async writeCheckpoint(cp) {
      remoteAnchorStore.set(cp.checkpointId, cp);
      return { configured: true, anchored: true, status: "ANCHORED", anchorRef: cp.checkpointId };
    },
    async verifyCheckpoint(cp) {
      const remote = remoteAnchorStore.get(cp.checkpointId);
      const ok = Boolean(remote && remote.hmacSignature === cp.hmacSignature && remote.headHash === cp.headHash);
      return {
        configured: true,
        verified: ok,
        status: ok ? "VERIFIED" : "MISMATCH",
        reason: ok ? null : "EXTERNAL_CHECKPOINT_MISMATCH",
      };
    },
  };

  const sinkVerified = await verifySecurityChain({
    partitionKey: "2026-12",
    secretOptions: { secretOverride: TEST_HMAC_SECRET, jwtSecret: TEST_JWT_SECRET },
    externalSink: customSink,
    requireExternalAnchor: true,
    ...harness,
  });
  assert.equal(sinkVerified.status, "VERIFIED");
  assert.equal(sinkVerified.externalAnchorStatus, "VERIFIED");

  // External mismatch must return TAMPERED
  remoteAnchorStore.get(cpStored.checkpointId).headHash = "a".repeat(64);
  const sinkMismatch = await verifySecurityChain({
    partitionKey: "2026-12",
    secretOptions: { secretOverride: TEST_HMAC_SECRET, jwtSecret: TEST_JWT_SECRET },
    externalSink: customSink,
    ...harness,
  });
  assert.equal(sinkMismatch.status, "TAMPERED");
  assert.ok(sinkMismatch.anomalies.some((a) => a.type === "EXTERNAL_CHECKPOINT_MISMATCH"));
});

test("8. incident association promotes severity and appends investigation notes without mutating SecurityEvent", async () => {
  const harness = createTransactionalStoreHarness();

  const first = await appendSecurityEvent(
    sampleBaseEvent({
      eventId: "evt-inc-1",
      severity: SECURITY_SEVERITIES.MEDIUM,
      riskScore: 45,
      dedupKey: "dedup-escalate-1",
      occurredAt: new Date("2026-12-27T18:40:00.000Z"),
    }),
    harness,
  );
  const second = await appendSecurityEvent(
    sampleBaseEvent({
      eventId: "evt-inc-2",
      severity: SECURITY_SEVERITIES.CRITICAL,
      riskScore: 95,
      dedupKey: "dedup-escalate-1",
      occurredAt: new Date("2026-12-27T18:45:00.000Z"),
    }),
    harness,
  );

  assert.equal(String(first.incidentId), String(second.incidentId));
  const incident = harness.committed.incidents.get(String(first.incidentId));
  assert.equal(incident.severity, SECURITY_SEVERITIES.CRITICAL);
  assert.equal(incident.eventCount, 2);

  // Append-only investigation note references incident cleanly
  const createdNote = await appendInvestigationNote(
    {
      incidentId: first.incidentId,
      eventId: "evt-inc-2",
      actionType: INVESTIGATION_NOTE_ACTIONS.STATUS_CHANGED,
      authorRole: "admin",
      previousStatus: INCIDENT_STATUSES.OPEN,
      nextStatus: INCIDENT_STATUSES.INVESTIGATING,
      note: "Escalated for review",
    },
    { SecurityInvestigationNoteModel: harness.models.SecurityInvestigationNote },
  );
  assert.equal(createdNote.actionType, INVESTIGATION_NOTE_ACTIONS.STATUS_CHANGED);
  assert.equal(harness.committed.notes.size, 2);

  // Event #1 retains its immutable original severity (MEDIUM)
  const storedEvent1 = [...harness.committed.events.values()].find((e) => e.eventId === "evt-inc-1");
  assert.equal(storedEvent1.severity, SECURITY_SEVERITIES.MEDIUM);
});

test("9. MongoDB transaction unavailability, DB unavailability, and passive persistence failure handling", async () => {
  resetSecurityPersistenceHealthForTest();

  // Disconnected MongoDB
  await assert.rejects(
    () =>
      appendSecurityEvent(sampleBaseEvent({ eventId: "evt-db-down" }), {
        connection: { readyState: 0 },
      }),
    (err) => err instanceof SecurityEventPersistenceError && err.code === "DB_UNAVAILABLE",
  );

  // Standalone MongoDB (transactions unsupported)
  await assert.rejects(
    () =>
      appendSecurityEvent(sampleBaseEvent({ eventId: "evt-standalone" }), {
        connection: { readyState: 1, client: { topology: { description: { type: "Single" } } } },
      }),
    (err) =>
      err instanceof SecurityEventPersistenceError && err.code === "TRANSACTIONS_UNAVAILABLE",
  );

  // Passive telemetry failure never crashes caller and honestly reports durablyRecorded=false
  const passiveResult = await recordSecurityEventBestEffort(
    sampleBaseEvent({ eventId: "evt-passive-fail" }),
    {
      connection: { readyState: 1, client: { topology: { description: { type: "Single" } } } },
    },
  );
  assert.equal(passiveResult.durablyRecorded, false);
  assert.equal(passiveResult.errorCode, "TRANSACTIONS_UNAVAILABLE");

  const health = getSecurityPersistenceHealth();
  assert.equal(health.dbUnavailableFailures, 1);
  assert.equal(health.transactionsUnavailableFailures, 2);

  // verifySecurityChain must NEVER claim VERIFIED when transaction guarantees are unavailable
  const harness = createTransactionalStoreHarness();
  const unverifiedRes = await verifySecurityChain({
    partitionKey: "2026-12",
    connection: harness.connection,
    models: harness.models,
    transactionSupportChecker: async () => ({
      supported: false,
      reason: "STANDALONE_MONGODB_NO_TRANSACTIONS",
    }),
  });
  assert.equal(unverifiedRes.status, "UNVERIFIED");
  assert.equal(unverifiedRes.transactionGuaranteeAvailable, false);
  assert.ok(
    unverifiedRes.anomalies.some((a) => a.type === "TRANSACTION_GUARANTEE_UNAVAILABLE"),
  );

  // Default external sink reports unconfigured cleanly
  const defaultSink = createExternalCheckpointSink({ sinkUrl: "" });
  assert.equal(defaultSink.isConfigured(), false);
  const sinkWrite = await defaultSink.writeCheckpoint({ checkpointId: "cp-1" });
  assert.equal(sinkWrite.status, "NOT_CONFIGURED");
});
