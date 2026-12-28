import { Router } from "express";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireRecruiter, requireApprovedRecruiter } from "../../recruiter/permissions/recruiter.permissions.js";
import * as interviewController from "../controllers/interview.controller.js";
// import authenticate from "../../auth/middlewares/authenticate.middleware.js";

import {
  scheuleInterviewValidation,
  updateInterviewValidation,
  interviewIdValidation,
  interviewListValidation,
} from "../validations/interview.validation.js";
const router = Router();
/**
 * @swagger
 * tags:
 *   name: Interview
 *   description: Interview management APIs
 */

/**
 * @swagger
 * /api/v1/interviews:
 *   post:
 *     summary: Schedule a new interview
 *     tags:
 *       - Interview
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - applicationId
 *               - scheduledAt
 *             properties:
 *               applicationId:
 *                 type: string
 *                 example: "6891a4d5c3f4d6f1a1234567"
 *               scheduledAt:
 *                 type: string
 *                 format: date-time
 *                 example: "2026-08-10T10:00:00.000Z"
 *     responses:
 *       201:
 *         description: Interview scheduled successfully.
 *       400:
 *         description: Invalid request body.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Application not found.
 *       409:
 *         description: Interview already exists.
 *       500:
 *         description: Internal server error.
 */
router.post(
  "/",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  scheuleInterviewValidation,
  interviewController.scheduleInterview,
);
/**
 * @swagger
 * /api/v1/interviews/{interviewId}:
 *   patch:
 *     summary: Update an interview
 *     tags:
 *       - Interview
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: interviewId
 *         required: true
 *         schema:
 *           type: string
 *           example: "6892a6f0d6d40c65d91b8d44"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               scheduledAt:
 *                 type: string
 *                 format: date-time
 *                 example: "2026-08-12T11:00:00.000Z"
 *               status:
 *                 type: string
 *                 enum:
 *                   - UPCOMING
 *                   - RESCHEDULED
 *                   - COMPLETED
 *                   - CANCELLED
 *                 example: RESCHEDULED
 *     responses:
 *       200:
 *         description: Interview updated successfully.
 *       400:
 *         description: Invalid request body.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Interview not found.
 *       500:
 *         description: Internal server error.
 */
router.patch(
  "/:interviewId",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  updateInterviewValidation,
  interviewController.updateInterview,
);

// Keep this static path before /:interviewId so "recruiter" is not treated
// as an interview ID.
router.get(
  "/recruiter/list",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  interviewListValidation,
  interviewController.getRecruiterInterviews,
);

/**
 * @swagger
 * /api/v1/interviews/{interviewId}:
 *   get:
 *     summary: Get interview details by ID
 *     tags:
 *       - Interview
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: interviewId
 *         required: true
 *         schema:
 *           type: string
 *         example: "6892a6f0d6d40c65d91b8d44"
 *     responses:
 *       200:
 *         description: Interview fetched successfully.
 *       400:
 *         description: Invalid interview ID.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       404:
 *         description: Interview not found.
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/:interviewId",
  authMiddleware,
  interviewIdValidation,
  interviewController.getInterviewById,
);

/**
 * @swagger
 * /api/v1/interviews/recruiter/list:
 *   get:
 *     summary: Get interviews scheduled by the authenticated recruiter
 *     tags:
 *       - Interview
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum:
 *             - UPCOMING
 *             - RESCHEDULED
 *             - COMPLETED
 *             - CANCELLED
 *     responses:
 *       200:
 *         description: Recruiter interviews fetched successfully.
 *       400:
 *         description: Invalid query parameters.
 *       401:
 *         description: Unauthorized.
 *       500:
 *         description: Internal server error.
 */
export default router;
