import crypto from "node:crypto";
import { getRedisClient } from "../config/redis.config.js";
import logger from "../config/logger.config.js";

export const CACHE_KEYS = Object.freeze({
  PROGRAM_PRICING_PUBLIC: "cache:v1:program-pricing:public",
  COMPANY_HOMEPAGE_LOGOS: "cache:v1:company:homepage-logos",
  COMPANY_WEBSITE_LOGOS: "cache:v1:company:website-logos",
  COMPANY_ALL_LOGOS: "cache:v1:company:all-logos",
  JOB_PUBLIC_LIST_NAMESPACE: "cache:v1:jobs:public-list",
  JOB_PUBLIC_DETAIL_NAMESPACE: "cache:v1:jobs:public-detail",
  JOB_PUBLIC_FILTERS: "cache:v1:jobs:public-filters",
});

export const CACHE_TTLS = Object.freeze({
  PROGRAM_PRICING_SECONDS: 60,
  HOMEPAGE_LOGOS_SECONDS: 120,
  WEBSITE_LOGOS_SECONDS: 60,
  ALL_LOGOS_SECONDS: 60,
  JOB_PUBLIC_LIST_SECONDS: 60,
  JOB_PUBLIC_DETAIL_SECONDS: 60,
  JOB_PUBLIC_FILTERS_SECONDS: 60,
});

const DEFAULT_REDIS_OP_TIMEOUT_MS = 300;
const DEFAULT_MAX_CACHE_BYTES = 4 * 1024 * 1024; // 4 MB safety cap
const VERSION_SUFFIX = ":ver";

let testClient = null;
const inFlightLoads = new Map();
const keyGenerations = new Map();
const metrics = {
  hits: 0,
  misses: 0,
  invalidations: 0,
  fallbacks: 0,
};

/** Tests only: inject a mock or fake Redis client. */
export const setCacheClientForTests = (fakeClient) => {
  testClient = fakeClient;
};

export const resetCacheStateForTests = () => {
  inFlightLoads.clear();
  keyGenerations.clear();
  metrics.hits = 0;
  metrics.misses = 0;
  metrics.invalidations = 0;
  metrics.fallbacks = 0;
};

export const getCacheMetrics = () => ({ ...metrics });

export const getVersionKey = (key) => `${key}${VERSION_SUFFIX}`;
export const getVersionedCacheKey = (key, version = "0") => `${key}:v${version}`;

const getActiveRedisClient = () => {
  const redis = testClient || getRedisClient();

  if (!redis?.isOpen) return null;

  if (typeof redis.isReady === "boolean" && !redis.isReady) {
    return null;
  }

  return redis;
};

const getGeneration = (key) => keyGenerations.get(key) || 0;

const bumpGeneration = (key) => {
  const next = getGeneration(key) + 1;
  keyGenerations.set(key, next);
  return next;
};

const withTimeout = (promise, timeoutMs = DEFAULT_REDIS_OP_TIMEOUT_MS) => {
  if (!timeoutMs || timeoutMs <= 0) return promise;
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Redis cache operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
};

const readRedisVersion = async (redis, key, timeoutMs) => {
  const raw = await withTimeout(redis.get(getVersionKey(key)), timeoutMs);
  return raw !== null && raw !== undefined ? String(raw) : "0";
};

const canonicalizeValue = (value) => {
  if (value === undefined || typeof value === "function" || typeof value === "symbol") {
    return undefined;
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  const normalized = {};
  for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
    const entry = canonicalizeValue(value[key]);
    if (entry !== undefined) {
      normalized[key] = entry;
    }
  }
  return normalized;
};

export const buildCanonicalCacheSuffix = (params = {}) => {
  const serialized = JSON.stringify(canonicalizeValue(params) ?? {});
  return crypto.createHash("sha256").update(serialized).digest("hex").slice(0, 32);
};

const loadThroughVersionedCache = async (
  namespaceKey,
  resolveVersionedKey,
  loadFn,
  {
    ttlSeconds = 60,
    timeoutMs = DEFAULT_REDIS_OP_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_CACHE_BYTES,
    cacheNullish = true,
  } = {}
) => {
  const redis = getActiveRedisClient();
  const startGen = getGeneration(namespaceKey);
  let activeVersion = "0";
  let versionedKey = resolveVersionedKey(activeVersion);

  if (redis) {
    try {
      activeVersion = await readRedisVersion(redis, namespaceKey, timeoutMs);
      versionedKey = resolveVersionedKey(activeVersion);
      const hit = await withTimeout(redis.get(versionedKey), timeoutMs);
      if (hit !== null && hit !== undefined) {
        metrics.hits += 1;
        return JSON.parse(hit);
      }
    } catch (error) {
      metrics.fallbacks += 1;
      logger.warn("Response cache read fallback", { key: namespaceKey, message: error.message });
    }
  }

  const existingLoad = inFlightLoads.get(versionedKey);
  if (existingLoad && existingLoad.generation === startGen) {
    metrics.misses += 1;
    return existingLoad.promise;
  }

  metrics.misses += 1;
  const loadPromise = (async () => {
    const value = await loadFn();
    const shouldCache = cacheNullish || (value !== null && value !== undefined);

    if (redis && shouldCache && getGeneration(namespaceKey) === startGen) {
      try {
        const currentRedisVersion = await readRedisVersion(redis, namespaceKey, timeoutMs);
        if (currentRedisVersion === activeVersion) {
          const serialized = JSON.stringify(value);
          if (Buffer.byteLength(serialized, "utf8") <= maxBytes) {
            await withTimeout(
              redis.set(versionedKey, serialized, { EX: ttlSeconds }),
              timeoutMs
            );
          }
        }
      } catch (error) {
        metrics.fallbacks += 1;
        logger.warn("Response cache write failed", { key: namespaceKey, message: error.message });
      }
    }

    return value;
  })().finally(() => {
    const active = inFlightLoads.get(versionedKey);
    if (active && active.promise === loadPromise) {
      inFlightLoads.delete(versionedKey);
    }
  });

  inFlightLoads.set(versionedKey, { generation: startGen, promise: loadPromise });
  return loadPromise;
};

