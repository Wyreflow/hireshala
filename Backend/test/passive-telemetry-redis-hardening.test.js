import test, { mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "audit1-audit2-test-jwt-secret-at-least-32-chars";

import {
  acquireDetectionDedup,
  addToDetectionSet,
  clearDetectionKey,
  getDetectionCounter,
  getDetectionMemoryStats,
  getGraceValue,
  GRACE_REDIS_TIMEOUT_MS,
  incrementDetectionCounter,
  isDetectionRedisReady,
  resetDetectionMemoryFallbackForTest,
  setGraceValue,
} from "../src/modules/security/utils/detectionRedis.util.js";
import { dispatchPassiveTelemetry } from "../src/modules/security/utils/passiveTelemetry.util.js";
import {
  getSecurityRequestContext,
  isAccessControlTrackedForRequest,
  markAccessControlTrackedForRequest,
  runWithSecurityRequestContext,
} from "../src/modules/security/utils/requestContext.util.js";
import ROLES from "../src/constants/roles.constant.js";
import { OTP_PURPOSE } from "../src/constants/otp.constant.js";
import { generateAccessToken, generateRefreshToken } from "../src/utils/jwt.util.js";
import User from "../src/modules/auth/models/user.model.js";
import Session from "../src/modules/admin/settings/models/session.model.js";
import Job from "../src/modules/job/models/job.model.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import Manager from "../src/modules/admin/hrmanager-management/models/manager.model.js";
import Company from "../src/modules/company/models/company.model.js";

const createDeferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

// Controllable telemetry hooks for AUDIT-1 tests
const telemetryState = {
  failedLogin: () => Promise.resolve([]),
  successLogin: () => Promise.resolve(null),
  authContext: () => Promise.resolve(null),
  accessToken: () => Promise.resolve(null),
  refreshThreat: () => Promise.resolve(null),
  refreshGrace: () => Promise.resolve(true),
  otpSend: () => Promise.resolve([]),
  otpVerify: () => Promise.resolve([]),
  rbacViolation: () => Promise.resolve([]),
  ownershipViolation: () => Promise.resolve([]),
};

await mock.module(
  new URL("../src/modules/security/services/authThreatDetection.service.js", import.meta.url).href,
  {
    namedExports: {
      detectFailedLoginAttempt: (...args) => telemetryState.failedLogin(...args),
      detectSuccessfulLoginAfterFailures: (...args) => telemetryState.successLogin(...args),
      detectOtpSendEvent: (...args) => telemetryState.otpSend(...args),
      detectOtpVerificationOutcome: (...args) => telemetryState.otpVerify(...args),
      detectRefreshTokenThreat: (...args) => telemetryState.refreshThreat(...args),
      recordRefreshRotationGrace: (...args) => telemetryState.refreshGrace(...args),
      detectAccessTokenThreat: (...args) => telemetryState.accessToken(...args),
    },
  },
);

await mock.module(
  new URL("../src/modules/security/services/accessControlThreatDetection.service.js", import.meta.url).href,
  {
    namedExports: {
      detectRbacViolation: (...args) => telemetryState.rbacViolation(...args),
      detectOwnershipViolation: (...args) => telemetryState.ownershipViolation(...args),
      detectCsrfOriginViolation: async () => [],
    },
  },
);

await mock.module(
  new URL("../src/modules/security/services/authContextAnomaly.service.js", import.meta.url).href,
  {
    namedExports: {
      detectAuthContextAnomalies: (...args) => telemetryState.authContext(...args),
    },
  },
);

const otpStore = new Map();
await mock.module(new URL("../src/utils/otpRedis.util.js", import.meta.url).href, {
  namedExports: {
    getOtp: async (id, purpose) => otpStore.get(`${purpose}:${id}`) || null,
    incrementOtpAttempts: async (id, purpose) => {
      const rec = otpStore.get(`${purpose}:${id}`);
      if (!rec) return null;
      rec.attempts += 1;
      return rec;
    },
    markOtpVerified: async (id, purpose) => {
      const rec = otpStore.get(`${purpose}:${id}`);
      if (rec) rec.isVerified = true;
    },
    deleteOtp: async (id, purpose) => {
      otpStore.delete(`${purpose}:${id}`);
    },
    storeOtp: async ({ email, purpose, otpHash, attempts = 0, isVerified = false }) => {
      otpStore.set(`${purpose}:${email}`, { otpHash, attempts, isVerified });
    },
    acquireOtpResendCooldown: async () => true,
    releaseOtpResendCooldown: async () => true,
    consumeOtp: async () => null,
    OTP_RESEND_COOLDOWN_SECONDS: 60,
    MAX_OTP_ATTEMPTS: 5,
  },
});

await mock.module(new URL("../src/utils/refreshTokenRedis.util.js", import.meta.url).href, {
  namedExports: {
    getRefreshToken: async () => otpStore.get("__rt__") || null,
    storeRefreshToken: async (_userId, token) => {
      otpStore.set("__rt__", token);
    },
    deleteRefreshToken: async () => {
      otpStore.delete("__rt__");
    },
    isRefreshTokenRevoked: async () => false,
  },
});

await mock.module(
  new URL("../src/modules/analytics/services/loginTracking.service.js", import.meta.url).href,
  {
    namedExports: {
      recordPortalLoginEvent: async () => {},
    },
  },
);

const { loginUser } = await import("../src/modules/auth/services/login.service.js");
const { authMiddleware } = await import("../src/middlewares/auth.middleware.js");
const { refreshTokenService } = await import("../src/modules/auth/services/refreshtoken.service.js");
const { verifyOtpService } = await import("../src/modules/auth/services/verifyotp.service.js");
const { sendCandidateLoginOtpService } = await import(
  "../src/modules/auth/services/candidateOtpLogin.service.js"
);
const { adminMiddleware } = await import("../src/middlewares/admin.middleware.js");
const { requireAccessPermission } = await import(
  "../src/middlewares/sub-admin-access.middleware.js"
);
const { companyOwnerMiddleware } = await import(
  "../src/modules/company/permissions/company.permissions.js"
);
const { updateJobService } = await import("../src/modules/job/services/job.service.js");
const { createInternshipService } = await import(
  "../src/modules/internship/services/internship.service.js"
);
const { createNotificationServices } = await import(
  "../src/modules/notification/services/notification.service.js"
);
const { getManagedOpportunityById } = await import(
  "../src/modules/admin/hrmanager-management/repositories/manager.repository.js"
);

/* -------------------------------------------------------------------------- */
/*                    AUDIT-2: Redis Readiness & Fallback                     */
/* -------------------------------------------------------------------------- */

test("AUDIT-2.1 isDetectionRedisReady handles null, closed, unready, ready, and minimal mocks", () => {
  assert.equal(isDetectionRedisReady(null), false);
  assert.equal(isDetectionRedisReady(undefined), false);
  assert.equal(isDetectionRedisReady({ isOpen: false, isReady: false }), false);
  assert.equal(isDetectionRedisReady({ isOpen: false, isReady: true }), false);
  assert.equal(isDetectionRedisReady({ isOpen: true, isReady: false }), false);
  assert.equal(isDetectionRedisReady({ isOpen: true, isReady: true }), true);
  assert.equal(isDetectionRedisReady({ isOpen: true }), true);
});

test("AUDIT-2.2 incrementDetectionCounter falls back to memory when isOpen=true and isReady=false", async () => {
  resetDetectionMemoryFallbackForTest();
  let evalCalled = false;
  const unreadyRedis = {
    isOpen: true,
    isReady: false,
    eval: async () => {
      evalCalled = true;
      throw new Error("Should not execute Redis command while unready");
    },
  };

  const first = await incrementDetectionCounter("sec:test:cnt", 60, {
    redisClientProvider: () => unreadyRedis,
  });
  const second = await incrementDetectionCounter("sec:test:cnt", 60, {
    redisClientProvider: () => unreadyRedis,
  });

  assert.equal(evalCalled, false);
  assert.deepEqual(
    { count: first.count, backend: first.backend },
    { count: 1, backend: "memory" },
  );
  assert.deepEqual(
    { count: second.count, backend: second.backend },
    { count: 2, backend: "memory" },
  );
});

test("AUDIT-2.3 getDetectionCounter and clearDetectionKey avoid unready Redis and use memory cleanly", async () => {
  resetDetectionMemoryFallbackForTest();
  let touchedRedis = false;
  const unreadyRedis = {
    isOpen: true,
    isReady: false,
    get: async () => {
      touchedRedis = true;
      return "99";
    },
    del: async () => {
      touchedRedis = true;
    },
  };

  await incrementDetectionCounter("sec:test:clr", 60, {
    redisClientProvider: () => unreadyRedis,
  });
  const count = await getDetectionCounter("sec:test:clr", {
    redisClientProvider: () => unreadyRedis,
  });
  assert.equal(count, 1);

  await clearDetectionKey("sec:test:clr", {
    redisClientProvider: () => unreadyRedis,
  });
  const afterClear = await getDetectionCounter("sec:test:clr", {
    redisClientProvider: () => unreadyRedis,
  });
  assert.equal(afterClear, 0);
  assert.equal(touchedRedis, false);
});

test("AUDIT-2.4 addToDetectionSet and acquireDetectionDedup fall back cleanly when isReady=false", async () => {
  resetDetectionMemoryFallbackForTest();
  let touchedRedis = false;
  const unreadyRedis = {
    isOpen: true,
    isReady: false,
    eval: async () => {
      touchedRedis = true;
      return [1, 1];
    },
    set: async () => {
      touchedRedis = true;
      return "OK";
    },
  };

  const s1 = await addToDetectionSet("sec:test:set", "a", 60, {
    redisClientProvider: () => unreadyRedis,
  });
  const s2 = await addToDetectionSet("sec:test:set", "b", 60, {
    redisClientProvider: () => unreadyRedis,
  });
  assert.deepEqual(
    { cardinality: s1.cardinality, added: s1.added, backend: s1.backend },
    { cardinality: 1, added: true, backend: "memory" },
  );
  assert.deepEqual(
    { cardinality: s2.cardinality, added: s2.added, backend: s2.backend },
    { cardinality: 2, added: true, backend: "memory" },
  );

  const d1 = await acquireDetectionDedup("sec:test:dedup", 60, {
    redisClientProvider: () => unreadyRedis,
  });
  const d2 = await acquireDetectionDedup("sec:test:dedup", 60, {
    redisClientProvider: () => unreadyRedis,
  });
  assert.equal(d1, true);
  assert.equal(d2, false);
  assert.equal(touchedRedis, false);
});

test("AUDIT-2.5 setGraceValue and getGraceValue avoid unready Redis and preserve JSON grace payload", async () => {
  resetDetectionMemoryFallbackForTest();
  let touchedRedis = false;
  const unreadyRedis = {
    isOpen: true,
    isReady: false,
    set: async () => {
      touchedRedis = true;
    },
    get: async () => {
      touchedRedis = true;
      return null;
    },
  };

  await setGraceValue("sec:test:grace", { ipHash: "abc", rotatedAt: 12345 }, 10, {
    redisClientProvider: () => unreadyRedis,
  });
  const val = await getGraceValue("sec:test:grace", {
    redisClientProvider: () => unreadyRedis,
  });

  assert.equal(touchedRedis, false);
  assert.deepEqual(val, { ipHash: "abc", rotatedAt: 12345 });
});

test("AUDIT-2.6 Redis readiness recovery automatically resumes Redis execution when isReady flips true", async () => {
  resetDetectionMemoryFallbackForTest();
  let evalCount = 0;
  const client = {
    isOpen: true,
    isReady: false,
    eval: async () => {
      evalCount += 1;
      return [7, 60000];
    },
  };

  const whileUnready = await incrementDetectionCounter("sec:test:rec", 60, {
    redisClientProvider: () => client,
  });
  assert.equal(whileUnready.backend, "memory");
  assert.equal(evalCount, 0);

  client.isReady = true;
  const afterReady = await incrementDetectionCounter("sec:test:rec", 60, {
    redisClientProvider: () => client,
  });
  assert.equal(afterReady.backend, "redis");
  assert.equal(afterReady.count, 7);
  assert.equal(evalCount, 1);
});

test("AUDIT-2.7 Ready client throwing command error still falls back cleanly to memory", async () => {
  resetDetectionMemoryFallbackForTest();
  const brokenRedis = {
    isOpen: true,
    isReady: true,
    eval: async () => {
      throw new Error("The client is closed");
    },
  };

  const res = await incrementDetectionCounter("sec:test:err", 60, {
    redisClientProvider: () => brokenRedis,
  });
  assert.equal(res.backend, "memory");
  assert.equal(res.count, 1);
});

test("AUDIT-2.8 Throwing isReady getter is caught and handled via fallback", async () => {
  resetDetectionMemoryFallbackForTest();
  const weirdClient = {
    isOpen: true,
    get isReady() {
      throw new Error("getter failure");
    },
  };

  const acquired = await acquireDetectionDedup("sec:test:weird", 30, {
    redisClientProvider: () => weirdClient,
  });
  assert.equal(acquired, true);
});

test("AUDIT-2.9 Memory fallback respects MAX_MEMORY_ENTRIES cap under unready-Redis churn", async () => {
  resetDetectionMemoryFallbackForTest();
  const unreadyRedis = { isOpen: true, isReady: false };
  for (let i = 0; i < 5025; i += 1) {
    await incrementDetectionCounter(`sec:cap:${i}`, 60, {
      redisClientProvider: () => unreadyRedis,
    });
  }
  const stats = getDetectionMemoryStats();
  assert.ok(stats.counters <= 5000, `Expected <= 5000 counters, got ${stats.counters}`);
});

/* -------------------------------------------------------------------------- */
/*              AUDIT-1: Non-Blocking Passive Telemetry Paths                 */
/* -------------------------------------------------------------------------- */

test("AUDIT-1.1 dispatchPassiveTelemetry captures sync AsyncLocalStorage + dedup guard before first await and isolates sync/async errors", async () => {
  const deferred = createDeferred();
  let capturedReqId = null;
  let capturedTrackedBeforeAwait = false;
  let settled = false;

  const fakeReq = { headers: { "x-request-id": "req-sync-1" }, method: "GET", originalUrl: "/x" };

  await runWithSecurityRequestContext(fakeReq, async () => {
    dispatchPassiveTelemetry(async () => {
      assert.equal(isAccessControlTrackedForRequest(fakeReq), false);
      markAccessControlTrackedForRequest(fakeReq);
      capturedTrackedBeforeAwait = true;
      capturedReqId = getSecurityRequestContext()?.requestId || null;
      await deferred.promise;
      settled = true;
    }, "test.async");

    // Must already be tracked synchronously BEFORE dispatchPassiveTelemetry returned
    assert.equal(capturedTrackedBeforeAwait, true);
    assert.equal(isAccessControlTrackedForRequest(fakeReq), true);
    assert.equal(capturedReqId, "req-sync-1");
    assert.equal(settled, false);
  });

  // Sync error and async rejection never throw into caller
  dispatchPassiveTelemetry(() => {
    throw new Error("sync failure");
  }, "test.syncError");
  dispatchPassiveTelemetry(async () => {
    throw new Error("async rejection");
  }, "test.asyncError");

  deferred.resolve();
  await deferred.promise;
  await Promise.resolve();
  assert.equal(settled, true);
});

test("AUDIT-1.2 loginUser does not block failed or successful login when telemetry promises stay pending or reject", async () => {
  const originalFindOne = User.findOne;
  const originalUpdateOne = User.updateOne;
  const originalSessionCreate = Session.create;
  let failedDeferred = createDeferred();
  let successDeferred = createDeferred();
  let authCtxDeferred = createDeferred();
  let failedSettled = false;
  let successSettled = false;
  let ctxSettled = false;

  telemetryState.failedLogin = async () => {
    await failedDeferred.promise;
    failedSettled = true;
    return [];
  };
  telemetryState.successLogin = async () => {
    await successDeferred.promise;
    successSettled = true;
    return null;
  };
  telemetryState.authContext = async () => {
    await authCtxDeferred.promise;
    ctxSettled = true;
    return null;
  };

  try {
    // 1) USER_NOT_FOUND path
    User.findOne = () => ({ select: async () => null });
    await assert.rejects(
      () => loginUser({ email: "nobody@example.com", password: "Secret123!" }, { ipAddress: "203.0.113.1" }),
      (err) => err.statusCode === 401 && err.message === "Invalid email or password",
    );
    assert.equal(failedSettled, false, "loginUser must reject before telemetry resolves");
    failedDeferred.resolve();

    // 2) INVALID_PASSWORD path with rejecting telemetry
    failedDeferred = createDeferred();
    telemetryState.failedLogin = async () => {
      await failedDeferred.promise;
      throw new Error("Telemetry DB crashed");
    };
    const pwHash = await bcrypt.hash("CorrectPass123!", 4);
    User.findOne = () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(),
        email: "user@example.com",
        password: pwHash,
        role: ROLES.STUDENT,
        isActive: true,
        isEmailVerified: true,
        provider: "LOCAL",
        async comparePassword(pw) {
          return bcrypt.compare(pw, this.password);
        },
      }),
    });
    await assert.rejects(
      () => loginUser({ email: "user@example.com", password: "Wrong!" }, { ipAddress: "203.0.113.1" }),
      (err) => err.statusCode === 401 && err.message === "Invalid email or password",
    );
    failedDeferred.reject(new Error("boom"));

    // 3) Successful student login must return immediately while post-login telemetry stays pending
    User.updateOne = async () => ({ acknowledged: true });
    Session.create = async () => ({ _id: new mongoose.Types.ObjectId() });
    const loginResult = await loginUser(
      { email: "user@example.com", password: "CorrectPass123!" },
      { ipAddress: "203.0.113.1" },
    );
    assert.ok(loginResult.accessToken);
    assert.ok(loginResult.refreshToken);
    assert.equal(successSettled, false);
    assert.equal(ctxSettled, false);

    successDeferred.resolve();
    authCtxDeferred.resolve();
    await Promise.all([successDeferred.promise, authCtxDeferred.promise]);
  } finally {
    User.findOne = originalFindOne;
    User.updateOne = originalUpdateOne;
    Session.create = originalSessionCreate;
    telemetryState.failedLogin = () => Promise.resolve([]);
    telemetryState.successLogin = () => Promise.resolve(null);
    telemetryState.authContext = () => Promise.resolve(null);
  }
});

