import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-f25";
process.env.REDIS_ENABLED = "false";

const state = {
  usersByEmail: new Map(),
  candidatesByUserId: new Map(),
  verifiedRegisterEmails: new Set(),
  savedUsers: [],
  createdCandidates: [],
};

const resetState = () => {
  state.usersByEmail = new Map([
    [
      "admin@hireshala.com",
      {
        _id: "admin-1",
        email: "admin@hireshala.com",
        role: "admin",
        isEmailVerified: true,
        isActive: true,
        password: "$2b$10$original-admin-password",
      },
    ],
    [
      "recruiter@hireshala.com",
      {
        _id: "recruiter-1",
        email: "recruiter@hireshala.com",
        role: "recruiter",
        isEmailVerified: true,
        isActive: true,
        password: "$2b$10$original-recruiter-password",
      },
    ],
  ]);
  state.candidatesByUserId = new Map();
  state.verifiedRegisterEmails = new Set();
  state.savedUsers = [];
  state.createdCandidates = [];
};

resetState();

mock.module(new URL("../src/modules/auth/models/user.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: async ({ email }) => state.usersByEmail.get(email) || null,
    createStudentAccount: async (data) => {
      const user = { _id: `user-${state.usersByEmail.size + 1}`, ...data, isActive: true };
      state.usersByEmail.set(data.email, user);
      return user;
    },
    saveStudentAccount: async (user) => {
      state.savedUsers.push(user);
      return user;
    },
    deleteOne: async () => ({ acknowledged: true }),
  },
});

mock.module(new URL("../src/modules/candidate/repositories/candidate.repository.js", import.meta.url).href, {
  defaultExport: {
    findCandidateByUserId: async (userId) => state.candidatesByUserId.get(userId) || null,
    createCandidate: async (candidate) => {
      state.candidatesByUserId.set(candidate.userId, candidate);
      state.createdCandidates.push(candidate);
      return candidate;
    },
    createCandidateProfile: async (candidate) => candidate,
    findByUserId: async () => null,
    getProfile: async () => null,
    updateSection: async () => null,
    updateProfileStatus: async () => null,
    updateResume: async () => null,
    removeResume: async () => null,
    getDashboardData: async () => null,
  },
});

mock.module(new URL("../src/utils/otpRedis.util.js", import.meta.url).href, {
  namedExports: {
    consumeVerifiedOtps: async (pairs) => {
      const { email, purpose } = pairs[0];
      if (purpose !== "REGISTER") return false;
      if (!state.verifiedRegisterEmails.has(email)) return false;
      state.verifiedRegisterEmails.delete(email);
      return true;
    },
  },
});

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: {
    sendWelcomeEmail: async () => {},
  },
});

mock.module(
  new URL("../src/modules/notification/services/welcome-notification.service.js", import.meta.url).href,
  {
    namedExports: {
      createWelcomeNotification: async () => {},
    },
  },
);

const { default: candidateRouter } = await import("../src/modules/candidate/routes/candidate.routes.js");
const { createRateLimiter } = await import("../src/middlewares/rateLimiter.middleware.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");

const app = express();
app.set("trust proxy", 1);
app.use(express.json());
app.use("/api/v1/candidate", candidateRouter);
app.use(errorHandler);

test.beforeEach(() => resetState());

test("F-25 route: unauthenticated signup targeting admin or recruiter without candidate profile returns 409 and never mutates password", async () => {
  for (const email of ["admin@hireshala.com", "recruiter@hireshala.com"]) {
    const beforePassword = state.usersByEmail.get(email).password;
    const res = await request(app)
      .post("/api/v1/candidate/signup")
      .set("X-Forwarded-For", "198.51.100.10")
      .send({
        firstName: "Evil",
        lastName: "Actor",
        email,
        password: "NewPassword123!",
        confirmPassword: "NewPassword123!",
      });

    assert.equal(res.status, 409);
    assert.equal(res.body.message, "Email already exists");
    assert.equal(state.usersByEmail.get(email).password, beforePassword);
    assert.equal(state.savedUsers.length, 0);
    assert.equal(state.createdCandidates.length, 0);
  }
});

