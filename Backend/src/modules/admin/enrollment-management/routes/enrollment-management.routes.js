import express from "express";
import {
  getEnrollmentStatsController,
  getEnrollmentsController,
  exportEnrollmentsController,
  getRefundsController,
  getRefundStatsController,
  syncRefundRequestsController,
  updateRefundStatusController,
  getInternshipEnrollmentProfileController,
  updateEnrollmentStatusController,
  reconcileEnrollmentsController,
} from "../controllers/enrollment-management.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { requireExportCsvPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import { 
  validateEnrollmentsQuery,
  validateRefundsQuery,
  validateRefundStatusUpdate,
  validateUpdateEnrollmentStatus,
  validateReconcileQuery,
  validateLaunchpadEnrollmentsQuery,
} from "../validations/enrollment-management.validation.js";
import enrollmentController from "../controllers/enrollment-management.controller.js";
import { validate } from "../../../../middlewares/validate.middleware.js";
import {
  reviewApplicationSchema,
  updateLaunchpadStatusSchema,
  recordLaunchpadPaymentSchema,
  updateLaunchpadPaymentSchema,
} from "../validations/enrollment-management.validation.js";



const router = express.Router();

// Secures all endpoints under enrollment-management for admin use
router.use(authMiddleware, adminMiddleware);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/stats:
 *   get:
 *     summary: Get premium internship program enrollment statistics
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistics fetched successfully
 */
router.get("/stats", getEnrollmentStatsController);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/export:
 *   get:
 *     summary: Export enrolled students list as CSV
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: CSV file generated successfully
 */
router.get("/export", validateEnrollmentsQuery, requireExportCsvPermission, exportEnrollmentsController);

/**
 * @swagger
 * /api/v1/admin/enrollment-management:
 *   get:
 *     summary: Get paginated list of enrolled students
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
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
 *     responses:
 *       200:
 *         description: Enrollments fetched successfully
 */
router.get("/", validateEnrollmentsQuery, getEnrollmentsController);


// lunchpad 

/**
 * @swagger
 * /api/v1/admin/enrollment-management/applications/{applicationId}/review:
 *   patch:
 *     summary: Review Corporate Launchpad application
 *     description: Accepts or rejects a submitted Corporate Launchpad application. When an application is accepted, a Launchpad enrollment is automatically created.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: applicationId
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ID of the Corporate Launchpad application
 *         example: 66c8f1a2b123456789abcdef
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - reviewStatus
 *             properties:
 *               reviewStatus:
 *                 type: string
 *                 enum:
 *                   - ACCEPTED
 *                   - REJECTED
 *                 example: ACCEPTED
 *     responses:
 *       200:
 *         description: Application review status updated successfully.
 *       400:
 *         description: Invalid review status or application is not submitted.
 *       404:
 *         description: Corporate Launchpad application not found.
 *       409:
 *         description: Enrollment already exists for this application.
 *       401:
 *         description: Unauthorized.
 *       500:
 *         description: Internal server error.
 */
router.patch(
  "/applications/:applicationId/review",
  validate(reviewApplicationSchema),
  enrollmentController.updateLaunchpadApplicationReviewStatus
);


