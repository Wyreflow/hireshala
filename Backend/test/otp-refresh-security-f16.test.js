import assert from "node:assert/strict";
import test, { mock } from "node:test";

let redisClient = null;
const envState = {
  REDIS_ENABLED: true,
};

mock.module(new URL("../src/config/redis.config.js", import.meta.url).href, {
  namedExports: {
    getRedisClient: () => redisClient,
  },
});

mock.module(new URL("../src/config/env.config.js", import.meta.url).href, {
  defaultExport: envState,
});

const {
  incrementOtpAttempts,
  updateOtp,
  markOtpVerified,
} = await import("../src/utils/otpRedis.util.js");

const {
  storeRefreshToken,
  getRefreshToken,
  isRefreshTokenValid,
  getRefreshTokenTtl,
  deleteRefreshToken,
  REFRESH_TOKEN_TTL,
} = await import("../src/utils/refreshTokenRedis.util.js");

const createAtomicOtpRedisMock = (initialStore = new Map()) => {
  const store = initialStore;
  const evalCalls = [];

  return {
    store,
    evalCalls,
    client: {
      isOpen: true,
      get: async () => {
        throw new Error("Non-atomic redis.get should not be called by atomic Lua updaters");
      },
      set: async () => {
        throw new Error("Non-atomic redis.set should not be called by atomic Lua updaters");
      },
      ttl: async () => {
        throw new Error("Non-atomic redis.ttl should not be called by atomic Lua updaters");
      },
      eval: async (script, options) => {
        evalCalls.push({ script, options });
        const key = options.keys[0];
        const entry = store.get(key);
        if (!entry || entry.ttlMs <= 0) {
          return null;
        }
        const parsed = JSON.parse(entry.value);
        if (options.arguments.length === 0 && /attempts/.test(script)) {
          parsed.attempts = (Number(parsed.attempts) || 0) + 1;
        } else {
          const patch = JSON.parse(options.arguments[0]);
          Object.assign(parsed, patch);
        }
        const encoded = JSON.stringify(parsed);
        store.set(key, { value: encoded, ttlMs: entry.ttlMs });
        return encoded;
      },
    },
  };
};

test("F-16: incrementOtpAttempts uses atomic Lua eval and preserves concurrent increments + TTL", async () => {
  const key = "otp:LOGIN:race@example.com";
  const initial = new Map([
    [
      key,
      {
        value: JSON.stringify({ otpHash: "hash", attempts: 0, isVerified: false }),
        ttlMs: 185000,
      },
    ],
  ]);
  const mockRedis = createAtomicOtpRedisMock(initial);
  redisClient = mockRedis.client;

  const results = await Promise.all(
    Array.from({ length: 5 }, () => incrementOtpAttempts(" Race@Example.com ", "LOGIN")),
  );

  assert.equal(mockRedis.evalCalls.length, 5);
  assert.match(mockRedis.evalCalls[0].script, /PTTL/);
  assert.match(mockRedis.evalCalls[0].script, /"PX"/);
  assert.deepEqual(
    results.map((r) => r.attempts).sort((a, b) => a - b),
    [1, 2, 3, 4, 5],
  );
  assert.equal(JSON.parse(mockRedis.store.get(key).value).attempts, 5);
  assert.equal(mockRedis.store.get(key).ttlMs, 185000);
});

test("F-16: incrementOtpAttempts, updateOtp, and markOtpVerified handle missing/expired keys and Redis outage", async () => {
  redisClient = null;
  await assert.rejects(() => incrementOtpAttempts("a@b.com", "LOGIN"), { statusCode: 503 });
  await assert.rejects(() => updateOtp("a@b.com", "LOGIN", { isVerified: true }), { statusCode: 503 });

  const mockRedis = createAtomicOtpRedisMock(
    new Map([
      [
        "otp:REGISTER:expired@example.com",
        { value: JSON.stringify({ otpHash: "h", attempts: 0, isVerified: false }), ttlMs: 0 },
      ],
      [
        "otp:REGISTER:valid@example.com",
        { value: JSON.stringify({ otpHash: "h", attempts: 1, isVerified: false }), ttlMs: 240000 },
      ],
    ]),
  );
  redisClient = mockRedis.client;

  assert.equal(await incrementOtpAttempts("missing@example.com", "REGISTER"), null);
  assert.equal(await incrementOtpAttempts("expired@example.com", "REGISTER"), null);
  assert.equal(await markOtpVerified("expired@example.com", "REGISTER"), null);

  const verified = await markOtpVerified("valid@example.com", "REGISTER");
  assert.equal(verified.isVerified, true);
  assert.equal(verified.attempts, 1);
  assert.equal(mockRedis.store.get("otp:REGISTER:valid@example.com").ttlMs, 240000);
});

test("F-16: refreshTokenRedis enforces expiry in catch fallback and returns numeric TTL", async (t) => {
  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, "now", () => fakeNow);

  envState.REDIS_ENABLED = false;
  redisClient = null;
  assert.equal(await getRefreshTokenTtl("user-disabled"), -2);
  await storeRefreshToken("user-disabled", "tok-disabled");
  assert.equal(await getRefreshToken("user-disabled"), null);

  envState.REDIS_ENABLED = true;
  redisClient = {
    isOpen: true,
    set: async () => {
      throw new Error("Redis write failure");
    },
    get: async () => {
      throw new Error("Redis read failure");
    },
    ttl: async () => {
      throw new Error("Redis ttl failure");
    },
    del: async () => 1,
  };

  await storeRefreshToken("user-1", "fallback-token-1");

  // Unexpired fallback token is returned and reports positive numeric TTL
  assert.equal(await getRefreshToken("user-1"), "fallback-token-1");
  assert.equal(await isRefreshTokenValid("user-1", "fallback-token-1"), true);
  const ttlBeforeExpiry = await getRefreshTokenTtl("user-1");
  assert.equal(typeof ttlBeforeExpiry, "number");
  assert.equal(ttlBeforeExpiry, REFRESH_TOKEN_TTL);

  // Advance clock past REFRESH_TOKEN_TTL -> fallback token must be rejected even in catch path
  fakeNow += REFRESH_TOKEN_TTL * 1000 + 1;

  assert.equal(await getRefreshToken("user-1"), null);
  assert.equal(await isRefreshTokenValid("user-1", "fallback-token-1"), false);
  assert.equal(await getRefreshTokenTtl("user-1"), -2);

  // When Redis is closed with REDIS_ENABLED=true and no valid fallback entry exists, getRefreshTokenTtl throws 503
  redisClient = null;
  await assert.rejects(() => getRefreshTokenTtl("user-1"), { statusCode: 503 });

  await deleteRefreshToken("user-1");
});
