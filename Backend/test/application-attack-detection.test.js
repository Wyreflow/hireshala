import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "task6-test-jwt-secret-key-at-least-32-chars";

import EventEmitter from "node:events";
import jwt from "jsonwebtoken";
import jwtConfig from "../src/config/jwt.config.js";
import {
  ALLOWED_CANONICAL_EVENT_FIELDS,
  SECURITY_CATEGORIES,
  SECURITY_SEVERITIES,
  APP_ATTACK_RULES,
  buildCanonicalSecurityEventPayload,
  computeSecurityEventHash,
  detectNoSqlOrPrototypeRejection,
  inspectRequestForApplicationAttacks,
  createPassiveApplicationAttackMiddleware,
  passiveApplicationAttackInspectionMiddleware,
  detectSuspiciousUpload,
  detectSsrfAttempt,
} from "../src/modules/security/index.js";
import {
  inspectRequestPayload,
  inspectUploadFileMetadata,
  isSensitiveInspectionKey,
  sanitizeUrlTargetForEvent,
} from "../src/modules/security/utils/applicationAttackDetection.util.js";
import { resetDetectionMemoryFallbackForTest } from "../src/modules/security/utils/detectionRedis.util.js";
import { rejectNoSqlOperators } from "../src/middlewares/noSqlInjection.middleware.js";
import {
  assertSafeExternalUrl,
  fetchResumeUpstream,
  resolveAndValidateHost,
} from "../src/utils/resumeUrl.util.js";

const captureRecorder = () => {
  const events = [];
  const recorder = async (payload) => {
    events.push(payload);
    return { durablyRecorded: true, created: true, duplicate: false, event: payload };
  };
  return { events, recorder };
};

const makeReq = (overrides = {}) => ({
  method: "POST",
  baseUrl: "/api/v1/jobs",
  path: "/",
  originalUrl: "/api/v1/jobs",
  headers: { "user-agent": "HireShalaTest/1.0" },
  ip: "198.51.100.42",
  params: {},
  query: {},
  body: {},
  user: { _id: "65f1a2b3c4d5e6f708090c01", role: "recruiter" },
  get(name) {
    return this.headers[String(name).toLowerCase()];
  },
  ...overrides,
});

test("1 & 5. NoSQL operator and prototype pollution detection + synchronous rejectNoSqlOperators preservation", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  // Verify synchronous middleware contract remains unchanged
  let nextErrSync = null;
  const maliciousReq = makeReq({
    body: { email: { $ne: null } },
  });
  rejectNoSqlOperators(maliciousReq, {}, (err) => {
    nextErrSync = err;
  });
  assert.ok(nextErrSync, "rejectNoSqlOperators must invoke next(err) synchronously");
  assert.equal(nextErrSync.statusCode, 400);
  assert.equal(nextErrSync.code, "NOSQL_OPERATOR_REJECTED");

  // Wait for fire-and-forget middleware telemetry tick, then reset memory counters for clean unit assertions
  await new Promise((r) => setTimeout(r, 15));
  resetDetectionMemoryFallbackForTest();

  // Direct detection helper verification for NoSQL & Prototype pollution
  const noSqlRes = await detectNoSqlOrPrototypeRejection(
    { req: makeReq(), partName: "body", unsafeKey: "$gt" },
    { eventRecorder: recorder },
  );
  assert.equal(noSqlRes.recorded, true);

  const protoRes = await detectNoSqlOrPrototypeRejection(
    { req: makeReq(), partName: "body", unsafeKey: "__proto__" },
    { eventRecorder: recorder },
  );
  assert.equal(protoRes.recorded, true);

  assert.equal(events.length, 2);
  assert.equal(events[0].category, SECURITY_CATEGORIES.INJECTION);
  assert.equal(events[0].subcategory, "NOSQL_OPERATOR_INJECTION");
  assert.equal(events[0].evidence.ruleId, APP_ATTACK_RULES.NOSQL_OPERATOR_REJECTED.ruleId);

  assert.equal(events[1].category, SECURITY_CATEGORIES.INJECTION);
  assert.equal(events[1].subcategory, "PROTOTYPE_POLLUTION");
  assert.equal(events[1].severity, SECURITY_SEVERITIES.HIGH);
  assert.equal(events[1].evidence.ruleId, APP_ATTACK_RULES.PROTOTYPE_POLLUTION_REJECTED.ruleId);
});