/**
 * @swagger
 * /api/v1/admin/enrollment-management/corporate-launchpad/stats:
 *   get:
 *     summary: Get Corporate Launchpad enrollment statistics
 *     description: Returns statistics displayed on the Admin Enroll Corporate Launchpad page.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Corporate Launchpad enrollment statistics fetched successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Corporate Launchpad enrollment statistics fetched successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalCandidates:
 *                       type: integer
 *                       example: 120
 *                     totalCompanies:
 *                       type: integer
 *                       example: 15
 *                     ongoingLaunchpad:
 *                       type: integer
 *                       example: 70
 *                     completedLaunchpad:
 *                       type: integer
 *                       example: 25
 *                     pendingLaunchpad:
 *                       type: integer
 *                       example: 25
 *       401:
 *         description: Unauthorized.
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/corporate-launchpad/stats",
  enrollmentController.getLaunchpadEnrollmentStats
);


/**
 * @swagger
 * /api/v1/admin/enrollment-management/corporate-launchpad:
 *   get:
 *     summary: Get Corporate Launchpad enrollment list
 *     description: Fetches the enrolled candidates for the Admin Enroll Corporate Launchpad page with pagination, search, filtering, and sorting.
 *     tags:
 *       - Admin - Enrollment Management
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
 *         example: 1
 *
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of records per page
 *         example: 10
 *
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by enrollment ID, candidate first name, last name, or email
 *         example: Aman
 *
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum:
 *             - PENDING
 *             - ONGOING
 *             - COMPLETED
 *         description: Filter enrollments by status
 *         example: ONGOING
 *
 *       - in: query
 *         name: companyId
 *         schema:
 *           type: string
 *         description: Filter enrollments by company ID
 *         example: 66c8f1a2b123456789abcdef
 *
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum:
 *             - createdAt
 *             - enrollmentId
 *             - status
 *             - startDate
 *         description: Field used for sorting
 *         example: createdAt
 *
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum:
 *             - asc
 *             - desc
 *           default: desc
 *         description: Sorting order
 *         example: desc
 *
 *     responses:
 *       200:
 *         description: Corporate Launchpad enrollments fetched successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Corporate Launchpad enrollments fetched successfully.
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       enrollmentId:
 *                         type: string
 *                         example: LPE-2026-0001
 *                       candidateId:
 *                         type: string
 *                         example: 66c8f1a2b123456789abcdef
 *                       companyId:
 *                         type: string
 *                         nullable: true
 *                         example: 66c8f1a2b123456789abcd
 *                       status:
 *                         type: string
 *                         enum:
 *                           - PENDING
 *                           - ONGOING
 *                           - COMPLETED
 *                         example: PENDING
 *                       startDate:
 *                         type: string
 *                         format: date-time
 *                         nullable: true
 *                       completedAt:
 *                         type: string
 *                         format: date-time
 *                         nullable: true
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *                       firstName:
 *                         type: string
 *                         example: Aman
 *                       lastName:
 *                         type: string
 *                         example: Mishra
 *                       email:
 *                         type: string
 *                         format: email
 *                         example: aman@gmail.com
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 10
 *                     total:
 *                       type: integer
 *                       example: 120
 *                     totalPages:
 *                       type: integer
 *                       example: 12
 *       401:
 *         description: Unauthorized.
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/corporate-launchpad",
  validateLaunchpadEnrollmentsQuery,
  enrollmentController.getLaunchpadEnrollments
);


/**
 * @swagger
 * /api/v1/admin/enrollment-management/corporate-launchpad/{enrollmentId}:
 *   get:
 *     summary: Get Corporate Launchpad enrollment profile
 *     description: Fetches the complete enrollment profile of a Corporate Launchpad candidate, including candidate details and the associated Corporate Launchpad application.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: enrollmentId
 *         required: true
 *         schema:
 *           type: string
 *         description: Unique Corporate Launchpad enrollment ID
 *         example: LPE-2026-0001
 *     responses:
 *       200:
 *         description: Corporate Launchpad enrollment profile fetched successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Corporate Launchpad enrollment profile fetched successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     enrollmentId:
 *                       type: string
 *                       example: LPE-2026-0001
 *                     status:
 *                       type: string
 *                       enum:
 *                         - PENDING
 *                         - ONGOING
 *                         - COMPLETED
 *                       example: PENDING
 *                     startDate:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                     completedAt:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                     applicationId:
 *                       type: string
 *                       example: 66c8f1a2b123456789abcdef
 *                     companyId:
 *                       type: string
 *                       nullable: true
 *                     candidate:
 *                       type: object
 *                       properties:
 *                         _id:
 *                           type: string
 *                           example: 66c8f1a2b123456789abcdef
 *                         firstName:
 *                           type: string
 *                           example: Aman
 *                         lastName:
 *                           type: string
 *                           example: Mishra
 *                         email:
 *                           type: string
 *                           format: email
 *                           example: aman@gmail.com
 *                         personal:
 *                           type: object
 *                         academics:
 *                           type: object
 *                         experience:
 *                           type: object
 *                         preferences:
 *                           type: object
 *                         resume:
 *                           type: object
 *                           nullable: true
 *                     application:
 *                       type: object
 *                       description: Corporate Launchpad application details
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Corporate Launchpad enrollment not found.
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/corporate-launchpad/:enrollmentId",
  enrollmentController.getLaunchpadEnrollmentProfile
);

router.patch(
  "/corporate-launchpad/:enrollmentId/status",
  validate(updateLaunchpadStatusSchema),
  enrollmentController.updateLaunchpadEnrollmentStatus
);

router.post(
  "/corporate-launchpad/:enrollmentId/payments",
  validate(recordLaunchpadPaymentSchema),
  enrollmentController.recordLaunchpadOfflinePayment
);

router.patch(
  "/corporate-launchpad/:enrollmentId/payments/:paymentId",
  validate(updateLaunchpadPaymentSchema),
  enrollmentController.updateLaunchpadOfflinePayment
);

router.delete(
  "/corporate-launchpad/:enrollmentId/payments/:paymentId",
  enrollmentController.deleteLaunchpadOfflinePayment
);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/refunds/stats:
 *   get:
 *     summary: Get refund statistics
 *     description: Returns totals for total requests, approved, pending, and rejected refunds.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistics fetched successfully
 */
