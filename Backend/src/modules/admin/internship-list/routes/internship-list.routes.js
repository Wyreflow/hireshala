import { Router } from "express";

import {
  getAdminInternshipsController,
  getAdminInternshipDetailsController,
  updateAdminInternshipStatusController,
  deleteAdminInternshipController,
} from "../controllers/internship-list.controller.js";

import { getInternshipApplicantsController } from "../controllers/internship-applicants.controller.js";

import {
  validateAdminInternshipListQuery,
  validateAdminInternshipParams,
  validateAdminInternshipStatusUpdate,
  validateAdminInternshipDelete,
} from "../validations/internship-list.validation.js";



const router = Router();


/* ========================================================================== */
/*                         ADMIN INTERNSHIP LIST                              */
/* ========================================================================== */

/**
 * @swagger
 * tags:
 *   name: Admin Internship List
 *   description: Admin Internship Posted List APIs
 */

/* -------------------------------------------------------------------------- */
/* 1. GET ADMIN INTERNSHIP LIST                                               */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/admin/internship-list:
 *   get:
 *     summary: Get internships for Admin Internship Posted List
 *     description: |
 *       Fetches internship listings displayed on the Admin
 *       Internship Posted List page.
 *
 *       Returns:
 *       - Total internships
 *       - Approved internships
 *       - Pending review internships
 *       - Rejected internships
 *       - Paginated internship listings
 *
 *       Supports:
 *       - Search by internship title, department, category, location, or company name
 *       - Status filter
 *       - Work mode filter
 *       - Pagination
 *
 *     tags:
 *       - Admin Internship List
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *         description: Number of internships per page
 *
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by title, department, category, location, or company name
 *
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum:
 *             - DRAFT
 *             - UNDER_REVIEW
 *             - PUBLISHED
 *             - REJECTED
 *             - CLOSED
 *             - ON_HOLD
 *         description: Filter internships by status
 *
 *       - in: query
 *         name: workMode
 *         schema:
 *           type: string
 *           enum:
 *             - ONSITE
 *             - HYBRID
 *             - REMOTE
 *         description: Filter internships by work mode
 *
 *     responses:
 *       200:
 *         description: Admin internships fetched successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */

router.get(
  "/",
  validateAdminInternshipListQuery,
  getAdminInternshipsController,
);

/* -------------------------------------------------------------------------- */
/* 2. GET ADMIN INTERNSHIP DETAILS                                            */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/admin/internship-list/{id}:
 *   get:
 *     summary: Get internship details for Admin
 *     description: |
 *       Fetches complete internship details when the Admin
 *       clicks the View button from the Internship Posted List.
 *
 *       Returns:
 *       - Internship information
 *       - Company information
 *       - Company verification status
 *       - Recruiter information
 *       - Skills
 *       - Stipend
 *       - Work mode
 *       - Location
 *       - Application deadline
 *       - Internship status
 *
 *     tags:
 *       - Admin Internship List
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB internship ID
 *
 *     responses:
 *       200:
 *         description: Internship details fetched successfully
 *       400:
 *         description: Invalid internship ID
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Internship not found
 */

router.get(
  "/:id",
  validateAdminInternshipParams,
  getAdminInternshipDetailsController,
);

/* -------------------------------------------------------------------------- */
/* GET REAL APPLICANTS OF AN INTERNSHIP                                       */
/* -------------------------------------------------------------------------- */

router.get(
  "/:id/applications",
  validateAdminInternshipParams,
  getInternshipApplicantsController,
);

/* -------------------------------------------------------------------------- */
/* 3. UPDATE ADMIN INTERNSHIP STATUS                                         */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/admin/internship-list/{id}/status:
 *   patch:
 *     summary: Approve, reject, or put an internship on hold
 *     description: |
 *       Updates internship status from the Admin Internship
 *       Details screen.
 *
 *       Supported actions:
 *       - PUBLISHED → Approve
 *       - REJECTED → Reject
 *       - ON_HOLD → On Hold
 *
 *     tags:
 *       - Admin Internship List
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB internship ID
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
 *                   - PUBLISHED
 *                   - REJECTED
 *                   - ON_HOLD
 *                 example: PUBLISHED
 *
 *     responses:
 *       200:
 *         description: Internship status updated successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Internship not found
 */

router.patch(
  "/:id/status",
  validateAdminInternshipParams,
  validateAdminInternshipStatusUpdate,
  updateAdminInternshipStatusController,
);

router.patch(
  "/:id/delete",
  validateAdminInternshipParams,
  validateAdminInternshipDelete,
  deleteAdminInternshipController,
);

export default router;