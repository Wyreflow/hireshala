import { ACCOUNT_DELETED_CODE } from "../constants/access.constant.js";
import { getClearCookieOptions } from "../utils/cookie.util.js";

/**
 * Global Error Handler Middleware
 * Converts errors to consistent API response format
 * Includes error codes for frontend error handling
 */
const errorHandler = (err, _req, res, _next) => {
  const statusCode = err.statusCode || 500;

  if (err?.code === ACCOUNT_DELETED_CODE && typeof res?.clearCookie === "function") {
    const clearOptions = getClearCookieOptions();
    res.clearCookie("accessToken", clearOptions);
    res.clearCookie("refreshToken", clearOptions);
  }

  res.status(statusCode).json({
    success: false,
    code: err.code || "INTERNAL_SERVER_ERROR",
    message: err.message || "Internal Server Error",
    errors: err.errors || [],
  });
};

export default errorHandler;