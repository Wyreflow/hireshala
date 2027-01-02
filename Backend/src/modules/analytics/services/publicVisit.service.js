import mongoose from "mongoose";
import logger from "../../../config/logger.config.js";
import PublicVisit from "../models/publicVisit.model.js";

const BOT_USER_AGENT_REGEX = /bot|crawler|spider|crawling|headless/i;

const sanitizeVisitPath = (rawPath) => {
  const cleaned = String(rawPath || "/").split(/[?#]/)[0].trim();
  if (!cleaned) return "/";
  return cleaned.startsWith("/") ? cleaned.slice(0, 200) : `/${cleaned}`.slice(0, 200);
};

const canWritePublicVisit = () =>
  mongoose.connection?.readyState === 1 ||
  PublicVisit.create !== mongoose.Model.create;

/**
 * Records a pre-login public website page view using the anonymous visitorKey.
 */
export const recordPublicVisitService = async ({
  visitorKey,
  path = "/",
  userAgent = "",
  userId = null,
  visitedAt = new Date(),
} = {}) => {
  try {
    if (userId || BOT_USER_AGENT_REGEX.test(userAgent || "") || !visitorKey) {
      return { recorded: false };
    }

    if (!canWritePublicVisit()) {
      return { recorded: false };
    }

    await PublicVisit.create({
      visitorKey: String(visitorKey).trim().slice(0, 128),
      path: sanitizeVisitPath(path),
      visitedAt,
    });

    return { recorded: true };
  } catch (error) {
    logger.warn("Failed to record pre-login public visit", {
      message: error?.message,
    });
    return { recorded: false };
  }
};
