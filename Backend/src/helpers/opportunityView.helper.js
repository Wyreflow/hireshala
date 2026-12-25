import crypto from "node:crypto";
import mongoose from "mongoose";

import { ROLES } from "../constants/roles.constant.js";
import logger from "../config/logger.config.js";
import OpportunityView from "../modules/analytics/models/opportunity-view.model.js";

const NON_CANDIDATE_ROLES = new Set([
  ROLES.RECRUITER,
  ROLES.ADMIN,
  ROLES.SUB_ADMIN,
  ROLES.MANAGER,
]);

export const shouldSkipViewCount = (req) => {
  if (!req) return false;

  if (req.query?.skipView === "1" || req.headers?.["x-skip-view-count"] === "1") {
    return true;
  }

  const role = String(req.user?.role || "").trim().toLowerCase();
  if (role && NON_CANDIDATE_ROLES.has(role)) {
    return true;
  }

  return false;
};

export const buildViewerKey = (req) => {
  const userId = req?.user?.id || req?.user?._id;
  if (userId) {
    return `u:${String(userId)}`;
  }

  const ip = String(req?.ip || req?.socket?.remoteAddress || "").trim();
  const ua = String(req?.headers?.["user-agent"] || "").trim();
  const hash = crypto
    .createHash("sha256")
    .update(`${ip}|${ua}`)
    .digest("hex")
    .slice(0, 24);

  return `g:${hash}`;
};

/**
 * Records at most one lifetime view per unique viewer (authenticated candidate
 * userId, or hashed IP + User-Agent for guest visitors) and increments the
 * target's `views` counter only when a new OpportunityView record is inserted.
 */
export const recordUniqueOpportunityView = async ({
  targetType,
  targetId,
  req,
  incrementFn,
}) => {
  try {
    if (!targetId || typeof incrementFn !== "function") return false;
    if (shouldSkipViewCount(req)) return false;

    const canWriteDb =
      mongoose.connection.readyState === 1 ||
      OpportunityView.updateOne !== mongoose.Model.updateOne;

    if (!canWriteDb) {
      return false;
    }

    const viewerKey = buildViewerKey(req);
    const result = await OpportunityView.updateOne(
      { targetType, targetId, viewerKey },
      { $setOnInsert: { targetType, targetId, viewerKey } },
      { upsert: true }
    );

    const isUnique =
      result?.upsertedCount === 1 || Boolean(result?.upsertedId);

    await incrementFn(targetId, { isUnique });
    return { counted: true, isUnique };
  } catch (error) {
    // Duplicate key race (E11000) means another concurrent request just recorded this viewer.
    if (error?.code === 11000) {
      await Promise.resolve(incrementFn(targetId, { isUnique: false })).catch(() => {});
      return { counted: true, isUnique: false };
    }

    logger.warn("Failed to record unique opportunity view", {
      targetType,
      targetId: targetId ? String(targetId) : undefined,
      message: error?.message,
    });
    return false;
  }
};