router.get("/refunds/stats", getRefundStatsController);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/refunds:
 *   get:
 *     summary: Get paginated and searchable list of refund requests
 *     description: Fetches students whose 30 days cycle is over and require a refund.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by request ID, order ID, candidate name, or email
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING, APPROVED, REJECTED]
 *         description: Filter by refund request status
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
 *     responses:
 *       200:
 *         description: Refund requests fetched successfully
 */
router.post("/refunds/sync", syncRefundRequestsController);
router.get("/refunds", validateRefundsQuery, getRefundsController);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/refunds/{id}/status:
 *   patch:
 *     summary: Update refund request status
 *     description: Approves or rejects a refund request.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ID of the refund request
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [APPROVED, REJECTED]
 *                 example: APPROVED
 *     responses:
 *       200:
 *         description: Refund request status updated successfully
 */
router.patch("/refunds/:id/status", validateRefundStatusUpdate, updateRefundStatusController);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/internships/{id}:
 *   get:
 *     summary: Get detailed internship enrollment profile
 *     description: Fetches full candidate, user, and internship details of an enrolled student.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ID of the internship enrollment
 *     responses:
 *       200:
 *         description: Internship enrollment profile fetched successfully
 */
router.get("/internships/:id", getInternshipEnrollmentProfileController);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/internships/{id}/status:
 *   patch:
 *     summary: Update internship enrollment status
 *     description: Updates the status of an internship enrollment to any of the 6 allowed statuses.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ID of the internship enrollment
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [PENDING, SELECTED, REFUND, ONGOING, RUNNING, COMPLETED]
 *     responses:
 *       200:
 *         description: Enrollment status updated successfully
 *       400:
 *         description: Invalid status or enrollment ID format
 *       404:
 *         description: Internship enrollment not found
 */
router.patch(
  "/internships/:id/status",
  validateUpdateEnrollmentStatus,
  updateEnrollmentStatusController
);

router.patch(
  "/:id/status",
  validateUpdateEnrollmentStatus,
  updateEnrollmentStatusController
);

/**
 * @swagger
 * /api/v1/admin/enrollment-management/reconcile:
 *   post:
 *     summary: Reconcile payments and internship enrollments
 *     description: Identifies successful payments without enrollments and unlinked applications, safely recovering them.
 *     tags:
 *       - Admin - Enrollment Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: dryRun
 *         schema:
 *           type: boolean
 *           default: false
 *         description: When true, simulates reconciliation without writing changes
 *     responses:
 *       200:
 *         description: Reconciliation completed successfully
 */
router.post(
  "/reconcile",
  validateReconcileQuery,
  reconcileEnrollmentsController
);

export default router;
