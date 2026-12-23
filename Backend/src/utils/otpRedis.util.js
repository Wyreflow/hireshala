import ApiError from "./apiError.util.js";
import { getRedisClient } from "../config/redis.config.js";
import { OTP_PURPOSE } from "../constants/otp.constant.js";

const OTP_TTL = 5 * 60; // 5 minutes for other OTP purposes
const REGISTER_OTP_TTL = 10 * 60; // 10 minutes for registration
const FORGOT_PASSWORD_OTP_TTL = 10 * 60;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;

/**
 * Generate a unique Redis key for an OTP.
 *
 * Example:
 * otp:REGISTER:user@gmail.com
 */
const getOtpKey = (email, purpose) => {
  return `otp:${purpose}:${email.toLowerCase().trim()}`;
};

/**
 * Store OTP data in Redis with a purpose-specific TTL.
 */
export const storeOtp = async ({
  email,
  purpose,
  otpHash,
  attempts = 0,
  isVerified = false,
}) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    throw new ApiError(503, "Redis service is unavailable");
  }

  const key = getOtpKey(email, purpose);

  const otpData = {
    otpHash,
    attempts,
    isVerified,
  };

  await redis.set(key, JSON.stringify(otpData), {
    EX:
      purpose === OTP_PURPOSE.REGISTER
        ? REGISTER_OTP_TTL
        : purpose === OTP_PURPOSE.FORGOT_PASSWORD
          ? FORGOT_PASSWORD_OTP_TTL
          : OTP_TTL,
  });

  return true;
};

/**
 * Get OTP data from Redis.
 *
 * Returns null if OTP does not exist
 * or has already expired.
 */
export const getOtp = async (email, purpose) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    throw new ApiError(503, "Redis service is unavailable");
  }

  const key = getOtpKey(email, purpose);

  const otpData = await redis.get(key);

  if (!otpData) {
    return null;
  }

  return JSON.parse(otpData);
};

const UPDATE_OTP_LUA = `
  local value = redis.call("GET", KEYS[1])
  if not value then
    return nil
  end
  local ttl = redis.call("PTTL", KEYS[1])
  if ttl <= 0 then
    return nil
  end
  local ok, otpData = pcall(cjson.decode, value)
  if not ok or type(otpData) ~= "table" then
    return nil
  end
  local patchOk, patch = pcall(cjson.decode, ARGV[1])
  if not patchOk or type(patch) ~= "table" then
    return nil
  end
  for k, v in pairs(patch) do
    otpData[k] = v
  end
  local encoded = cjson.encode(otpData)
  redis.call("SET", KEYS[1], encoded, "PX", ttl)
  return encoded
`;

const INCREMENT_OTP_ATTEMPTS_LUA = `
  local value = redis.call("GET", KEYS[1])
  if not value then
    return nil
  end
  local ttl = redis.call("PTTL", KEYS[1])
  if ttl <= 0 then
    return nil
  end
  local ok, otpData = pcall(cjson.decode, value)
  if not ok or type(otpData) ~= "table" then
    return nil
  end
  otpData.attempts = (tonumber(otpData.attempts) or 0) + 1
  local encoded = cjson.encode(otpData)
  redis.call("SET", KEYS[1], encoded, "PX", ttl)
  return encoded
`;

const getOpenRedisOrThrow = () => {
  const redis = getRedisClient();
  if (!redis?.isOpen) {
    throw new ApiError(503, "Redis service is unavailable");
  }
  return redis;
};

/**
 * Update OTP data atomically in Redis while preserving the remaining TTL.
 */
export const updateOtp = async (
  email,
  purpose,
  data,
) => {
  const redis = getOpenRedisOrThrow();
  const key = getOtpKey(email, purpose);

  const updatedRaw = await redis.eval(UPDATE_OTP_LUA, {
    keys: [key],
    arguments: [JSON.stringify(data || {})],
  });

  if (!updatedRaw) {
    return null;
  }

  return JSON.parse(updatedRaw);
};

/**
 * Atomically increment OTP failed-attempt counter while preserving TTL.
 */
