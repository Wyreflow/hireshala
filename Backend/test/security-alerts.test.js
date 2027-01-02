import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "task9-security-alerts-test-secret-32chars";

import jwtConfig from "../src/config/jwt.config.js";
import ROLES from "../src/constants/roles.constant.js";
import User from "../src/modules/auth/models/user.model.js";
import SubAdminProfile from "../src/modules/admin/access-management/models/adminProfile.model.js";
import Session from "../src/modules/admin/settings/models/session.model.js";
import {
  INCIDENT_SOURCES,
  INCIDENT_STATUSES,
  RISK_LEVELS,
  SECURITY_ALERT_PUBSUB_CHANNEL,
  SECURITY_ALERT_TYPES,
  SECURITY_CATEGORIES,
  SECURITY_PORTALS,
  SECURITY_SEVERITIES,
  buildSecurityAlertEmailContent,
  dispatchSecurityAlertEmail,
  dispatchSecurityAlertForIntegrityAnomaly,
  dispatchSecurityAlertForRiskOutcome,
  ensureSecurityAlertRedisSubscriber,
  getRecentSecurityAlerts,
  getSecurityAlertSseStats,
  publishSecurityAlertSse,
  registerSecuritySseClient,
  resetSecurityAlertEmailStateForTest,
  resetSecurityAlertSseForTest,
  resolveAuthorizedSecurityAlertRecipients,
  sanitizeSecurityAlertPayload,
  scoreRecordedSecurityEvent,
  securityAlertsRouter,
  verifySecurityChain,
} from "../src/modules/security/index.js";

const createPubSubMockRedis = () => {
  const kv = new Map();
  const lists = new Map();
  const ttls = new Map();
  const pubsubListeners = new Map();
  const publishedMessages = [];

  const subscriber = {
    isOpen: true,
    on: () => {},
    connect: async () => {},
    subscribe: async (channel, cb) => {
      if (!pubsubListeners.has(channel)) pubsubListeners.set(channel, new Set());
      pubsubListeners.get(channel).add(cb);
    },
    unsubscribe: async (channel) => {
      pubsubListeners.delete(channel);
    },
    quit: async () => {
      subscriber.isOpen = false;
      pubsubListeners.clear();
    },
  };

  return {
    isOpen: true,
    isReady: true,
    kv,
    lists,
    ttls,
    publishedMessages,
    get: async (key) => (kv.has(key) ? kv.get(key) : null),
    set: async (key, value, opts = {}) => {
      if (opts?.NX && kv.has(key)) return null;
      kv.set(key, String(value));
      if (opts?.EX) ttls.set(key, opts.EX);
      return "OK";
    },
    incr: async (key) => {
      const next = Number(kv.get(key) || 0) + 1;
      kv.set(key, String(next));
      return next;
    },
    expire: async (key, ttl) => {
      ttls.set(key, ttl);
      return 1;
    },
    lPush: async (key, val) => {
      if (!lists.has(key)) lists.set(key, []);
      lists.get(key).unshift(String(val));
      return lists.get(key).length;
    },
    lTrim: async (key, start, stop) => {
      const arr = lists.get(key) || [];
      lists.set(key, arr.slice(start, stop + 1));
      return "OK";
    },
    lRange: async (key, start, stop) => {
      const arr = lists.get(key) || [];
      return arr.slice(start, stop + 1);
    },
    publish: async (channel, message) => {
      publishedMessages.push({ channel, message });
      const listeners = pubsubListeners.get(channel);
      if (listeners) {
        for (const cb of listeners) cb(message);
      }
      return listeners ? listeners.size : 0;
    },
    duplicate: () => subscriber,
    simulateRemotePublish: (channel, payloadObj) => {
      const raw = typeof payloadObj === "string" ? payloadObj : JSON.stringify(payloadObj);
      const listeners = pubsubListeners.get(channel);
      if (!listeners) return 0;
      for (const cb of listeners) cb(raw);
      return listeners.size;
    },
  };
};

const createMockSseReqRes = () => {
  const req = new EventEmitter();
  req.headers = {};
  const res = new EventEmitter();
  res.headers = {};
  res.chunks = [];
  res.ended = false;
  res.headersSent = false;
  res.setHeader = (k, v) => {
    res.headers[k] = v;
  };
  res.flushHeaders = () => {
    res.headersSent = true;
  };
  res.write = (chunk) => {
    res.chunks.push(String(chunk));
    return true;
  };
  res.end = () => {
    res.ended = true;
    res.emit("close");
  };
  return { req, res };
};

