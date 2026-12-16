import { getRedisClient } from "../config/redis.config.js";
import logger from "../config/logger.config.js";
import ApiError from "../utils/apiError.util.js";

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const MAX_MEMORY_KEYS = 10_000;

// Atomic increment + TTL assignment on first hit to prevent orphaned keys without expiry.
const RATE_LIMIT_LUA = `
  local current = redis.call("INCR", KEYS[1])
  if current == 1 then
    redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[1]))
  end
  local ttl = redis.call("PTTL", KEYS[1])
  return { current, ttl }
`;

const getClientIp = (req) => {
  const raw = req.ip || req.socket?.remoteAddress || "unknown";
  return String(raw).replace(/^::ffff:/, "");
};

const getNormalizedEmail = (req) => {
  const email = req.body?.email;
  return typeof email === "string" && email.trim()
    ? email.trim().toLowerCase()
    : "";
};

const consumeMemoryWindow = (store, key, windowMs, now) => {
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    if (store.size >= MAX_MEMORY_KEYS) {
      for (const [entryKey, entry] of store.entries()) {
        if (entry.resetAt <= now) store.delete(entryKey);
      }
      if (store.size >= MAX_MEMORY_KEYS) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
    }
    const fresh = { count: 1, resetAt: now + windowMs };
    store.set(key, fresh);
    return { count: 1, ttlMs: windowMs };
  }

  existing.count += 1;
  return { count: existing.count, ttlMs: Math.max(1, existing.resetAt - now) };
};

/**
 * Creates a Redis-backed fixed-window rate limiter middleware with an
 * in-memory fallback when Redis is disabled or temporarily unavailable.
 */
export const createRateLimiter = ({
  keyPrefix = "rl",
  windowMs = DEFAULT_WINDOW_MS,
  max = 10,
  message = "Too many requests. Please try again later.",
  keyGenerator = (req) => getClientIp(req),
  redisClientProvider = getRedisClient,
} = {}) => {
  const memoryStore = new Map();

  return async (req, res, next) => {
    const identifier = String(keyGenerator(req) || getClientIp(req));
    const redisKey = `${keyPrefix}:${identifier}`;
    let count;
    let ttlMs = windowMs;

    try {
      const redis = redisClientProvider?.();
      if (redis?.isOpen) {
        const result = await redis.eval(RATE_LIMIT_LUA, {
          keys: [redisKey],
          arguments: [String(windowMs)],
        });
        count = Number(result?.[0] || 1);
        const rawTtl = Number(result?.[1]);
        ttlMs = Number.isFinite(rawTtl) && rawTtl > 0 ? rawTtl : windowMs;
      } else {
        ({ count, ttlMs } = consumeMemoryWindow(memoryStore, redisKey, windowMs, Date.now()));
      }
    } catch (error) {
      logger.warn("Rate limiter Redis error; falling back to in-memory store", {
        keyPrefix,
        message: error.message,
      });
      ({ count, ttlMs } = consumeMemoryWindow(memoryStore, redisKey, windowMs, Date.now()));
    }

    const remaining = Math.max(0, max - count);
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil(ttlMs / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return next(new ApiError(429, message, "RATE_LIMIT_EXCEEDED"));
    }

    return next();
  };
};

const ipAndEmailKey = (req) => {
  const ip = getClientIp(req);
  const email = getNormalizedEmail(req);
  return email ? `${ip}:${email}` : ip;
};

export const loginRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:login",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many login attempts. Please try again in 15 minutes.",
  keyGenerator: ipAndEmailKey,
});

export const otpRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:otp",
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many OTP requests. Please try again in 15 minutes.",
  keyGenerator: ipAndEmailKey,
});

export const otpVerifyRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:otp-verify",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many verification attempts. Please try again in 15 minutes.",
  keyGenerator: ipAndEmailKey,
});

export const refreshTokenRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:refresh",
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many token refresh requests. Please try again later.",
  keyGenerator: getClientIp,
});

export const uploadRateLimiter = createRateLimiter({
  keyPrefix: "rl:upload:cloudinary",
  windowMs: 20 * 60 * 1000,
  max: 15,
  message: "Too many file upload requests. Please try again in 20 minutes.",
  keyGenerator: (req) => {
    const userId = req.user?.id || req.user?._id;
    return userId ? String(userId) : getClientIp(req);
  },
});

export const signupRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:signup",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many signup attempts. Please try again later.",
  keyGenerator: ipAndEmailKey,
});
