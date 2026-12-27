import ApiError from "../../../utils/apiError.util.js";
import logger from "../../../config/logger.config.js";
import { detectOwnershipViolation } from "../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";
import { STUDENT_ROLES } from "../../../constants/roles.constant.js";
import { emitNotificationCreated } from "../events/notification.events.js";
import * as notificationRepository from "../repositories/notification.repository.js";

const isStudentUser = (user) =>
  STUDENT_ROLES.includes(String(user?.role || "").toLowerCase());

const getUserId = (user) => user?._id || user?.id;

export const createNotificationServices = ({
  repository = notificationRepository,
  emitCreated = emitNotificationCreated,
  serviceLogger = logger,
} = {}) => ({
  createNotification: async (notificationData) => {
    try {
      const notification = await repository.createNotification(notificationData);
      try {
        await repository.pruneStudentNotifications(notification.recipient);
      } catch (pruneError) {
        serviceLogger.warn?.("Failed to prune student notifications", {
          recipient: notification.recipient,
          message: pruneError.message,
        });
      }

      emitCreated(notification);

      serviceLogger.info("Notification created successfully", {
        notificationId: notification._id,
        recipient: notification.recipient,
        type: notification.type,
      });

      return notification;
    } catch (error) {
      serviceLogger.error("Failed to create notification", {
        recipient: notificationData?.recipient,
        type: notificationData?.type,
        message: error.message,
      });

      throw error;
    }
  },

  getMyNotifications: async (user, filters = {}) => {
    const recipient = getUserId(user);

    if (!recipient) {
      throw new ApiError(401, "Unauthorized access.");
    }

    const isStudent = isStudentUser(user);
    if (isStudent) {
      await repository.pruneStudentNotifications(recipient);
    }

    const page = filters.page || 1;
    const limit = isStudent
      ? Math.min(filters.limit || 5, 5)
      : filters.limit || 20;
    const queryFilters = isStudent ? { ...filters, limit } : filters;

    const [notifications, total] = await Promise.all([
      repository.findNotificationsByRecipient(recipient, queryFilters),
      repository.countNotificationsByRecipient(recipient, queryFilters),
    ]);

    return {
      notifications,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  getUnreadCount: async (user) => {
    const recipient = getUserId(user);

    if (!recipient) {
      throw new ApiError(401, "Unauthorized access.");
    }

    if (isStudentUser(user)) {
      await repository.pruneStudentNotifications(recipient);
    }

    return await repository.getUnreadCount(recipient);
  },

  markAsRead: async (user, notificationId) => {
    const recipient = getUserId(user);

    if (!recipient) {
      throw new ApiError(401, "Unauthorized access.");
    }

    const notification = await repository.findNotificationById(notificationId);

    if (!notification) {
      throw new ApiError(404, "Notification not found.");
    }

    if (notification.recipient.toString() !== recipient.toString()) {
      dispatchPassiveTelemetry(
        () =>
          detectOwnershipViolation({
            user,
            resourceType: "NOTIFICATION",
            resourceId: notification._id || notificationId,
            ownerExists: Boolean(notification.recipient),
            isCrossTenant: false,
            decisionSource: "notification.service.markAsRead",
            reason: "NOTIFICATION_NOT_RECIPIENT",
          }),
        "notification.service.markAsRead",
      );
      throw new ApiError(403, "You can only access your own notifications.");
    }

    if (notification.isRead) {
      return notification;
    }

    return await repository.markAsRead(notificationId, recipient);
  },

  markAllAsRead: async (user) => {
    const recipient = getUserId(user);

    if (!recipient) {
      throw new ApiError(401, "Unauthorized access.");
    }

    const result = await repository.markAllAsRead(recipient);

    return {
      modifiedCount: result.modifiedCount || 0,
    };
  },
});

const notificationServices = createNotificationServices();

export const createNotification = notificationServices.createNotification;
export const getMyNotifications = notificationServices.getMyNotifications;
export const getUnreadCount = notificationServices.getUnreadCount;
export const markAsRead = notificationServices.markAsRead;
export const markAllAsRead = notificationServices.markAllAsRead;