test.beforeEach(async () => {
  await resetSecurityAlertSseForTest();
  resetSecurityAlertEmailStateForTest();
});

test("1. Sanitization removes emails, JWTs, raw IPv4s, CRLF, and escapes HTML cleanly", () => {
  const fakeJwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjEyMyIsInJvbGUiOiJhZG1pbiJ9.signatureHere123";
  const payload = sanitizeSecurityAlertPayload({
    alertType: SECURITY_ALERT_TYPES.RISK_INCIDENT_ESCALATED,
    severity: "HIGH",
    title: "Attack from 203.0.113.45 by victim@example.com\r\nBcc: evil@attacker.tld",
    summary: `Token ${fakeJwt} used from 198.51.100.77 <script>alert(1)</script>`,
    contributingSignals: ["APP_XSS_INDICATOR", "leak@user.org"],
  });

  assert.equal(payload.title.includes("203.0.113.45"), false);
  assert.equal(payload.title.includes("victim@example.com"), false);
  assert.equal(payload.summary.includes("eyJhbGci"), false);
  assert.equal(payload.summary.includes("signatureHere123"), false);
  assert.equal(payload.summary.includes("198.51.100.77"), false);
  assert.ok(payload.summary.includes("[REDACTED"));
  assert.ok(payload.summary.includes("[REDACTED_IP]"));

  const email = buildSecurityAlertEmailContent(payload, {
    frontendBaseUrl: "https://hireshala.com/",
  });
  assert.equal(email.subject.includes("\r"), false);
  assert.equal(email.subject.includes("\n"), false);
  assert.equal(email.html.includes("<script>"), false);
  assert.ok(email.html.includes("&lt;script&gt;"));
  assert.ok(email.html.includes("https://hireshala.com/admin/security-logs"));
});

test("2. Email recipient resolution strictly includes active admins + ADMIN_EMAIL and excludes student/recruiter/subadmin", async () => {
  const fakeUserModel = {
    find: () => ({
      select: () => ({
        limit: () => ({
          lean: async () => [
            { email: "sec-admin@wyreflow.com", role: ROLES.ADMIN, isActive: true },
            { email: "inactive-admin@wyreflow.com", role: ROLES.ADMIN, isActive: false },
            { email: "subadmin@wyreflow.com", role: ROLES.SUB_ADMIN, isActive: true },
            { email: "student@gmail.com", role: ROLES.STUDENT, isActive: true },
            { email: "recruiter@company.com", role: ROLES.RECRUITER, isActive: true },
          ],
        }),
      }),
    }),
  };

  const recipients = await resolveAuthorizedSecurityAlertRecipients({
    UserModel: fakeUserModel,
    adminEmailEnv: "ops-alerts@wyreflow.com, sec-admin@wyreflow.com",
  });

  assert.deepEqual(recipients.sort(), ["ops-alerts@wyreflow.com", "sec-admin@wyreflow.com"]);
});

test("3. Email alerts trigger ONLY for HIGH/CRITICAL, enforce cooldowns per tier, and enforce hourly quota", async () => {
  const redis = createPubSubMockRedis();
  const sent = [];
  const mailSender = async (msg) => {
    sent.push(msg);
  };

  // LOW / ELEVATED must be skipped
  const elevatedRes = await dispatchSecurityAlertEmail(
    { severity: "ELEVATED", title: "Elevated warning", dedupKey: "dedup_elev_1" },
    { redisClientProvider: () => redis, recipientOverride: ["admin@wyreflow.com"], mailSender },
  );
  assert.equal(elevatedRes.sent, false);
  assert.equal(elevatedRes.reason, "BELOW_EMAIL_SEVERITY_THRESHOLD");

  // First HIGH alert sends
  const high1 = await dispatchSecurityAlertEmail(
    { severity: "HIGH", title: "High incident", dedupKey: "dedup_same_scope" },
    { redisClientProvider: () => redis, recipientOverride: ["admin@wyreflow.com"], mailSender },
  );
  assert.equal(high1.sent, true);

  // Duplicate HIGH alert within cooldown suppressed
  const high2 = await dispatchSecurityAlertEmail(
    { severity: "HIGH", title: "High incident repeat", dedupKey: "dedup_same_scope" },
    { redisClientProvider: () => redis, recipientOverride: ["admin@wyreflow.com"], mailSender },
  );
  assert.equal(high2.sent, false);
  assert.equal(high2.reason, "EMAIL_COOLDOWN_ACTIVE");

  // Escalating same incident HIGH -> CRITICAL uses distinct cooldown key & notifies immediately
  const crit1 = await dispatchSecurityAlertEmail(
    { severity: "CRITICAL", title: "Escalated to Critical", dedupKey: "dedup_same_scope" },
    { redisClientProvider: () => redis, recipientOverride: ["admin@wyreflow.com"], mailSender },
  );
  assert.equal(crit1.sent, true);
  assert.equal(sent.length, 2);

  // Hourly quota circuit breaker enforced across distinct dedupKeys
  const capRes = await dispatchSecurityAlertEmail(
    { severity: "CRITICAL", title: "Another incident", dedupKey: "dedup_other_scope" },
    {
      redisClientProvider: () => redis,
      recipientOverride: ["admin@wyreflow.com"],
      mailSender,
      maxPerHour: 2,
    },
  );
  assert.equal(capRes.sent, false);
  assert.equal(capRes.reason, "EMAIL_HOURLY_CAP_REACHED");
});

