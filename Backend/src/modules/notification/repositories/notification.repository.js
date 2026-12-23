import Notification from "../models/notification.model.js";
import User from "../../auth/models/user.model.js";
import { STUDENT_ROLES } from "../../../constants/roles.constant.js";

export const STUDENT_NOTIFICATION_LIMIT = 5;

const buildRecipientQuery = (recipient, { isRead, type } = {}) => {
  const query = { recipient };

  if (typeof isRead === "boolean") {
    query.isRead = isRead;
  }

  if (type) {
    query.type = type;
  }

  return query;
};

export const createNotification = async (notificationData) => {
  return await Notification.create(notificationData);
};

export const pruneStudentNotifications = async (recipient) => {
  const isStudent = await User.exists({
    _id: recipient,
    role: { $in: STUDENT_ROLES },
  });
  if (!isStudent) {
    return 0;
  }

  const latestNotifications = await Notification.find({ recipient })
    .sort({ createdAt: -1, _id: -1 })
    .select("_id")
    .limit(STUDENT_NOTIFICATION_LIMIT)
    .lean();

  if (latestNotifications.length < STUDENT_NOTIFICATION_LIMIT) {
    return 0;
  }

  const retainedIds = latestNotifications.map(({ _id }) => _id);
  const result = await Notification.deleteMany({
    recipient,
    _id: { $nin: retainedIds },
  });

  return result.deletedCount || 0;
};

export const findNotificationsByRecipient = async (
  recipient,
  { page = 1, limit = 20, isRead, type } = {}
) => {
  const query = buildRecipientQuery(recipient, { isRead, type });

  return await Notification.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
};

export const countNotificationsByRecipient = async (recipient, filters = {}) => {
  return await Notification.countDocuments(buildRecipientQuery(recipient, filters));
};

export const findNotificationById = async (id) => {
  return await Notification.findById(id);
};

export const markAsRead = async (id, recipient) => {
  return await Notification.findOneAndUpdate(
    {
      _id: id,
      recipient,
    },
    {
      $set: {
        isRead: true,
      },
    },
    {
      new: true,
    }
  ).lean();
};

export const markAllAsRead = async (recipient) => {
  return await Notification.updateMany(
    {
      recipient,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
      },
    }
  );
};

export const getUnreadCount = async (recipient) => {
  return await Notification.countDocuments({
    recipient,
    isRead: false,
  });
};
