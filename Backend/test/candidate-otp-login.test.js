import assert from "node:assert/strict";
import test, { mock } from "node:test";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-access-secret-123456";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-123456";

// In-memory Redis simulation supporting GET, SET (EX, NX), DEL, EVAL (attempts + atomic consume)
const redisStore = new Map();
let redisOpen = true;

const getLiveEntry = (key) => {
  const entry = redisStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    redisStore.delete(key);
    return null;
  }
  return entry;
};

const makeRedisClient = () => ({
  get isOpen() {
    return redisOpen;
  },
  async get(key) {
    return getLiveEntry(key)?.value ?? null;
  },
  async set(key, value, opts = {}) {
    if (opts.NX && getLiveEntry(key)) {
      return null;
    }
    const expiresAt = opts.PX
      ? Date.now() + Number(opts.PX)
      : opts.EX
        ? Date.now() + Number(opts.EX) * 1000
        : Infinity;
    redisStore.set(key, { value, expiresAt });
    return "OK";
  },
  async del(key) {
    return redisStore.delete(key) ? 1 : 0;
  },
  async eval(script, { keys = [], arguments: args = [] } = {}) {
    const key = keys[0];
    const entry = getLiveEntry(key);
    if (!entry) return null;
    const raw = entry.value;
    const data = JSON.parse(raw);

    if (script.includes("otpData.attempts = (tonumber(otpData.attempts) or 0) + 1")) {
      data.attempts = (Number(data.attempts) || 0) + 1;
      const encoded = JSON.stringify(data);
      redisStore.set(key, { value: encoded, expiresAt: entry.expiresAt });
      return encoded;
    }

    if (script.includes('redis.call("DEL", KEYS[1])')) {
      const maxAttempts = Number(args[0] || 5);
      if ((Number(data.attempts) || 0) >= maxAttempts) {
        return null;
      }
      redisStore.delete(key);
      return raw;
    }

    return null;
  },
});

let mockUsersByEmail = new Map();
let lastSentEmail = null;
let shouldFailSmtp = false;
let persistedRefreshTokens = [];
let updatedLastLogins = [];

mock.module(new URL("../src/config/redis.config.js", import.meta.url).href, {
  namedExports: {
    getRedisClient: () => (redisOpen ? makeRedisClient() : null),
  },
});

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  defaultExport: {},
  namedExports: {
    sendOtpEmail: async (to, otp, expiryMinutes) => {
      if (shouldFailSmtp) {
        throw new Error("SMTP connection failed");
      }
      lastSentEmail = { to, otp, expiryMinutes };
      return { messageId: "mock-msg-1" };
    },
    sendMail: async () => ({}),
    sendWelcomeEmail: async () => ({}),
    sendEnrollmentConfirmationEmail: async () => ({}),
    sendApplicationStatusUpdatedEmail: async () => ({}),
  },
});

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserByEmailWithoutPassword: async (email) =>
      mockUsersByEmail.get(email.toLowerCase().trim()) || null,
    findUserByEmail: async (email) =>
      mockUsersByEmail.get(email.toLowerCase().trim()) || null,
    createUser: async () => null,
    findUserById: async () => null,
    findOtp: async () => null,
    createOtp: async () => null,
    deleteOtp: async () => null,
    createOrUpdateOtp: async () => null,
    updateOtp: async () => null,
    findUserForPasswordReset: async () => null,
    findOtpByEmailAndPurpose: async () => null,
    updatePasswordAndClearToken: async () => null,
    updateUserById: async () => null,
    findUserByIdWithPassword: async () => null,
    updatePassword: async () => null,
    updateEmail: async () => null,
    findUserByGoogleId: async () => null,
    createGoogleUser: async () => null,
  },
});

mock.module(new URL("../src/utils/refreshTokenRedis.util.js", import.meta.url).href, {
  namedExports: {
    storeRefreshToken: async (userId, token) => {
      persistedRefreshTokens.push({ userId, token });
    },
    getRefreshToken: async () => null,
    deleteRefreshToken: async () => {},
    revokeUserRefreshTokens: async () => {},
    isRefreshTokenValid: async () => false,
    isRefreshTokenRevoked: async () => false,
    getRefreshTokenTtl: async () => 0,
    REFRESH_TOKEN_TTL: 604800,
  },
});

const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { ROLES } = await import("../src/constants/roles.constant.js");
const { OTP_PURPOSE } = await import("../src/constants/otp.constant.js");
const {
  sendCandidateLoginOtpService,
  verifyCandidateLoginOtpService,
  GENERIC_OTP_SENT_MESSAGE,
} = await import("../src/modules/auth/services/candidateOtpLogin.service.js");
const { verifyCandidateLoginOtpController } = await import(
  "../src/modules/auth/controllers/auth.controller.js"
);

