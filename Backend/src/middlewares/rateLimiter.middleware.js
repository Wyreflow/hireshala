import { getRedisClient } from "../config/redis.config.js";
import logger from "../config/logger.config.js";
import ApiError from "../utils/apiError.util.js";
import { detectOtpSendEvent } from "../modules/security/services/authThreatDetection.service.js";

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const MAX_MEMORY_KEYS = 10_000;
const REDIS_EVAL_TIMEOUT_MS = 300;

const withTimeout = (promise, timeoutMs = REDIS_EVAL_TIMEOUT_MS) => {
  if (!timeoutMs || timeoutMs <= 0) return promise;
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Rate limiter Redis call timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
};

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
const getUserOrIpKey = (req) => {
  const userId = req.user?.id || req.user?._id;
  return userId ? String(userId) : getClientIp(req);
};

export const createRateLimiter = ({
  keyPrefix = "rl",
  windowMs = DEFAULT_WINDOW_MS,
  max = 10,
  message = "Too many requests. Please try again later.",
  keyGenerator = (req) => getClientIp(req),
  skip = null,
  onLimitExceeded = null,
  redisClientProvider = getRedisClient,
} = {}) => {
  const memoryStore = new Map();

  return async (req, res, next) => {
    if (skip?.(req)) {
      return next();
    }

    const identifier = String(keyGenerator(req) || getClientIp(req));
    const redisKey = `${keyPrefix}:${identifier}`;
    let count;
    let ttlMs = windowMs;

    try {
      const redis = redisClientProvider?.();
      if (redis?.isOpen) {
        const result = await withTimeout(
          redis.eval(RATE_LIMIT_LUA, {
            keys: [redisKey],
            arguments: [String(windowMs)],
          }),
          REDIS_EVAL_TIMEOUT_MS
        );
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
      if (typeof onLimitExceeded === "function") {
        Promise.resolve(onLimitExceeded(req, { count, max, ttlMs })).catch(() => {});
      }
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
  onLimitExceeded: async (req) => {
    const email = req.body?.email;
    const phone = req.body?.phone;
    const isPhone = !email && Boolean(phone);
    await detectOtpSendEvent({
      identifier: isPhone ? phone : email,
      isPhone,
      purpose: req.body?.purpose || "OTP_RATE_LIMITED",
      outcome: "RATE_LIMITED",
      requestMeta: {
        requestId: req.headers?.["x-request-id"],
        ipAddress: req.ip,
        userAgent: req.headers?.["user-agent"],
        origin: req.headers?.origin,
        path: req.originalUrl || req.path,
        method: req.method,
      },
    });
  },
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
  keyGenerator: getUserOrIpKey,
});

export const signupRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:signup",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many signup attempts. Please try again later.",
  keyGenerator: ipAndEmailKey,
});

export const recruiterEnquiryRateLimiter = createRateLimiter({
  keyPrefix: "rl:public:recruiter-enquiry",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many recruiter enquiries. Please try again later.",
  keyGenerator: getClientIp,
});

export const globalApiRateLimiter = createRateLimiter({
  keyPrefix: "rl:global:api",
  windowMs: 15 * 60 * 1000,
  max: 600,
  message: "Too many requests from this IP. Please try again later.",
  keyGenerator: getClientIp,
  skip: (req) => {
    const path = req.path || "";
    return path.endsWith("/events/stream") || path.endsWith("/session-events");
  },
});

export const googleLoginRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:google",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many Google login attempts. Please try again in 15 minutes.",
  keyGenerator: getClientIp,
});

export const credentialMutationRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:credential",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many credential update attempts. Please try again in 15 minutes.",
  keyGenerator: (req) => `${getUserOrIpKey(req)}:${req.path || ""}`,
});

export const publicEnquiryRateLimiter = createRateLimiter({
  keyPrefix: "rl:public:enquiry",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many enquiry submissions. Please try again later.",
  keyGenerator: (req) => `${getUserOrIpKey(req)}:${req.baseUrl || ""}${req.path || ""}`,
});

export const jobEventRateLimiter = createRateLimiter({
  keyPrefix: "rl:analytics:job-events",
  windowMs: 60 * 1000,
  max: 300,
  message: "Too many event tracking requests. Please try again shortly.",
  keyGenerator: getClientIp,
});

export const publicReadRateLimiter = createRateLimiter({
  keyPrefix: "rl:public:read",
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many requests. Please try again shortly.",
  keyGenerator: (req) => `${getClientIp(req)}:${req.baseUrl || ""}`,
});