test("AUDIT-1.3 authMiddleware returns exact 401 immediately while detectAccessTokenThreat hangs", async () => {
  const originalFindById = User.findById;
  const originalSessionFindOne = Session.findOne;
  const deferred = createDeferred();
  let telemetryDone = false;

  telemetryState.accessToken = async () => {
    await deferred.promise;
    telemetryDone = true;
  };

  try {
    // 1) INVALID_JWT
    let err1 = null;
    await authMiddleware(
      { cookies: { accessToken: "not.a.valid.jwt" }, headers: {}, ip: "203.0.113.9", originalUrl: "/me", method: "GET" },
      {},
      (err) => {
        err1 = err;
      },
    );
    assert.equal(err1.statusCode, 401);
    assert.equal(err1.code, "ACCESS_TOKEN_INVALID");
    assert.equal(telemetryDone, false);

    // 2) SESSION_REVOKED for admin
    const adminId = "64b000000000000000000001";
    const sessionId = "64b000000000000000000099";
    User.findById = () => ({
      select: async () => ({
        _id: adminId,
        email: "admin@hireshala.com",
        role: ROLES.ADMIN,
        isActive: true,
      }),
    });
    Session.findOne = async () => null;
    const token = generateAccessToken({ _id: adminId, role: ROLES.ADMIN }, sessionId);

    let err2 = null;
    await authMiddleware(
      { cookies: { accessToken: token }, headers: {}, ip: "203.0.113.9", originalUrl: "/admin", method: "GET" },
      {},
      (err) => {
        err2 = err;
      },
    );
    assert.equal(err2.statusCode, 401);
    assert.equal(err2.code, "SESSION_REVOKED");
    assert.equal(telemetryDone, false);

    deferred.resolve();
    await deferred.promise;
  } finally {
    User.findById = originalFindById;
    Session.findOne = originalSessionFindOne;
    telemetryState.accessToken = () => Promise.resolve(null);
  }
});

