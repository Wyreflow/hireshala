import mongoose from "mongoose";
import logger from "../../../config/logger.config.js";
import { ROLES, STUDENT_ROLES } from "../../../constants/roles.constant.js";
import LoginEvent, { PORTAL_TYPES } from "../models/loginEvent.model.js";

const STUDENT_ROLE_SET = new Set(STUDENT_ROLES);

export const resolvePortalForRole = (role) => {
  const normalized = String(role || "").trim().toLowerCase();
  if (STUDENT_ROLE_SET.has(normalized)) return PORTAL_TYPES.STUDENT;
  if (normalized === ROLES.RECRUITER) return PORTAL_TYPES.RECRUITER;
  return null;
};

const canWriteLoginEvent = () =>
  mongoose.connection?.readyState === 1 ||
  LoginEvent.create !== mongoose.Model.create;

/**
 * Persists a portal login event for Student and Recruiter portals without
 * failing authentication if analytics storage is temporarily unavailable.
 */
export const recordPortalLoginEvent = async ({
  userId,
  role,
  loggedInAt = new Date(),
} = {}) => {
  try {
    const portal = resolvePortalForRole(role);
    if (!portal || !userId || !canWriteLoginEvent()) {
      return false;
    }

    await LoginEvent.create({
      userId,
      portal,
      role: String(role || "").trim().toLowerCase(),
      loggedInAt,
    });
    return true;
  } catch (error) {
    logger.warn("Failed to record portal login event", {
      userId: userId ? String(userId) : undefined,
      role,
      message: error?.message,
    });
    return false;
  }
};
