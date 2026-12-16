import test, { after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";

process.env.SKIP_DB_CONNECTION = "true";
process.env.REDIS_ENABLED = "false";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const { createRateLimiter } = await import("../src/middlewares/rateLimiter.middleware.js");
const { default: authRoutes } = await import("../src/modules/auth/routes/auth.routes.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");

test("createRateLimiter enforces max attempts via Redis eval and sets rate-limit headers", async () => {
  let counter = 0;
  const fakeRedis = {
    isOpen: true,
    eval: async () => {
      counter += 1;
      return [counter, 60_000];
    },
  };

  const limiter = createRateLimiter({
    keyPrefix: "test:redis",
    windowMs: 60_000,
    max: 2,
    message: "Limit reached",
    redisClientProvider: () => fakeRedis,
  });

  const makeRes = () => {
    const headers = {};
    return {
      headers,
      setHeader(k, v) {
        headers[k] = v;
      },
    };
  };

  for (let i = 0; i < 2; i += 1) {
    const res = makeRes();
    let nextErr;
    await limiter({ ip: "1.2.3.4", body: {} }, res, (err) => {
      nextErr = err;
    });
    assert.equal(nextErr, undefined);
    assert.equal(res.headers["X-RateLimit-Limit"], "2");
    assert.equal(res.headers["X-RateLimit-Remaining"], String(1 - i));
  }

  const blockedRes = makeRes();
  let blockedErr;
  await limiter({ ip: "1.2.3.4", body: {} }, blockedRes, (err) => {
    blockedErr = err;
  });
  assert.equal(blockedErr?.statusCode, 429);
  assert.equal(blockedErr?.code, "RATE_LIMIT_EXCEEDED");
  assert.equal(blockedRes.headers["X-RateLimit-Remaining"], "0");
  assert.equal(blockedRes.headers["Retry-After"], "60");
});

test("createRateLimiter falls back to in-memory window when Redis throws", async () => {
  const brokenRedis = {
    isOpen: true,
    eval: async () => {
      throw new Error("Redis timeout");
    },
  };

  const limiter = createRateLimiter({
    keyPrefix: "test:fallback",
    windowMs: 60_000,
    max: 1,
    redisClientProvider: () => brokenRedis,
  });

  const noopRes = { setHeader() {} };
  let firstErr;
  await limiter({ ip: "5.6.7.8", body: {} }, noopRes, (err) => {
    firstErr = err;
  });
  assert.equal(firstErr, undefined);

  let secondErr;
  await limiter({ ip: "5.6.7.8", body: {} }, noopRes, (err) => {
    secondErr = err;
  });
  assert.equal(secondErr?.statusCode, 429);
});

const app = express();
app.use(express.json());
app.use("/api/v1/auth", authRoutes);
app.use(errorHandler);

const server = app.listen(0);
await once(server, "listening");
const { port } = server.address();

after(() => {
  server.close();
});

test("POST /api/v1/auth/login returns 429 after 10 burst attempts", async () => {
  const body = JSON.stringify({ email: "burst-test@invalid.local", password: "invalid" });

  for (let i = 0; i < 10; i += 1) {
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.notEqual(res.status, 429, `Attempt ${i + 1} should not be rate-limited yet`);
  }

  const blocked = await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(blocked.status, 429);
  const payload = await blocked.json();
  assert.equal(payload.code, "RATE_LIMIT_EXCEEDED");
  assert.ok(Number(blocked.headers.get("retry-after")) >= 1);

  // Different email key is tracked independently and not blocked on first attempt.
  const otherEmail = await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  assert.notEqual(otherEmail.status, 429);
});
