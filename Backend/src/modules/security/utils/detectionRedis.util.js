import { getRedisClient } from "../../../config/redis.config.js";
import logger from "../../../config/logger.config.js";

const MAX_MEMORY_ENTRIES = 5000;
export const GRACE_REDIS_TIMEOUT_MS = 200;

const runGraceRedisWithTimeout = async (
  redisOperationPromise,
  timeoutMs = GRACE_REDIS_TIMEOUT_MS,
) => {
  const safePromise = Promise.resolve(redisOperationPromise);
  // Attach rejection handling immediately so late Redis errors after timeout never become unhandled.
  safePromise.catch(() => {});

  const boundedMs = Math.max(1, Number(timeoutMs) || GRACE_REDIS_TIMEOUT_MS);
  let timerId = null;

  try {
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        const timeoutErr = new Error(`Redis grace command timed out after ${boundedMs}ms`);
        timeoutErr.code = "REDIS_GRACE_TIMEOUT";
        reject(timeoutErr);
      }, boundedMs);
      timerId.unref?.();
    });

    return await Promise.race([safePromise, timeoutPromise]);
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }
};

const INCR_WITH_EXPIRE_LUA = `
  local current = redis.call("INCR", KEYS[1])
  if current == 1 then
    redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[1]))
  end
  local ttl = redis.call("PTTL", KEYS[1])
  return { current, ttl }
`;

const SADD_WITH_EXPIRE_LUA = `
  local added = redis.call("SADD", KEYS[1], ARGV[1])
  local ttl = redis.call("PTTL", KEYS[1])
  if ttl < 0 then
    redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[2]))
  end
  local card = redis.call("SCARD", KEYS[1])
  return { card, added }
`;

const memoryCounters = new Map();
const memorySets = new Map();
const memoryValues = new Map();

const pruneExpiredMap = (map, now) => {
  for (const [k, v] of map.entries()) {
    if (v.expiresAt <= now) map.delete(k);
  }
  while (map.size >= MAX_MEMORY_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
};

export const isDetectionRedisReady = (redis) =>
  Boolean(redis && redis.isOpen === true && redis.isReady !== false);

export const resetDetectionMemoryFallbackForTest = () => {
  memoryCounters.clear();
  memorySets.clear();
  memoryValues.clear();
};

export const getDetectionMemoryStats = () => ({
  counters: memoryCounters.size,
  sets: memorySets.size,
  values: memoryValues.size,
});

export const incrementDetectionCounter = async (
  key,
  windowSeconds,
  { redisClientProvider = getRedisClient } = {},
) => {
  const windowMs = Math.max(1000, Number(windowSeconds) * 1000);
  const now = Date.now();

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      const result = await redis.eval(INCR_WITH_EXPIRE_LUA, {
        keys: [key],
        arguments: [String(windowMs)],
      });
      return {
        count: Number(result?.[0] || 1),
        ttlMs: Number(result?.[1] > 0 ? result[1] : windowMs),
        backend: "redis",
      };
    }
  } catch (error) {
    logger.warn("Detection counter Redis error; using bounded memory fallback", {
      message: error?.message,
    });
  }

  const existing = memoryCounters.get(key);
  if (!existing || existing.expiresAt <= now) {
    pruneExpiredMap(memoryCounters, now);
    memoryCounters.set(key, { count: 1, expiresAt: now + windowMs });
    return { count: 1, ttlMs: windowMs, backend: "memory" };
  }
  existing.count += 1;
  return {
    count: existing.count,
    ttlMs: Math.max(1, existing.expiresAt - now),
    backend: "memory",
  };
};

export const getDetectionCounter = async (
  key,
  { redisClientProvider = getRedisClient } = {},
) => {
  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      const raw = await redis.get(key);
      return raw ? Number(raw) || 0 : 0;
    }
  } catch {
    // Fall back to memory map
  }

  const existing = memoryCounters.get(key);
  if (!existing || existing.expiresAt <= Date.now()) {
    memoryCounters.delete(key);
    return 0;
  }
  return existing.count;
};