const resetState = () => {
  redisStore.clear();
  redisOpen = true;
  mockUsersByEmail = new Map();
  lastSentEmail = null;
  shouldFailSmtp = false;
  persistedRefreshTokens = [];
  updatedLastLogins = [];
};

const makeUser = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  email: "candidate@example.com",
  role: ROLES.STUDENT,
  provider: "LOCAL",
  isActive: true,
  isEmailVerified: true,
  ...overrides,
});

test("Candidate Email OTP Login end-to-end flows & security", async (t) => {
  t.mock.method(User, "updateOne", async (filter, update) => {
    updatedLastLogins.push({ filter, update });
    return { acknowledged: true, modifiedCount: 1 };
  });

  await t.test("valid active verified LOCAL candidate receives OTP and logs in with tokens & cookies", async () => {
    resetState();
    const user = makeUser({ email: "local@example.com", provider: "LOCAL", role: ROLES.STUDENT });
    mockUsersByEmail.set(user.email, user);

    const sendRes = await sendCandidateLoginOtpService({ email: "  LOCAL@Example.com " });
    assert.equal(sendRes.message, GENERIC_OTP_SENT_MESSAGE);
    assert.equal(lastSentEmail.to, "local@example.com");
    assert.match(lastSentEmail.otp, /^\d{6}$/);
    assert.equal(lastSentEmail.expiryMinutes, 5);

    // Stored OTP must be hashed, not plaintext
    const storedRaw = redisStore.get(`otp:${OTP_PURPOSE.CANDIDATE_LOGIN}:local@example.com`)?.value;
    assert.ok(storedRaw);
    assert.equal(storedRaw.includes(lastSentEmail.otp), false);

    // Verify via controller to assert httpOnly cookies & omitted refreshToken in body
    const cookies = [];
    const req = { body: { email: "local@example.com", otp: lastSentEmail.otp } };
    const res = {
      statusCode: 200,
      body: null,
      cookie(name, val, opts) {
        cookies.push({ name, val, opts });
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };

    await verifyCandidateLoginOtpController(req, res, () => {});
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.data.accessToken);
    assert.equal(res.body.data.refreshToken, undefined);
    assert.equal(res.body.data.user.email, "local@example.com");
    assert.equal(persistedRefreshTokens.length, 1);
    assert.equal(updatedLastLogins.length, 1);
    assert.equal(cookies.filter((c) => c.opts.httpOnly).length, 2);

    // OTP cannot be reused after successful login
    await assert.rejects(
      () => verifyCandidateLoginOtpService({ email: "local@example.com", otp: lastSentEmail.otp }),
      { statusCode: 400, message: /Invalid or expired OTP/i },
    );
  });

  await t.test("valid active verified GOOGLE candidate can log in via OTP", async () => {
    resetState();
    const user = makeUser({ email: "google@example.com", provider: "GOOGLE", role: ROLES.CANDIDATE });
    mockUsersByEmail.set(user.email, user);

    await sendCandidateLoginOtpService({ email: "google@example.com" });
    assert.equal(lastSentEmail.to, "google@example.com");

    const loginRes = await verifyCandidateLoginOtpService({
      email: "google@example.com",
      otp: lastSentEmail.otp,
    });
    assert.ok(loginRes.accessToken);
    assert.ok(loginRes.refreshToken);
    assert.equal(loginRes.user.authProvider, "GOOGLE");
  });

  await t.test("nonexistent, unverified, inactive, and recruiter/admin accounts are rejected without sending OTP", async () => {
    resetState();
    mockUsersByEmail.set("unverified@example.com", makeUser({ email: "unverified@example.com", isEmailVerified: false }));
    mockUsersByEmail.set("inactive@example.com", makeUser({ email: "inactive@example.com", isActive: false }));
    mockUsersByEmail.set("recruiter@example.com", makeUser({ email: "recruiter@example.com", role: ROLES.RECRUITER }));
    mockUsersByEmail.set("admin@example.com", makeUser({ email: "admin@example.com", role: ROLES.ADMIN }));

    const expectedStatuses = [
      ["missing@example.com", 404],
      ["unverified@example.com", 403],
      ["inactive@example.com", 403],
      ["recruiter@example.com", 403],
      ["admin@example.com", 403],
    ];

    for (const [email, expectedStatus] of expectedStatuses) {
      await assert.rejects(
        () => sendCandidateLoginOtpService({ email }),
        (err) => err.statusCode === expectedStatus,
      );
      assert.equal(lastSentEmail, null);
      assert.equal(redisStore.has(`otp:${OTP_PURPOSE.CANDIDATE_LOGIN}:${email}`), false);
    }
  });

  await t.test("incorrect OTP increments attempts and locks at 5 attempts", async () => {
    resetState();
    const user = makeUser({ email: "attempts@example.com" });
    mockUsersByEmail.set(user.email, user);

    await sendCandidateLoginOtpService({ email: user.email });
    const wrongOtp = lastSentEmail.otp === "000000" ? "111111" : "000000";

    for (let i = 1; i <= 4; i += 1) {
      await assert.rejects(
        () => verifyCandidateLoginOtpService({ email: user.email, otp: wrongOtp }),
        { statusCode: 400, message: "Invalid OTP" },
      );
    }

    await assert.rejects(
      () => verifyCandidateLoginOtpService({ email: user.email, otp: wrongOtp }),
      { statusCode: 429, message: /Too many verification attempts/i },
    );

    // Even valid OTP is rejected once max attempts reached
    await assert.rejects(
      () => verifyCandidateLoginOtpService({ email: user.email, otp: lastSentEmail.otp }),
      { statusCode: 429, message: /Too many verification attempts/i },
    );
  });

  await t.test("expired or missing OTP is rejected", async () => {
    resetState();
    await assert.rejects(
      () => verifyCandidateLoginOtpService({ email: "missing-otp@example.com", otp: "123456" }),
      { statusCode: 400, message: /Invalid or expired OTP/i },
    );

    const user = makeUser({ email: "expired@example.com" });
    mockUsersByEmail.set(user.email, user);

    t.mock.timers.enable({ apis: ["Date"] });
    try {
      await sendCandidateLoginOtpService({ email: user.email });
      const issuedOtp = lastSentEmail.otp;

      // Advance past the 5-minute (300s) OTP TTL
      t.mock.timers.tick(5 * 60 * 1000 + 1);

      await assert.rejects(
        () => verifyCandidateLoginOtpService({ email: user.email, otp: issuedOtp }),
        { statusCode: 400, message: /Invalid or expired OTP/i },
      );
    } finally {
      t.mock.timers.reset();
    }
  });

  await t.test("resend cooldown blocks repeated requests within 60 seconds", async () => {
    resetState();
    const user = makeUser({ email: "cooldown@example.com" });
    mockUsersByEmail.set(user.email, user);

    await sendCandidateLoginOtpService({ email: user.email });
    await assert.rejects(
      () => sendCandidateLoginOtpService({ email: user.email }),
      { statusCode: 429, message: /60 seconds/i },
    );
  });

  await t.test("SMTP failure cleans up stored OTP and cooldown lock and throws 503", async () => {
    resetState();
    const user = makeUser({ email: "smtpfail@example.com" });
    mockUsersByEmail.set(user.email, user);
    shouldFailSmtp = true;

    await assert.rejects(
      () => sendCandidateLoginOtpService({ email: user.email }),
      { statusCode: 503, message: /Failed to send OTP email/i },
    );
    assert.equal(redisStore.has(`otp:${OTP_PURPOSE.CANDIDATE_LOGIN}:${user.email}`), false);
    assert.equal(redisStore.has(`otp:cooldown:${OTP_PURPOSE.CANDIDATE_LOGIN}:${user.email}`), false);
  });

  await t.test("Redis failure throws 503", async () => {
    resetState();
    mockUsersByEmail.set("redis@example.com", makeUser({ email: "redis@example.com" }));
    redisOpen = false;

    await assert.rejects(
      () => sendCandidateLoginOtpService({ email: "redis@example.com" }),
      { statusCode: 503 },
    );
    await assert.rejects(
      () => verifyCandidateLoginOtpService({ email: "redis@example.com", otp: "123456" }),
      { statusCode: 503 },
    );
  });

  await t.test("concurrent OTP verification allows only one request to succeed", async () => {
    resetState();
    const user = makeUser({ email: "race@example.com" });
    mockUsersByEmail.set(user.email, user);

    await sendCandidateLoginOtpService({ email: user.email });
    const validOtp = lastSentEmail.otp;

    const results = await Promise.allSettled([
      verifyCandidateLoginOtpService({ email: user.email, otp: validOtp }),
      verifyCandidateLoginOtpService({ email: user.email, otp: validOtp }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.statusCode, 400);
  });
});
