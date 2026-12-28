import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import crypto from "node:crypto";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = process.env.JWT_SECRET || "task4-test-jwt-secret-key-at-least-32-chars";

import {
  AUTH_DETECTION_THRESHOLDS,
  SECURITY_CATEGORIES,
  SECURITY_SEVERITIES,
  detectAccessTokenThreat,
  detectFailedLoginAttempt,
  detectOtpSendEvent,
  detectOtpVerificationOutcome,
  detectRefreshTokenThreat,
  detectSuccessfulLoginAfterFailures,
  recordRefreshRotationGrace,
} from "../src/modules/security/index.js";
import {
  getDetectionMemoryStats,
  resetDetectionMemoryFallbackForTest,
} from "../src/modules/security/utils/detectionRedis.util.js";
import {
  hashTokenFingerprint,
  maskEmail,
  maskIpAddress,
  maskPhone,
} from "../src/modules/security/utils/detectionContext.util.js";
import {
  appendSecurityEvent,
  recordSecurityEventBestEffort,
} from "../src/modules/security/services/securityEvent.service.js";
import { generateAccessToken, generateRefreshToken } from "../src/utils/jwt.util.js";
import ROLES from "../src/constants/roles.constant.js";
import User from "../src/modules/auth/models/user.model.js";
import Session from "../src/modules/admin/settings/models/session.model.js";
import { loginUser } from "../src/modules/auth/services/login.service.js";
import { refreshTokenService } from "../src/modules/auth/services/refreshtoken.service.js";
import { authMiddleware } from "../src/middlewares/auth.middleware.js";

const captureRecorder = () => {
  const events = [];
  const recorder = async (payload) => {
    events.push(payload);
    return { durablyRecorded: true, created: true, duplicate: false, event: payload };
  };
  return { events, recorder };
};

test("1. Brute-force login: ignores isolated mistakes, detects >=5 account fails and >=4 distributed IPs", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const email = "victim.student@example.com";

  // 1-4 failures from same IP: no SecurityEvent yet (false-positive safeguard)
  for (let i = 0; i < 4; i += 1) {
    await detectFailedLoginAttempt(
      { email, requestMeta: { ipAddress: "203.0.113.10" } },
      { eventRecorder: recorder },
    );
  }
  assert.equal(events.length, 0);

  // 5th failure crosses account brute-force threshold (MEDIUM)
  await detectFailedLoginAttempt(
    { email, requestMeta: { ipAddress: "203.0.113.10" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].category, SECURITY_CATEGORIES.AUTH);
  assert.equal(events[0].eventType, "AUTH_LOGIN_ACCOUNT_BRUTE_FORCE");
  assert.equal(events[0].severity, SECURITY_SEVERITIES.MEDIUM);
  assert.ok(!JSON.stringify(events[0]).includes(email));

  // Subsequent failures from 3 more distinct IPs -> 4 distinct IPs triggers distributed targeting (HIGH)
  for (const ip of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
    await detectFailedLoginAttempt(
      { email, requestMeta: { ipAddress: ip } },
      { eventRecorder: recorder },
    );
  }
  const distributed = events.find((e) => e.eventType === "AUTH_DISTRIBUTED_TARGETING");
  assert.ok(distributed);
  assert.equal(distributed.severity, SECURITY_SEVERITIES.HIGH);
  assert.equal(distributed.evidence.observedCount, 4);
});

test("2. Password spray: detects multiple distinct accounts targeted from single IP and deduplicates repeats", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const attackerIp = "198.51.100.55";

  for (let i = 1; i <= 6; i += 1) {
    await detectFailedLoginAttempt(
      {
        email: `target${i}@example.com`,
        requestMeta: { ipAddress: attackerIp },
      },
      { eventRecorder: recorder },
    );
  }

  const sprayEvents = events.filter((e) => e.eventType === "AUTH_PASSWORD_SPRAY");
  assert.equal(sprayEvents.length, 1); // deduplicated on 6th attempt
  assert.equal(sprayEvents[0].severity, SECURITY_SEVERITIES.HIGH);
  assert.equal(sprayEvents[0].evidence.observedCount, 5);
});

