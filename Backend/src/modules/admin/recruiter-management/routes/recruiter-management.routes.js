 import express from "express";

import {
  updateRecruiterStatusController,
  getRecruiterDetailsController,
  getRecruiterManagementStatsController,
  exportRecruitersController,
  provisionManagedRecruiterController,
} from "../controllers/recruiter-management.controller.js";
import {
  getRecruiterOverviewController,
  updateRecruiterCompanyController,
  updateRecruiterProfileController,
} from "../controllers/recruiter-overview.controller.js";
import { updateRecruiterAccessController } from "../controllers/recruiter-access.controller.js";
import {
  getRecruiterPlansController,
  getRecruiterPlanDetailsController,
  updateRecruiterPlanController,
} from "../controllers/recruiter-plan.controller.js";
import { validate } from "../../../../middlewares/validate.middleware.js";
import { updateRecruiterPlanSchema } from "../validations/recruiter-plan.validation.js";
import {
  createManagedHrAccountSchema,
  updateManagedHrAccountSchema,
} from "../validations/managed-hr-management.validation.js";

import {
  getManagedHrAccountsController,
  getManagedHrAccountByIdController,
  createManagedHrAccountController,
  updateManagedHrAccountController,
  disableManagedHrAccountController,
  getManagedHrOverviewController,
  resetManagedHrPasswordController,
  getManagedHrActivityController,
} from "../controllers/managed-hr-management.controller.js";

