import { getRedisClient } from "../../../config/redis.config.js";
import logger from "../../../config/logger.config.js";

/**
 * Small Redis helpers for the internship module.
 * Everything here is optional: if Redis is off or fails, the caller just does
 * the work without a cache / without a lock.
 */

const PREFIX = "internship:";
const PUBLIC_LIST_VERSION_KEY = `${PREFIX}public-list-version`;
const PUBLIC_DETAIL_VERSION_KEY = `${PREFIX}public-detail-version`;
export const PUBLIC_CACHE_TTL_SECONDS = 60;
const DEFAULT_REDIS_OP_TIMEOUT_MS = 300;
const DEFAULT_MAX_CACHE_BYTES = 4 * 1024 * 1024;

let testClient = null;
const inFlightLoads = new Map();
let cacheGeneration = 0;

/** Tests only: use a fake Redis. */
export const setCacheClientForTests = (fake) => {
  testClient = fake;
  inFlightLoads.clear();
  cacheGeneration += 1;
};

const client = () => {
  const redis = testClient || getRedisClient();
  if (!redis?.isOpen) return null;
  if (typeof redis.isReady === "boolean" && !redis.isReady) return null;
  return redis;
};

const withTimeout = (promise, timeoutMs = DEFAULT_REDIS_OP_TIMEOUT_MS) => {
  if (!timeoutMs || timeoutMs <= 0) return promise;
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Internship Redis cache timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
};

export const cacheKey = (name, params = {}) => {
  const sorted = Object.keys(params)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => [key, params[key]]);

  return `${PREFIX}${name}:${JSON.stringify(sorted)}`;
};

export const publicListCacheKey = async (params = {}) => {
  const redis = client();
  if (!redis) return null;

  try {
    const version = (await withTimeout(redis.get(PUBLIC_LIST_VERSION_KEY))) || "0";
    return cacheKey("public-list", { ...params, cacheVersion: version });
  } catch (error) {
    logger.warn("Internship public-list cache version read failed", {
      message: error.message,
    });
    return null;
  }
};

export const publicDetailCacheKey = async (internshipId) => {
  const redis = client();
  if (!redis) return null;

  try {
    const version = (await withTimeout(redis.get(PUBLIC_DETAIL_VERSION_KEY))) || "0";
    return cacheKey("public-detail", { id: String(internshipId), cacheVersion: version });
  } catch (error) {
    logger.warn("Internship public-detail cache version read failed", {
      message: error.message,
    });
    return null;
  }
};

export const invalidatePublicListCache = async () => {
  cacheGeneration += 1;
  inFlightLoads.clear();

  const redis = client();
  if (!redis) return;

  try {
    await withTimeout(
      Promise.all([
        redis.incr(PUBLIC_LIST_VERSION_KEY),
        redis.incr(PUBLIC_DETAIL_VERSION_KEY),
      ])
    );
  } catch (error) {
    logger.warn("Internship public-list cache invalidation failed", {
      message: error.message,
    });
  }
};

/** Return the cached value, or run `load` (single-flight coalesced), cache it briefly and return it. */
export const cached = async (
  key,
  load,
  ttl = PUBLIC_CACHE_TTL_SECONDS,
  { cacheNullish = true } = {}
) => {
  const redis = client();
  const startGen = cacheGeneration;

  if (redis && key) {
    try {
      const hit = await withTimeout(redis.get(key));
      if (hit) return JSON.parse(hit);
    } catch (error) {
      logger.warn("Internship cache read failed", { message: error.message });
    }
  }

  if (key) {
    const existingLoad = inFlightLoads.get(key);
    if (existingLoad && existingLoad.generation === startGen) {
      return existingLoad.promise;
    }
  }

  const loadPromise = (async () => {
    const value = await load();
    const shouldCache = cacheNullish || (value !== null && value !== undefined);

    if (redis && key && shouldCache && cacheGeneration === startGen) {
      try {
        const serialized = JSON.stringify(value);
        if (Buffer.byteLength(serialized, "utf8") <= DEFAULT_MAX_CACHE_BYTES) {
          await withTimeout(redis.set(key, serialized, { EX: ttl }));
        }
      } catch (error) {
        logger.warn("Internship cache write failed", { message: error.message });
      }
    }

    return value;
  })().finally(() => {
    if (key) {
      const active = inFlightLoads.get(key);
      if (active && active.promise === loadPromise) {
        inFlightLoads.delete(key);
      }
    }
  });

  if (key) {
    inFlightLoads.set(key, { generation: startGen, promise: loadPromise });
  }
  return loadPromise;
};

/**
 * Run `task` only if no other server copy is running it right now.
 * Without Redis there is nothing to coordinate, so it just runs.
 * Returns { ran: boolean, result }.
 */
export const withLock = async (name, ttlSeconds, task) => {
  const redis = client();

  if (!redis) return { ran: true, result: await task() };

  const key = `${PREFIX}lock:${name}`;
  let acquired;

  try {
    acquired = await redis.set(key, String(process.pid), { NX: true, EX: ttlSeconds });
  } catch (error) {
    logger.warn("Internship lock failed, running without it", { message: error.message });
    return { ran: true, result: await task() };
  }

  if (!acquired) return { ran: false, result: null };

  // The lock expires by itself, so a crashed copy cannot block the others for long.
  return { ran: true, result: await task() };
};