test("4. Email retries transient SMTP failures cleanly up to maxAttempts and never throws on permanent error", async () => {
  const redis = createPubSubMockRedis();
  let transientCalls = 0;
  const flakySender = async () => {
    transientCalls += 1;
    if (transientCalls < 3) {
      const err = new Error("Connection reset by peer");
      err.code = "ECONNRESET";
      throw err;
    }
    return { messageId: "ok-after-retry" };
  };

  const retryRes = await dispatchSecurityAlertEmail(
    { severity: "CRITICAL", title: "Replay spike", dedupKey: "dedup_retry_ok" },
    {
      redisClientProvider: () => redis,
      recipientOverride: ["admin@wyreflow.com"],
      mailSender: flakySender,
      retryDelaysMs: [1, 1],
    },
  );
  assert.equal(retryRes.sent, true);
  assert.equal(retryRes.attempts, 3);
  assert.equal(transientCalls, 3);

  // Permanent 550 error must stop after 1 attempt without retrying or throwing
  let permCalls = 0;
  const permFailSender = async () => {
    permCalls += 1;
    const err = new Error("550 Mailbox unavailable");
    err.responseCode = 550;
    throw err;
  };
  const permRes = await dispatchSecurityAlertEmail(
    { severity: "CRITICAL", title: "Replay spike 2", dedupKey: "dedup_perm_fail" },
    {
      redisClientProvider: () => redis,
      recipientOverride: ["admin@wyreflow.com"],
      mailSender: permFailSender,
      retryDelaysMs: [1, 1],
    },
  );
  assert.equal(permRes.sent, false);
  assert.equal(permRes.failed, true);
  assert.equal(permCalls, 1);
});

