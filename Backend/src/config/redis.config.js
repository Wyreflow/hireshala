import { createClient } from "redis";

import env from "./env.config.js";
import logger from "./logger.config.js";

let redisClient = null;

export const isRedisEnabled = env.REDIS_ENABLED;

export const createRedisClient = () => createClient({
  url: env.REDIS_URL,
  socket: {
    connectTimeout: 5000,
    keepAlive: true,
    keepAliveInitialDelay: 5000,
  },
});

export const connectRedis = async ({ serviceLogger = logger } = {}) => {
  if (!env.REDIS_ENABLED) {
    serviceLogger.warn("Skipping Redis connection because REDIS_ENABLED=false");
    return null;
  }

  if (redisClient?.isOpen) {
    return redisClient;
  }

  redisClient = createRedisClient();

  redisClient.on("error", (error) => {
    serviceLogger.error("Redis connection error", {
      message: error.message,
    });
  });

  await redisClient.connect();
  serviceLogger.info("Redis connected successfully");

  return redisClient;
};

export const getRedisClient = () => redisClient;

export const disconnectRedis = async ({ serviceLogger = logger } = {}) => {
  if (!redisClient?.isOpen) {
    return;
  }

  await redisClient.quit();
  redisClient = null;
  serviceLogger.info("Redis disconnected successfully");
};
