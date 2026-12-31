import cron from "node-cron";

import env from "../config/env.config.js";
import { getRedisClient } from "../config/redis.config.js";
import { expireJobsService } from "../modules/job/services/job.service.js";
import { closeExpiredInternshipsService } from "../modules/internship/services/internship.service.js";

let scheduledTask = null;
const LISTING_EXPIRY_LOCK_KEY = "cron:listing-expiry:lock";
const LISTING_EXPIRY_LOCK_TTL_SECONDS = 240;

/**
 * Expires overdue jobs and closes expired internships.
 * Uses a Redis distributed lock when Redis is available so multi-replica
 * deployments behind a load balancer only execute each run once.
 */
export const runListingExpiryJob = async () => {
  try {
    const redis = getRedisClient();
    if (redis?.isOpen) {
      const acquired = await redis.set(LISTING_EXPIRY_LOCK_KEY, "1", {
        NX: true,
        EX: LISTING_EXPIRY_LOCK_TTL_SECONDS,
      });
      if (!acquired) {
        return;
      }
    }

    console.log("Running listing expiry cron...");

    await expireJobsService();
    await closeExpiredInternshipsService();

    console.log("Listing expiry cron completed.");
  } catch (error) {
    console.error("Listing expiry cron failed:", error.message);
  }
};

/**
 * Schedules the listing expiry cron outside test/no-DB environments.
 */
export const startListingExpiryCron = () => {
  const effectiveNodeEnv = process.env.NODE_ENV ?? env.NODE_ENV;
  const effectiveSkipDb =
    process.env.SKIP_DB_CONNECTION ?? String(env.SKIP_DB_CONNECTION);

  if (effectiveNodeEnv === "test" || effectiveSkipDb === "true") {
    return null;
  }

  if (!scheduledTask) {
    scheduledTask = cron.schedule("*/5 * * * *", runListingExpiryJob);
  }

  return scheduledTask;
};

/**
 * Stops the listing expiry cron if it is currently scheduled.
 */
export const stopListingExpiryCron = () => {
  if (!scheduledTask) return;
  scheduledTask.stop();
  scheduledTask = null;
};
