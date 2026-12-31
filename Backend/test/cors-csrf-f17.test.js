import test, { mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-f17";

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  defaultExport: {},
});

const { default: app } = await import("../src/app.js");
const {
  isTrustedOrigin,
  corsSecurityOptions,
  protectCookieAuthenticatedRequests,
} = await import("../src/middlewares/cors-security.middleware.js");

const withEnv = async (overrides, fn) => {
  const prev = {};
  for (const [key, val] of Object.entries(overrides)) {
    prev[key] = process.env[key];
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
  try {
    return await fn();
  } finally {
    for (const [key, val] of Object.entries(prev)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  }
};

const runMiddleware = (reqOverrides) => {
  let capturedError;
  const req = {
    method: "POST",
    cookies: { accessToken: "cookie-jwt" },
    headers: {},
    body: {},
    get(name) {
      return this.headers[name.toLowerCase()];
    },
    ...reqOverrides,
  };
  protectCookieAuthenticatedRequests(req, null, (err) => {
    capturedError = err;
  });
  return capturedError;
};

test("F-17: localhost and 127.0.0.1 origins are rejected in production but allowed in non-production", async () => {
  const devOrigins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5000",
    "https://localhost:8443",
  ];

  await withEnv({ NODE_ENV: "production", FRONTEND_URL: "https://app.hireshala.com" }, () => {
    for (const origin of devOrigins) {
      assert.equal(isTrustedOrigin(origin), false, `${origin} must not be trusted in prod`);
      let corsAllowed;
      corsSecurityOptions.origin(origin, (_err, result) => {
        corsAllowed = result;
      });
      assert.equal(corsAllowed, false);
    }

    for (const trusted of [
      "https://hireshala.com",
      "https://www.hireshala.com",
      "https://app.hireshala.com",
    ]) {
      assert.equal(isTrustedOrigin(trusted), true);
    }

    assert.equal(isTrustedOrigin("https://localhost.attacker.com"), false);
  });

  await withEnv({ NODE_ENV: "development" }, () => {
    for (const origin of devOrigins) {
      assert.equal(isTrustedOrigin(origin), true);
    }
  });
});

test("F-17: cookie-authenticated sensitive /auth routes and substring /auth/ paths require a trusted origin", async () => {
  const protectedCases = [
    { method: "PATCH", originalUrl: "/api/v1/auth/change-password" },
    { method: "PATCH", originalUrl: "/api/v1/auth/change-email" },
    { method: "PATCH", originalUrl: "/api/v1/auth/change-email/" },
    { method: "PATCH", originalUrl: "/api/v1/auth/me" },
    { method: "POST", originalUrl: "/api/v1/auth/logout" },
    {
      method: "POST",
      originalUrl: "/api/v1/auth/refresh-token",
      cookies: { refreshToken: "refresh-cookie" },
    },
    {
      method: "POST",
      originalUrl: "/api/v1/auth/send-otp",
      body: { purpose: "CHANGE_EMAIL_CURRENT" },
    },
    {
      method: "POST",
      originalUrl: "/api/v1/auth/verify-otp",
      body: { purpose: "CHANGE_EMAIL" },
    },
    { method: "POST", originalUrl: "/api/v1/jobs?next=/auth/login" },
    { method: "POST", originalUrl: "/api/v1/custom/auth/bypass" },
    { method: "PATCH", originalUrl: "/api/v1/auth/login/../change-password" },
  ];

  for (const testCase of protectedCases) {
    const missingOriginErr = runMiddleware(testCase);
    assert.equal(missingOriginErr?.statusCode, 403, `Expected 403 for ${testCase.originalUrl}`);
    assert.equal(missingOriginErr?.code, "CSRF_ORIGIN_NOT_ALLOWED");

    const untrustedErr = runMiddleware({
      ...testCase,
      headers: { origin: "https://attacker.example" },
    });
    assert.equal(untrustedErr?.statusCode, 403);

    await withEnv({ NODE_ENV: "production" }, () => {
      const prodLocalhostErr = runMiddleware({
        ...testCase,
        headers: { origin: "http://localhost:5173" },
      });
      assert.equal(
        prodLocalhostErr?.statusCode,
        403,
        `Prod localhost must be rejected for ${testCase.originalUrl}`,
      );

      const prodTrustedErr = runMiddleware({
        ...testCase,
        headers: { origin: "https://hireshala.com" },
      });
      assert.equal(prodTrustedErr, undefined);
    });
  }

  // Non-Bearer Authorization header must not bypass cookie CSRF check
  const bogusAuthErr = runMiddleware({
    method: "POST",
    originalUrl: "/api/v1/auth/logout",
    headers: { authorization: "Custom anything", origin: "https://attacker.example" },
  });
  assert.equal(bogusAuthErr?.statusCode, 403);

  // Explicit Bearer token passes CSRF cookie guard
  const bearerErr = runMiddleware({
    method: "POST",
    originalUrl: "/api/v1/auth/logout",
    headers: { authorization: "Bearer valid.jwt.token" },
  });
  assert.equal(bearerErr, undefined);
});

test("F-17: only exact public unauthenticated auth routes skip cookie CSRF checks", () => {
  const publicCases = [
    { method: "POST", originalUrl: "/api/v1/auth/login" },
    { method: "POST", originalUrl: "/api/v1/auth/login?from=landing" },
    { method: "POST", originalUrl: "/api/v1/auth/google/" },
    { method: "POST", originalUrl: "/api/v1/auth/forgot-password" },
    { method: "POST", originalUrl: "/api/v1/auth/verify-reset-otp" },
    { method: "POST", originalUrl: "/api/v1/auth/reset-password" },
    { method: "POST", originalUrl: "/api/v1/recruiter/signup" },
    { method: "POST", originalUrl: "/api/v1/candidate/signup" },
    { method: "POST", originalUrl: "/api/v1/auth/send-otp", body: { purpose: "REGISTER" } },
    { method: "POST", originalUrl: "/api/v1/auth/verify-otp", body: { purpose: "LOGIN" } },
  ];

  for (const testCase of publicCases) {
    const err = runMiddleware(testCase);
    assert.equal(err, undefined, `Public route ${testCase.originalUrl} should pass`);
  }
});

test("F-17: HTTP integration rejects cookie-authenticated /auth/* CSRF and production localhost CORS", async () => {
  await withEnv({ NODE_ENV: "production" }, async () => {
    const corsRes = await request(app)
      .get("/")
      .set("Origin", "http://localhost:5173");
    assert.equal(corsRes.status, 200);
    assert.equal(corsRes.headers["access-control-allow-origin"], undefined);

    const changePwdRes = await request(app)
      .patch("/api/v1/auth/change-password")
      .set("Cookie", ["accessToken=cookie-jwt"])
      .set("Origin", "http://localhost:5173")
      .send({ currentPassword: "a", newPassword: "b", confirmPassword: "b" });
    assert.equal(changePwdRes.status, 403);

    const changeEmailRes = await request(app)
      .patch("/api/v1/auth/change-email")
      .set("Cookie", ["accessToken=cookie-jwt"])
      .send({ newEmail: "attacker@example.com" });
    assert.equal(changeEmailRes.status, 403);

    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", ["accessToken=cookie-jwt"]);
    assert.equal(logoutRes.status, 403);
  });
});
