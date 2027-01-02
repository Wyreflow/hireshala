import express from "express";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { optionalAuthMiddleware } from "../../../middlewares/optionalAuth.middleware.js";
import visitorId from "../../../middlewares/visitorId.middleware.js";
import { jobEventRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";
import { recordEvents, getJobPerformance } from "../controllers/jobEvents.controller.js";

const router = express.Router();

/**
 * @swagger
 * /api/v1/job-events:
 *   post:
 *     summary: Record a job event (impression, click, or application started)
 *     description: >
 *       Public endpoint called by candidate-facing pages to log when a job
 *       is seen, clicked, or when an application is started. Works for both
 *       logged-in and anonymous visitors. Anonymous visitors are tracked via
 *       a `vid` cookie set automatically on first call.
 *     tags:
 *       - Job Events
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - type
 *               - jobIds
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [impression, click, apply_started]
 *                 description: The kind of event being recorded
 *                 example: impression
 *               jobIds:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 50
 *                 items:
 *                   type: string
 *                   description: Valid MongoDB ObjectId of a Job
 *                   example: 66f1a2b3c4d5e6f7a8b9c0d1
 *     responses:
 *       204:
 *         description: Event(s) recorded successfully. No response body.
 *       400:
 *         description: Invalid or missing `type`/`jobIds`
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Invalid event type
 */
router.post("/", jobEventRateLimiter, visitorId, optionalAuthMiddleware, recordEvents);

/**
 * @swagger
 * /api/v1/job-events/{jobId}/performance:
 *   get:
 *     summary: Get performance stats for a job posting
 *     description: >
 *       Returns impressions, clicks, started applications, and finished
 *       applications for a job. Only accessible to the recruiter who owns
 *       the job.
 *     tags:
 *       - Job Events
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *           example: 66f1a2b3c4d5e6f7a8b9c0d1
 *         description: MongoDB ObjectId of the job
 *     responses:
 *       200:
 *         description: Performance stats retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     impressions:
 *                       type: integer
 *                       example: 315
 *                     clicks:
 *                       type: integer
 *                       example: 231
 *                     startedApps:
 *                       type: integer
 *                       example: 162
 *                     finishedApps:
 *                       type: integer
 *                       example: 146
 *       401:
 *         description: Not authenticated
 *       403:
 *         description: Authenticated, but not the owner of this job
 *       404:
 *         description: Job not found
 */
router.get("/:jobId/performance", authMiddleware, getJobPerformance);

export default router;