test("5. SSE Pub/Sub subscribes via duplicate(), avoids local double-delivery, supports multi-instance fan-out, and handles offline fallback", async () => {
  const redis = createPubSubMockRedis();
  const { req, res } = createMockSseReqRes();

  const reg = await registerSecuritySseClient({
    userId: "admin-sse-1",
    role: ROLES.ADMIN,
    req,
    res,
    redisClientProvider: () => redis,
  });
  assert.equal(reg.accepted, true);

  const subRes = await ensureSecurityAlertRedisSubscriber({ redisClientProvider: () => redis });
  assert.equal(subRes.subscribed, true);

  const pubRes = await publishSecurityAlertSse(
    {
      alertId: "local-pub-alert-1",
      severity: "HIGH",
      title: "High risk brute force",
      dedupKey: "sse_pub_1",
    },
    { redisClientProvider: () => redis, force: true },
  );
  assert.equal(pubRes.published, true);
  assert.equal(pubRes.mode, "redis_pubsub");
  assert.equal(redis.publishedMessages.length, 1);
  assert.equal(redis.publishedMessages[0].channel, SECURITY_ALERT_PUBSUB_CHANNEL);

  // Delivered EXACTLY once to local SSE stream (Pub/Sub echo + direct local call deduped by alertId)
  const localAlertChunks = res.chunks.filter((c) => c.includes("local-pub-alert-1"));
  assert.equal(localAlertChunks.length, 1);

  // Remote backend instance alert arrives over Redis Pub/Sub -> fans out to local client cleanly
  redis.simulateRemotePublish(SECURITY_ALERT_PUBSUB_CHANNEL, {
    alertId: "remote-instance-alert-2",
    severity: "CRITICAL",
    title: "Remote instance tamper",
    dedupKey: "sse_remote_2",
  });
  const remoteChunks = res.chunks.filter((c) => c.includes("remote-instance-alert-2"));
  assert.equal(remoteChunks.length, 1);

  reg.cleanup();

  // Offline Redis falls back cleanly to local SSE emission
  const { req: req2, res: res2 } = createMockSseReqRes();
  const reg2 = await registerSecuritySseClient({
    userId: "admin-sse-offline",
    role: ROLES.ADMIN,
    req: req2,
    res: res2,
    redisClientProvider: () => ({ isOpen: false, isReady: false }),
  });
  assert.equal(reg2.accepted, true);
  const offlinePub = await publishSecurityAlertSse(
    {
      alertId: "offline-local-alert-3",
      severity: "HIGH",
      title: "Offline local delivery",
      dedupKey: "sse_offline_3",
    },
    { redisClientProvider: () => ({ isOpen: false, isReady: false }), force: true },
  );
  assert.equal(offlinePub.mode, "local_only");
  assert.equal(res2.chunks.some((c) => c.includes("offline-local-alert-3")), true);
  reg2.cleanup();
});

test("6. SSE enforces per-user/global limits, cleans up on close, and replays missed alerts on Last-Event-ID reconnect", async () => {
  const redis = createPubSubMockRedis();

  // Publish 3 chronological alerts first
  for (const id of ["hist-1", "hist-2", "hist-3"]) {
    await publishSecurityAlertSse(
      { alertId: id, severity: "HIGH", title: `Alert ${id}`, dedupKey: id },
      { redisClientProvider: () => redis, force: true },
    );
  }

  // Client reconnects with Last-Event-ID: hist-1 -> receives hist-2 then hist-3
  const { req: rRec, res: resRec } = createMockSseReqRes();
  const reconnected = await registerSecuritySseClient({
    userId: "admin-reconnect",
    role: ROLES.ADMIN,
    req: rRec,
    res: resRec,
    lastEventId: "hist-1",
    redisClientProvider: () => redis,
  });
  assert.equal(reconnected.accepted, true);
  const joined = resRec.chunks.join("");
  const idx2 = joined.indexOf("hist-2");
  const idx3 = joined.indexOf("hist-3");
  assert.ok(idx2 > -1 && idx3 > idx2, "Missed alerts must replay in chronological order after Last-Event-ID");
  assert.equal(joined.includes("id: hist-1"), false);
  reconnected.cleanup();

  // Connection limits: allow 2 per user, reject 3rd with 429, restore slot after close
  const c1 = createMockSseReqRes();
  const c2 = createMockSseReqRes();
  const c3 = createMockSseReqRes();
  const reg1 = await registerSecuritySseClient({
    userId: "admin-limit-user",
    role: ROLES.ADMIN,
    req: c1.req,
    res: c1.res,
    maxPerUser: 2,
    redisClientProvider: () => redis,
  });
  const reg2 = await registerSecuritySseClient({
    userId: "admin-limit-user",
    role: ROLES.ADMIN,
    req: c2.req,
    res: c2.res,
    maxPerUser: 2,
    redisClientProvider: () => redis,
  });
  const reg3 = await registerSecuritySseClient({
    userId: "admin-limit-user",
    role: ROLES.ADMIN,
    req: c3.req,
    res: c3.res,
    maxPerUser: 2,
    redisClientProvider: () => redis,
  });
  assert.equal(reg1.accepted, true);
  assert.equal(reg2.accepted, true);
  assert.equal(reg3.accepted, false);
  assert.equal(reg3.statusCode, 429);
  assert.equal(getSecurityAlertSseStats().totalClients, 2);

  // Closing c1 frees slot cleanly
  c1.req.emit("close");
  assert.equal(getSecurityAlertSseStats().totalClients, 1);
  c2.req.emit("close");
  assert.equal(getSecurityAlertSseStats().totalClients, 0);
});

