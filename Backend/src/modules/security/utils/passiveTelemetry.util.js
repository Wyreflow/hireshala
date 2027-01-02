import logger from "../../../config/logger.config.js";

/**
 * Execute passive security telemetry without awaiting Redis/MongoDB I/O or letting
 * synchronous or asynchronous telemetry failures disrupt application workflows.
 *
 * The runner executes synchronously up to its first `await` so request-scoped
 * metadata, AsyncLocalStorage context, and duplicate guards are captured before
 * returning control to the caller.
 */
export const dispatchPassiveTelemetry = (runner, context = "security-telemetry") => {
  try {
    const result = typeof runner === "function" ? runner() : runner;
    Promise.resolve(result).catch((error) => {
      logger.warn(`[SecurityTelemetry] Async failure in ${context}`, {
        message: error?.message || "Unknown telemetry error",
        code: error?.code || null,
      });
    });
  } catch (error) {
    logger.warn(`[SecurityTelemetry] Sync failure in ${context}`, {
      message: error?.message || "Unknown telemetry error",
      code: error?.code || null,
    });
  }
};
