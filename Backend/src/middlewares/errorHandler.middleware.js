import { ACCOUNT_DELETED_CODE } from "../constants/access.constant.js";
import { getClearCookieOptions } from "../utils/cookie.util.js";
import env from "../config/env.config.js";
import logger from "../config/logger.config.js";
import ApiError from "../utils/apiError.util.js";

/**
 * Global Error Handler Middleware
 * Converts errors to consistent API response format
 * Includes error codes for frontend error handling
 */
const errorHandler = (err, _req, res, _next) => {
  const statusCode = err?.statusCode || 500;
  const isProduction = (process.env.NODE_ENV || env.NODE_ENV) === "production";
  const isOperationalApiError = err instanceof ApiError;
  const shouldMask = isProduction && (statusCode >= 500 || !isOperationalApiError);

  if (statusCode >= 500 || !isOperationalApiError) {
    logger.error(err?.message || "Unhandled server error", {
      statusCode,
      code: err?.code,
      stack: err?.stack,
    });
  }

  if (err?.code === ACCOUNT_DELETED_CODE && typeof res?.clearCookie === "function") {
    const clearOptions = getClearCookieOptions();
    res.clearCookie("accessToken", clearOptions);
    res.clearCookie("refreshToken", clearOptions);
  }

  if (shouldMask) {
    return res.status(statusCode).json({
      success: false,
      code: isOperationalApiError && err?.code ? err.code : "INTERNAL_SERVER_ERROR",
      message: "Internal Server Error",
      errors: [],
    });
  }

  return res.status(statusCode).json({
    success: false,
    code: err?.code || "INTERNAL_SERVER_ERROR",
    message: err?.message || "Internal Server Error",
    errors: err?.errors || [],
  });
};

export default errorHandler;