test("2. SQL injection indicators detected across query and body without breaking normal flows", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  const req = makeReq({
    method: "GET",
    originalUrl: "/api/v1/jobs?search=' OR 1=1 --",
    query: { search: "' UNION ALL SELECT username, password FROM users --" },
  });

  const outcomes = await inspectRequestForApplicationAttacks(req, { eventRecorder: recorder });
  assert.equal(outcomes.length, 1);
  assert.equal(events.length, 1);
  assert.equal(events[0].category, SECURITY_CATEGORIES.INJECTION);
  assert.equal(events[0].subcategory, "SQL_INJECTION");
  assert.equal(events[0].eventType, "SQL_INJECTION_INDICATOR");
  assert.equal(events[0].evidence.metadata.requestPart, "query");
  assert.ok(!JSON.stringify(events[0]).includes("SELECT username"));
});

test("3. XSS indicators detected (script tags, event handlers, javascript: URIs)", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  const req = makeReq({
    body: {
      title: "<img src=x onerror=alert(document.cookie)>",
    },
  });

  await inspectRequestForApplicationAttacks(req, { eventRecorder: recorder });
  assert.equal(events.length, 1);
  assert.equal(events[0].category, SECURITY_CATEGORIES.INJECTION);
  assert.equal(events[0].subcategory, "XSS");
  assert.equal(events[0].eventType, "XSS_ATTACK_INDICATOR");
});

test("4. Command injection and SSTI indicators detected", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  const cmdReq = makeReq({
    ip: "198.51.100.77",
    body: { website: "https://example.com; id && whoami" },
  });
  await inspectRequestForApplicationAttacks(cmdReq, { eventRecorder: recorder });

  const sstiReq = makeReq({
    ip: "198.51.100.78",
    body: { template: "{{7*7}}" },
  });
  await inspectRequestForApplicationAttacks(sstiReq, { eventRecorder: recorder });

  assert.equal(events.length, 2);
  assert.equal(events[0].subcategory, "COMMAND_INJECTION");
  assert.equal(events[0].severity, SECURITY_SEVERITIES.HIGH);
  assert.equal(events[1].subcategory, "TEMPLATE_JS_INJECTION");
});

test("6 & 7. Path traversal and double-encoded attack payloads detected safely", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  const encodedTraversalReq = makeReq({
    method: "GET",
    ip: "198.51.100.80",
    originalUrl: "/api/v1/files?path=%252e%252e%252f%252e%252e%252fetc%252fpasswd",
    query: { path: "%252e%252e%252f%252e%252e%252fetc%252fpasswd" },
  });
  await inspectRequestForApplicationAttacks(encodedTraversalReq, { eventRecorder: recorder });

  const nullByteReq = makeReq({
    method: "GET",
    ip: "198.51.100.81",
    query: { file: "../../etc/passwd%00.pdf" },
  });
  await inspectRequestForApplicationAttacks(nullByteReq, { eventRecorder: recorder });

  assert.equal(events.length, 2);
  assert.equal(events[0].subcategory, "PATH_TRAVERSAL");
  assert.equal(events[0].evidence.metadata.isEncoded, true);
  assert.equal(events[1].subcategory, "PATH_TRAVERSAL");
});

test("8. Upload filename anomalies and MIME/magic-byte mismatches detected without logging file buffers", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  await detectSuspiciousUpload(
    {
      req: makeReq({ ip: "198.51.100.90" }),
      file: {
        originalname: "../../evil_shell.pdf.php",
        mimetype: "application/pdf",
        size: 1024,
        buffer: Buffer.from("<?php system($_GET['c']); ?>"),
      },
      errorCode: "MIME_TYPE_MISMATCH",
      reason: "Uploaded file content does not match declared file type",
    },
    { eventRecorder: recorder },
  );

  assert.equal(events.length, 2);
  assert.equal(events[0].category, SECURITY_CATEGORIES.UPLOAD);
  assert.equal(events[0].subcategory, "UPLOAD_FILENAME_ANOMALY");
  assert.equal(events[1].category, SECURITY_CATEGORIES.UPLOAD);
  assert.equal(events[1].subcategory, "UPLOAD_MIME_MISMATCH");
  assert.equal(events[1].severity, SECURITY_SEVERITIES.HIGH);
  assert.ok(!JSON.stringify(events).includes("<?php"));
  assert.ok(!JSON.stringify(events).includes("evil_shell.pdf.php"));
});

