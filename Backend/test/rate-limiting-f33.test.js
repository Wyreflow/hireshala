import test, { mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.REDIS_ENABLED = "false";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-f33";

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  defaultExport: {},
});
mock.module(
  new URL("../src/modules/analytics/services/jobEvents.service.js", import.meta.url).href,
  {
    namedExports: {
      recordEventsService: async () => {},
      getJobPerformanceService: async () => ({}),
    },
  },
);

const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Session } = await import(
  "../src/modules/admin/settings/models/session.model.js"
);
const { globalApiRateLimiter } = await import(
  "../src/middlewares/rateLimiter.middleware.js"
);
const { ROLES } = await import("../src/constants/roles.constant.js");

const stubAuthUser = (role) => {
  const userId = new mongoose.Types.ObjectId();
  const originalFindById = User.findById;
  const originalSessionFindOne = Session.findOne;

  User.findById = (id) => ({
    select: async () =>
      String(id) === String(userId)
        ? {
            _id: userId,
            role,
            email: `${role}@f33.hireshala.com`,
            name: "Rate Limit Tester",
            isActive: true,
            isDeleted: false,
          }
        : null,
  });

  Session.findOne = async ({ _id, isActive }) =>
    _id === "session-f33" && isActive
      ? { _id: "session-f33", isActive: true, lastActivityAt: null, save: async () => {} }
      : null;

  const token = jwt.sign(
    { id: String(userId), role, sessionId: "session-f33" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );

  return {
    userId,
    token,
    restore: () => {
      User.findById = originalFindById;
      Session.findOne = originalSessionFindOne;
    },
  };
};

const assertBurstReturns429 = async ({
  method,
  path,
  limit,
  ip = "198.51.100.1",
  rotateIp = false,
  token = null,
  body = {},
}) => {
  for (let i = 0; i < limit; i += 1) {
    const clientIp = rotateIp ? `198.51.${Math.floor(i / 250) + 2}.${(i % 250) + 1}` : ip;
    let req = request(app)[method](path).set("X-Forwarded-For", clientIp);
    if (token) req = req.set("Authorization", `Bearer ${token}`);
    if (method !== "get") req = req.send(body);
    const res = await req;
    assert.notEqual(res.status, 429, `${method.toUpperCase()} ${path} hit #${i + 1} should pass`);
  }

  let finalReq = request(app)[method](path).set("X-Forwarded-For", ip);
  if (token) finalReq = finalReq.set("Authorization", `Bearer ${token}`);
  if (method !== "get") finalReq = finalReq.send(body);
  const limited = await finalReq;

  assert.equal(limited.status, 429, `${method.toUpperCase()} ${path} should return 429 after ${limit}`);
  assert.equal(limited.body.code, "RATE_LIMIT_EXCEEDED");
  assert.ok(Number(limited.headers["retry-after"]) >= 1);
  return limited;
};

test("F-33: global API rate limiter guards /api routes while skipping health check and SSE streams", async () => {
  const noopRes = { setHeader() {} };
  for (const skipPath of ["/v1/jobs/events/stream", "/v1/auth/session-events"]) {
    let err;
    await globalApiRateLimiter({ ip: "198.51.100.250", path: skipPath }, noopRes, (e) => {
      err = e;
    });
    assert.equal(err, undefined);
  }

  const healthRes = await request(app).get("/").set("X-Forwarded-For", "198.51.100.250");
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers["x-ratelimit-limit"], undefined);

  const apiRes = await request(app)
    .post("/api/v1/auth/login")
    .set("X-Forwarded-For", "198.51.100.249")
    .send({});
  assert.equal(apiRes.headers["x-ratelimit-limit"], "10");

  // Trigger global limiter (600/15m) on a mounted non-route-limited authenticated GET endpoint
  const auth = stubAuthUser(ROLES.CANDIDATE);
  try {
    await assertBurstReturns429({
      method: "get",
      path: "/api/v1/jobs/nonexistent-global-probe/check",
      limit: 600,
      ip: "198.51.100.200",
      token: auth.token,
    });
  } finally {
    auth.restore();
  }
});

test("F-33: auth credential mutations, Google OAuth, and recruiter/admin signups enforce rate limits", async () => {
  await assertBurstReturns429({
    method: "post",
    path: "/api/v1/auth/google",
    limit: 10,
    ip: "198.51.100.10",
    body: {},
  });

  await assertBurstReturns429({
    method: "post",
    path: "/api/v1/recruiter/signup",
    limit: 10,
    ip: "198.51.100.11",
    body: { email: "burst-rec@f33.local" },
  });

  await assertBurstReturns429({
    method: "post",
    path: "/api/v1/admin/signup",
    limit: 10,
    ip: "198.51.100.12",
    body: { email: "burst-adm@f33.local" },
  });

  const auth = stubAuthUser(ROLES.CANDIDATE);
  try {
    await assertBurstReturns429({
      method: "patch",
      path: "/api/v1/auth/change-password",
      limit: 10,
      ip: "198.51.100.13",
      rotateIp: true,
      token: auth.token,
      body: {},
    });

    await assertBurstReturns429({
      method: "patch",
      path: "/api/v1/auth/change-email",
      limit: 10,
      ip: "198.51.100.14",
      rotateIp: true,
      token: auth.token,
      body: {},
    });
  } finally {
    auth.restore();
  }
});

test("F-33: JSON POST /api/v1/candidate/profile/resume enforces uploadRateLimiter across IP rotation", async () => {
  const auth = stubAuthUser(ROLES.CANDIDATE);
  try {
    await assertBurstReturns429({
      method: "post",
      path: "/api/v1/candidate/profile/resume",
      limit: 15,
      ip: "198.51.100.20",
      rotateIp: true,
      token: auth.token,
      body: { resumeUrl: "file:///etc/passwd" },
    });
  } finally {
    auth.restore();
  }
});

test("F-33: public enquiry, help, and analytics event routes enforce dedicated rate limits", async () => {
  const enquiryRoutes = [
    { path: "/api/v1/college-enquiries", ip: "198.51.100.30" },
    { path: "/api/v1/managed-hiring", ip: "198.51.100.31" },
    { path: "/api/v1/premium/need-help", ip: "198.51.100.32" },
    { path: "/api/v1/premium/internship-program/help-enquiries", ip: "198.51.100.33" },
  ];

  for (const route of enquiryRoutes) {
    await assertBurstReturns429({
      method: "post",
      path: route.path,
      limit: 10,
      ip: route.ip,
      body: {},
    });
  }

  const auth = stubAuthUser(ROLES.CANDIDATE);
  try {
    await assertBurstReturns429({
      method: "post",
      path: "/api/v1/premium/corporate-launchpad/help-enquiries",
      limit: 10,
      ip: "198.51.100.34",
      rotateIp: true,
      token: auth.token,
      body: {},
    });
  } finally {
    auth.restore();
  }

  await assertBurstReturns429({
    method: "post",
    path: "/api/v1/job-events",
    limit: 300,
    ip: "198.51.100.35",
    body: {},
  });
});

test("F-33: public company directory and job listing routes enforce read rate limits", async () => {
  await assertBurstReturns429({
    method: "get",
    path: "/api/v1/companies/directory?limit=invalid",
    limit: 120,
    ip: "198.51.100.40",
  });

  await assertBurstReturns429({
    method: "get",
    path: "/api/v1/jobs?limit=invalid",
    limit: 120,
    ip: "198.51.100.41",
  });
});
