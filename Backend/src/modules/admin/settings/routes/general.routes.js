import express from "express";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import {
    getGeneralSettingsController,
    updateGeneralSettingsController,
} from "../controllers/platformGeneralSettings.controller.js";

const generalRouter = express.Router();
/**
 * @swagger
 * components:
 *   schemas:
 *
 *     GeneralSettingsRequest:
 *       type: object
 *       description: Fields that can be updated in platform general settings. All fields are optional.
 *       properties:
 *         platformName:
 *           type: string
 *           description: Name of the platform
 *           maxLength: 100
 *           example: "HireShala"
 *
 *         platformTagline:
 *           type: string
 *           description: Tagline of the platform
 *           maxLength: 200
 *           example: "Recruit. Connect. Grow."
 *
 *         supportEmail:
 *           type: string
 *           format: email
 *           description: Support email address
 *           example: "support@hireshala.com"
 *
 *         contactNumber:
 *           type: string
 *           description: Support contact number
 *           example: "+91 98765 43210"
 *
 *         officialWebsite:
 *           type: string
 *           description: Official website of the platform
 *           example: "https://www.hireshala.com"
 *
 *         defaultPaginationLimit:
 *           type: integer
 *           description: Default number of records returned per page
 *           minimum: 1
 *           example: 25
 *
 *     GeneralSettingsResponse:
 *       type: object
 *       properties:
 *         platformName:
 *           type: string
 *           description: Name of the platform
 *           example: "HireShala"
 *
 *         platformTagline:
 *           type: string
 *           description: Tagline of the platform
 *           example: "Recruit. Connect. Grow."
 *
 *         supportEmail:
 *           type: string
 *           format: email
 *           description: Support email address
 *           example: "support@hireshala.com"
 *
 *         contactNumber:
 *           type: string
 *           description: Support contact number
 *           example: "+91 98765 43210"
 *
 *         officialWebsite:
 *           type: string
 *           description: Official website of the platform
 *           example: "https://www.hireshala.com"
 *
 *         defaultPaginationLimit:
 *           type: integer
 *           description: Default number of records returned per page
 *           example: 25
 *
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: "2026-08-20T10:30:00.000Z"
 *
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           example: "2026-08-22T08:45:00.000Z"
 */
/**
 * @swagger
 * /api/v1/admin/settings/general:
 *   get:
 *     summary: Fetch platform general settings
 *     tags: [Admin Settings - General]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: General settings fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/GeneralSettingsResponse'
 *       401:
 *         description: Unauthorized — missing or invalid token
 */
generalRouter.get("/", 
    authMiddleware, 
    //authorize("ADMIN"), 
    getGeneralSettingsController
);

/**
 * @swagger
 * /api/v1/admin/settings/general:
 *   put:
 *     summary: Update platform general settings
 *     description: Partially updates platform metadata — name, tagline, support contact info, and default pagination limit. Only include the fields you want to change; omitted fields are left untouched.
 *     tags: [Admin Settings - General]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       description: Any subset of general settings fields to update. All fields are optional.
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GeneralSettingsRequest'
 *           examples:
 *             updateTaglineOnly:
 *               summary: Update just the platform tagline
 *               value:
 *                 platformTagline: Recruit. Connect. Grow.
 *             updateFullSettings:
 *               summary: Update multiple fields at once
 *               value:
 *                 platformName: HireShala
 *                 platformTagline: Recruit. Connect. Grow.
 *                 supportEmail: support@hireshala.com
 *                 contactNumber: "9876543210"
 *                 officialWebsite: www.hireshala.com
 *                 defaultPaginationLimit: 25
 *     responses:
 *       200:
 *         description: General settings updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/GeneralSettingsResponse'
 *       400:
 *         description: At least one field must be provided, or invalid email/URL/phone format
 *       401:
 *         description: Unauthorized
 */
generalRouter.put("/", 
    authMiddleware, 
   // authorize("ADMIN"), 
    updateGeneralSettingsController
);

export default generalRouter;