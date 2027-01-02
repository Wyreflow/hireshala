import express from "express";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import {
  getStatsController,
  getAllBannersController,
  getBannerByIdController,
  createBannerController,
  updateBannerController,
  deleteBannerController,
  getAllCommunicationsController,
  getCommunicationByIdController,
  createCommunicationController,
  updateCommunicationController,
  deleteCommunicationController,
  getAllPricingModelsController,
  getPricingModelByIdController,
  createPricingModelController,
  updatePricingModelController,
} from "../controllers/content-management.controller.js";
import {
  validateBannerQuery,
  validateBannerParams,
  validateCreateBanner,
  validateUpdateBanner,
  validateCommQuery,
  validateCommParams,
  validateCreateComm,
  validateUpdateComm,
  validatePricingParams,
  validateCreatePricing,
  validateUpdatePricing,
} from "../validations/content-management.validation.js";

const router = express.Router();

// Secure all content management endpoints
router.use(authMiddleware, adminMiddleware);

/**
 * @swagger
 * tags:
 *   name: Admin Content Management
 *   description: Admin Content Management APIs for banners, communications, and pricing models
 */

/* =========================================================================
   STATISTICS
   ========================================================================= */

/**
 * @swagger
 * /api/v1/admin/content-management/stats:
 *   get:
 *     summary: Get content management overview stats
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Overview stats fetched successfully.
 *       401:
 *         description: Unauthorized.
 *       403:
 *         description: Access denied.
 *       500:
 *         description: Internal server error.
 */
router.get("/stats", getStatsController);

/* =========================================================================
   BANNERS
   ========================================================================= */

/**
 * @swagger
 * /api/v1/admin/content-management/banners:
 *   get:
 *     summary: Get all banners
 *     tags: [Admin Content Management]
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
 *         description: Number of banners per page
 *       - in: query
 *         name: portal
 *         schema:
 *           type: string
 *           enum: [PUBLIC_WEBSITE, STUDENT_PORTAL, RECRUITER_PORTAL]
 *         description: Filter banners by portal
 *     responses:
 *       200:
 *         description: Banners fetched successfully.
 */
router.get("/banners", validateBannerQuery, getAllBannersController);

/**
 * @swagger
 * /api/v1/admin/content-management/banners/{bannerId}:
 *   get:
 *     summary: Get a banner by ID
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: bannerId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the banner
 *     responses:
 *       200:
 *         description: Banner details fetched successfully.
 *       404:
 *         description: Banner not found.
 */
router.get("/banners/:bannerId", validateBannerParams, getBannerByIdController);

/**
 * @swagger
 * /api/v1/admin/content-management/banners:
 *   post:
 *     summary: Create a banner
 *     tags: [Admin Content Management]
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
 *               - portal
 *             properties:
 *               title:
 *                 type: string
 *               portal:
 *                 type: string
 *                 enum: [PUBLIC_WEBSITE, STUDENT_PORTAL, RECRUITER_PORTAL]
 *               type:
 *                 type: string
 *                 enum: [SINGLE_BANNER, CAROUSEL]
 *               status:
 *                 type: string
 *                 enum: [ACTIVE, INACTIVE]
 *               description:
 *                 type: string
 *               imageUrl:
 *                 type: string
 *               linkUrl:
 *                 type: string
 *               order:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Banner created successfully.
 */
router.post("/banners", validateCreateBanner, createBannerController);

/**
 * @swagger
 * /api/v1/admin/content-management/banners/{bannerId}:
 *   patch:
 *     summary: Update a banner
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: bannerId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the banner
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               portal:
 *                 type: string
 *                 enum: [PUBLIC_WEBSITE, STUDENT_PORTAL, RECRUITER_PORTAL]
 *               type:
 *                 type: string
 *                 enum: [SINGLE_BANNER, CAROUSEL]
 *               status:
 *                 type: string
 *                 enum: [ACTIVE, INACTIVE]
 *               description:
 *                 type: string
 *               imageUrl:
 *                 type: string
 *               linkUrl:
 *                 type: string
 *               order:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Banner updated successfully.
 *       404:
 *         description: Banner not found.
 */
router.patch("/banners/:bannerId", validateBannerParams, validateUpdateBanner, updateBannerController);
router.put("/banners/:bannerId", validateBannerParams, validateUpdateBanner, updateBannerController);

/**
 * @swagger
 * /api/v1/admin/content-management/banners/{bannerId}:
 *   delete:
 *     summary: Delete a banner
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: bannerId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the banner
 *     responses:
 *       200:
 *         description: Banner deleted successfully.
 *       404:
 *         description: Banner not found.
 */
router.delete("/banners/:bannerId", validateBannerParams, deleteBannerController);

