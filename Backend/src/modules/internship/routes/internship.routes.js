import { Router } from "express";

import { authMiddleware, optionalAuthMiddleware } from "../../../middlewares/auth.middleware.js";
import {
  recruiterOnly,
  recruiterOrAdmin,
} from "../permissions/internship.permissions.js";
import { requireApprovedRecruiter } from "../../recruiter/permissions/recruiter.permissions.js";

import { internshipRateLimit } from "../utils/internship.rateLimit.js";
import extrasRouter from "./internship-extras.routes.js";
import { recruiterCompanyMiddleware } from "../../company/permissions/company.permissions.js";

import {
  createInternshipController,
  getPublicInternshipsController,
  getPublicInternshipByIdController,
  getRecruiterInternshipsController,
  getRecruiterInternshipByIdController,
  getInternshipDashboardStatsController,
  updateInternshipController,
  deleteInternshipController,
} from "../controllers/internship.controller.js";

import {
  validateCreateInternship,
  validateUpdateInternship,
  validateInternshipParams,
  validatePublicInternshipQuery,
  validateRecruiterInternshipQuery,
} from "../validations/internship.validation.js";

const router = Router();

// Extra APIs (saved, filters, trending, ...). Must stay first: fixed paths before /:id.
router.use(extrasRouter);

const publicLimit = internshipRateLimit({ max: 120 });

/**
 * @swagger
 * tags:
 *   name: Internship
 *   description: Internship Opportunity APIs
 */

/* -------------------------------------------------------------------------- */
/*                               Public Routes                                */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/internship:
 *   get:
 *     summary: Get public internship opportunities before login
 *     tags: [Internship]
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
 *           maximum: 50
 *           default: 10
 *         description: Number of internships per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Search title, department, category or location
 *       - in: query
 *         name: department
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Filter by department
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Filter by category
 *       - in: query
 *         name: workMode
 *         schema:
 *           type: string
 *           enum: [ONSITE, HYBRID, REMOTE]
 *         description: Filter by work mode
 *       - in: query
 *         name: location
 *         schema: { type: string, maxLength: 100 }
 *         description: Filter by location (partial match)
 *       - in: query
 *         name: duration
 *         schema: { type: string, maxLength: 50 }
 *         description: Filter by internship duration
 *       - in: query
 *         name: minStipend
 *         schema: { type: integer, minimum: 0 }
 *         description: Only internships paying at least this much
 *       - in: query
 *         name: featured
 *         schema: { type: boolean }
 *         description: Only featured internships
 *       - in: query
 *         name: sort
 *         schema: { type: string, enum: [newest, stipend, deadline], default: newest }
 *         description: Sort order
 *       - in: query
 *         name: cursor
 *         schema: { type: string, maxLength: 100 }
 *         description: Use the nextCursor from the previous response to get the next page (sort=newest only; page is then ignored)
 *     responses:
 *       200:
 *         description: Internships fetched successfully
 *       400:
 *         description: Validation error
 */

router.get(
  "/",
  publicLimit,
  validatePublicInternshipQuery,
  getPublicInternshipsController,
);

/* -------------------------------------------------------------------------- */
/*                             Recruiter Routes                               */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/internship/recruiter:
 *   get:
 *     summary: Get internships posted by the authenticated recruiter
 *     tags: [Internship]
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
 *           default: 10
 *         description: Number of internships per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search internship title, department, category or location
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PUBLISHED, ACTIVE, ACCEPTED, DRAFT, UNDER_REVIEW, ON_HOLD, CLOSED, EXPIRED, REJECTED, PENDING_PAYMENT]
 *         description: Filter by internship status
 *     responses:
 *       200:
 *         description: Recruiter internships fetched successfully
 *       401:
 *         description: Unauthorized
 */
router.get(
  "/recruiter",
  authMiddleware,
  recruiterOnly,
  requireApprovedRecruiter,
  validateRecruiterInternshipQuery,
  getRecruiterInternshipsController,
);

/**
 * @swagger
 * /api/v1/internship/recruiter/stats:
 *   get:
 *     summary: Get internship dashboard statistics
 *     tags: [Internship]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Internship dashboard statistics fetched successfully
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Recruiter profile not found
 */
router.get(
  "/recruiter/stats",
  authMiddleware,
  recruiterOnly,
  requireApprovedRecruiter,
  getInternshipDashboardStatsController,
);

/**
 * @swagger
 * /api/v1/internship/recruiter/{id}:
 *   get:
 *     summary: Get a single internship posted by the authenticated recruiter
 *     tags: [Internship]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB internship id
 *     responses:
 *       200:
 *         description: Recruiter internship fetched successfully
 *       400:
 *         description: Invalid internship id
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Internship not found
 */
