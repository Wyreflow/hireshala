import { EventEmitter } from "node:events";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import { NOTIFICATION_TYPES } from "../../notification/models/notification.model.js";
import { createNotification } from "../../notification/services/notification.service.js";
import logger from "../../../config/logger.config.js";

export const opportunityEventEmitter = new EventEmitter();
opportunityEventEmitter.setMaxListeners(0);

const EVENT_REMOVED = "opportunity.removed";

/**
 * Broadcasts that an opportunity is no longer publicly available so open student
 * sessions can drop it immediately without waiting for a manual page reload.
 */
export const emitOpportunityRemoved = ({ opportunityType, id, status = "DELETED" }) => {
  opportunityEventEmitter.emit(EVENT_REMOVED, {
    opportunityType,
    id: String(id),
    status,
    removedAt: new Date().toISOString(),
  });
};

/**
 * Public SSE stream pushing opportunity removal events to active browsers.
 */
export const subscribeOpportunityEventsController = (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write("retry: 5000\n\n");
  res.flush?.();

  const onRemoved = (payload) => {
    res.write(`event: opportunity-removed\ndata: ${JSON.stringify(payload)}\n\n`);
    res.flush?.();
  };

  opportunityEventEmitter.on(EVENT_REMOVED, onRemoved);

  const heartbeat = setInterval(() => {
    res.write(": ping\n\n");
    res.flush?.();
  }, 25000);
  heartbeat.unref?.();

  req.on("close", () => {
    clearInterval(heartbeat);
    opportunityEventEmitter.off(EVENT_REMOVED, onRemoved);
  });
};

const MODERATION_COPY = {
  deleted: {
    title: (capitalized) => `${capitalized} post deleted by Admin`,
    message: (label, safeTitle, reason) =>
      `Your ${label} post "${safeTitle}" was deleted by Admin. Reason: ${reason}`,
  },
  rejected: {
    title: (capitalized) => `${capitalized} post rejected by Admin`,
    message: (label, safeTitle, reason) =>
      `Your ${label} post "${safeTitle}" was rejected by Admin. Reason: ${reason}`,
  },
  approved: {
    title: (capitalized) => `${capitalized} post approved by Admin`,
    message: (label, safeTitle, reason) =>
      reason
        ? `Your ${label} post "${safeTitle}" was approved by Admin and is now live. Note: ${reason}`
        : `Your ${label} post "${safeTitle}" was approved by Admin and is now live.`,
  },
};

/**
 * Shared helper that notifies a recruiter in-app when admin approves, rejects, or deletes their post.
 */
const notifyRecruiterPostModeration = async ({
  recruiterId,
  opportunityType,
  opportunityId,
  title,
  reason = "",
  actionVerb,
  notificationType,
}) => {
  if (!recruiterId) return;
  try {
    const recruiter = await Recruiter.findById(recruiterId).select("userId").lean();
    if (!recruiter?.userId) return;

    const label = opportunityType === "INTERNSHIP" ? "internship" : "job";
    const capitalized = label === "internship" ? "Internship" : "Job";
    const safeTitle = String(title || `Untitled ${label}`).slice(0, 60);
    const trimmedReason = String(reason || "").trim();
    const copy = MODERATION_COPY[actionVerb];
    const message = copy.message(label, safeTitle, trimmedReason).slice(0, 500);
    const metadata = {
      opportunityType,
      opportunityId: String(opportunityId),
      ...(trimmedReason ? { reason: trimmedReason } : {}),
    };

    await createNotification({
      recipient: recruiter.userId,
      title: copy.title(capitalized),
      message,
      type: notificationType,
      metadata,
    });
  } catch (error) {
    logger.warn(`Failed to notify recruiter about ${actionVerb} post`, {
      opportunityType,
      opportunityId: String(opportunityId),
      message: error.message,
    });
  }
};

/**
 * Sends a non-blocking in-app notification to the recruiter explaining why admin deleted their post.
 */
export const notifyRecruiterPostDeleted = async (params) =>
  notifyRecruiterPostModeration({
    ...params,
    actionVerb: "deleted",
    notificationType: NOTIFICATION_TYPES.OPPORTUNITY_DELETED,
  });

/**
 * Sends a non-blocking in-app notification to the recruiter explaining why admin rejected their post.
 */
export const notifyRecruiterPostRejected = async (params) =>
  notifyRecruiterPostModeration({
    ...params,
    actionVerb: "rejected",
    notificationType: NOTIFICATION_TYPES.OPPORTUNITY_REJECTED,
  });

/**
 * Sends a non-blocking in-app notification to the recruiter when admin approves/publishes their post.
 */
export const notifyRecruiterPostApproved = async (params) =>
  notifyRecruiterPostModeration({
    ...params,
    actionVerb: "approved",
    notificationType: NOTIFICATION_TYPES.OPPORTUNITY_APPROVED,
  });