import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { requireExportCsvPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import { validateExportRecruitersQuery } from "../../recruiter-acc-status/validations/recruiter.validation.js";
import {
  validateManagedHrAccountsQuery,
  validateRecruiterPlansQuery,
  validateUpdateRecruiterCompany,
  validateUpdateRecruiterProfile,
} from "../validations/recruiter-management.validation.js";

const router = express.Router();

// Enforce authentication and admin/sub-admin RBAC across every recruiter-management route.
router.use(authMiddleware, adminMiddleware);

/* =========================================================================
   MANAGED HIRING HR PORTAL ENDPOINTS
   ========================================================================= */

// These admin endpoints manage HR accounts (including password resets), so
// they must never be reachable anonymously. adminMiddleware also lets
// sub-admins holding recruiter-account-management through.

router.get("/managed-hr/accounts", validateManagedHrAccountsQuery, getManagedHrAccountsController);
router.get("/managed-hr/activity", getManagedHrActivityController);
router.get("/managed-hr/overview", getManagedHrOverviewController);
router.get("/managed-hr/accounts/:recruiterId", getManagedHrAccountByIdController);
router.post(
  "/managed-hr/accounts",
  validate(createManagedHrAccountSchema),
  createManagedHrAccountController
);
router.put(
  "/managed-hr/accounts/:recruiterId",
  validate(updateManagedHrAccountSchema),
  updateManagedHrAccountController
);
router.patch(
  "/managed-hr/accounts/:recruiterId",
  validate(updateManagedHrAccountSchema),
  updateManagedHrAccountController
);
router.delete("/managed-hr/accounts/:recruiterId", disableManagedHrAccountController);
// Reset password for a managed HR account
router.post("/managed-hr/accounts/:recruiterId/reset-password", resetManagedHrPasswordController);

/* =========================================================================
   RECRUITER PLAN MANAGEMENT ENDPOINTS
   ========================================================================= */

router.get("/plans", validateRecruiterPlansQuery, getRecruiterPlansController);
router.get("/plans/:recruiterId", getRecruiterPlanDetailsController);
router.patch(
  "/plans/:recruiterId",
  validate(updateRecruiterPlanSchema),
  updateRecruiterPlanController
);


/**
 * @swagger
 * /api/v1/admin/recruiter-management/stats:
 *   get:
 *     summary: Get recruiter management statistics
 *     description: >
 *       Returns recruiter statistics for the Admin Recruiter Account
 *       Management dashboard.
 *     tags:
 *       - Admin - Recruiter Account Management
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *       200:
 *         description: Recruiter management statistics fetched successfully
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
 *                   example: Recruiter management statistics fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     total:
 *                       type: integer
 *                       example: 128
 *                     underReview:
 *                       type: integer
 *                       example: 20
 *                     approved:
 *                       type: integer
 *                       example: 75
 *                     rejected:
 *                       type: integer
 *                       example: 18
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
  getRecruiterManagementStatsController
);

/**
 * @swagger
 * /api/v1/admin/recruiter-management/export:
 *   get:
 *     summary: Export recruiters
 *     description: >
 *       Exports recruiter account management data as a CSV file.
 *       Supports searching by recruiter or company name and filtering
 *       by account status and creation date.
 *     tags:
 *       - Admin - Recruiter Account Management
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: query
 *         name: search
 *         required: false
 *         schema:
 *           type: string
 *         description: Search by recruiter name or company name
 *         example: Priya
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
 *         name: dateRange
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - "30"
 *         description: Export recruiters created within the last 30 days
 *         example: "30"
 *
 *     responses:
 *       200:
 *         description: Recruiters exported successfully
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *
 *       400:
 *         description: Invalid search, status, or date range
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
  "/export",
  requireExportCsvPermission,
  validateExportRecruitersQuery,
  exportRecruitersController
);

/**
 * @swagger
 * /api/v1/admin/recruiter-management/{recruiterId}:
 *   get:
 *     summary: Get recruiter account details
 *     description: >
 *       Returns complete account management details for a specific recruiter.
 *     tags:
 *       - Admin - Recruiter Account Management
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: recruiterId
 *         required: true
 *         description: Unique ID of the recruiter
 *         schema:
 *           type: string
 *         example: 689c12345678901234567890
 *
 *     responses:
 *       200:
 *         description: Recruiter details fetched successfully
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
 *                   example: Recruiter details fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: 689c12345678901234567890
 *                     recruiterName:
 *                       type: string
 *                       example: Aarav Sharma
 *                     companyName:
 *                       type: string
 *                       nullable: true
 *                       example: Razorpay
 *                     companyEmail:
 *                       type: string
 *                       nullable: true
 *                       example: aarav.sharma@razorpay.com
 *                     personalEmail:
 *                       type: string
 *                       nullable: true
 *                       example: aarav.sharma@gmail.com
 *                     contactNumber:
 *                       type: string
 *                       nullable: true
 *                       example: "+91 9876543210"
 *                     lastLogin:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                       example: 2026-08-20T14:28:00.000Z
 *                     accountCreated:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                       example: 2026-07-04T00:00:00.000Z
 *                     accountStatus:
 *                       type: string
 *                       enum:
 *                         - under_review
 *                         - approved
 *                         - rejected
 *                         - on_hold
 *                       example: approved
 *                     accountType:
 *                       type: string
 *                       nullable: true
 *                       example: managed_hiring
 *                     enquiryDate:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                     industry:
 *                       type: string
 *                       nullable: true
 *                       example: FinTech
 *                     companySize:
 *                       type: string
 *                       nullable: true
 *                       example: 51-200
 *                     website:
 *                       type: string
 *                       nullable: true
 *                       example: https://razorpay.com
 *                     location:
 *                       type: string
 *                       nullable: true
 *                       example: Bengaluru, India
 *                     joiningDate:
 *                       type: string
 *                       format: date-time
 *                       nullable: true
 *                       example: 2026-07-04T00:00:00.000Z
 *
 *       400:
 *         description: Recruiter ID is required
 *
 *       401:
 *         description: Authentication required
 *
 *       403:
 *         description: Admin access required
 *
 *       404:
 *         description: Recruiter not found
 *
 *       500:
 *         description: Internal server error
 */
router.get(
  "/:recruiterId",
  getRecruiterDetailsController
);

/**
 * @swagger
 * /api/v1/admin/recruiter-management/{recruiterId}/status:
 *   patch:
 *     summary: Update recruiter account status
 *     description: >
 *       Updates the account status of a recruiter.
 *     tags:
 *       - Admin - Recruiter Account Management
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: recruiterId
 *         required: true
 *         description: Unique ID of the recruiter
 *         schema:
 *           type: string
 *         example: 689c12345678901234567890
 *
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
 *                 enum:
 *                   - under_review
 *                   - approved
 *                   - rejected
 *                   - on_hold
 *                 example: approved
 *
 *     responses:
 *       200:
 *         description: Recruiter account status updated successfully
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
 *                   example: Recruiter account status updated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     recruiterId:
 *                       type: string
 *                       example: 689c12345678901234567890
 *                     accountStatus:
 *                       type: string
 *                       enum:
 *                         - under_review
 *                         - approved
 *                         - rejected
 *                         - on_hold
 *                       example: approved
 *
 *       400:
 *         description: Invalid recruiter ID or status
 *
 *       401:
 *         description: Authentication required
 *
 *       403:
 *         description: Admin access required
 *
 *       404:
 *         description: Recruiter not found
 *
 *       500:
 *         description: Internal server error
 */
router.patch(
  "/:recruiterId/status",
  updateRecruiterStatusController
);

/** Full profile, company, post counts and hired candidates for one recruiter. */
router.get(
  "/:recruiterId/overview",
  getRecruiterOverviewController
);

/** Admin update of a recruiter's linked company details. */
router.patch(
  "/:recruiterId/company",
  validateUpdateRecruiterCompany,
  updateRecruiterCompanyController
);

/** Admin update of a recruiter's personal/work profile details. */
router.patch(
  "/:recruiterId/profile",
  validateUpdateRecruiterProfile,
  updateRecruiterProfileController
);

/**
 * Block, unblock, blacklist, remove from blacklist or delete a recruiter account.
 * Body: { action: "block" | "unblock" | "blacklist" | "unblacklist" | "delete", reason }
 */
router.patch(
  "/:recruiterId/access",
  updateRecruiterAccessController
);

router.post(
  "/:recruiterId/provision-managed",
  provisionManagedRecruiterController
);

export default router;