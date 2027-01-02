 import express from "express";

import {
  getRecruiterStats,
  getRecruitersController,
} from "../controllers/recruiter.controller.js";

import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { validateGetRecruitersQuery } from "../validations/recruiter.validation.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

/**
 * @swagger
 * /api/v1/admin/recruiters:
 *   get:
 *     summary: Get all recruiters
 *     description: >
 *       Returns a paginated list of recruiters for the admin portal.
 *       Supports searching by recruiter name or company name and filtering
 *       by recruiter account status.
 *     tags:
 *       - Admin - Recruiter Account Status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         required: false
 *         schema:
 *           type: string
 *         description: Search by recruiter name or company name
 *         example: Razorpay
 *
 *       - in: query
 *         name: status
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - under_review
 *             - approved
 *             - rejected
 *             - on_hold
 *         description: Filter recruiters by account status
 *         example: approved
 *
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of recruiters per page
 *
 *       - in: query
 *         name: dateRange
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - "30"
 *         description: Filter recruiters created within the last 30 days
 *         example: "30"
 *
 *     responses:
 *       200:
 *         description: Recruiters fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 message:
 *                   type: string
 *                   example: Recruiters fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     recruiters:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                             example: 689c12345678901234567890
 *                           recruiterName:
 *                             type: string
 *                             example: Aarav Sharma
 *                           companyName:
 *                             type: string
 *                             example: Razorpay
 *                           joiningDate:
 *                             type: string
 *                             format: date-time
 *                             example: 2026-07-04T00:00:00.000Z
 *                           companyEmail:
 *                             type: string
 *                             example: aarav.sharma@google.com
 *                           personalEmail:
 *                             type: string
 *                             example: aarav.sharma@gmail.com
 *                           contactNumber:
 *                             type: string
 *                             example: "+91 9876543210"
 *                           lastLogin:
 *                             type: string
 *                             format: date-time
 *                             nullable: true
 *                             example: 2026-07-10T14:28:00.000Z
 *                           accountStatus:
 *                             type: string
 *                             enum:
 *                               - under_review
 *                               - approved
 *                               - rejected
 *                               - on_hold
 *                             example: approved
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         currentPage:
 *                           type: integer
 *                           example: 1
 *                         limit:
 *                           type: integer
 *                           example: 10
 *                         totalRecords:
 *                           type: integer
 *                           example: 44
 *                         totalPages:
 *                           type: integer
 *                           example: 5
 *
 *       401:
 *         description: Authentication required
 *
 *       403:
 *         description: Admin access required
 *
 *       500:
 *         description: Internal server error
 */
router.get(
  "/",
  authMiddleware,
  // adminMiddleware,
  validateGetRecruitersQuery,
  getRecruitersController
);

/**
 * @swagger
 * /api/v1/admin/recruiters/stats:
 *   get:
 *     summary: Get recruiter account statistics
 *     description: >
 *       Returns the total number of recruiters and their account
 *       status counts for the admin dashboard.
 *     tags:
 *       - Admin - Recruiter Account Status
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Recruiter statistics fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 message:
 *                   type: string
 *                   example: Recruiter statistics fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     total:
 *                       type: integer
 *                       example: 128
 *                     underReview:
 *                       type: integer
 *                       example: 45
 *                     rejected:
 *                       type: integer
 *                       example: 45
 *                     approved:
 *                       type: integer
 *                       example: 75
 *                     onHold:
 *                       type: integer
 *                       example: 15
 *
 *       401:
 *         description: Authentication required
 *
 *       403:
 *         description: Admin access required
 *
 *       500:
 *         description: Internal server error
 */
router.get(
  "/stats",
  authMiddleware,
  // adminMiddleware,
  getRecruiterStats
);

export default router;