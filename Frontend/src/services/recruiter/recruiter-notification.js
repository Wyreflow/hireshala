import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Internal helper to execute API requests with standard response handling
 * @param {Function} requestFn
 */
async function executeApiRequest(requestFn) {
  try {
    const response = await requestFn();
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch recruiter notifications with pagination and filter options
 * @param {Object} params - { page, limit, isRead, filter }
 */
export function getRecruiterNotifications(params = {}) {
  return executeApiRequest(() => PrivateApi.get("/notifications", { params }));
}

/**
 * Get count of unread recruiter notifications
 */
export function getRecruiterUnreadNotificationCount() {
  return executeApiRequest(() => PrivateApi.get("/notifications/unread-count"));
}

/**
 * Mark a single recruiter notification as read by ID
 * @param {string} notificationId
 */
export function markRecruiterNotificationAsRead(notificationId) {
  if (!notificationId) {
    return ApiResponseMessage.err(new Error("Notification ID is required"));
  }
  return executeApiRequest(() =>
    PrivateApi.patch(`/notifications/${notificationId}/read`)
  );
}

/**
 * Mark all recruiter notifications as read
 */
export function markRecruiterAllNotificationsAsRead() {
  return executeApiRequest(() => PrivateApi.patch("/notifications/read-all"));
}