test("AUDIT-1.4 refreshTokenService ignores slow detectRefreshTokenThreat YET STILL AWAITS recordRefreshRotationGrace", async () => {
  const originalFindById = User.findById;
  const originalSessionFindById = Session.findById;
  const threatDeferred = createDeferred();
  let threatDone = false;

  telemetryState.refreshThreat = async () => {
    await threatDeferred.promise;
    threatDone = true;
  };

  try {
    // 1) Non-blocking on INVALID_REFRESH_JWT
    await assert.rejects(
      () => refreshTokenService("corrupt.refresh.jwt", { ipAddress: "203.0.113.10" }),
      (err) => err.statusCode === 401 && err.code === "REFRESH_TOKEN_INVALID",
    );
    assert.equal(threatDone, false);
    threatDeferred.resolve();

    // 2) Legitimate admin rotation MUST STILL AWAIT recordRefreshRotationGrace
    const adminId = "64b000000000000000000001";
    const sessionId = "64b000000000000000000088";
    const rt = generateRefreshToken({ _id: adminId, role: ROLES.ADMIN }, sessionId);
    const rtHash = crypto.createHash("sha256").update(rt).digest("hex");

    User.findById = () => ({
      select: async () => ({ _id: adminId, email: "admin@hireshala.com", role: ROLES.ADMIN, isActive: true }),
    });
    Session.findById = () => ({
      select: async () => ({
        _id: sessionId,
        userId: adminId,
        userType: ROLES.ADMIN,
        isActive: true,
        expiresAt: new Date(Date.now() + 60_000),
        refreshTokenHash: rtHash,
        save: async () => {},
      }),
    });

    const graceDeferred = createDeferred();
    let graceCalled = false;
    telemetryState.refreshGrace = async () => {
      graceCalled = true;
      await graceDeferred.promise;
      return true;
    };

    let rotationFinished = false;
    const rotationPromise = refreshTokenService(rt, { ipAddress: "203.0.113.10" }).then((res) => {
      rotationFinished = true;
      return res;
    });

    // Yield multiple microtask turns while graceDeferred is still unresolved
    for (let i = 0; i < 10; i += 1) {
      await Promise.resolve();
    }
    assert.equal(graceCalled, true);
    assert.equal(rotationFinished, false, "recordRefreshRotationGrace must remain awaited");

    graceDeferred.resolve();
    const rotated = await rotationPromise;
    assert.equal(rotationFinished, true);
    assert.ok(rotated.accessToken);
  } finally {
    User.findById = originalFindById;
    Session.findById = originalSessionFindById;
    telemetryState.refreshThreat = () => Promise.resolve(null);
    telemetryState.refreshGrace = () => Promise.resolve(true);
  }
});