test("3. Successful login after suspicious failures emits AUTH_SUCCESS_AFTER_BRUTE_FORCE and clears counter", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const email = "compromised.user@example.com";
  const user = {
    _id: new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090a11"),
    email,
    role: ROLES.RECRUITER,
  };

  for (let i = 0; i < AUTH_DETECTION_THRESHOLDS.LOGIN_SUCCESS_AFTER_FAILURES; i += 1) {
    await detectFailedLoginAttempt(
      { email, user, requestMeta: { ipAddress: "203.0.113.20" } },
      { eventRecorder: recorder },
    );
  }

  const firstSuccess = await detectSuccessfulLoginAfterFailures(
    { email, user, requestMeta: { ipAddress: "203.0.113.20" } },
    { eventRecorder: recorder },
  );
  assert.equal(firstSuccess.emitted, true);
  const successAlert = events.find((e) => e.eventType === "AUTH_SUCCESS_AFTER_BRUTE_FORCE");
  assert.ok(successAlert);
  assert.equal(successAlert.actor.isAuthenticated, true);

  // Subsequent normal login must NOT re-trigger
  const secondSuccess = await detectSuccessfulLoginAfterFailures(
    { email, user, requestMeta: { ipAddress: "203.0.113.20" } },
    { eventRecorder: recorder },
  );
  assert.equal(secondSuccess.emitted, false);
});

