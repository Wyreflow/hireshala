import cron from "node-cron";

import env from "../config/env.config.js";
import { expireJobsService } from "../modules/job/services/job.service.js";
import { closeExpiredInternshipsService } from "../modules/internship/services/internship.service.js";

let scheduledTask = null;

/**
 * Expires overdue jobs and closes expired internships.
 */
export const runListingExpiryJob = async () => {
  try {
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
