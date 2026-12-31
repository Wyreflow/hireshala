import assert from "node:assert/strict";
import test, { mock } from "node:test";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-access-secret-123456";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-123456";

const redisStore = new Map();

const makeRedisClient = () => ({
  isOpen: true,
  async get(key) {
    return redisStore.has(key) ? redisStore.get(key) : null;
  },
  async set(key, value) {
    redisStore.set(key, value);
    return "OK";
  },
  async del(key) {
    return redisStore.delete(key) ? 1 : 0;
  },
  async eval(script, { keys = [], arguments: args = [] } = {}) {
    if (script.includes('redis.call("DEL", unpack(KEYS))')) {
      for (const key of keys) {
        const raw = redisStore.get(key);
        if (!raw) return 0;
        const parsed = JSON.parse(raw);
        if (!parsed?.isVerified) return 0;
      }
      for (const key of keys) {
        redisStore.delete(key);
      }
      return 1;
    }

    const key = keys[0];
    const raw = redisStore.get(key);
    if (!raw) return null;
    const otpData = JSON.parse(raw);

    if (script.includes("otpData.attempts = (tonumber(otpData.attempts) or 0) + 1")) {
      otpData.attempts = (Number(otpData.attempts) || 0) + 1;
      const encoded = JSON.stringify(otpData);
      redisStore.set(key, encoded);
      return encoded;
    }

    if (script.includes("for k, v in pairs(patch)")) {
      const patch = JSON.parse(args[0] || "{}");
      Object.assign(otpData, patch);
      const encoded = JSON.stringify(otpData);
      redisStore.set(key, encoded);
      return encoded;
    }

    return null;
  },
});

let usersByEmail = new Map();
let usersByGoogleId = new Map();
let sentEmails = [];
let persistedRefreshTokens = [];
let clearedRefreshTokens = [];
let googlePayload = null;

mock.module(new URL("../src/config/redis.config.js", import.meta.url).href, {
  namedExports: {
    getRedisClient: () => makeRedisClient(),
  },
});

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  defaultExport: {},
  namedExports: {
    sendMail: async (mail) => {
      sentEmails.push(mail);
      return { messageId: "mock-mail-1" };
    },
    sendOtpEmail: async () => ({}),
    sendWelcomeEmail: async () => ({}),
    sendEnrollmentConfirmationEmail: async () => ({}),
    sendApplicationStatusUpdatedEmail: async () => ({}),
  },
});

mock.module(new URL("../src/utils/refreshTokenRedis.util.js", import.meta.url).href, {
  namedExports: {
    storeRefreshToken: async (userId, token) => {
      persistedRefreshTokens.push({ userId, token });
    },
    getRefreshToken: async () => null,
    deleteRefreshToken: async (userId) => {
      clearedRefreshTokens.push(userId);
    },
    isRefreshTokenValid: async () => false,
    getRefreshTokenTtl: async () => 0,
    REFRESH_TOKEN_TTL: 604800,
  },
});

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserForPasswordReset: async (email) =>
      usersByEmail.get(email.toLowerCase().trim()) || null,
    findUserByEmail: async (email) =>
      usersByEmail.get(email.toLowerCase().trim()) || null,
    findUserByEmailWithoutPassword: async (email) =>
      usersByEmail.get(email.toLowerCase().trim()) || null,
    findUserByGoogleId: async (googleId) =>
      usersByGoogleId.get(googleId) || null,
    createGoogleUser: async () => {
      throw new Error("Should not create a duplicate Google user");
    },
    updatePasswordAndClearToken: async (user, newPassword) => {
      user.password = await bcrypt.hash(newPassword, 12);
      clearedRefreshTokens.push(String(user._id));
      return user;
    },
    createUser: async () => null,
    findUserById: async () => null,
    findOtp: async () => null,
    createOtp: async () => null,
    deleteOtp: async () => null,
    createOrUpdateOtp: async () => null,
    updateOtp: async () => null,
    findOtpByEmailAndPurpose: async () => null,
    updateUserById: async () => null,
    findUserByIdWithPassword: async () => null,
    updatePassword: async () => null,
    updateEmail: async () => null,
  },
});

mock.module("google-auth-library", {
  namedExports: {
    OAuth2Client: class {
      async verifyIdToken() {
        return {
          getPayload: () => googlePayload,
        };
      }
    },
  },
});