test("9. SSRF protection remains unchanged while recording passive SSRF events without leaking credentials", async () => {
  resetDetectionMemoryFallbackForTest();

  // Verify existing assertSafeExternalUrl behavior is completely unchanged
  assert.throws(
    () => assertSafeExternalUrl("http://user:supersecret@169.254.169.254/latest/meta-data/"),
    (err) => err.statusCode === 400 && err.message === "Resume URL host is not allowed",
  );
  assert.throws(
    () => assertSafeExternalUrl("file:///etc/passwd"),
    (err) => err.statusCode === 400 && err.message === "Resume URL must use http:// or https://",
  );

  // Verify DNS private IP block remains unchanged
  await assert.rejects(
    resolveAndValidateHost("evil-internal.example", async () => [{ address: "10.0.0.12", family: 4 }]),
    (err) => err.statusCode === 400 && err.message === "Resume URL host is not allowed",
  );

  // Verify redirect cap remains unchanged
  await assert.rejects(
    fetchResumeUpstream("https://example.com/start", "Too many redirects", {
      lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchImpl: async () => ({
        status: 302,
        headers: { get: () => "https://example.com/hop" },
        body: { cancel: async () => {} },
      }),
    }),
    (err) => err.statusCode === 502,
  );

  // Verify direct telemetry redaction strips embedded credentials, query params, and secrets
  const { events, recorder } = captureRecorder();
  const sanitized = sanitizeUrlTargetForEvent(
    "https://alice:TopSecretPassword@169.254.169.254/latest/meta-data?token=abc",
  );
  assert.equal(sanitized.hasEmbeddedCredentials, true);
  assert.equal(sanitized.targetSummary, "https://169.254.169.254");
  assert.ok(!JSON.stringify(sanitized).includes("TopSecretPassword"));
  assert.ok(!JSON.stringify(sanitized).includes("token=abc"));

  await detectSsrfAttempt(
    {
      req: makeReq({ ip: "198.51.100.95" }),
      rawUrl: "https://alice:TopSecretPassword@169.254.169.254/latest/meta-data?token=abc",
      reason: "url_embedded_credentials",
    },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].category, SECURITY_CATEGORIES.SSRF);
  assert.equal(events[0].subcategory, "SSRF_PRIVATE_OR_RESTRICTED_HOST");
  assert.ok(!JSON.stringify(events[0]).includes("TopSecretPassword"));
});

test("10. False-positive safeguards ignore rich-text job HTML, normal prose, ordinary filenames, and $ values", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  const legitimateReq = makeReq({
    body: {
      companyName: "AT&T | M&A Advisory Group",
      salaryRange: "$100,000 - $120,000",
      aboutTheRole:
        "<p>Please <strong>select</strong> a role where you can <em>drop</em> your portfolio and build React union dashboards. <a href=\"https://example.com\">Learn more</a></p><ul><li>Node.js</li></ul>",
      roleResponsibilities: "<ul><li>Collaborate with R&D; deliver features & scale APIs.</li></ul>",
      password: "My$ecret<script>Password!1=1", // must also be skipped by sensitive-key guard
    },
  });

  await inspectRequestForApplicationAttacks(legitimateReq, { eventRecorder: recorder });
  const uploadCheck = inspectUploadFileMetadata({
    originalname: "Ayush_Sinha_Resume_2026.pdf",
    mimetype: "application/pdf",
    size: 51200,
  });

  assert.equal(events.length, 0);
  assert.equal(uploadCheck.findings.length, 0);
});

test("11. Oversized and deeply nested payloads are handled within bounded CPU/depth limits", async () => {
  resetDetectionMemoryFallbackForTest();

  // Build deeply nested object > MAX_INSPECTION_DEPTH (8)
  let nested = { safe: "hello" };
  for (let i = 0; i < 14; i += 1) {
    nested = { child: nested };
  }

  const deepReq = makeReq({ body: nested });
  const deepFindings = inspectRequestPayload(deepReq);
  assert.ok(
    deepFindings.some(
      (f) => f.rule.ruleId === APP_ATTACK_RULES.REQUEST_MANIPULATION_INDICATOR.ruleId && f.depthExceeded,
    ),
  );

  // Build oversized body header so full traversal is skipped safely
  const bigString = "A".repeat(40000);
  const bigReq = makeReq({
    headers: { "content-length": String(bigString.length) },
    body: { description: bigString },
  });
  const bigFindings = inspectRequestPayload(bigReq);
  assert.equal(bigFindings.length, 0);
});