/**
 * Multi-instance safe read-through Redis cache:
 * - Resolves the shared Redis version token (`<key>:ver`) and reads `<key>:v<ver>`.
 * - Gracefully falls back to `loadFn` when Redis is disabled, throws, or times out.
 * - Single-flight coalesces concurrent misses for the same `<key>:v<ver>` inside an instance.
 * - Re-checks both local generation and Redis `<key>:ver` before caching so an older
 *   in-flight read on Instance A can never repopulate stale data after Instance B invalidates.
 * - Enforces a payload byte cap (`maxBytes`) to avoid storing unbounded cache entries.
 */
export const getOrLoadCached = async (key, loadFn, options = {}) =>
  loadThroughVersionedCache(
    key,
    (version) => getVersionedCacheKey(key, version),
    loadFn,
    options
  );

/**
 * Namespaced versioned cache for parameterized queries (e.g. paginated/filtered lists or details).
 * Invalidating `namespace` via `invalidateCacheKeys(namespace)` atomically invalidates every
 * sub-key variant across all backend instances.
 */
export const getOrLoadNamespacedCached = async (
  namespace,
  subKeyParams,
  loadFn,
  options = {}
) => {
  const suffix = buildCanonicalCacheSuffix(subKeyParams);
  return loadThroughVersionedCache(
    namespace,
    (version) => `${getVersionedCacheKey(namespace, version)}:${suffix}`,
    loadFn,
    options
  );
};

/**
 * Invalidate one or more cache keys across ALL backend instances immediately after
 * a successful database write by atomically incrementing `<key>:ver` in Redis and
 * deleting the previous versioned payload key.
 */
export const invalidateCacheKeys = async (...keys) => {
  const validKeys = keys.filter(Boolean);
  for (const key of validKeys) {
    bumpGeneration(key);
    for (const activeKey of inFlightLoads.keys()) {
      if (activeKey === key || activeKey.startsWith(`${key}:v`)) {
        inFlightLoads.delete(activeKey);
      }
    }
  }
  metrics.invalidations += 1;

  const redis = getActiveRedisClient();
  if (!redis || validKeys.length === 0) return;

  try {
    await Promise.all(
      validKeys.map(async (key) => {
        const verKey = getVersionKey(key);
        let prevVer = "0";
        try {
          prevVer = await readRedisVersion(redis, key, DEFAULT_REDIS_OP_TIMEOUT_MS);
        } catch {
          // best-effort read before bumping
        }

        if (typeof redis.incr === "function") {
          await withTimeout(redis.incr(verKey), DEFAULT_REDIS_OP_TIMEOUT_MS);
        } else {
          const nextVer = String(Number.parseInt(prevVer, 10) + 1 || 1);
          await withTimeout(redis.set(verKey, nextVer), DEFAULT_REDIS_OP_TIMEOUT_MS);
        }

        await withTimeout(
          redis.del([key, getVersionedCacheKey(key, prevVer)]),
          DEFAULT_REDIS_OP_TIMEOUT_MS
        );
      })
    );
  } catch (error) {
    logger.warn("Response cache invalidation failed", {
      keys: validKeys,
      message: error.message,
    });
  }
};

export const invalidatePricingCache = () =>
  invalidateCacheKeys(CACHE_KEYS.PROGRAM_PRICING_PUBLIC);

export const invalidateCompanyLogoCaches = () =>
  invalidateCacheKeys(
    CACHE_KEYS.COMPANY_HOMEPAGE_LOGOS,
    CACHE_KEYS.COMPANY_WEBSITE_LOGOS,
    CACHE_KEYS.COMPANY_ALL_LOGOS
  );

export const invalidateJobCaches = () =>
  invalidateCacheKeys(
    CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE,
    CACHE_KEYS.JOB_PUBLIC_DETAIL_NAMESPACE,
    CACHE_KEYS.JOB_PUBLIC_FILTERS
  );
