import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.REDIS_ENABLED = "true";
process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const state = {
  redis: null,
  stored: new Map(),
  setCalls: [],
};

mock.module(new URL("../src/config/redis.config.js", import.meta.url).href, {
  namedExports: {
    getRedisClient: () => state.redis,
  },
});

const {
  getRefreshToken,
  getRefreshTokenTtl,
  storeRefreshToken,
  REFRESH_TOKEN_TTL,
} = await import("../src/utils/refreshTokenRedis.util.js");

const useRedis = () => {
  state.redis = {
    isOpen: true,
    async set(key, token, options) {
      state.setCalls.push([key, token, options]);
      state.stored.set(key, token);
      return "OK";
    },
    async get(key) {
      return state.stored.get(key) || null;
    },
    async ttl() {
      return -1;
    },
    async del(key) {
      return state.stored.delete(key) ? 1 : 0;
    },
  };
};

test.beforeEach(() => {
  state.redis = null;
  state.stored = new Map();
  state.setCalls = [];
});

test("persistent refresh tokens have no Redis expiration and report an infinite TTL", async () => {
  useRedis();

  await storeRefreshToken("student-1", "persistent-token", {
    persistent: true,
  });

  assert.deepEqual(state.setCalls, [
    ["auth:refresh-token:student-1", "persistent-token", undefined],
  ]);
  assert.equal(await getRefreshToken("student-1"), "persistent-token");
  assert.equal(await getRefreshTokenTtl("student-1"), -1);
});

test("non-student refresh tokens keep the existing seven-day Redis TTL", async () => {
  useRedis();

  await storeRefreshToken("recruiter-1", "temporary-token");

  assert.deepEqual(state.setCalls, [
    [
      "auth:refresh-token:recruiter-1",
      "temporary-token",
      { EX: REFRESH_TOKEN_TTL },
    ],
  ]);
});

test("persistent student refresh tokens work with the in-memory fallback when Redis is unavailable", async () => {
  await storeRefreshToken("student-memory", "memory-token", {
    persistent: true,
  });

  assert.equal(await getRefreshToken("student-memory"), "memory-token");
  assert.equal(await getRefreshTokenTtl("student-memory"), -1);
});
