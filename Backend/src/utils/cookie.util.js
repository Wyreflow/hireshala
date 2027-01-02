/**
 * Cookie Utilities for Secure Token Storage
 */

/**
 * Parses duration strings (e.g., "15m", "7d", "1h", "1000") into milliseconds
 * @param {string|number} duration
 * @returns {number} duration in milliseconds
 */
export const parseDurationToMs = (duration) => {
  if (typeof duration === "number") return duration;
  if (typeof duration !== "string") return 0;

  // Try parsing as simple number
  if (/^\d+$/.test(duration)) {
    return Number.parseInt(duration, 10);
  }

  const matches = /^(\d+)(ms|s|m|h|d|w|y)$/.exec(duration);
  if (!matches) return 0;

  const value = Number.parseInt(matches[1], 10);
  const unit = matches[2];

  switch (unit) {
    case "ms":
      return value;
    case "s":
      return value * 1000;
    case "m":
      return value * 60 * 1000;
    case "h":
      return value * 60 * 60 * 1000;
    case "d":
      return value * 24 * 60 * 60 * 1000;
    case "w":
      return value * 7 * 24 * 60 * 60 * 1000;
    case "y":
      return value * 365 * 24 * 60 * 60 * 1000;
    default:
      return 0;
  }
};

/**
 * Generates options for setting a cookie
 * @param {string|number} expiryDuration Expiration duration (e.g. "15m", "7d")
 * @returns {object} Express cookie options
 */
export const getCookieOptions = (expiryDuration) => {
  const maxAge = parseDurationToMs(expiryDuration);

  return {
    httpOnly: true,
    // Cookies must be secure in production
    secure: process.env.NODE_ENV === "production",
    // Must be "none" for cross-domain in production, otherwise "lax"
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    ...(maxAge ? { maxAge } : {}),
  };
};

export const getRefreshTokenCookieOptions = (
  expiryDuration,
  persistent = false,
) => {
  const options = getCookieOptions(expiryDuration);
  if (!persistent) {
    return options;
  }

  // Browsers cap persistent cookies at 400 days; refreshes roll this window forward.
  return {
    ...options,
    maxAge: 400 * 24 * 60 * 60 * 1000,
  };
};

/**
 * Generates options  for clearing a cookie
 * @returns {object} Express cookie options
 */
export const getClearCookieOptions = () => {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
  };
};