test("12 & 13 & 14. Deduplication, escalation threshold, Redis unavailable fallback, and SecurityEvent failure resilience", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const brokenRedisProvider = () => ({
    isOpen: true,
    eval: async () => {
      throw new Error("Redis connection refused");
    },
    set: async () => {
      throw new Error("Redis connection refused");
    },
  });

  // Same actor + IP + rule: 1st recorded, 2-4 deduplicated, 5th escalated to HIGH!
  for (let i = 1; i <= 5; i += 1) {
    await inspectRequestForApplicationAttacks(
      makeReq({
        ip: "198.51.100.120",
        query: { q: "' UNION ALL SELECT * FROM accounts --" },
      }),
      { eventRecorder: recorder, redisClientProvider: brokenRedisProvider },
    );
  }

  assert.equal(events.length, 2, "Expected initial event plus 5th-attempt escalation event");
  assert.equal(events[0].severity, SECURITY_SEVERITIES.MEDIUM);
  assert.equal(events[1].severity, SECURITY_SEVERITIES.HIGH);
  assert.equal(events[1].evidence.observedCount, 5);
  assert.ok(events[0].evidence.signals.includes("counter:memory"));

  // Passive middleware continues cleanly even when recorder fails
  let nextCalled = false;
  let nextArg = "sentinel";
  const reqFail = makeReq({ body: { q: "{{7*7}}" } });
  passiveApplicationAttackInspectionMiddleware(reqFail, {}, (arg) => {
    nextCalled = true;
    nextArg = arg;
  });
  assert.equal(nextCalled, true);
  assert.equal(nextArg, undefined);

  const failedRecordRes = await inspectRequestForApplicationAttacks(
    makeReq({ ip: "198.51.100.121", body: { q: "{{7*7}}" } }),
    {
      eventRecorder: async () => {
        throw new Error("MongoDB primary unavailable");
      },
    },
  );
  assert.equal(failedRecordRes.length, 1);
  assert.equal(failedRecordRes[0].recorded, false);
});

test("15. Canonical hash backwards compatibility and sensitive-data exclusion", () => {
  const baseEvent = {
    canonicalVersion: 1,
    eventId: "11111111-1111-4111-8111-111111111111",
    partitionKey: "2026-12",
    sequence: 1,
    category: SECURITY_CATEGORIES.AUTH,
    eventType: "LOGIN_FAILED_BURST",
    severity: SECURITY_SEVERITIES.MEDIUM,
    riskScore: 45,
    actor: { portal: "student", isAuthenticated: false },
    evidence: { ruleId: "AUTH_BRUTE_FORCE", metadata: {} },
    occurredAt: new Date("2026-12-27T00:00:00.000Z"),
  };

  // Without subcategory vs subcategory: null must produce identical canonical payload and hash
  const payloadUndefined = buildCanonicalSecurityEventPayload(baseEvent);
  const payloadNull = buildCanonicalSecurityEventPayload({ ...baseEvent, subcategory: null });
  assert.equal(computeSecurityEventHash(payloadUndefined, "GENESIS"), computeSecurityEventHash(payloadNull, "GENESIS"));

  // With non-null subcategory it binds into canonical integrity hash
  const payloadWithSub = buildCanonicalSecurityEventPayload({ ...baseEvent, subcategory: "XSS" });
  assert.notEqual(
    computeSecurityEventHash(payloadUndefined, "GENESIS"),
    computeSecurityEventHash(payloadWithSub, "GENESIS"),
  );
  assert.ok(ALLOWED_CANONICAL_EVENT_FIELDS.includes("subcategory"));
});

