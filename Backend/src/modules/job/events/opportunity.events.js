import { EventEmitter } from "node:events";
import crypto from "node:crypto";
import Manager from "../../admin/hrmanager-management/models/manager.model.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import { NOTIFICATION_TYPES } from "../../notification/models/notification.model.js";
import { createNotification } from "../../notification/services/notification.service.js";
import { sendRecruiterPostDecisionEmail } from "../../../services/recruiter-email.service.js";
import logger from "../../../config/logger.config.js";
import { getRedisClient, isRedisEnabled } from "../../../config/redis.config.js";

export const opportunityEventEmitter = new EventEmitter();
opportunityEventEmitter.setMaxListeners(0);

const EVENT_REMOVED = "opportunity.removed";
const EVENT_STATUS_CHANGED = "opportunity.statusChanged";
const REDIS_OPPORTUNITY_CHANNEL = "hireshala:opportunity:events";
const INSTANCE_ID = crypto.randomUUID();

let redisSubscriberInitialized = false;

/**
 * Lazily subscribes a duplicate Redis client to relay moderation SSE events across
 * multiple Node instances when Redis is enabled and connected.
 */
const ensureRedisSubscriber = async () => {
  if (redisSubscriberInitialized || !isRedisEnabled) return;
  const redisClient = getRedisClient();
  if (!redisClient?.isOpen || typeof redisClient.duplicate !== "function") return;

  redisSubscriberInitialized = true;
  try {
    const subscriber = redisClient.duplicate();
    subscriber.on("error", (error) => {
      logger.warn("Opportunity SSE Redis subscriber error", {
        message: error.message,
      });
    });
    await subscriber.connect();
    await subscriber.subscribe(REDIS_OPPORTUNITY_CHANNEL, (rawMessage) => {
      try {
        const parsed = JSON.parse(rawMessage);
        if (!parsed || parsed.originInstanceId === INSTANCE_ID) return;
        if (parsed.eventName && parsed.payload) {
          opportunityEventEmitter.emit(parsed.eventName, parsed.payload);
        }
      } catch (parseError) {
        logger.warn("Failed to parse opportunity SSE Redis message", {
          message: parseError.message,
        });
      }
    });
  } catch (error) {
    redisSubscriberInitialized = false;
    logger.warn("Failed to initialize opportunity SSE Redis subscriber", {
      message: error.message,
    });
  }
};

const broadcastOpportunityEvent = (eventName, payload) => {
  opportunityEventEmitter.emit(eventName, payload);

  if (!isRedisEnabled) return;
  const redisClient = getRedisClient();
  if (!redisClient?.isOpen || typeof redisClient.publish !== "function") return;

  redisClient
    .publish(
      REDIS_OPPORTUNITY_CHANNEL,
      JSON.stringify({ eventName, payload, originInstanceId: INSTANCE_ID }),
    )
    .catch((error) => {
      logger.warn("Failed to publish opportunity SSE event to Redis", {
        eventName,
        message: error.message,
      });
    });
};

/**
 * Broadcasts that an opportunity is no longer publicly available so open student
 * sessions can drop it immediately without waiting for a manual page reload.
 */
export const emitOpportunityRemoved = ({ opportunityType, id, status = "DELETED" }) => {
  broadcastOpportunityEvent(EVENT_REMOVED, {
    opportunityType,
    id: String(id),
    status,
    removedAt: new Date().toISOString(),
  });
};

/**
 * Broadcasts any moderation status change (PUBLISHED, REJECTED, DELETED, etc.)
 * so student applications, details, and recruiter/admin views sync immediately.
 */
export const emitOpportunityStatusChanged = ({ opportunityType, id, status }) => {
  broadcastOpportunityEvent(EVENT_STATUS_CHANGED, {
    id: String(id),
    opportunityType,
    status,
    updatedAt: new Date().toISOString(),
  });
};

/**
 * Public SSE stream pushing opportunity moderation & removal events to active browsers.
 */
