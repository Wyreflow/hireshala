import cron from "node-cron";

import env from "../config/env.config.js";
import logger from "../config/logger.config.js";
import { getRedisClient } from "../config/redis.config.js";
import { sendApplicationDigests } from "../services/recruiter-scheduled-emails.service.js";

let scheduledTasks = null;
const LOCK_TTL_SECONDS = 600;
const TIMEZONE = "Asia/Kolkata";

/**
 * Runs the given email jobs on one server only when Redis is available. Without Redis
 * every server runs them, and the claim on each record still prevents duplicates.
 */
const runWithLock = async (name, jobs) => {
  try {
    const redis = getRedisClient();
    if (redis?.isOpen) {
      const acquired = await redis.set(`cron:recruiter-emails:${name}:lock`, "1", {
        NX: true,
        EX: LOCK_TTL_SECONDS,
      });
      if (!acquired) return;
    }
  } catch (error) {
    logger.warn("Recruiter emails cron lock unavailable", { name, message: error.message });
  }

  for (const [job, run] of Object.entries(jobs)) {
    try {
      logger.info("Recruiter emails cron finished", { job, ...(await run()) });
    } catch (error) {
      logger.error("Recruiter emails cron failed", { job, message: error.message });
    }
  }
};

export const runDailyRecruiterEmails = () =>
  runWithLock("daily", { applicationSummary: () => sendApplicationDigests() });

/**
 * Schedules the recruiter emails, only when RECRUITER_CRON_EMAILS_ENABLED=true and
 * outside test/no-DB environments.
 */
export const startRecruiterEmailsCron = () => {
  const effectiveNodeEnv = process.env.NODE_ENV ?? env.NODE_ENV;
  const effectiveSkipDb =
    process.env.SKIP_DB_CONNECTION ?? String(env.SKIP_DB_CONNECTION);
  const effectiveEnabled =
    process.env.RECRUITER_CRON_EMAILS_ENABLED ?? String(env.RECRUITER_CRON_EMAILS_ENABLED);

  if (
    effectiveEnabled !== "true" ||
    effectiveNodeEnv === "test" ||
    effectiveSkipDb === "true"
  ) {
    return null;
  }

  if (!scheduledTasks) {
    // The "closing soon" and "closed" emails are not scheduled, because paid posts no longer
    // close on their last date. Their functions stay in recruiter-scheduled-emails.service.js.
    scheduledTasks = [
      cron.schedule("0 18 * * *", runDailyRecruiterEmails, { timezone: TIMEZONE }),
    ];
  }

  return scheduledTasks;
};

/** Stops the recruiter emails cron if it is currently scheduled. */
export const stopRecruiterEmailsCron = () => {
  if (!scheduledTasks) return;
  scheduledTasks.forEach((task) => task.stop());
  scheduledTasks = null;
};
