import express from "express";

// ======================= controllers ======================= //

import {
  submitManagedHiringRequestController,
  getManagedHiringRequestsController,
  getManagedHiringRequestByIdController,
  updateManagedHiringStatusController,
  deleteManagedHiringRequestController,
} from "../controllers/managed-hiring.controller.js";

// ======================= validations ======================= //

import {
  validateCreateManagedHiring,
  validateManagedHiringQuery,
  validateManagedHiringParams,
  validateManagedHiringStatus,
} from "../validations/managed-hiring.validation.js";

// ======================= middlewares ======================= //

import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../middlewares/admin.middleware.js";
import { publicEnquiryRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Managed Hiring
 *   description: Managed Hiring APIs
 */

/**
 * @swagger
 * /api/v1/managed-hiring:
 *   post:
 *     summary: Submit a managed hiring request
 *     description: >
 *       Public API for companies to submit their hiring requirements to the
 *       HireShala hiring team. Authentication is not required.
 *       The request status is assigned by the backend.
 *     tags:
 *       - Managed Hiring
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - companyName
 *               - contactPersonName
 *               - designation
 *               - workEmail
 *               - phoneNumber
 *               - companyWebsite
 *               - companyAddress
 *               - country
 *               - jobRole
 *               - hiringType
 *               - candidateType
 *               - numberOfOpenings
 *               - jobLocation
 *               - salaryRange
 *               - expectedHiringTimeline
 *               - hiringModel
 *               - hiringRequirement
 *             properties:
 *               companyName:
 *                 type: string
 *               contactPersonName:
 *                 type: string
 *               designation:
 *                 type: string
 *               personDesignation:
 *                 type: string
 *                 description: Accepted alias for designation (backward compatibility).
 *               workEmail:
 *                 type: string
 *                 format: email
 *               phoneNumber:
 *                 type: string
 *               companyWebsite:
 *                 type: string
 *               companyAddress:
 *                 type: string
 *               country:
 *                 type: string
 *               jobRole:
 *                 type: string
 *               hiringType:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [FULL_TIME, INTERNSHIP, CONTRACT, PART_TIME]
 *               candidateType:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [FRESHER, EXPERIENCED, BOTH]
 *               numberOfOpenings:
 *                 oneOf:
 *                   - type: integer
 *                   - type: string
 *               jobLocation:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [ONSITE, HYBRID, REMOTE]
 *               experienceRequired:
 *                 type: string
 *               salaryRange:
 *                 type: string
 *               expectedHiringTimeline:
 *                 type: string
 *                 enum: [WITHIN_7_DAYS, WITHIN_15_DAYS, WITHIN_30_DAYS, MORE_THAN_30_DAYS]
 *               hiringModel:
 *                 type: string
 *                 enum: [PERMANENT_RECRUITMENT, BULK_HIRING, EXECUTIVE_SEARCH, RPO]
 *               hiringRequirement:
 *                 type: string
 *     responses:
 *       201:
 *         description: Managed hiring request submitted successfully
 *       400:
 *         description: Validation error
 */
// Public: submit managed hiring request
router.post("/", publicEnquiryRateLimiter, validateCreateManagedHiring, submitManagedHiringRequestController);

/**
 * @swagger
 * /api/v1/managed-hiring:
 *   get:
 *     summary: Get all managed hiring enquiries (admin)
 *     tags:
 *       - Managed Hiring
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
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [NEW, CONTACTED, IN_PROGRESS, COMPLETED, CANCELLED]
 *     responses:
 *       200:
 *         description: Managed hiring enquiries fetched successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */
// Admin: list enquiries
router.get(
  "/",
  authMiddleware,
  adminMiddleware,
  validateManagedHiringQuery,
  getManagedHiringRequestsController,
);

/**
 * @swagger
 * /api/v1/managed-hiring/{id}:
 *   get:
 *     summary: Get managed hiring enquiry by ID (admin)
 *     tags:
 *       - Managed Hiring
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Managed hiring enquiry fetched successfully
 *       400:
 *         description: Invalid ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Not found
 */
router.get(
  "/:id",
  authMiddleware,
  adminMiddleware,
  validateManagedHiringParams,
  getManagedHiringRequestByIdController,
);

/**
 * @swagger
 * /api/v1/managed-hiring/{id}/status:
 *   patch:
 *     summary: Update managed hiring enquiry status (admin)
 *     tags:
 *       - Managed Hiring
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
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
 *                 enum: [NEW, CONTACTED, IN_PROGRESS, COMPLETED, CANCELLED]
 *     responses:
 *       200:
 *         description: Managed hiring enquiry status updated successfully
 *       400:
 *         description: Invalid ID or status
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Not found
 */
router.patch(
  "/:id/status",
  authMiddleware,
  adminMiddleware,
  validateManagedHiringParams,
  validateManagedHiringStatus,
  updateManagedHiringStatusController,
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  validateManagedHiringParams,
  deleteManagedHiringRequestController,
);

export default router;