router.get(
  "/recruiter/:id",
  authMiddleware,
  recruiterOnly,
  requireApprovedRecruiter,
  validateInternshipParams,
  getRecruiterInternshipByIdController,
);

/**
 * @swagger
 * /api/v1/internship:
 *   post:
 *     summary: Create a new internship (Draft or Submit for Review)
 *     tags: [Internship]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - workMode
 *               - numberOfOpenings
 *               - internshipDuration
 *               - department
 *               - category
 *               - location
 *               - applicationDeadline
 *               - aboutRole
 *               - rolesAndResponsibilities
 *               - requirements
 *               - preferredQualification
 *               - eligibility
 *               - skills
 *               - internshipType
 *               - stipend
 *             properties:
 *               title:
 *                 type: string
 *               workMode:
 *                 type: string
 *                 enum: [ONSITE, HYBRID, REMOTE]
 *               numberOfOpenings:
 *                 type: integer
 *               internshipDuration:
 *                 type: string
 *               department:
 *                 type: string
 *               category:
 *                 type: string
 *               location:
 *                 type: string
 *               applicationDeadline:
 *                 type: string
 *                 format: date-time
 *               aboutRole:
 *                 type: string
 *               rolesAndResponsibilities:
 *                 type: string
 *               requirements:
 *                 type: string
 *               preferredQualification:
 *                 type: string
 *               eligibility:
 *                 type: string
 *               additionalInfo:
 *                 type: string
 *               skills:
 *                 type: array
 *                 items:
 *                   type: string
 *               internshipType:
 *                 type: string
 *               stipend:
 *                 type: object
 *                 properties:
 *                   min:
 *                     type: number
 *                   max:
 *                     type: number
 *               perks:
 *                 type: array
 *                 items:
 *                   type: string
 *               additionalPerks:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [DRAFT, UNDER_REVIEW]
 *     responses:
 *       201:
 *         description: Internship created successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (Only recruiters can create internships)
 */

router.post(
  "/",
  authMiddleware,
  recruiterOnly,
  requireApprovedRecruiter,
  recruiterCompanyMiddleware,
  validateCreateInternship,
  createInternshipController,
);

/**
 * @swagger
 * /api/v1/internship/{id}:
 *   patch:
 *     summary: Update an existing internship (Recruiter only)
 *     tags: [Internship]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB internship id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: Any internship field can be updated partially.
 *             properties:
 *               title:
 *                 type: string
 *               workMode:
 *                 type: string
 *                 enum: [ONSITE, HYBRID, REMOTE]
 *               numberOfOpenings:
 *                 type: integer
 *               internshipDuration:
 *                 type: string
 *               department:
 *                 type: string
 *               category:
 *                 type: string
 *               location:
 *                 type: string
 *               applicationDeadline:
 *                 type: string
 *                 format: date-time
 *               aboutRole:
 *                 type: string
 *               rolesAndResponsibilities:
 *                 type: string
 *               requirements:
 *                 type: string
 *               preferredQualification:
 *                 type: string
 *               eligibility:
 *                 type: string
 *               additionalInfo:
 *                 type: string
 *               skills:
 *                 type: array
 *                 items:
 *                   type: string
 *               internshipType:
 *                 type: string
 *               stipend:
 *                 type: object
 *                 properties:
 *                   min:
 *                     type: number
 *                   max:
 *                     type: number
 *               perks:
 *                 type: array
 *                 items:
 *                   type: string
 *               additionalPerks:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [DRAFT, UNDER_REVIEW]
 *     responses:
 *       200:
 *         description: Internship updated successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Internship not found
 */
router.patch(
  "/:id",
  authMiddleware,
  recruiterOnly,
  requireApprovedRecruiter,
  validateInternshipParams,
  validateUpdateInternship,
  updateInternshipController,
);

/**
 * @swagger
 * /api/v1/internship/{id}:
 *   delete:
 *     summary: Delete an internship
 *     tags: [Internship]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB internship id
 *     responses:
 *       200:
 *         description: Internship deleted successfully
 *       400:
 *         description: Invalid internship id
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Internship not found
 */
router.delete(
  "/:id",
  authMiddleware,
  recruiterOrAdmin,
  requireApprovedRecruiter,
  validateInternshipParams,
  deleteInternshipController,
);

/* -------------------------------------------------------------------------- */
/*                              Public Detail                                 */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/internship/{id}:
 *   get:
 *     summary: Get public internship opportunity detail before login
 *     tags: [Internship]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB internship id
 *     responses:
 *       200:
 *         description: Internship fetched successfully
 *       400:
 *         description: Invalid internship id
 *       404:
 *         description: Internship not found
 */
router.get("/:id", publicLimit, optionalAuthMiddleware, validateInternshipParams, getPublicInternshipByIdController);

export default router;