test("7. HTTP routes (/recent and /stream) enforce Admin or audit-logs:view SubAdmin RBAC cleanly", async (t) => {
  const usersById = new Map();
  const adminId = new mongoose.Types.ObjectId();
  const grantedSubId = new mongoose.Types.ObjectId();
  const deniedSubId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();

  usersById.set(String(adminId), { _id: adminId, role: ROLES.ADMIN, isActive: true });
  usersById.set(String(grantedSubId), { _id: grantedSubId, role: ROLES.SUB_ADMIN, isActive: true });
  usersById.set(String(deniedSubId), { _id: deniedSubId, role: ROLES.SUB_ADMIN, isActive: true });
  usersById.set(String(studentId), { _id: studentId, role: ROLES.STUDENT, isActive: true });

  t.mock.method(User, "findById", (id) => ({
    select: async () => usersById.get(String(id)) || null,
  }));
  t.mock.method(Session, "findOne", async () => ({
    _id: "507f1f77bcf86cd799439011",
    isActive: true,
    save: async () => {},
  }));
  t.mock.method(SubAdminProfile, "findOne", (query) => {
    const uid = String(query?.user || "");
    const permissions =
      uid === String(grantedSubId)
        ? [{ module: "audit-logs", actions: ["view"] }]
        : [{ module: "dashboard", actions: ["view"] }];
    return {
      select: () => ({
        lean: async () => ({
          user: uid,
          isActive: true,
          expiryDate: null,
          permissions,
          permissionsOverridden: true,
        }),
      }),
    };
  });

  const signToken = (user) =>
    jwt.sign(
      { id: String(user._id), role: user.role, sessionId: "507f1f77bcf86cd799439011" },
      jwtConfig.secret,
      { expiresIn: "1h" },
    );

  const testApp = express();
  testApp.use("/api/v1/admin/security/alerts", securityAlertsRouter);
  testApp.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  });

  // 1. Unauthenticated -> 401
  const unauthRes = await request(testApp).get("/api/v1/admin/security/alerts/recent");
  assert.equal(unauthRes.status, 401);

  // 2. Student -> 403
  const studentRes = await request(testApp)
    .get("/api/v1/admin/security/alerts/recent")
    .set("Authorization", `Bearer ${signToken(usersById.get(String(studentId)))}`);
  assert.equal(studentRes.status, 403);

  // 3. Ungranted SubAdmin -> 403
  const deniedSubRes = await request(testApp)
    .get("/api/v1/admin/security/alerts/recent")
    .set("Authorization", `Bearer ${signToken(usersById.get(String(deniedSubId)))}`);
  assert.equal(deniedSubRes.status, 403);

  // 4. Granted SubAdmin (audit-logs:view) -> 200
  const grantedSubRes = await request(testApp)
    .get("/api/v1/admin/security/alerts/recent")
    .set("Authorization", `Bearer ${signToken(usersById.get(String(grantedSubId)))}`);
  assert.equal(grantedSubRes.status, 200);
  assert.equal(grantedSubRes.body.success, true);

  // 5. Admin real SSE stream check over HTTP socket
  const server = testApp.listen(0);
  try {
    const port = server.address().port;
    const controller = new AbortController();
    const sseResp = await fetch(`http://127.0.0.1:${port}/api/v1/admin/security/alerts/stream`, {
      headers: { Authorization: `Bearer ${signToken(usersById.get(String(adminId)))}` },
      signal: controller.signal,
    });
    assert.equal(sseResp.status, 200);
    assert.ok(sseResp.headers.get("content-type").includes("text/event-stream"));
    const reader = sseResp.body.getReader();
    const { value } = await reader.read();
    const textChunk = new TextDecoder().decode(value);
    assert.ok(textChunk.includes("event: connected"));
    controller.abort();
  } finally {
    server.close();
  }
});