export const clearDetectionKey = async (
  key,
  { redisClientProvider = getRedisClient } = {},
) => {
  memoryCounters.delete(key);
  memorySets.delete(key);
  memoryValues.delete(key);

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      await redis.del(key);
    }
  } catch {
    // Ignore non-fatal cleanup error
  }
};

export const addToDetectionSet = async (
  key,
  member,
  windowSeconds,
  { redisClientProvider = getRedisClient } = {},
) => {
  const windowMs = Math.max(1000, Number(windowSeconds) * 1000);
  const now = Date.now();
  const strMember = String(member);

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      const result = await redis.eval(SADD_WITH_EXPIRE_LUA, {
        keys: [key],
        arguments: [strMember, String(windowMs)],
      });
      return {
        cardinality: Number(result?.[0] || 0),
        added: Number(result?.[1] || 0) === 1,
        backend: "redis",
      };
    }
  } catch (error) {
    logger.warn("Detection set Redis error; using bounded memory fallback", {
      message: error?.message,
    });
  }

  let entry = memorySets.get(key);
  if (!entry || entry.expiresAt <= now) {
    pruneExpiredMap(memorySets, now);
    entry = { members: new Set(), expiresAt: now + windowMs };
    memorySets.set(key, entry);
  }
  const before = entry.members.size;
  if (entry.members.size < 100) {
    entry.members.add(strMember);
  }
  return {
    cardinality: entry.members.size,
    added: entry.members.size > before,
    backend: "memory",
  };
};

export const acquireDetectionDedup = async (
  key,
  cooldownSeconds,
  { redisClientProvider = getRedisClient } = {},
) => {
  const ttlSec = Math.max(1, Number(cooldownSeconds));
  const now = Date.now();

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      const result = await redis.set(key, "1", { EX: ttlSec, NX: true });
      return result === "OK";
    }
  } catch {
    // Fall back to memory map
  }

  const existing = memoryValues.get(key);
  if (existing && existing.expiresAt > now) {
    return false;
  }
  pruneExpiredMap(memoryValues, now);
  memoryValues.set(key, { value: "1", expiresAt: now + ttlSec * 1000 });
  return true;
};

export const setGraceValue = async (
  key,
  value,
  ttlSeconds,
  { redisClientProvider = getRedisClient, redisTimeoutMs = GRACE_REDIS_TIMEOUT_MS } = {},
) => {
  const ttlSec = Math.max(1, Number(ttlSeconds));
  const serialized = JSON.stringify(value);
  const now = Date.now();

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      await runGraceRedisWithTimeout(
        redis.set(key, serialized, { EX: ttlSec }),
        redisTimeoutMs,
      );
      return true;
    }
  } catch (error) {
    if (error?.code === "REDIS_GRACE_TIMEOUT") {
      logger.warn("Detection grace Redis write timed out; using bounded memory fallback", {
        message: error.message,
      });
    }
    // Fall back to memory map
  }

  pruneExpiredMap(memoryValues, now);
  memoryValues.set(key, { value: serialized, expiresAt: now + ttlSec * 1000 });
  return true;
};

export const getGraceValue = async (
  key,
  { redisClientProvider = getRedisClient, redisTimeoutMs = GRACE_REDIS_TIMEOUT_MS } = {},
) => {
  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis)) {
      const raw = await runGraceRedisWithTimeout(
        redis.get(key),
        redisTimeoutMs,
      );
      return raw ? JSON.parse(raw) : null;
    }
  } catch (error) {
    if (error?.code === "REDIS_GRACE_TIMEOUT") {
      logger.warn("Detection grace Redis read timed out; using bounded memory fallback", {
        message: error.message,
      });
    }
    // Fall back to memory map
  }

  const existing = memoryValues.get(key);
  if (!existing || existing.expiresAt <= Date.now()) {
    memoryValues.delete(key);
    return null;
  }
  try {
    return JSON.parse(existing.value);
  } catch {
    return null;
  }
};