test("16. Hardening: token-bound sensitive keys, finish-deferred auth attribution, async wrappers, and 502 redirect metadata", async () => {
  resetDetectionMemoryFallbackForTest();

  // 16a. Non-sensitive business keys with pin/auth substrings MUST remain inspected
  assert.equal(isSensitiveInspectionKey("pincode"), false);
  assert.equal(isSensitiveInspectionKey("pinCode"), false);
  assert.equal(isSensitiveInspectionKey("author"), false);
  assert.equal(isSensitiveInspectionKey("authorName"), false);
  assert.equal(isSensitiveInspectionKey("shippingAddress"), false);

  // Genuine credential keys MUST still be skipped
  assert.equal(isSensitiveInspectionKey("password"), true);
  assert.equal(isSensitiveInspectionKey("confirmPassword"), true);
  assert.equal(isSensitiveInspectionKey("otpCode"), true);
  assert.equal(isSensitiveInspectionKey("atmPin"), true);
  assert.equal(isSensitiveInspectionKey("authToken"), true);
  assert.equal(isSensitiveInspectionKey("razorpay_signature"), true);

  const { events, recorder } = captureRecorder();
  const sqliInBusinessFields = makeReq({
    ip: "198.51.100.140",
    body: {
      pincode: "' UNION ALL SELECT * FROM users --",
      password: "' UNION ALL SELECT * FROM secrets --",
    },
  });
  await inspectRequestForApplicationAttacks(sqliInBusinessFields, { eventRecorder: recorder });
  assert.equal(events.length, 1);
  assert.equal(events[0].evidence.metadata.fieldName, "pincode");

  // 16b. Global middleware defers emission until res finish so route-level req.user is attributed cleanly
  const { events: mwEvents, recorder: mwRecorder } = captureRecorder();
  const middleware = createPassiveApplicationAttackMiddleware({ eventRecorder: mwRecorder });
  const deferredReq = makeReq({
    user: null,
    ip: "198.51.100.141",
    body: { author: "<script>alert(1)</script>" },
  });
  const resEmitter = new EventEmitter();
  resEmitter.statusCode = 200;

  let nextCalledSync = false;
  middleware(deferredReq, resEmitter, () => {
    nextCalledSync = true;
  });
  assert.equal(nextCalledSync, true);
  assert.equal(mwEvents.length, 0, "Should not emit before response finishes");

  // Simulate downstream authMiddleware & route handler populating req.user
  deferredReq.user = { _id: "65f1a2b3c4d5e6f708090d02", role: "student" };
  resEmitter.emit("finish");
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(mwEvents.length, 1);
  assert.equal(mwEvents[0].actor.userId, "65f1a2b3c4d5e6f708090d02");
  assert.equal(mwEvents[0].actor.isAuthenticated, true);
  assert.equal(mwEvents[0].evidence.metadata.responseStatus, 200);

  // 16c. Async wrapper safety + SSRF redirect 502 enforcedOutcome metadata
  const { events: ssrfEvents, recorder: ssrfRecorder } = captureRecorder();
  const ssrfPromise = detectSsrfAttempt(
    {
      req: makeReq({ ip: "198.51.100.142" }),
      rawUrl: "https://example.com/loop",
      reason: "redirect_limit_exceeded",
      hopCount: 5,
    },
    { eventRecorder: ssrfRecorder },
  );
  assert.ok(typeof ssrfPromise.then === "function");
  await ssrfPromise;
  assert.equal(ssrfEvents.length, 1);
  assert.equal(ssrfEvents[0].subcategory, "SSRF_REDIRECT_ABUSE");
  assert.equal(ssrfEvents[0].evidence.metadata.enforcedOutcome, "blocked_502");
  assert.equal(ssrfEvents[0].request.statusCode, 502);
});

test("17. Verified JWT attributes pre-auth rejections while invalid tokens stay unauthenticated, and request.statusCode is captured", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const validToken = jwt.sign(
    { id: "65f1a2b3c4d5e6f708090e01", role: "recruiter" },
    jwtConfig.secret,
    { expiresIn: "15m" },
  );

  // Pre-auth NoSQL rejection with valid Bearer token (req.user not yet set) -> binds actor + status 400
  const preAuthReq = makeReq({
    user: null,
    ip: "198.51.100.150",
    headers: {
      "user-agent": "HireShalaTest/1.0",
      authorization: `Bearer ${validToken}`,
    },
    body: { title: { $ne: null } },
  });
  await detectNoSqlOrPrototypeRejection(
    { req: preAuthReq, partName: "body", unsafeKey: "$ne" },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].actor.userId, "65f1a2b3c4d5e6f708090e01");
  assert.equal(events[0].actor.portal, "recruiter");
  assert.equal(events[0].actor.isAuthenticated, true);
  assert.equal(events[0].request.statusCode, 400);

  // Forged JWT must NOT bind actor
  const forgedReq = makeReq({
    user: null,
    ip: "198.51.100.151",
    headers: {
      "user-agent": "HireShalaTest/1.0",
      authorization: "Bearer forged.jwt.signature",
    },
    body: { __proto__: { x: 1 } },
  });
  await detectNoSqlOrPrototypeRejection(
    { req: forgedReq, partName: "body", unsafeKey: "__proto__" },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 2);
  assert.equal(events[1].actor.userId, null);
  assert.equal(events[1].actor.isAuthenticated, false);
  assert.equal(events[1].request.statusCode, 400);
});
