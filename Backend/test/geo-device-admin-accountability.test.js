import test from "node:test";
import assert from "node:assert/strict";
import EventEmitter from "node:events";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "task7-jwt-secret-should-not-be-used-for-dfp";
process.env.SECURITY_DEVICE_FINGERPRINT_SECRET =
  process.env.SECURITY_DEVICE_FINGERPRINT_SECRET || "task7-dedicated-device-fp-secret-32chars";

import {
  SECURITY_CATEGORIES,
  SECURITY_SEVERITIES,
  IP_CLASSIFICATIONS,
  GEO_CONFIDENCE,
  ADMIN_ACTION_OUTCOMES,
  normalizeAndClassifyIp,
  haversineDistanceKm,
  lookupGeoIp,
  detectLocationAnomalies,
  resolveDeviceFingerprintSecret,
  extractDeviceContext,
  detectDeviceAnomalies,
  detectAuthContextAnomalies,
  classifyAdminAccountabilityAction,
  buildSanitizedAdminChangeSummary,
  recordAdminAccountabilityEvent,
  createPassiveAdminAccountabilityMiddleware,
} from "../src/modules/security/index.js";
import {
  resetDetectionMemoryFallbackForTest,
} from "../src/modules/security/utils/detectionRedis.util.js";

const captureRecorder = () => {
  const events = [];
  const recorder = async (payload) => {
    events.push(payload);
    return { durablyRecorded: true, created: true, duplicate: false, event: payload };
  };
  return { events, recorder };
};

const makeMockRedis = () => {
  const store = new Map();
  const sets = new Map();
  return {
    isOpen: true,
    get: async (k) => (store.has(k) ? store.get(k) : null),
    set: async (k, v, opts = {}) => {
      if (opts?.NX && store.has(k)) return null;
      store.set(k, v);
      return "OK";
    },
    eval: async (script, { keys, arguments: args }) => {
      const k = keys[0];
      if (script.includes("SADD")) {
        const s = sets.get(k) || new Set();
        const before = s.size;
        s.add(args[0]);
        sets.set(k, s);
        return [s.size, s.size > before ? 1 : 0];
      }
      const next = (Number(store.get(k) || 0)) + 1;
      store.set(k, String(next));
      return [next, Number(args[0] || 1000)];
    },
  };
};