mock.module(new URL("../src/modules/candidate/repositories/candidate.repository.js", import.meta.url).href, {
  defaultExport: {
    findCandidateByUserId: async () => ({ firstName: "Asha", lastName: "Rao" }),
    createCandidate: async () => {
      throw new Error("Should not create duplicate candidate");
    },
  },
});

const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { ROLES } = await import("../src/constants/roles.constant.js");
const { forgotPasswordService } = await import(
  "../src/modules/auth/services/forgotpassword.service.js"
);
const { verifyResetOtpService } = await import(
  "../src/modules/auth/services/verifyresetotp.service.js"
);
const { resetPasswordService } = await import(
  "../src/modules/auth/services/resetpassword.service.js"
);
const { loginUser } = await import("../src/modules/auth/services/login.service.js");
const { googleLoginService } = await import("../src/modules/auth/services/google.service.js");

const makeUser = (overrides = {}) => {
  const user = {
    _id: new mongoose.Types.ObjectId(),
    email: "google.candidate@example.com",
    role: ROLES.STUDENT,
    studentId: "HS2026001",
    provider: "GOOGLE",
    googleId: "google-sub-123",
    isActive: true,
    isEmailVerified: true,
    password: undefined,
    async comparePassword(candidatePassword) {
      return bcrypt.compare(candidatePassword, this.password);
    },
    async save() {
      return this;
    },
    ...overrides,
  };
  return user;
};

const extractOtpFromLastEmail = () => {
  const lastMail = sentEmails[sentEmails.length - 1];
  const match = lastMail?.text?.match(/\b(\d{6})\b/);
  assert.ok(match, "Expected 6-digit OTP in email text");
  return match[1];
};

const resetState = () => {
  redisStore.clear();
  usersByEmail = new Map();
  usersByGoogleId = new Map();
  sentEmails = [];
  persistedRefreshTokens = [];
  clearedRefreshTokens = [];
  googlePayload = null;
};