test("8. Task 8 escalation and Task 3 tamper verification trigger Task 9 alerts passively without blocking", async () => {
  const redis = createPubSubMockRedis();
  const { req, res } = createMockSseReqRes();
  const sseReg = await registerSecuritySseClient({
    userId: "admin-e2e-1",
    role: ROLES.ADMIN,
    req,
    res,
    redisClientProvider: () => redis,
  });
  assert.equal(sseReg.accepted, true);

  const deliveredEmails = [];
  const failingThenWorkingMail = async (mail) => {
    deliveredEmails.push(mail);
  };

  // Risk outcome escalation (CREATED at HIGH) dispatches both SSE & Email
  const riskAlertOutcome = await dispatchSecurityAlertForRiskOutcome(
    {
      event: {
        eventId: "risk-alert-evt-1",
        category: SECURITY_CATEGORIES.SSRF,
        eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
        actor: { portal: SECURITY_PORTALS.STUDENT },
        occurredAt: new Date(),
      },
      primaryScope: {
        scopeType: "actor_ip",
        score: 76,
        riskLevel: RISK_LEVELS.HIGH,
        contributingSignals: ["APP_SSRF_RESTRICTED_TARGET"],
        correlationPatterns: ["INJECTION_PLUS_SSRF_OR_UPLOAD"],
      },
      escalation: {
        action: "CREATED",
        escalated: true,
        incidentId: new mongoose.Types.ObjectId(),
        dedupKey: "risk_esc_e2e_1",
        riskLevel: RISK_LEVELS.HIGH,
      },
    },
    {
      redisClientProvider: () => redis,
      recipientOverride: ["admin@wyreflow.com"],
      mailSender: failingThenWorkingMail,
    },
  );
  assert.equal(riskAlertOutcome.dispatched, true);
  assert.equal(riskAlertOutcome.sse.published, true);
  assert.equal(riskAlertOutcome.email.sent, true);
  assert.equal(deliveredEmails.length, 1);
  assert.equal(res.chunks.some((c) => c.includes("RISK_INCIDENT_ESCALATED")), true);

  // Verify verifySecurityChain tamper triggers integrity alert without throwing,
  // and verify passive scoreRecordedSecurityEvent tolerates failing mailer cleanly
  const badMailer = async () => {
    throw new Error("SMTP completely unreachable");
  };
  const chainRes = await dispatchSecurityAlertForIntegrityAnomaly(
    {
      alertType: SECURITY_ALERT_TYPES.CHAIN_INTEGRITY_TAMPERED,
      partitionKey: "2026-12",
      severity: SECURITY_SEVERITIES.CRITICAL,
      anomalyCount: 2,
    },
    {
      redisClientProvider: () => redis,
      recipientOverride: ["admin@wyreflow.com"],
      mailSender: badMailer,
      retryDelaysMs: [1, 1],
    },
  );
  assert.equal(chainRes.dispatched, true);
  assert.equal(chainRes.sse.published, true);
  assert.equal(chainRes.email.failed, true);

  // Also confirm scoreRecordedSecurityEvent works smoothly with integrated alert hook
  const scoreRes = await scoreRecordedSecurityEvent(
    {
      eventId: "task9-passive-risk-hook",
      category: SECURITY_CATEGORIES.SSRF,
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      severity: SECURITY_SEVERITIES.HIGH,
      actor: { userId: "65f1a2b3c4d5e6f708090999", portal: SECURITY_PORTALS.STUDENT, isAuthenticated: true },
      request: { ipHash: "iphash_t9_passive", method: "POST", path: "/api/test" },
      evidence: { ruleId: "APP_SSRF_RESTRICTED_TARGET" },
      occurredAt: new Date(),
    },
    {
      redisClientProvider: () => ({ isOpen: false, isReady: false }),
      allowDegradedEscalation: false,
      alertOptions: { mailSender: badMailer },
    },
  );
  assert.equal(scoreRes.scored, true);

  // Verify verifySecurityChain still returns clean TAMPERED status object when tampered models are passed
  const verifyRes = await verifySecurityChain({
    partitionKey: "2026-12",
    transactionSupportChecker: async () => ({ supported: true }),
    models: {
      SecurityEvent: {
        find: () => ({
          sort: async () => [
            {
              canonicalVersion: 1,
              eventId: "tampered-1",
              partitionKey: "2026-12",
              sequence: 1,
              category: "AUTH",
              eventType: "AUTH_LOGIN_FAILED",
              severity: "HIGH",
              actor: {},
              request: {},
              resource: {},
              evidence: {},
              occurredAt: new Date(),
              integrity: { prevHash: "GENESIS", eventHash: "0000_invalid_hash" },
            },
          ],
        }),
      },
      SecurityChainHead: { findById: async () => ({ _id: "2026-12", lastSeq: 1, lastHash: "0000_invalid_hash" }) },
      SecurityCheckpoint: { find: () => ({ sort: async () => [] }) },
    },
  });
  assert.equal(verifyRes.status, "TAMPERED");

  sseReg.cleanup();
});