test("AUDIT-1.5 OTP send and verify paths do not wait on slow detectOtpSendEvent or detectOtpVerificationOutcome", async () => {
  otpStore.clear();
  const sendDeferred = createDeferred();
  const verifyDeferred = createDeferred();
  let sendDone = false;
  let verifyDone = false;

  telemetryState.otpSend = async () => {
    await sendDeferred.promise;
    sendDone = true;
    return [];
  };
  telemetryState.otpVerify = async () => {
    await verifyDeferred.promise;
    verifyDone = true;
    return [];
  };

  const originalFindOne = User.findOne;
  try {
    User.findOne = async () => null;
    await assert.rejects(
      () =>
        sendCandidateLoginOtpService(
          { email: "nonexistent-candidate@example.com" },
          { ipAddress: "203.0.113.5" },
        ),
      (err) => err.statusCode === 404,
    );
    assert.equal(sendDone, false);

    await assert.rejects(
      () => verifyOtpService({ email: "student@example.com", otp: "123456", purpose: OTP_PURPOSE.REGISTER }),
      (err) => err.statusCode === 404,
    );
    assert.equal(verifyDone, false);

    sendDeferred.resolve();
    verifyDeferred.resolve();
    await Promise.all([sendDeferred.promise, verifyDeferred.promise]);
  } finally {
    User.findOne = originalFindOne;
    telemetryState.otpSend = () => Promise.resolve([]);
    telemetryState.otpVerify = () => Promise.resolve([]);
  }
});