export const subscribeOpportunityEventsController = (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write("retry: 5000\n\n");
  res.flush?.();

  void ensureRedisSubscriber();

  const onRemoved = (payload) => {
    res.write(`event: opportunity-removed\ndata: ${JSON.stringify(payload)}\n\n`);
    res.flush?.();
  };

  const onStatusChanged = (payload) => {
    res.write(`event: opportunity-status-changed\ndata: ${JSON.stringify(payload)}\n\n`);
    res.flush?.();
  };

  opportunityEventEmitter.on(EVENT_REMOVED, onRemoved);
  opportunityEventEmitter.on(EVENT_STATUS_CHANGED, onStatusChanged);

  const heartbeat = setInterval(() => {
    res.write(": ping\n\n");
    res.flush?.();
  }, 25000);
  heartbeat.unref?.();

  req.on("close", () => {
    clearInterval(heartbeat);
    opportunityEventEmitter.off(EVENT_REMOVED, onRemoved);
    opportunityEventEmitter.off(EVENT_STATUS_CHANGED, onStatusChanged);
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
  recheck: {
    title: (capitalized) => `${capitalized} post needs improvement`,
    message: (label, safeTitle, reason) =>
      reason
        ? `Your ${label} post "${safeTitle}" was sent for recheck by Admin. Comment: ${reason}`
        : `Your ${label} post "${safeTitle}" was sent for recheck by Admin. Please review and resubmit.`,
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
  previousStatus = null,
}) => {
  if (!recruiterId) return;

  void sendRecruiterPostDecisionEmail({
    recruiterId,
    opportunityType,
    opportunityId,
    title,
    previousStatus,
    decision: actionVerb,
    reason,
  });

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

/**
 * Sends a non-blocking in-app notification to the recruiter when admin sends their post for recheck.
 */
export const notifyRecruiterPostRecheck = async (params) =>
  notifyRecruiterPostModeration({
    ...params,
    actionVerb: "recheck",
    notificationType: NOTIFICATION_TYPES.OPPORTUNITY_RECHECK,
  });

const SUBMITTED_OPPORTUNITY_STATUSES = new Set(["PUBLISHED", "UNDER_REVIEW"]);
const NON_SUBMITTED_OPPORTUNITY_STATUSES = new Set(["DRAFT", "PENDING_PAYMENT"]);

/**
 * Determines whether creating or updating an opportunity represents a new submission for manager notification.
 */
export const shouldNotifyManagerOnOpportunitySubmit = (previousStatus, nextStatus) => {
  if (!SUBMITTED_OPPORTUNITY_STATUSES.has(nextStatus)) {
    return false;
  }
  return !previousStatus || NON_SUBMITTED_OPPORTUNITY_STATUSES.has(previousStatus);
};

const formatRecruiterNotificationActor = (recruiter) => {
  const fullName = [recruiter?.firstName, recruiter?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const hrId = String(recruiter?.managedHiringHrId || "").trim();

  if (fullName && hrId) {
    return `${fullName} (${hrId})`;
  }
  return fullName || hrId || "An assigned HR recruiter";
};

const resolveRecruiterForManagerNotification = async (recruiter, recruiterId) => {
  if (recruiter && recruiter.manager !== undefined) {
    return recruiter;
  }
  return Recruiter.findById(recruiterId)
    .select("manager firstName lastName managedHiringHrId")
    .lean();
};

/**
 * Sends a non-blocking in-app notification to the assigned Manager when an HR recruiter submits an opportunity.
 */
export const notifyManagerOpportunityPosted = async ({
  recruiter = null,
  recruiterId,
  opportunityType,
  opportunityId,
  title,
}) => {
  try {
    const resolvedRecruiterId = recruiter?._id || recruiterId;
    if (!resolvedRecruiterId || !opportunityId) return;

    const recruiterDoc = await resolveRecruiterForManagerNotification(
      recruiter,
      resolvedRecruiterId,
    );
    if (!recruiterDoc?.manager) return;

    const manager = await Manager.findById(recruiterDoc.manager).select("userId").lean();
    if (!manager?.userId) return;

    const normalizedType =
      String(opportunityType || "").toUpperCase() === "INTERNSHIP" ? "INTERNSHIP" : "JOB";
    const label = normalizedType === "INTERNSHIP" ? "internship" : "job";
    const capitalized = normalizedType === "INTERNSHIP" ? "Internship" : "Job";
    const trimmedTitle = String(title || `Untitled ${label}`).trim();
    const actor = formatRecruiterNotificationActor(recruiterDoc);
    const message = `${actor} posted "${trimmedTitle}".`.slice(0, 500);

    await createNotification({
      recipient: manager.userId,
      title: `New ${capitalized} Opportunity Posted`,
      message,
      type: NOTIFICATION_TYPES.OPPORTUNITY_POSTED,
      metadata: {
        opportunityId: String(opportunityId),
        opportunityType: normalizedType,
        title: trimmedTitle,
        hrId: String(recruiterDoc.managedHiringHrId || "").trim(),
        recruiterId: String(resolvedRecruiterId),
      },
    });
  } catch (error) {
    logger.warn("Failed to notify manager about posted opportunity", {
      opportunityType,
      opportunityId: String(opportunityId),
      message: error.message,
    });
  }
};
