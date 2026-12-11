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

/**
 * Sends a non-blocking in-app notification to the recruiter explaining why admin deleted their post.
 */
export const notifyRecruiterPostDeleted = async ({
  recruiterId,
  opportunityType,
  opportunityId,
  title,
  reason,
}) => {
  if (!recruiterId) return;
  try {
    const recruiter = await Recruiter.findById(recruiterId).select("userId").lean();
    if (!recruiter?.userId) return;

    const label = opportunityType === "INTERNSHIP" ? "internship" : "job";
    const safeTitle = String(title || `Untitled ${label}`).slice(0, 60);
    const message = `Your ${label} post "${safeTitle}" was deleted by Admin. Reason: ${reason}`.slice(0, 500);

    await createNotification({
      recipient: recruiter.userId,
      title: `${label === "internship" ? "Internship" : "Job"} post deleted by Admin`,
      message,
      type: NOTIFICATION_TYPES.OPPORTUNITY_DELETED,
      metadata: {
        opportunityType,
        opportunityId: String(opportunityId),
        reason,
      },
    });
  } catch (error) {
    logger.warn("Failed to notify recruiter about deleted post", {
      opportunityType,
      opportunityId: String(opportunityId),
      message: error.message,
    });
  }
};