test("AUDIT-1.6 RBAC middlewares (adminMiddleware, requireAccessPermission) reject immediately without awaiting telemetry", async () => {
  const rbacDeferred = createDeferred();
  let rbacDone = false;

  telemetryState.rbacViolation = async () => {
    await rbacDeferred.promise;
    rbacDone = true;
    return [];
  };

  try {
    let adminErr = null;
    await adminMiddleware(
      { user: { id: "65f1a2b3c4d5e6f708090b10", role: "student" }, headers: {}, ip: "203.0.113.2" },
      {},
      (err) => {
        adminErr = err;
      },
    );
    assert.equal(adminErr.statusCode, 403);
    assert.equal(rbacDone, false);

    const guard = requireAccessPermission("roles-and-permissions", "edit");
    let subErr = null;
    await guard(
      { user: { id: "65f1a2b3c4d5e6f708090b11", role: "recruiter" }, headers: {}, ip: "203.0.113.2" },
      {},
      (err) => {
        subErr = err;
      },
    );
    assert.equal(subErr.statusCode, 403);
    assert.equal(rbacDone, false);

    rbacDeferred.resolve();
    await rbacDeferred.promise;
  } finally {
    telemetryState.rbacViolation = () => Promise.resolve([]);
  }
});

test("AUDIT-1.7 Ownership and service RBAC denials return exact 403 immediately while telemetry remains pending or fails", async () => {
  const origCompanyFindById = Company.findById;
  const origRecruiterFindOne = Recruiter.findOne;
  const origJobFindById = Job.findById;
  const origJobFindOne = Job.findOne;
  const origMgrFindById = Manager.findById;
  const origMgrFindOne = Manager.findOne;

  const ownershipDeferred = createDeferred();
  const rbacDeferred = createDeferred();
  let ownerDone = false;
  let rbacDone = false;

  telemetryState.ownershipViolation = async () => {
    await ownershipDeferred.promise;
    ownerDone = true;
    return [];
  };
  telemetryState.rbacViolation = async () => {
    await rbacDeferred.promise;
    rbacDone = true;
    return [];
  };

  try {
    // 1) companyOwnerMiddleware
    const companyId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();
    Company.findById = async () => ({ _id: companyId, createdBy: ownerId });
    let compErr = null;
    await companyOwnerMiddleware(
      { user: { id: String(otherId), role: "recruiter" }, validatedParams: { id: String(companyId) }, headers: {} },
      {},
      (err) => {
        compErr = err;
      },
    );
    assert.equal(compErr.statusCode, 403);
    assert.equal(ownerDone, false);

    // 2) job.service updateJobService ownership
    const recId = new mongoose.Types.ObjectId();
    Recruiter.findOne = () => ({
      select: async () => ({ _id: recId, isAdminManaged: false }),
    });
    Job.findById = async () => ({ _id: new mongoose.Types.ObjectId(), recruiterId: ownerId });
    await assert.rejects(
      () => updateJobService(String(companyId), { title: "New" }, { id: String(otherId), role: "recruiter" }),
      (err) => err.statusCode === 403,
    );
    assert.equal(ownerDone, false);

    // 3) internship.service createInternshipService RBAC denial
    await assert.rejects(
      () => createInternshipService({}, { id: String(otherId), role: "student" }, null),
      (err) => err.statusCode === 403,
    );
    assert.equal(rbacDone, false);

    // 4) notification.service markAsRead ownership
    const notifService = createNotificationServices({
      repository: {
        findNotificationById: async () => ({ _id: "n1", recipient: ownerId, isRead: false }),
        markAsRead: async (id) => ({ _id: id, isRead: true }),
      },
    });
    await assert.rejects(
      () => notifService.markAsRead({ id: otherId, role: "student" }, "n1"),
      (err) => err.statusCode === 403,
    );
    assert.equal(ownerDone, false);

    // 5) manager.repository getManagedOpportunityById ownership
    const myMgrId = new mongoose.Types.ObjectId();
    const otherMgrId = new mongoose.Types.ObjectId();
    Job.findOne = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => ({ _id: companyId, recruiterId: { _id: ownerId, manager: otherMgrId } }),
        }),
      }),
    });
    Manager.findById = () => ({ populate: async () => ({ _id: myMgrId }) });
    Manager.findOne = () => ({ populate: async () => ({ _id: myMgrId }), lean: async () => ({ _id: myMgrId }) });
    await assert.rejects(
      () => getManagedOpportunityById("job", String(companyId), { managerUserId: String(myMgrId) }),
      (err) => err.statusCode === 403 && err.code === "FORBIDDEN",
    );
    assert.equal(ownerDone, false);

    ownershipDeferred.resolve();
    rbacDeferred.resolve();
    await Promise.all([ownershipDeferred.promise, rbacDeferred.promise]);
  } finally {
    Company.findById = origCompanyFindById;
    Recruiter.findOne = origRecruiterFindOne;
    Job.findById = origJobFindById;
    Job.findOne = origJobFindOne;
    Manager.findById = origMgrFindById;
    Manager.findOne = origMgrFindOne;
    telemetryState.ownershipViolation = () => Promise.resolve([]);
    telemetryState.rbacViolation = () => Promise.resolve([]);
  }
});