/* =========================================================================
   PLATFORM COMMUNICATIONS
   ========================================================================= */

/**
 * @swagger
 * /api/v1/admin/content-management/communications:
 *   get:
 *     summary: Get all platform communications (notifications/announcements)
 *     tags: [Admin Content Management]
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
 *         description: Number of communications per page
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [NOTIFICATION, ANNOUNCEMENT]
 *         description: Filter by communication type
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [DRAFT, PUBLISHED, ARCHIVED]
 *         description: Filter by status
 *     responses:
 *       200:
 *         description: Platform communications fetched successfully.
 */
router.get("/communications", validateCommQuery, getAllCommunicationsController);

/**
 * @swagger
 * /api/v1/admin/content-management/communications/{commId}:
 *   get:
 *     summary: Get a platform communication details by ID
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: commId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the platform communication
 *     responses:
 *       200:
 *         description: Details fetched successfully.
 *       404:
 *         description: Communication not found.
 */
router.get("/communications/:commId", validateCommParams, getCommunicationByIdController);

/**
 * @swagger
 * /api/v1/admin/content-management/communications:
 *   post:
 *     summary: Create a platform communication
 *     tags: [Admin Content Management]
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
 *               - message
 *               - type
 *               - audience
 *             properties:
 *               title:
 *                 type: string
 *               message:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [NOTIFICATION, ANNOUNCEMENT]
 *               audience:
 *                 type: string
 *                 enum: [ALL_USERS, STUDENTS_ONLY, PREMIUM_MEMBERS, RECRUITERS]
 *               category:
 *                 type: string
 *               attachmentUrl:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [DRAFT, PUBLISHED, ARCHIVED]
 *     responses:
 *       201:
 *         description: Created successfully.
 */
router.post("/communications", validateCreateComm, createCommunicationController);

/**
 * @swagger
 * /api/v1/admin/content-management/communications/{commId}:
 *   patch:
 *     summary: Update a platform communication
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: commId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the communication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               message:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [NOTIFICATION, ANNOUNCEMENT]
 *               audience:
 *                 type: string
 *                 enum: [ALL_USERS, STUDENTS_ONLY, PREMIUM_MEMBERS, RECRUITERS]
 *               category:
 *                 type: string
 *               attachmentUrl:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [DRAFT, PUBLISHED, ARCHIVED]
 *     responses:
 *       200:
 *         description: Updated successfully.
 *       404:
 *         description: Communication not found.
 */
router.patch("/communications/:commId", validateCommParams, validateUpdateComm, updateCommunicationController);
router.put("/communications/:commId", validateCommParams, validateUpdateComm, updateCommunicationController);

/**
 * @swagger
 * /api/v1/admin/content-management/communications/{commId}:
 *   delete:
 *     summary: Delete a platform communication
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: commId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the communication
 *     responses:
 *       200:
 *         description: Deleted successfully.
 *       404:
 *         description: Communication not found.
 */
router.delete("/communications/:commId", validateCommParams, deleteCommunicationController);

/* =========================================================================
   PRICING MODELS
   ========================================================================= */

/**
 * @swagger
 * /api/v1/admin/content-management/pricing-models:
 *   get:
 *     summary: Get all pricing models
 *     tags: [Admin Content Management]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Pricing models fetched successfully.
 */
router.get("/pricing-models", getAllPricingModelsController);
router.post("/pricing-models", validateCreatePricing, createPricingModelController);
router.get("/pricing-models/:pricingId", validatePricingParams, getPricingModelByIdController);
router.patch("/pricing-models/:pricingId", validatePricingParams, validateUpdatePricing, updatePricingModelController);
router.put("/pricing-models/:pricingId", validatePricingParams, validateUpdatePricing, updatePricingModelController);

// Aliases for /pricing and /platform-communication
router.get("/pricing", getAllPricingModelsController);
router.post("/pricing", validateCreatePricing, createPricingModelController);
router.get("/pricing/:pricingId", validatePricingParams, getPricingModelByIdController);
router.patch("/pricing/:pricingId", validatePricingParams, validateUpdatePricing, updatePricingModelController);
router.put("/pricing/:pricingId", validatePricingParams, validateUpdatePricing, updatePricingModelController);

router.get("/platform-communication", validateCommQuery, getAllCommunicationsController);
router.post("/platform-communication", validateCreateComm, createCommunicationController);
router.get("/platform-communication/:commId", validateCommParams, getCommunicationByIdController);
router.patch("/platform-communication/:commId", validateCommParams, validateUpdateComm, updateCommunicationController);
router.put("/platform-communication/:commId", validateCommParams, validateUpdateComm, updateCommunicationController);
router.delete("/platform-communication/:commId", validateCommParams, deleteCommunicationController);

export default router;
