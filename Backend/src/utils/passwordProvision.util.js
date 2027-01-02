import crypto from "node:crypto";
import ApiError from "./apiError.util.js";

/**
 * Resolves an admin-provisioned account password.
 * Generates a random temporary password when omitted, and rejects short
 * explicitly-supplied passwords with HTTP 400 instead of falling back to a default.
 */
export const resolveProvisionedPassword = (password, { minLength = 8 } = {}) => {
  if (password === undefined || password === null || password === "") {
    return crypto.randomBytes(18).toString("base64url");
  }

  const normalized = String(password).trim();
  if (normalized.length < minLength) {
    throw new ApiError(400, `Password must be at least ${minLength} characters`);
  }

  return normalized;
};