test("Google-authenticated candidate password creation, reset, dual login, and security", async (t) => {
  t.mock.method(User, "updateOne", async () => ({ acknowledged: true, modifiedCount: 1 }));

  await t.test("first-time password creation, dual login (Password + Google), and subsequent reset preserve provider & googleId", async () => {
    resetState();
    const user = makeUser();
    usersByEmail.set(user.email, user);
    usersByGoogleId.set(user.googleId, user);
    googlePayload = { sub: user.googleId, email: user.email, email_verified: true };

    // Google account without password cannot use email/password login yet (and must not leak Google provider)
    await assert.rejects(
      () => loginUser({ email: user.email, password: "FirstPass@123" }),
      { statusCode: 401, message: "Invalid email or password" },
    );
    await assert.rejects(
      () => loginUser({ email: user.email, password: "FirstPass@123", portal: "recruiter" }),
      { statusCode: 401, message: "Invalid email or password" },
    );

    // Step 1: Request reset OTP
    await forgotPasswordService(user.email);
    const otp1 = extractOtpFromLastEmail();

    // Step 2: Verify OTP
    await verifyResetOtpService(user.email, otp1);

    // Step 3: Create password for the first time (user.password was undefined)
    await resetPasswordService({ email: user.email, newPassword: "FirstPass@123" });
    assert.ok(user.password, "Password hash must be stored");
    assert.equal(user.provider, "GOOGLE");
    assert.equal(user.googleId, "google-sub-123");
    assert.ok(clearedRefreshTokens.includes(String(user._id)));

    // Step 4: Both Email + Password login and Google OAuth login work for the same user
    const passwordLoginRes = await loginUser({ email: user.email, password: "FirstPass@123" });
    assert.ok(passwordLoginRes.accessToken);
    assert.equal(passwordLoginRes.user.email, user.email);

    const googleLoginRes = await googleLoginService("mock-google-id-token");
    assert.ok(googleLoginRes.accessToken);
    assert.equal(String(googleLoginRes.user.id), String(user._id));
    assert.equal(googleLoginRes.user.provider, "GOOGLE");

    // Step 5: Resetting password a second time rejects reusing the same password
    await forgotPasswordService(user.email);
    const otp2 = extractOtpFromLastEmail();
    await verifyResetOtpService(user.email, otp2);

    await assert.rejects(
      () => resetPasswordService({ email: user.email, newPassword: "FirstPass@123" }),
      { statusCode: 400, message: /cannot be the same/i },
    );

    await resetPasswordService({ email: user.email, newPassword: "SecondPass@456" });
    const updatedLoginRes = await loginUser({ email: user.email, password: "SecondPass@456" });
    assert.ok(updatedLoginRes.accessToken);
  });

  await t.test("OTP replay and concurrent reset attempts allow only one reset", async () => {
    resetState();
    const user = makeUser({ email: "race.google@example.com", googleId: "google-race-1" });
    usersByEmail.set(user.email, user);

    await forgotPasswordService(user.email);
    const otp = extractOtpFromLastEmail();
    await verifyResetOtpService(user.email, otp);

    const results = await Promise.allSettled([
      resetPasswordService({ email: user.email, newPassword: "RacePass@123" }),
      resetPasswordService({ email: user.email, newPassword: "RacePass@456" }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.statusCode, 400);

    // Subsequent replay fails
    await assert.rejects(
      () => resetPasswordService({ email: user.email, newPassword: "ReplayPass@789" }),
      { statusCode: 400, message: /not found or expired/i },
    );
  });

  await t.test("inactive, unverified, wrong-portal, and non-candidate Google accounts do not receive OTPs or leak account state", async () => {
    resetState();
    const inactive = makeUser({ email: "inactive.google@example.com", isActive: false });
    const unverified = makeUser({ email: "unverified.google@example.com", isEmailVerified: false });
    const recruiter = makeUser({ email: "recruiter.google@example.com", role: ROLES.RECRUITER });
    const admin = makeUser({ email: "admin.google@example.com", role: ROLES.ADMIN });

    [inactive, unverified, recruiter, admin].forEach((u) => usersByEmail.set(u.email, u));

    assert.equal(await forgotPasswordService(inactive.email), true);
    assert.equal(await forgotPasswordService(unverified.email), true);
    assert.equal(await forgotPasswordService(recruiter.email), true);
    assert.equal(await forgotPasswordService(admin.email), true);
    assert.equal(await forgotPasswordService("unknown@example.com"), true);
    assert.equal(sentEmails.length, 0);

    await assert.rejects(
      () => resetPasswordService({ email: recruiter.email, newPassword: "ValidPass@123" }),
      { statusCode: 400, message: /not found or expired/i },
    );
    await assert.rejects(
      () => resetPasswordService({ email: inactive.email, newPassword: "ValidPass@123" }),
      { statusCode: 400, message: /not found or expired/i },
    );
    await assert.rejects(
      () => resetPasswordService({ email: "unknown@example.com", newPassword: "ValidPass@123" }),
      { statusCode: 400, message: /not found or expired/i },
    );
  });

  await t.test("existing LOCAL candidate password reset and login remain unchanged", async () => {
    resetState();
    const existingHash = await bcrypt.hash("OldLocal@123", 12);
    const localUser = makeUser({
      email: "local.candidate@example.com",
      provider: "LOCAL",
      googleId: null,
      password: existingHash,
    });
    usersByEmail.set(localUser.email, localUser);

    await forgotPasswordService(localUser.email);
    const otp = extractOtpFromLastEmail();
    await verifyResetOtpService(localUser.email, otp);

    await assert.rejects(
      () => resetPasswordService({ email: localUser.email, newPassword: "OldLocal@123" }),
      { statusCode: 400, message: /cannot be the same/i },
    );

    await resetPasswordService({ email: localUser.email, newPassword: "NewLocal@456" });
    const res = await loginUser({ email: localUser.email, password: "NewLocal@456", portal: "candidate" });
    assert.ok(res.accessToken);

    // Local student account attempting recruiter or admin portal receives generic 401
    await assert.rejects(
      () => loginUser({ email: localUser.email, password: "NewLocal@456", portal: "recruiter" }),
      { statusCode: 401, message: "Invalid email or password" },
    );

    // Disabled / unverified accounts with wrong password return generic 401 instead of 403
    const disabledLocal = makeUser({
      email: "disabled.local@example.com",
      provider: "LOCAL",
      googleId: null,
      isActive: false,
      password: existingHash,
    });
    const unverifiedLocal = makeUser({
      email: "unverified.local@example.com",
      provider: "LOCAL",
      googleId: null,
      isEmailVerified: false,
      password: existingHash,
    });
    usersByEmail.set(disabledLocal.email, disabledLocal);
    usersByEmail.set(unverifiedLocal.email, unverifiedLocal);

    await assert.rejects(
      () => loginUser({ email: disabledLocal.email, password: "WrongPassword@999" }),
      { statusCode: 401, message: "Invalid email or password" },
    );
    await assert.rejects(
      () => loginUser({ email: unverifiedLocal.email, password: "WrongPassword@999" }),
      { statusCode: 401, message: "Invalid email or password" },
    );
  });
});