test("4. OTP abuse detection: wrong attempts, expired bursts, lockout, excessive resends, spray, and secret redaction", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const email = "otp.victim@example.com";
  const phone = "+919876543210";

  // 1-2 invalid OTPs: silent
  await detectOtpVerificationOutcome(
    { identifier: email, purpose: "REGISTER", outcome: "INVALID", requestMeta: { ipAddress: "203.0.113.30" } },
    { eventRecorder: recorder },
  );
  await detectOtpVerificationOutcome(
    { identifier: email, purpose: "REGISTER", outcome: "INVALID", requestMeta: { ipAddress: "203.0.113.30" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 0);

  // 3rd invalid OTP -> OTP_VERIFICATION_FAILED_BURST (MEDIUM)
  await detectOtpVerificationOutcome(
    { identifier: email, purpose: "REGISTER", outcome: "INVALID", requestMeta: { ipAddress: "203.0.113.30" } },
    { eventRecorder: recorder },
  );
  assert.equal(events[0].category, SECURITY_CATEGORIES.OTP);
  assert.equal(events[0].eventType, "OTP_VERIFICATION_FAILED_BURST");

  // Lockout reached -> OTP_LOCKOUT_EXCEEDED (HIGH)
  await detectOtpVerificationOutcome(
    { identifier: email, purpose: "REGISTER", outcome: "LOCKED", attempts: 5, requestMeta: { ipAddress: "203.0.113.30" } },
    { eventRecorder: recorder },
  );
  assert.ok(events.some((e) => e.eventType === "OTP_LOCKOUT_EXCEEDED" && e.severity === SECURITY_SEVERITIES.HIGH));

  // Expired OTP attempts >= 3 -> OTP_EXPIRED_ATTEMPT_BURST
  for (let i = 0; i < 3; i += 1) {
    await detectOtpVerificationOutcome(
      { identifier: phone, isPhone: true, purpose: "PHONE_VERIFICATION", outcome: "EXPIRED", requestMeta: { ipAddress: "203.0.113.31" } },
      { eventRecorder: recorder },
    );
  }
  const expEvt = events.find((e) => e.eventType === "OTP_EXPIRED_ATTEMPT_BURST");
  assert.ok(expEvt);
  assert.ok(!JSON.stringify(events).includes(email));
  assert.ok(!JSON.stringify(events).includes(phone));
  assert.equal(expEvt.actor.emailMasked, "******3210");

  // Excessive OTP sends (>= 4) + cooldown abuse (>= 2) + automation burst (>= 6 in 60s)
  for (let i = 0; i < 4; i += 1) {
    await detectOtpSendEvent(
      { identifier: "flood@example.com", purpose: "FORGOT_PASSWORD", outcome: "SENT", requestMeta: { ipAddress: "203.0.113.32" } },
      { eventRecorder: recorder },
    );
  }
  assert.ok(events.some((e) => e.eventType === "OTP_GENERATION_ABUSE"));

  for (let i = 0; i < 2; i += 1) {
    await detectOtpSendEvent(
      { identifier: "cool@example.com", purpose: "CANDIDATE_LOGIN", outcome: "COOLDOWN", requestMeta: { ipAddress: "203.0.113.32" } },
      { eventRecorder: recorder },
    );
  }

  for (let i = 0; i < 4; i += 1) {
    await detectOtpSendEvent(
      { identifier: `spray${i}@example.com`, purpose: "CANDIDATE_LOGIN", outcome: "SENT", requestMeta: { ipAddress: "203.0.113.33" } },
      { eventRecorder: recorder },
    );
  }
  assert.ok(events.some((e) => e.eventType === "OTP_MULTI_ACCOUNT_ABUSE"));

  for (let i = 0; i < 6; i += 1) {
    await detectOtpVerificationOutcome(
      { identifier: `auto${i}@example.com`, purpose: "REGISTER", outcome: "INVALID", requestMeta: { ipAddress: "203.0.113.34" } },
      { eventRecorder: recorder },
    );
  }
  assert.ok(events.some((e) => e.eventType === "OTP_AUTOMATED_BRUTE_FORCE"));
});

test("5. JWT & Refresh-Token detection: replay vs concurrent race, revoked reuse, invalid burst, expired false positives", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const user = {
    _id: new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090a22"),
    email: "admin@hireshala.com",
    role: ROLES.ADMIN,
  };
  const session = { _id: new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090a99") };
  const oldRefreshToken = "hdr.payload_old.signature_old";

  // 5a. Expired access JWT never alerts
  const expAccess = await detectAccessTokenThreat(
    { reason: "EXPIRED_JWT", token: "hdr.exp.sig", requestMeta: { ipAddress: "203.0.113.40" } },
    { eventRecorder: recorder },
  );
  assert.equal(expAccess.emitted, false);
  assert.equal(expAccess.benignExpiry, true);

  // 5b. Normal single expired refresh never alerts (< 8)
  for (let i = 0; i < 3; i += 1) {
    const res = await detectRefreshTokenThreat(
      { reason: "EXPIRED_REFRESH", incomingToken: "hdr.exp.rt", requestMeta: { ipAddress: "203.0.113.40" } },
      { eventRecorder: recorder },
    );
    assert.equal(res.emitted, false);
  }

  // 5c. Legitimate concurrent tab refresh within grace window from SAME IP -> LOW race, NOT CRITICAL replay
  await recordRefreshRotationGrace({
    scopeKey: `admin:${session._id}`,
    previousToken: oldRefreshToken,
    requestMeta: { ipAddress: "203.0.113.41" },
  });
  const graceRes = await detectRefreshTokenThreat(
    {
      reason: "REPLAY_OR_MISMATCH",
      user,
      session,
      scopeKey: `admin:${session._id}`,
      incomingToken: oldRefreshToken,
      requestMeta: { ipAddress: "203.0.113.41" },
    },
    { eventRecorder: recorder },
  );
  assert.equal(graceRes.emitted, true);
  assert.equal(events.at(-1).eventType, "SESSION_CONCURRENT_REFRESH_RACE");
  assert.equal(events.at(-1).severity, SECURITY_SEVERITIES.LOW);

  // 5d. Same rotated token presented from DIFFERENT IP -> Confirmed CRITICAL Replay
  await detectRefreshTokenThreat(
    {
      reason: "REPLAY_OR_MISMATCH",
      user,
      session,
      scopeKey: `admin:${session._id}`,
      incomingToken: oldRefreshToken,
      requestMeta: { ipAddress: "198.51.100.200" },
    },
    { eventRecorder: recorder },
  );
  const replay = events.find((e) => e.eventType === "SESSION_REFRESH_REPLAY_DETECTED");
  assert.ok(replay);
  assert.equal(replay.severity, SECURITY_SEVERITIES.CRITICAL);
  // Raw JWT must NEVER appear in event
  assert.ok(!JSON.stringify(replay).includes(oldRefreshToken));
  assert.equal(replay.evidence.metadata.tokenFingerprint, hashTokenFingerprint(oldRefreshToken));

  // 5e. Revoked persistent refresh token reuse
  await detectRefreshTokenThreat(
    {
      reason: "REVOKED_REFRESH_REUSE",
      user: { ...user, role: ROLES.STUDENT },
      incomingToken: "student.revoked.rt",
      requestMeta: { ipAddress: "203.0.113.42" },
    },
    { eventRecorder: recorder },
  );
  assert.ok(events.some((e) => e.eventType === "SESSION_REVOKED_REFRESH_REUSE"));

  // 5f. Invalid JWT signature burst (silent until 5th attempt)
  for (let i = 1; i <= 5; i += 1) {
    await detectAccessTokenThreat(
      { reason: "INVALID_JWT", token: `bad.jwt.${i}`, requestMeta: { ipAddress: "203.0.113.43" } },
      { eventRecorder: recorder },
    );
  }
  assert.ok(events.some((e) => e.eventType === "SESSION_INVALID_JWT_BURST"));

  // 5g. Revoked session access (1 race silent; 2nd triggers MEDIUM)
  await detectAccessTokenThreat(
    { reason: "SESSION_REVOKED", user, sessionId: session._id, requestMeta: { ipAddress: "203.0.113.44" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.some((e) => e.eventType === "SESSION_REVOKED_ACCESS_ATTEMPT"), false);
  await detectAccessTokenThreat(
    { reason: "SESSION_REVOKED", user, sessionId: session._id, requestMeta: { ipAddress: "203.0.113.44" } },
    { eventRecorder: recorder },
  );
  assert.ok(events.some((e) => e.eventType === "SESSION_REVOKED_ACCESS_ATTEMPT"));
});

test("6. Redis unavailability fallback & Task 3 persistence failure never break auth contracts", async () => {
  resetDetectionMemoryFallbackForTest();

  // Force closed Redis -> bounded memory fallback works transparently
  const res = await detectFailedLoginAttempt(
    { email: "fallback@example.com", requestMeta: { ipAddress: "203.0.113.50" } },
    { redisClientProvider: () => ({ isOpen: false }), eventRecorder: captureRecorder().recorder },
  );
  assert.ok(Array.isArray(res));
  assert.ok(getDetectionMemoryStats().counters >= 1);

  // Passive recorder honestly reports durablyRecorded=false when MongoDB/transactions unavailable
  const passive = await recordSecurityEventBestEffort(
    {
      category: SECURITY_CATEGORIES.AUTH,
      eventType: "AUTH_LOGIN_ACCOUNT_BRUTE_FORCE",
      severity: SECURITY_SEVERITIES.MEDIUM,
      riskScore: 45,
      actor: { portal: "student", isAuthenticated: false },
      evidence: { ruleId: "RULE_TEST", signals: ["test"] },
    },
    { connection: { readyState: 0 } },
  );
  assert.equal(passive.durablyRecorded, false);
  assert.equal(passive.errorCode, "DB_UNAVAILABLE");

  // Strict Task 3 append still rejects non-transactional writes
  await assert.rejects(
    () =>
      appendSecurityEvent(
        {
          category: SECURITY_CATEGORIES.AUTH,
          eventType: "AUTH_LOGIN_ACCOUNT_BRUTE_FORCE",
          severity: SECURITY_SEVERITIES.MEDIUM,
          riskScore: 45,
          actor: { portal: "student", isAuthenticated: false },
          evidence: { ruleId: "RULE_TEST", signals: ["test"] },
        },
        { connection: { readyState: 0 } },
      ),
    { code: "DB_UNAVAILABLE" },
  );
});

test("7. Integration: existing loginUser, refreshTokenService, and authMiddleware preserve exact status & error contracts", async () => {
  resetDetectionMemoryFallbackForTest();
  const originalFindOne = User.findOne;
  const originalFindById = User.findById;
  const originalSessionFindById = Session.findById;
  const originalSessionFindOne = Session.findOne;

  try {
    // loginUser preserves exact 401 "Invalid email or password" across repeated failed logins
    const hashed = await bcrypt.hash("CorrectPass123!", 10);
    User.findOne = () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090a77"),
        email: "rec@example.com",
        password: hashed,
        role: ROLES.RECRUITER,
        isActive: true,
        isEmailVerified: true,
        provider: "LOCAL",
        async comparePassword(pw) {
          return bcrypt.compare(pw, this.password);
        },
      }),
    });

    for (let i = 0; i < 5; i += 1) {
      await assert.rejects(
        () =>
          loginUser(
            { email: "rec@example.com", password: "WrongPassword!" },
            { ipAddress: "203.0.113.70", userAgent: "Mozilla/5.0" },
          ),
        (err) => err.statusCode === 401 && err.message === "Invalid email or password",
      );
    }

    // refreshTokenService preserves exact 401 REFRESH_TOKEN_INVALID on admin hash mismatch
    const adminId = "64b000000000000000000001";
    const sessionId = "64b000000000000000000099";
    const rt = generateRefreshToken({ _id: adminId, role: ROLES.ADMIN }, sessionId);

    User.findById = () => ({
      select: async () => ({
        _id: adminId,
        email: "admin@hireshala.com",
        role: ROLES.ADMIN,
        isActive: true,
      }),
    });
    Session.findById = () => ({
      select: async () => ({
        _id: sessionId,
        userId: adminId,
        userType: ROLES.ADMIN,
        isActive: true,
        expiresAt: new Date(Date.now() + 60_000),
        refreshTokenHash: crypto.createHash("sha256").update("newer-token").digest("hex"),
      }),
    });

    await assert.rejects(
      () => refreshTokenService(rt, { ipAddress: "203.0.113.71" }),
      (err) => err.statusCode === 401 && err.code === "REFRESH_TOKEN_INVALID",
    );

    // authMiddleware preserves exact 401 ACCESS_TOKEN_INVALID and SESSION_REVOKED
    Session.findOne = async () => null;
    const accessToken = generateAccessToken({ _id: adminId, email: "admin@hireshala.com", role: ROLES.ADMIN }, sessionId);
    let caughtErr = null;
    await authMiddleware(
      { cookies: { accessToken }, headers: {}, ip: "203.0.113.72", originalUrl: "/api/v1/auth/me", method: "GET" },
      {},
      (err) => {
        caughtErr = err;
      },
    );
    assert.equal(caughtErr.statusCode, 401);
    assert.equal(caughtErr.code, "SESSION_REVOKED");
  } finally {
    User.findOne = originalFindOne;
    User.findById = originalFindById;
    Session.findById = originalSessionFindById;
    Session.findOne = originalSessionFindOne;
  }
});

test("8. Redaction helpers never leak plaintext emails, phones, raw IPs, or JWT strings", () => {
  assert.equal(maskEmail("ayush.sinha@wyreflow.com"), "ay***@wyreflow.com");
  assert.equal(maskPhone("+919876543210"), "******3210");
  assert.equal(maskIpAddress("203.0.113.45"), "203.0.113.0/24");
  assert.equal(maskIpAddress("::ffff:198.51.100.77"), "198.51.100.0/24");
  assert.equal(hashTokenFingerprint("secret.jwt.token").length, 24);
  assert.ok(!hashTokenFingerprint("secret.jwt.token").includes("secret"));
});