test("F-25 route: unverified REGISTER OTP returns 400 EMAIL_NOT_VERIFIED; verified OTP succeeds once and cannot be replayed", async () => {
  const payload = {
    firstName: "Aarav",
    lastName: "Sharma",
    email: "aarav.f25@example.com",
    password: "Password123!",
    confirmPassword: "Password123!",
  };

  const unverifiedRes = await request(app)
    .post("/api/v1/candidate/signup")
    .set("X-Forwarded-For", "198.51.100.11")
    .send(payload);
  assert.equal(unverifiedRes.status, 400);
  assert.equal(unverifiedRes.body.code, "EMAIL_NOT_VERIFIED");
  assert.equal(state.usersByEmail.has("aarav.f25@example.com"), false);

  state.verifiedRegisterEmails.add("aarav.f25@example.com");

  const okRes = await request(app)
    .post("/api/v1/candidate/signup")
    .set("X-Forwarded-For", "198.51.100.12")
    .send(payload);
  assert.equal(okRes.status, 201);
  assert.equal(okRes.body.data.user.role, "candidate");
  assert.equal(state.verifiedRegisterEmails.has("aarav.f25@example.com"), false);

  const replayRes = await request(app)
    .post("/api/v1/candidate/signup")
    .set("X-Forwarded-For", "198.51.100.13")
    .send(payload);
  assert.equal(replayRes.status, 409);
});

test("F-25 route: POST /api/v1/candidate/signup enforces signupRateLimiter after 10 attempts", async () => {
  const ip = "198.51.100.99";
  const email = "ratelimit.f25@example.com";

  for (let i = 0; i < 10; i += 1) {
    const res = await request(app)
      .post("/api/v1/candidate/signup")
      .set("X-Forwarded-For", ip)
      .send({
        firstName: "Rate",
        lastName: "Limited",
        email,
        password: "Password123!",
        confirmPassword: "Password123!",
      });
    assert.equal(res.status, 400);
    assert.equal(res.headers["x-ratelimit-limit"], "10");
  }

  const blockedRes = await request(app)
    .post("/api/v1/candidate/signup")
    .set("X-Forwarded-For", ip)
    .send({
      firstName: "Rate",
      lastName: "Limited",
      email,
      password: "Password123!",
      confirmPassword: "Password123!",
    });
  assert.equal(blockedRes.status, 429);
  assert.equal(blockedRes.body.code, "RATE_LIMIT_EXCEEDED");
});

test("F-25 route: concurrent signup requests with same email and single OTP allow only one account", async () => {
  const email = "concurrent.f25@example.com";
  state.verifiedRegisterEmails.add(email);

  const payload = {
    firstName: "Race",
    lastName: "Student",
    email,
    password: "Password123!",
    confirmPassword: "Password123!",
  };

  const [resA, resB] = await Promise.all([
    request(app).post("/api/v1/candidate/signup").set("X-Forwarded-For", "198.51.100.41").send(payload),
    request(app).post("/api/v1/candidate/signup").set("X-Forwarded-For", "198.51.100.42").send(payload),
  ]);

  const statuses = [resA.status, resB.status].sort((a, b) => a - b);
  assert.equal(statuses[0], 201);
  assert.ok([400, 409].includes(statuses[1]));
  assert.equal(state.usersByEmail.has(email), true);
  assert.equal(state.createdCandidates.length, 1);
  assert.equal(state.verifiedRegisterEmails.has(email), false);
});

test("F-25 rate limiter: shared Redis store enforces limit consistently across multiple backend instances", async () => {
  const redisCounters = new Map();
  const sharedRedisClient = {
    isOpen: true,
    eval: async (_script, { keys, arguments: args }) => {
      const key = keys[0];
      const ttlMs = Number(args[0]);
      const entry = redisCounters.get(key) || { count: 0, ttlMs };
      entry.count += 1;
      redisCounters.set(key, entry);
      return [entry.count, entry.ttlMs];
    },
  };

  const makeInstanceApp = () => {
    const instance = express();
    instance.set("trust proxy", 1);
    instance.use(express.json());
    instance.post(
      "/signup",
      createRateLimiter({
        keyPrefix: "rl:auth:signup",
        windowMs: 15 * 60 * 1000,
        max: 10,
        redisClientProvider: () => sharedRedisClient,
      }),
      (_req, res) => res.status(200).json({ ok: true }),
    );
    instance.use(errorHandler);
    return instance;
  };

  const instanceA = makeInstanceApp();
  const instanceB = makeInstanceApp();
  const ip = "198.51.100.77";

  for (let i = 0; i < 5; i += 1) {
    const resA = await request(instanceA).post("/signup").set("X-Forwarded-For", ip).send({});
    assert.equal(resA.status, 200);
    const resB = await request(instanceB).post("/signup").set("X-Forwarded-For", ip).send({});
    assert.equal(resB.status, 200);
  }

  const blockedOnA = await request(instanceA).post("/signup").set("X-Forwarded-For", ip).send({});
  assert.equal(blockedOnA.status, 429);
  assert.equal(blockedOnA.body.code, "RATE_LIMIT_EXCEEDED");
});