test("AUDIT-2.10 setGraceValue & getGraceValue enforce bounded timeout on stalled Redis, fall back to memoryValues, and suppress late rejections", async () => {
  assert.equal(GRACE_REDIS_TIMEOUT_MS, 200);
  resetDetectionMemoryFallbackForTest();

  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);

  try {
    const stalledSet = createDeferred();
    const stalledGet = createDeferred();
    const stalledClient = {
      isOpen: true,
      isReady: true,
      set: () => stalledSet.promise,
      get: () => stalledGet.promise,
    };

    const written = await setGraceValue(
      "sec:grace:timeout",
      { ipHash: "h1", rotatedAt: 42 },
      30,
      { redisClientProvider: () => stalledClient, redisTimeoutMs: 15 },
    );
    assert.equal(written, true);
    assert.equal(getDetectionMemoryStats().values, 1);

    // Hung getGraceValue falls back to memoryValues cleanly
    const readFallback = await getGraceValue("sec:grace:timeout", {
      redisClientProvider: () => stalledClient,
      redisTimeoutMs: 15,
    });
    assert.deepEqual(readFallback, { ipHash: "h1", rotatedAt: 42 });

    // Late socket rejections after timeout must never become unhandledRejection
    stalledSet.reject(new Error("stalled socket reset after set timeout"));
    stalledGet.reject(new Error("stalled socket reset after get timeout"));
    await Promise.resolve();
    await Promise.resolve();

    // Fast ready client succeeds without writing into memoryValues
    resetDetectionMemoryFallbackForTest();
    const fastClient = {
      isOpen: true,
      isReady: true,
      set: async () => "OK",
      get: async () => JSON.stringify({ ipHash: "fast" }),
    };
    assert.equal(
      await setGraceValue("sec:grace:fast", { ipHash: "fast" }, 30, {
        redisClientProvider: () => fastClient,
      }),
      true,
    );
    assert.equal(getDetectionMemoryStats().values, 0);
    assert.deepEqual(
      await getGraceValue("sec:grace:fast", { redisClientProvider: () => fastClient }),
      { ipHash: "fast" },
    );

    // Synchronous throw during redis.set also falls back immediately to memoryValues
    const syncThrowClient = {
      isOpen: true,
      isReady: true,
      set: () => {
        throw new Error("sync client error");
      },
    };
    assert.equal(
      await setGraceValue("sec:grace:sync", { ok: true }, 30, {
        redisClientProvider: () => syncThrowClient,
      }),
      true,
    );
    assert.equal(getDetectionMemoryStats().values, 1);
    assert.equal(unhandled.length, 0);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("AUDIT-1.8 Admin refreshTokenService completes within default GRACE_REDIS_TIMEOUT_MS when Redis grace write stalls", async () => {
  resetDetectionMemoryFallbackForTest();
  const originalFindById = User.findById;
  const originalSessionFindById = Session.findById;
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);

  const { recordRefreshRotationGrace: realRecordRefreshRotationGrace } = await import(
    "../src/modules/security/services/authThreatDetection.service.js?realGrace=1"
  );

  const stalledWrite = createDeferred();
  const stalledRedis = {
    isOpen: true,
    isReady: true,
    set: () => stalledWrite.promise,
  };

  try {
    const adminId = "64b000000000000000000002";
    const sessionId = "64b000000000000000000077";
    const rt = generateRefreshToken({ _id: adminId, role: ROLES.ADMIN }, sessionId);
    const rtHash = crypto.createHash("sha256").update(rt).digest("hex");

    User.findById = () => ({
      select: async () => ({ _id: adminId, email: "admin2@hireshala.com", role: ROLES.ADMIN, isActive: true }),
    });
    Session.findById = () => ({
      select: async () => ({
        _id: sessionId,
        userId: adminId,
        userType: ROLES.ADMIN,
        isActive: true,
        expiresAt: new Date(Date.now() + 60_000),
        refreshTokenHash: rtHash,
        save: async () => {},
      }),
    });

    let awaitedGraceCompleted = false;
    telemetryState.refreshGrace = async (payload) => {
      const ok = await realRecordRefreshRotationGrace(payload, {
        redisClientProvider: () => stalledRedis,
      });
      awaitedGraceCompleted = true;
      return ok;
    };

    const result = await refreshTokenService(rt, { ipAddress: "203.0.113.20" });
    assert.ok(result.accessToken);
    assert.ok(result.refreshToken);
    assert.equal(awaitedGraceCompleted, true);
    assert.equal(getDetectionMemoryStats().values, 1);

    stalledWrite.reject(new Error("late redis timeout reset"));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(unhandled.length, 0);
  } finally {
    User.findById = originalFindById;
    Session.findById = originalSessionFindById;
    telemetryState.refreshGrace = () => Promise.resolve(true);
    process.off("unhandledRejection", onUnhandled);
  }
});
