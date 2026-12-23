import express from "express";

import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import {
  getMyNotificationsController,
  getUnreadCountController,
  markAsReadController,
  markAllAsReadController,
} from "../controllers/notification.controller.js";
import { canAccessNotifications } from "../permissions/notification.permissions.js";
import {
  validateNotificationParams,
  validateNotificationQuery,
} from "../validations/notification.validation.js";

const router = express.Router();

// All notification endpoints belong to the signed-in user identified by the
// access token. This must run before permission checks that read `req.user`.
router.use(authMiddleware);

/**
 * @swagger
 * tags:
 *   name: Notifications
 *   description: In-app notification APIs
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     Notification:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *         recipient:
 *           type: string
 *         title:
 *           type: string
 *         message:
 *           type: string
 *         type:
 *           type: string
 *           enum:
 *             - WELCOME
 *             - APPLICATION_SUBMITTED
 *             - APPLICATION_SHORTLISTED
 *             - INTERVIEW_SCHEDULED
 *             - INTERVIEW_RESCHEDULED
 *             - INTERVIEW_CANCELLED
 *             - OFFER_RECEIVED
 *             - OFFER_ACCEPTED
 *             - OFFER_REJECTED
 *             - NEW_CANDIDATE_APPLIED
 *             - CANDIDATE_ACCEPTED_INTERVIEW
 *             - CANDIDATE_DECLINED_INTERVIEW
 *             - PASSWORD_UPDATED
 *             - PROFILE_VIEWED
 *             - JOB_MATCH_FOUND
 *             - OPPORTUNITY_MATCH_FOUND
 *             - ADDITIONAL_INFORMATION_REQUESTED
 *         isRead:
 *           type: boolean
 *         metadata:
 *           type: object
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 *     NotificationPagination:
 *       type: object
 *       properties:
 *         page:
 *           type: integer
 *           example: 1
 *         limit:
 *           type: integer
 *           example: 20
 *         total:
 *           type: integer
 *           example: 45
 *         totalPages:
 *           type: integer
 *           example: 3
 */

/**
 * @swagger
 * /api/v1/notifications:
 *   get:
 *     summary: Get my notifications
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Number of notifications per page. Student and candidate accounts are capped at the five newest notifications.
 *       - in: query
 *         name: isRead
 *         schema:
 *           type: boolean
 *         description: Filter by read status
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum:
 *             - WELCOME
 *             - APPLICATION_SUBMITTED
 *             - APPLICATION_SHORTLISTED
 *             - INTERVIEW_SCHEDULED
 *             - INTERVIEW_RESCHEDULED
 *             - INTERVIEW_CANCELLED
 *             - OFFER_RECEIVED
 *             - OFFER_ACCEPTED
 *             - OFFER_REJECTED
 *             - NEW_CANDIDATE_APPLIED
 *             - CANDIDATE_ACCEPTED_INTERVIEW
 *             - CANDIDATE_DECLINED_INTERVIEW
 *             - PASSWORD_UPDATED
 *             - PROFILE_VIEWED
 *             - JOB_MATCH_FOUND
 *             - OPPORTUNITY_MATCH_FOUND
 *             - ADDITIONAL_INFORMATION_REQUESTED
 *         description: Filter by notification type
 *     responses:
 *       200:
 *         description: Notifications fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 data:
 *                   type: object
 *                   properties:
 *                     notifications:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Notification'
 *                     pagination:
 *                       $ref: '#/components/schemas/NotificationPagination'
 *                 message:
 *                   type: string
 *                   example: Notifications fetched successfully.
 *                 success:
 *                   type: boolean
 *                   example: true
 *       401:
 *         description: Unauthorized access
 */
router.get(
  "/",
  canAccessNotifications,
  validateNotificationQuery,
  getMyNotificationsController
);

/**
 * @swagger
 * /api/v1/notifications/unread-count:
 *   get:
 *     summary: Get unread notification count
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Unread notification count fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 data:
 *                   type: object
 *                   properties:
 *                     unreadCount:
 *                       type: integer
 *                       example: 5
 *                 message:
 *                   type: string
 *                   example: Unread notification count fetched successfully.
 *                 success:
 *                   type: boolean
 *                   example: true
 *       401:
 *         description: Unauthorized access
 */
router.get(
  "/unread-count",
  canAccessNotifications,
  getUnreadCountController
);

/**
 * @swagger
 * /api/v1/notifications/read-all:
 *   patch:
 *     summary: Mark all notifications as read
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All notifications marked as read successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 data:
 *                   type: object
 *                   properties:
 *                     modifiedCount:
 *                       type: integer
 *                       example: 3
 *                 message:
 *                   type: string
 *                   example: All notifications marked as read successfully.
 *                 success:
 *                   type: boolean
 *                   example: true
 *       401:
 *         description: Unauthorized access
 */
router.patch(
  "/read-all",
  canAccessNotifications,
  markAllAsReadController
);

/**
 * @swagger
 * /api/v1/notifications/{id}/read:
 *   patch:
 *     summary: Mark a notification as read
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Notification id
 *     responses:
 *       200:
 *         description: Notification marked as read successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 data:
 *                   $ref: '#/components/schemas/Notification'
 *                 message:
 *                   type: string
 *                   example: Notification marked as read successfully.
 *                 success:
 *                   type: boolean
 *                   example: true
 *       401:
 *         description: Unauthorized access
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Notification not found
 */
router.patch(
  "/:id/read",
  canAccessNotifications,
  validateNotificationParams,
  markAsReadController
);

export default router;