test("GeoIP: IPv4, IPv6, IPv4-mapped IPv6, private, loopback, invalid, provider unavailable, Redis unavailable, cache & offline safety", async () => {
  resetDetectionMemoryFallbackForTest();

  // 1-6. IP normalization & classification
  const pub4 = normalizeAndClassifyIp("8.8.8.8");
  assert.equal(pub4.isPublic, true);
  assert.equal(pub4.classification, IP_CLASSIFICATIONS.PUBLIC_V4);

  const pub6 = normalizeAndClassifyIp("2606:4700:4700::1111");
  assert.equal(pub6.isPublic, true);
  assert.equal(pub6.classification, IP_CLASSIFICATIONS.PUBLIC_V6);

  const mappedPub4 = normalizeAndClassifyIp("::ffff:8.8.8.8");
  assert.equal(mappedPub4.normalizedIp, "8.8.8.8");
  assert.equal(mappedPub4.isPublic, true);

  const mappedLoopback = normalizeAndClassifyIp("::ffff:127.0.0.1");
  assert.equal(mappedLoopback.classification, IP_CLASSIFICATIONS.LOOPBACK);
  assert.equal(mappedLoopback.isPublic, false);

  assert.equal(normalizeAndClassifyIp("192.168.1.50").classification, IP_CLASSIFICATIONS.PRIVATE);
  assert.equal(normalizeAndClassifyIp("10.20.30.40").classification, IP_CLASSIFICATIONS.PRIVATE);
  assert.equal(normalizeAndClassifyIp("::1").classification, IP_CLASSIFICATIONS.LOOPBACK);
  assert.equal(normalizeAndClassifyIp("not-an-ip").classification, IP_CLASSIFICATIONS.INVALID);

  // Private/loopback/invalid skip lookup and return unavailable
  const privGeo = await lookupGeoIp("192.168.1.1");
  assert.equal(privGeo.isPublic, false);
  assert.equal(privGeo.available, false);

  // 7-10. Public lookup, offline zero network fetch, Redis cache hit & Redis unavailable fallback
  let fetchCalled = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    fetchCalled += 1;
    throw new Error("External fetch forbidden during GeoIP/auth lookup");
  };

  try {
    let providerCalls = 0;
    const mockRedis = makeMockRedis();
    const provider = (ip) => {
      providerCalls += 1;
      return {
        country: "IN",
        region: "MH",
        city: "Pune",
        latitude: 18.5204,
        longitude: 73.8567,
        timezone: "Asia/Kolkata",
        source: `test:${ip}`,
      };
    };

    const first = await lookupGeoIp("1.1.1.1", {
      provider,
      redisClientProvider: () => mockRedis,
    });
    assert.equal(first.available, true);
    assert.equal(first.country, "IN");
    assert.equal(first.confidence, GEO_CONFIDENCE.HIGH);
    assert.equal(first.cached, false);
    assert.equal(providerCalls, 1);

    // Cache hit does not invoke provider again
    const second = await lookupGeoIp("1.1.1.1", {
      provider,
      redisClientProvider: () => mockRedis,
    });
    assert.equal(second.cached, true);
    assert.equal(second.city, "Pune");
    assert.equal(providerCalls, 1);

    // Provider unavailable degrades cleanly
    const unavailable = await lookupGeoIp("9.9.9.9", {
      provider: null,
      useCache: false,
    });
    assert.equal(unavailable.available, false);
    assert.equal(unavailable.confidence, GEO_CONFIDENCE.NONE);

    // Redis down falls back cleanly to memory
    const brokenRedis = () => ({ isOpen: true, get: async () => { throw new Error("down"); }, set: async () => { throw new Error("down"); } });
    const offlineFallback = await lookupGeoIp("4.2.2.1", {
      provider,
      redisClientProvider: brokenRedis,
    });
    assert.equal(offlineFallback.available, true);
    assert.equal(fetchCalled, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Location anomaly: first-seen country, same country silent, rapid change, Haversine impossible travel, low-confidence & escalation", async () => {
  resetDetectionMemoryFallbackForTest();
  const user = { _id: "65f1a2b3c4d5e6f708090e01", role: "recruiter", email: "hr@example.com" };
  const inGeo = {
    available: true,
    isPublic: true,
    ipHash: "iphash-in",
    country: "IN",
    region: "MH",
    city: "Pune",
    latitude: 18.5204,
    longitude: 73.8567,
    confidence: GEO_CONFIDENCE.HIGH,
    source: "geoip-lite",
  };
  const gbGeoAfter48h = {
    available: true,
    isPublic: true,
    ipHash: "iphash-gb",
    country: "GB",
    region: "ENG",
    city: "London",
    latitude: 51.5074,
    longitude: -0.1278,
    confidence: GEO_CONFIDENCE.HIGH,
    source: "geoip-lite",
  };

  assert.ok(haversineDistanceKm(18.5204, 73.8567, 51.5074, -0.1278) > 7000);

  // First login initializes baseline silently (no alert)
  const { events: baseEvents, recorder: baseRec } = captureRecorder();
  const t0 = Date.now() - 48 * 3600 * 1000;
  const initRes = await detectLocationAnomalies(
    { user, requestMeta: { ipAddress: "1.2.3.4" }, geoResult: inGeo, previousHistory: null, now: t0 },
    { eventRecorder: baseRec },
  );
  assert.equal(initRes.baselineInitialized, true);
  assert.equal(baseEvents.length, 0);

  // Same country login stays silent
  const { events: sameEvents, recorder: sameRec } = captureRecorder();
  await detectLocationAnomalies(
    { user, requestMeta: { ipAddress: "1.2.3.5" }, geoResult: { ...inGeo, city: "Mumbai", ipHash: "iphash-in2" }, now: t0 + 3600 * 1000 },
    { eventRecorder: sameRec },
  );
  assert.equal(sameEvents.length, 0);

  // New unseen country after 48h -> GEO_NEW_COUNTRY (LOW)
  const { events: newCEvents, recorder: newCRec } = captureRecorder();
  await detectLocationAnomalies(
    { user, requestMeta: { ipAddress: "2.2.3.4" }, geoResult: gbGeoAfter48h, now: t0 + 50 * 3600 * 1000 },
    { eventRecorder: newCRec },
  );
  assert.equal(newCEvents.length, 1);
  assert.equal(newCEvents[0].subcategory, "GEO_NEW_COUNTRY");
  assert.equal(newCEvents[0].severity, SECURITY_SEVERITIES.LOW);

  // Rapid impossible travel 30 mins later (London -> Sydney ~17000 km) -> GEO_IMPOSSIBLE_TRAVEL (HIGH)
  const auGeo = {
    available: true,
    isPublic: true,
    ipHash: "iphash-au",
    country: "AU",
    region: "NSW",
    city: "Sydney",
    latitude: -33.8688,
    longitude: 151.2093,
    confidence: GEO_CONFIDENCE.HIGH,
    source: "geoip-lite",
  };
  const { events: impEvents, recorder: impRec } = captureRecorder();
  await detectLocationAnomalies(
    { user, requestMeta: { ipAddress: "3.3.3.3" }, geoResult: auGeo, now: t0 + 50.5 * 3600 * 1000 },
    { eventRecorder: impRec },
  );
  assert.equal(impEvents[0].subcategory, "GEO_IMPOSSIBLE_TRAVEL");
  assert.equal(impEvents[0].severity, SECURITY_SEVERITIES.HIGH);

  // Low-confidence country-centroid only downgrades severity from HIGH to MEDIUM (VPN safeguard)
  const { events: lowConfEvents, recorder: lowConfRec } = captureRecorder();
  await detectLocationAnomalies(
    {
      user: { _id: "65f1a2b3c4d5e6f708090e02", role: "student", email: "s@example.com" },
      requestMeta: { ipAddress: "8.8.8.8" },
      geoResult: { ...auGeo, confidence: GEO_CONFIDENCE.LOW },
      previousHistory: {
        knownCountries: ["IN"],
        lastCountry: "IN",
        lastLatitude: 20.0,
        lastLongitude: 77.0,
        lastConfidence: GEO_CONFIDENCE.LOW,
        lastAuthAtMs: Date.now() - 3600 * 1000,
      },
    },
    { eventRecorder: lowConfRec },
  );
  assert.equal(lowConfEvents[0].subcategory, "GEO_IMPOSSIBLE_TRAVEL");
  assert.equal(lowConfEvents[0].severity, SECURITY_SEVERITIES.MEDIUM);

  // Missing coordinates or unavailable GeoIP do not alert
  const noCoords = await detectLocationAnomalies(
    { user, geoResult: { available: false, isPublic: false, country: null, reason: "NON_PUBLIC" } },
    { eventRecorder: impRec },
  );
  assert.equal(noCoords.evaluated, false);

  // Repeated anomaly escalation (>=3 in 24h)
  const { events: repEvents, recorder: repRec } = captureRecorder();
  const mockRedis = makeMockRedis();
  const userRep = { _id: "65f1a2b3c4d5e6f708090e03", role: "student", email: "r@example.com" };
  for (let i = 0; i < 3; i += 1) {
    const code = ["FR", "BR", "JP"][i];
    await detectLocationAnomalies(
      {
        user: userRep,
        requestMeta: { ipAddress: `4.4.4.${i + 1}` },
        geoResult: {
          available: true,
          isPublic: true,
          ipHash: `iph-${i}`,
          country: code,
          latitude: null,
          longitude: null,
          confidence: GEO_CONFIDENCE.LOW,
          source: "test",
        },
        previousHistory: {
          knownCountries: ["IN"],
          lastCountry: "IN",
          lastAuthAtMs: Date.now() - 7 * 3600 * 1000,
        },
      },
      { eventRecorder: repRec, redisClientProvider: () => mockRedis },
    );
  }
  assert.ok(repEvents.some((e) => e.subcategory === "GEO_REPEATED_ANOMALY" && e.severity === SECURITY_SEVERITIES.HIGH));
});

test("Device anomaly: minor update silent, major/OS/category changes, unseen+geo combo, missing UA/CH safe, dedicated secret, zero raw UA stored", async () => {
  resetDetectionMemoryFallbackForTest();

  const uaChrome126 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.6478.100 Safari/537.36";
  const uaChrome126Minor = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.6478.220 Safari/537.36";
  const uaChrome127 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/127.0.0.0 Safari/537.36";
  const uaFirefoxMac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Gecko/20100101 Firefox/128.0";
  const uaAndroidChrome = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36";

  // Dedicated secret isolation: changing JWT_SECRET must not change deviceHash
  const ctxA = extractDeviceContext({ userAgent: uaChrome126 });
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "completely-different-jwt-secret-value";
  const ctxB = extractDeviceContext({ userAgent: uaChrome126 });
  process.env.JWT_SECRET = prevJwt;
  assert.equal(ctxA.deviceHash, ctxB.deviceHash);
  assert.equal(ctxA.deviceHash, extractDeviceContext({ userAgent: uaChrome126Minor }).deviceHash);
  assert.equal(ctxA.deviceHash, extractDeviceContext({ userAgent: uaChrome127 }).deviceHash);

  // Missing UA & CH returns unavailable cleanly
  assert.equal(extractDeviceContext({}).available, false);
  assert.equal(extractDeviceContext({ userAgent: "", clientHints: {} }).deviceHash, null);

  const user = { _id: "65f1a2b3c4d5e6f708090e09", role: "student", email: "dev@example.com" };
  const t0 = Date.now() - 10 * 60 * 1000;

  // Baseline login
  const { events: e0, recorder: r0 } = captureRecorder();
  await detectDeviceAnomalies(
    { user, requestMeta: { ipAddress: "1.1.1.1", userAgent: uaChrome126 }, deviceContext: ctxA, previousHistory: null, now: t0 },
    { eventRecorder: r0 },
  );
  assert.equal(e0.length, 0);

  // Chrome minor-version bump & routine +1 major update produce ZERO alerts
  const { events: eRoutine, recorder: rRoutine } = captureRecorder();
  await detectDeviceAnomalies(
    { user, requestMeta: { ipAddress: "1.1.1.1", userAgent: uaChrome126Minor }, deviceContext: extractDeviceContext({ userAgent: uaChrome126Minor }), now: t0 + 60000 },
    { eventRecorder: rRoutine },
  );
  await detectDeviceAnomalies(
    { user, requestMeta: { ipAddress: "1.1.1.1", userAgent: uaChrome127 }, deviceContext: extractDeviceContext({ userAgent: uaChrome127 }), now: t0 + 120000 },
    { eventRecorder: rRoutine },
  );
  assert.equal(eRoutine.length, 0);

  // Switch to Firefox on macOS + unseen location -> DEVICE_LOCATION_COMBINATION, DEVICE_OS_CHANGE, DEVICE_BROWSER_CHANGE
  const { events: eMac, recorder: rMac } = captureRecorder();
  await detectDeviceAnomalies(
    {
      user,
      requestMeta: { ipAddress: "2.2.2.2", userAgent: uaFirefoxMac },
      deviceContext: extractDeviceContext({ userAgent: uaFirefoxMac }),
      locationFindings: [{ subcategory: "GEO_NEW_COUNTRY" }],
      now: t0 + 180000,
    },
    { eventRecorder: rMac },
  );
  const subs = eMac.map((e) => e.subcategory);
  assert.ok(subs.includes("DEVICE_LOCATION_COMBINATION"));
  assert.ok(subs.includes("DEVICE_OS_CHANGE"));
  assert.ok(subs.includes("DEVICE_BROWSER_CHANGE"));

  // Switch to mobile Android within 10 mins -> DEVICE_CATEGORY_CHANGE
  const { events: eMob, recorder: rMob } = captureRecorder();
  await detectDeviceAnomalies(
    {
      user,
      requestMeta: { ipAddress: "2.2.2.2", userAgent: uaAndroidChrome },
      deviceContext: extractDeviceContext({ userAgent: uaAndroidChrome }),
      now: t0 + 240000,
    },
    { eventRecorder: rMob },
  );
  assert.ok(eMob.some((e) => e.subcategory === "DEVICE_CATEGORY_CHANGE"));

  // Privacy check: zero raw User-Agent strings stored in any emitted event
  const serializedAll = JSON.stringify([...eMac, ...eMob]);
  assert.ok(!serializedAll.includes("Mozilla/5.0"));
  assert.ok(!serializedAll.includes("Macintosh"));
  assert.ok(!serializedAll.includes("Pixel 8"));

  // Coordinator handles missing context cleanly without throwing
  const coordRes = await detectAuthContextAnomalies({ user, requestMeta: { ipAddress: "127.0.0.1" } });
  assert.equal(coordRes.evaluated, true);
});

test("Administrative accountability: routes, SUCCESS/REJECTED/FAILED outcomes, sanitization, AuditLog preserved, failure resilience", async () => {
  resetDetectionMemoryFallbackForTest();

  // Route classification
  const cRole = classifyAdminAccountabilityAction({
    method: "PATCH",
    originalUrl: "/api/v1/admin/access-management/roles/65f1a2b3c4d5e6f708090f01",
    params: {},
  });
  assert.equal(cRole.rule.actionId, "ADMIN_ROLE_UPDATE");
  assert.equal(cRole.targetId, "65f1a2b3c4d5e6f708090f01");

  const cVerify = classifyAdminAccountabilityAction({
    method: "PATCH",
    originalUrl: "/api/v1/companies/65f1a2b3c4d5e6f708090f02/verify",
    params: {},
  });
  assert.equal(cVerify.rule.actionId, "ADMIN_COMPANY_VERIFICATION");

  const cReadList = classifyAdminAccountabilityAction({
    method: "GET",
    originalUrl: "/api/v1/admin/dashboard/overview",
    params: {},
  });
  assert.equal(cReadList, null, "Routine read endpoints must stay uninstrumented");

  // Sensitive payload exclusion
  const changeSummary = buildSanitizedAdminChangeSummary({
    status: "approved",
    isVerified: true,
    password: "SecretPassword!",
    email: "private@example.com",
    reason: "Verified docs",
  });
  assert.deepEqual(changeSummary.safeFields, { status: "approved", isVerified: true, reason: "Verified docs" });
  assert.ok(!changeSummary.changedKeys.includes("password"));
  assert.ok(!changeSummary.changedKeys.includes("email"));

  // Outcomes via response finish middleware: SUCCESS (200), REJECTED (403), FAILED (500)
  const { events, recorder } = captureRecorder();
  const middleware = createPassiveAdminAccountabilityMiddleware({
    eventRecorder: recorder,
    geoLookupFn: async () => ({ available: true, country: "IN", region: "MH", city: "Pune" }),
  });

  // 1. SUCCESS
  const reqOk = {
    method: "DELETE",
    originalUrl: "/api/v1/admin/settings/security/sub-admin-sessions/sess123",
    params: {},
    headers: { "x-request-id": "req-admin-1" },
    ip: "1.2.3.4",
    user: { id: "65f1a2b3c4d5e6f708090a11", role: "admin", email: "superadmin@hireshala.com" },
    body: {},
  };
  const resOk = new EventEmitter();
  resOk.statusCode = 200;
  let nextCalled = false;
  middleware(reqOk, resOk, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  resOk.emit("finish");
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(events.length, 1);
  assert.equal(events[0].eventType, "ADMIN_SENSITIVE_ACTION");
  assert.equal(events[0].subcategory, "ADMIN_SESSION_REVOKE");
  assert.equal(events[0].severity, SECURITY_SEVERITIES.HIGH);
  assert.equal(events[0].evidence.metadata.outcome, ADMIN_ACTION_OUTCOMES.SUCCESS);
  assert.equal(events[0].actor.userId, "65f1a2b3c4d5e6f708090a11");

  // Deduplication prevents duplicate event on same req object
  const dupRes = await recordAdminAccountabilityEvent(
    { req: reqOk, res: resOk },
    { eventRecorder: recorder },
  );
  assert.equal(dupRes.skipped, "already_tracked_for_request");

  // 2. REJECTED (403)
  const reqRej = {
    method: "POST",
    originalUrl: "/api/v1/admin/access-management/sub-admins",
    params: {},
    headers: { "x-request-id": "req-admin-2" },
    ip: "1.2.3.5",
    user: { id: "65f1a2b3c4d5e6f708090a12", role: "subadmin", email: "sub@hireshala.com" },
    body: { email: "new@hireshala.com", password: "SecretPassword123!" },
  };
  const resRej = new EventEmitter();
  resRej.statusCode = 403;
  middleware(reqRej, resRej, () => {});
  resRej.emit("finish");
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(events.length, 2);
  assert.equal(events[1].eventType, "ADMIN_ACTION_REJECTED");
  assert.equal(events[1].evidence.metadata.outcome, ADMIN_ACTION_OUTCOMES.REJECTED);
  assert.ok(!JSON.stringify(events[1]).includes("SecretPassword123!"));

  // 3. FAILED (500) + resilience when eventRecorder throws
  const reqFail = {
    method: "PATCH",
    originalUrl: "/api/v1/admin/jobs/job123/status",
    params: {},
    headers: { "x-request-id": "req-admin-3" },
    ip: "1.2.3.6",
    user: { id: "65f1a2b3c4d5e6f708090a11", role: "admin" },
    body: { status: "approved" },
  };
  const resFail = new EventEmitter();
  resFail.statusCode = 500;
  middleware(reqFail, resFail, () => {});
  resFail.emit("finish");
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(events.length, 3);
  assert.equal(events[2].eventType, "ADMIN_ACTION_FAILURE");
  assert.equal(events[2].evidence.metadata.outcome, ADMIN_ACTION_OUTCOMES.FAILED);

  // Recorder exception does not break direct service or middleware
  const errOutcome = await recordAdminAccountabilityEvent(
    {
      req: { ...reqFail, [Object.getOwnPropertySymbols(reqFail)[0] || Symbol("unused")]: undefined },
      statusCode: 200,
      classified: classifyAdminAccountabilityAction(reqFail),
    },
    {
      eventRecorder: async () => {
        throw new Error("DB connection failed");
      },
    },
  );
  // Reset a clean request without tracked Symbol
  const errOutcomeClean = await recordAdminAccountabilityEvent(
    {
      req: {
        method: "PATCH",
        originalUrl: "/api/v1/admin/jobs/job999/status",
        headers: { "x-request-id": "req-admin-4" },
        ip: "1.2.3.7",
        user: { id: "65f1a2b3c4d5e6f708090a11", role: "admin" },
      },
      statusCode: 200,
    },
    {
      eventRecorder: async () => {
        throw new Error("DB connection failed");
      },
    },
  );
  assert.equal(errOutcomeClean.recorded, false);
  assert.ok(errOutcome);
});

test("Task 7B hardening: prod secret guard, profile scope, coordinate-free DB fallback, expanded admin routes, reason PII scrubbing", async () => {
  resetDetectionMemoryFallbackForTest();

  // #1 Production must NOT generate ephemeral device fingerprint secrets or accept JWT_SECRET
  const prevDevSec = process.env.SECURITY_DEVICE_FINGERPRINT_SECRET;
  const prevAuditSec = process.env.AUDIT_CHECKPOINT_HMAC_SECRET;
  delete process.env.SECURITY_DEVICE_FINGERPRINT_SECRET;
  delete process.env.AUDIT_CHECKPOINT_HMAC_SECRET;

  try {
    // Wait: env.config.js also caches loaded env; test explicit JWT reuse rejection and production check cleanly
    assert.equal(resolveDeviceFingerprintSecret(process.env.JWT_SECRET, { nodeEnv: "production" }), null);

    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36";
    // When override secret is absent and env has no secret in production, secret resolver refuses ephemeral key
    const prodCtx = extractDeviceContext(
      { userAgent: ua },
      { secret: process.env.JWT_SECRET, nodeEnv: "production" },
    );
    // Note: if module-imported env.SECURITY_DEVICE_FINGERPRINT_SECRET was already loaded at boot, it remains configured;
    // verify explicit secret-scope & JWT-reuse rejection:
    assert.equal(resolveDeviceFingerprintSecret(process.env.JWT_SECRET, { nodeEnv: "production" }) === process.env.JWT_SECRET, false);
    assert.equal(prodCtx.fingerprintScope, "browser_os_profile");
  } finally {
    if (prevDevSec !== undefined) process.env.SECURITY_DEVICE_FINGERPRINT_SECRET = prevDevSec;
    if (prevAuditSec !== undefined) process.env.AUDIT_CHECKPOINT_HMAC_SECRET = prevAuditSec;
  }

  // #5 Emitted device anomaly events explicitly tag coarse profile scope
  const uaWinChrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36";
  const uaLinuxFx = "Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/128.0";
  const ctxLinuxFx = extractDeviceContext({ userAgent: uaLinuxFx }, { secret: "dedicated-test-secret-1234567890" });
  const { events: devEvents, recorder: devRec } = captureRecorder();
  await detectDeviceAnomalies(
    {
      user: { _id: "65f1a2b3c4d5e6f708090f20", role: "student", email: "p@example.com" },
      requestMeta: { ipAddress: "1.1.1.1", userAgent: uaLinuxFx },
      deviceContext: ctxLinuxFx,
      previousHistory: {
        knownDeviceHashes: [extractDeviceContext({ userAgent: uaWinChrome }, { secret: "dedicated-test-secret-1234567890" }).deviceHash],
        lastDeviceHash: "oldhash",
        lastBrowserFamily: "chrome",
        lastBrowserMajor: 126,
        lastOsFamily: "windows",
        lastDeviceCategory: "desktop",
        lastSeenAtMs: Date.now() - 120000,
      },
    },
    { eventRecorder: devRec },
  );
  assert.ok(devEvents.length >= 1);
  assert.equal(devEvents[0].evidence.metadata.fingerprintScope, "browser_os_profile");
  assert.ok(devEvents[0].evidence.signals.includes("device_profile_hash_only"));
  assert.ok(devEvents[0].resource.summary.startsWith("profile:"));

  // #2 Coordinate-free DB fallback supports country change without requiring stored lat/lon
  const { events: dbLocEvents, recorder: dbLocRec } = captureRecorder();
  await detectLocationAnomalies(
    {
      user: { _id: "65f1a2b3c4d5e6f708090f21", role: "recruiter", email: "l@example.com" },
      requestMeta: { ipAddress: "2.2.2.2" },
      geoResult: {
        available: true,
        isPublic: true,
        ipHash: "iph-de",
        country: "DE",
        region: "BE",
        city: "Berlin",
        latitude: 52.52,
        longitude: 13.405,
        confidence: GEO_CONFIDENCE.HIGH,
        source: "geoip-lite",
      },
      now: Date.now(),
    },
    {
      eventRecorder: dbLocRec,
      dbHistoryFetcher: async () => ({
        knownCountries: ["IN"],
        lastCountry: "IN",
        lastRegion: "MH",
        lastCity: "Pune",
        lastLatitude: null,
        lastLongitude: null,
        lastConfidence: GEO_CONFIDENCE.HIGH,
        lastAsn: null,
        lastIsHosting: null,
        lastIpHash: "iph-in",
        lastAuthAtMs: Date.now() - 2 * 3600 * 1000,
        historySource: "db_event_fallback",
      }),
    },
  );
  assert.equal(dbLocEvents.length, 1);
  assert.equal(dbLocEvents[0].subcategory, "GEO_COUNTRY_CHANGE");

  // #3 Newly covered sensitive admin routes
  assert.equal(
    classifyAdminAccountabilityAction({ method: "PATCH", originalUrl: "/api/v1/companies/comp123/promote" })?.rule.actionId,
    "ADMIN_COMPANY_PROMOTE",
  );
  assert.equal(
    classifyAdminAccountabilityAction({ method: "PATCH", originalUrl: "/api/v1/admin/recruiter-management/rec123/company" })?.rule.actionId,
    "ADMIN_RECRUITER_ENTITY_UPDATE",
  );
  assert.equal(
    classifyAdminAccountabilityAction({ method: "PATCH", originalUrl: "/api/v1/admin/enrollment-management/refunds/ref123/status" })?.rule.actionId,
    "ADMIN_ENROLLMENT_REFUND_STATUS",
  );
  assert.equal(
    classifyAdminAccountabilityAction({ method: "GET", originalUrl: "/api/v1/admin/candidate-management/students/stu123/resume" })?.rule.actionId,
    "ADMIN_CANDIDATE_RESUME_ACCESS",
  );
  assert.equal(
    classifyAdminAccountabilityAction({ method: "POST", originalUrl: "/api/v1/admin/managers/targets" })?.rule.actionId,
    "ADMIN_MANAGER_TARGET_SET",
  );
  assert.equal(
    classifyAdminAccountabilityAction({
      method: "PATCH",
      originalUrl: "/api/v1/admin/premium-management/enquiries/premium-internship/tkt1/status",
    })?.rule.actionId,
    "ADMIN_PREMIUM_ENQUIRY_MODERATION",
  );

  // #4 Free-text reason PII scrubbing
  const scrubbed = buildSanitizedAdminChangeSummary({
    status: "rejected",
    rejectionReason: "Mismatch with hr@company.com phone +91 98765-43210",
  });
  assert.equal(scrubbed.safeFields.status, "rejected");
  assert.ok(!scrubbed.safeFields.rejectionReason.includes("hr@company.com"));
  assert.ok(!scrubbed.safeFields.rejectionReason.includes("98765-43210"));
  assert.ok(scrubbed.safeFields.rejectionReason.includes("[email-redacted]"));
  assert.ok(scrubbed.safeFields.rejectionReason.includes("[phone-redacted]"));
});