export const incrementOtpAttempts = async (
  email,
  purpose,
) => {
  const redis = getOpenRedisOrThrow();
  const key = getOtpKey(email, purpose);

  const updatedRaw = await redis.eval(INCREMENT_OTP_ATTEMPTS_LUA, {
    keys: [key],
    arguments: [],
  });

  if (!updatedRaw) {
    return null;
  }

  return JSON.parse(updatedRaw);
};

/**
 * Check whether maximum OTP attempts
 * have been reached.
 */
export const hasExceededOtpAttempts = async (
  email,
  purpose,
) => {
  const otpData = await getOtp(email, purpose);

  if (!otpData) {
    return false;
  }

  return otpData.attempts >= MAX_OTP_ATTEMPTS;
};

/**
 * Mark OTP as verified.
 */
export const markOtpVerified = async (
  email,
  purpose,
) => {
  return await updateOtp(
    email,
    purpose,
    {
      isVerified: true,
    },
  );
};

/**
 * Delete OTP from Redis.
 */
export const deleteOtp = async (
  email,
  purpose,
) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    throw new ApiError(503, "Redis service is unavailable");
  }

  const key = getOtpKey(email, purpose);

  await redis.del(key);

  return true;
};

export const consumeVerifiedOtps = async (emailPurposePairs) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    throw new ApiError(503, "Redis service is unavailable");
  }

  const keys = emailPurposePairs.map(({ email, purpose }) =>
    getOtpKey(email, purpose)
  );
  const result = await redis.eval(
    `
      for _, key in ipairs(KEYS) do
        local value = redis.call("GET", key)
        if not value then
          return 0
        end
        local ok, otpData = pcall(cjson.decode, value)
        if not ok or not otpData.isVerified then
          return 0
        end
      end
      redis.call("DEL", unpack(KEYS))
      return 1
    `,
    { keys, arguments: [] }
  );

  return result === 1;
};

/**
 * Get remaining OTP TTL in seconds.
 */
export const getOtpTtl = async (
  email,
  purpose,
) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    throw new ApiError(503, "Redis service is unavailable");
  }

  const key = getOtpKey(email, purpose);

  return await redis.ttl(key);
};

const getCooldownKey = (email, purpose) => {
  return `otp:cooldown:${purpose}:${email.toLowerCase().trim()}`;
};

const CONSUME_OTP_LUA = `
  local value = redis.call("GET", KEYS[1])
  if not value then
    return nil
  end
  local ok, otpData = pcall(cjson.decode, value)
  if not ok or type(otpData) ~= "table" then
    return nil
  end
  if (tonumber(otpData.attempts) or 0) >= tonumber(ARGV[1]) then
    return nil
  end
  redis.call("DEL", KEYS[1])
  return value
`;

/**
 * Atomically consume an OTP record if it exists and has not exceeded maxAttempts.
 * Guarantees single-use even under concurrent verification requests.
 */
export const consumeOtp = async (
  email,
  purpose,
  maxAttempts = MAX_OTP_ATTEMPTS,
) => {
  const redis = getOpenRedisOrThrow();
  const key = getOtpKey(email, purpose);

  const consumedRaw = await redis.eval(CONSUME_OTP_LUA, {
    keys: [key],
    arguments: [String(maxAttempts)],
  });

  if (!consumedRaw) {
    return null;
  }

  return JSON.parse(consumedRaw);
};

/**
 * Atomically acquire a resend cooldown lock in Redis.
 * Returns true if acquired, false if cooldown is still active.
 */
export const acquireOtpResendCooldown = async (
  email,
  purpose,
  cooldownSeconds = OTP_RESEND_COOLDOWN_SECONDS,
) => {
  const redis = getOpenRedisOrThrow();
  const key = getCooldownKey(email, purpose);
  const result = await redis.set(key, "1", {
    EX: cooldownSeconds,
    NX: true,
  });
  return result === "OK" || result === true;
};

/**
 * Release resend cooldown lock (e.g. when email delivery fails).
 */
export const releaseOtpResendCooldown = async (email, purpose) => {
  const redis = getOpenRedisOrThrow();
  const key = getCooldownKey(email, purpose);
  await redis.del(key);
  return true;
};

export { OTP_TTL, OTP_RESEND_COOLDOWN_SECONDS, MAX_OTP_ATTEMPTS };
