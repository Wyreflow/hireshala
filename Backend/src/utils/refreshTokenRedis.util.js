import ApiError from "./apiError.util.js";
import { getRedisClient } from "../config/redis.config.js";
import env from "../config/env.config.js";

const REFRESH_TOKEN_TTL = 7 * 24 * 60 * 60; // 7 days
const memoryTokens = new Map();

/**
 * Generate Redis key for a user's refresh token.
 *
 * Example:
 * auth:refresh-token:64f123abc...
 */
const getRefreshTokenKey = (userId) => {
  return `auth:refresh-token:${userId}`;
};

const getValidMemoryRecord = (userId) => {
  const record = memoryTokens.get(userId);
  if (!record || (record.expiresAt !== null && record.expiresAt <= Date.now())) {
    memoryTokens.delete(userId);
    return null;
  }
  return record;
};

const getMemoryTokenTtl = (userId) => {
  const record = getValidMemoryRecord(userId);
  if (!record) {
    return -2;
  }
  if (record.expiresAt === null) {
    return -1;
  }
  return Math.max(0, Math.ceil((record.expiresAt - Date.now()) / 1000));
};

const setMemoryToken = (userId, refreshToken, { persistent = false } = {}) => {
  if (!persistent && !env.REDIS_ENABLED) {
    return;
  }
  memoryTokens.set(userId, {
    token: refreshToken,
    expiresAt: persistent ? null : Date.now() + REFRESH_TOKEN_TTL * 1000,
  });
};

/**
 * Store refresh token in Redis with in-memory fallback.
 */
export const storeRefreshToken = async (
  userId,
  refreshToken,
  { persistent = false } = {},
) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    setMemoryToken(userId, refreshToken, { persistent });
    return;
  }

  try {
    const key = getRefreshTokenKey(userId);
    if (persistent) {
      await redis.set(key, refreshToken);
    } else {
      await redis.set(key, refreshToken, {
        EX: REFRESH_TOKEN_TTL,
      });
    }
  } catch {
    setMemoryToken(userId, refreshToken, { persistent });
  }
};

/**
 * Get refresh token from Redis.
 */
export const getRefreshToken = async (userId) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    return getValidMemoryRecord(userId)?.token ?? null;
  }

  try {
    const key = getRefreshTokenKey(userId);
    return await redis.get(key);
  } catch {
    return getValidMemoryRecord(userId)?.token ?? null;
  }
};

/**
 * Delete refresh token from Redis.
 */
export const deleteRefreshToken = async (userId) => {
  memoryTokens.delete(userId);
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    return;
  }

  try {
    const key = getRefreshTokenKey(userId);
    await redis.del(key);
  } catch (err) {
    // Ignore error
  }
};

/**
 * Check whether a refresh token exists
 * and matches the supplied token.
 */
export const isRefreshTokenValid = async (
  userId,
  refreshToken,
) => {
  const storedToken = await getRefreshToken(userId);

  if (!storedToken) {
    return false;
  }

  return storedToken === refreshToken;
};

/**
 * Get remaining refresh-token TTL.
 */
export const getRefreshTokenTtl = async (userId) => {
  const redis = getRedisClient();

  if (!redis?.isOpen) {
    const fallbackTtl = getMemoryTokenTtl(userId);
    if (fallbackTtl !== -2) {
      return fallbackTtl;
    }
    if (!env.REDIS_ENABLED) {
      return -2;
    }
    throw new ApiError(503, "Redis service is unavailable");
  }

  try {
    const key = getRefreshTokenKey(userId);
    return await redis.ttl(key);
  } catch {
    const fallbackTtl = getMemoryTokenTtl(userId);
    if (fallbackTtl !== -2 || env.REDIS_ENABLED) {
      return fallbackTtl;
    }
    return -2;
  }
};

export { REFRESH_TOKEN_TTL };
