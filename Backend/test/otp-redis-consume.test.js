import assert from "node:assert/strict";
import test, { mock } from "node:test";

let redisClient = null;

mock.module(new URL("../src/config/redis.config.js", import.meta.url).href, {
  namedExports: {
    getRedisClient: () => redisClient,
  },
});

const { consumeVerifiedOtps, storeOtp } = await import("../src/utils/otpRedis.util.js");

test("storeOtp gives forgot-password OTPs ten minutes and keeps other OTPs at five", async () => {
  const expirations = [];
  redisClient = {
    isOpen: true,
    set: async (_key, _value, options) => {
      expirations.push(options.EX);
    },
  };

  await storeOtp({
    email: "candidate@example.com",
    purpose: "FORGOT_PASSWORD",
    otpHash: "reset-hash",
  });
  await storeOtp({
    email: "candidate@example.com",
    purpose: "CHANGE_EMAIL",
    otpHash: "change-hash",
  });

  assert.deepEqual(expirations, [600, 300]);
});

test("consumeVerifiedOtps rejects when Redis is unavailable", async () => {
  redisClient = null;

  await assert.rejects(
    consumeVerifiedOtps([{ email: "current@example.com", purpose: "CHANGE_EMAIL_CURRENT" }]),
    { statusCode: 503 },
  );
});

test("consumeVerifiedOtps atomically consumes normalized keys only on success", async () => {
  let evalArgs;
  redisClient = {
    isOpen: true,
    eval: async (script, options) => {
      evalArgs = { script, options };
      return 1;
    },
  };

  const result = await consumeVerifiedOtps([
    { email: " Current@Example.com ", purpose: "CHANGE_EMAIL_CURRENT" },
    { email: "New@Example.com", purpose: "CHANGE_EMAIL" },
  ]);

  assert.equal(result, true);
  assert.deepEqual(evalArgs.options.keys, [
    "otp:CHANGE_EMAIL_CURRENT:current@example.com",
    "otp:CHANGE_EMAIL:new@example.com",
  ]);
  assert.match(evalArgs.script, /otpData\.isVerified/);
  assert.match(evalArgs.script, /redis\.call\("DEL", unpack\(KEYS\)\)/);
});

test("consumeVerifiedOtps reports when the Redis script finds an unverified or missing OTP", async () => {
  redisClient = {
    isOpen: true,
    eval: async () => 0,
  };

  assert.equal(
    await consumeVerifiedOtps([{ email: "new@example.com", purpose: "CHANGE_EMAIL" }]),
    false,
  );
});
