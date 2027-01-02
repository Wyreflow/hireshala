import express from "express";

import {
  uploadSingle,
  uploadCSV,
} from "../../../middlewares/upload.middleware.js";
import {
  uploadRateLimiter,
  publicReadRateLimiter,
} from "../../../middlewares/rateLimiter.middleware.js";
import { rejectNoSqlOperators } from "../../../middlewares/noSqlInjection.middleware.js";
import { passiveAdminAccountabilityMiddleware } from "../../security/services/adminAccountability.service.js";

import {
  /* ---------------------------------------------------------------------- */
  /* Recruiter / Public Controllers                                         */
  /* ---------------------------------------------------------------------- */
  createCompanyController,
  getMyCompanyController,
  updateMyCompanyController,
  getCompanyByIdController,
  getAllCompanyLogosController,
  getHomepageLogosController,
  updateCompanyHomepageVisibilityController,
  updateCompanyDirectoryVisibilityController,
  getWebsiteLogosController,
  createWebsiteLogoController,
  updateWebsiteLogoController,
  deleteWebsiteLogoController,
  updateWebsiteLogoVisibilityController,
  updateCompanyController,
  uploadCompanyLogoController,
  verifyCompanyController,
  deleteCompanyController,
  getDirectoryCompaniesController,
  getNotListedCompaniesController,
  promoteCompanyController,

  /* ---------------------------------------------------------------------- */
  /* Admin Controllers                                                       */
  /* ---------------------------------------------------------------------- */
  getAdminCompaniesController,
  getAdminCompanyByIdController,
  createAdminCompanyController,
  importCompaniesController,
  exportCompaniesController,
} from "../controllers/company.controller.js";

import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireExportCsvPermission } from "../../../middlewares/sub-admin-access.middleware.js";

import {
  adminMiddleware,
  companyOwnerMiddleware,
  adminOrCompanyOwnerMiddleware,
  recruiterOrAdminMiddleware,
} from "../permissions/company.permissions.js";

import {
  /* ---------------------------------------------------------------------- */
  /* Recruiter Validation                                                    */
  /* ---------------------------------------------------------------------- */
  validateCreateCompany,
  validateUpdateCompany,

  /* ---------------------------------------------------------------------- */
  /* Common Validation                                                       */
  /* ---------------------------------------------------------------------- */
  validateCompanyParams,

  /* ---------------------------------------------------------------------- */
  /* Admin Validation                                                        */
  /* ---------------------------------------------------------------------- */
  validateAdminCreateCompany,
  validateCompanyQuery,
  validateExportCompanyQuery,
  validateUpdateHomepageVisibilityParams,
  validateUpdateHomepageVisibilityBody,
  validateUpdateDirectoryVisibilityParams,
  validateUpdateDirectoryVisibilityBody,
  validateDirectoryQuery,
  validateNotListedQuery,
  validatePromoteCompany,
} from "../validations/company.validation.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Company
 *   description: Company Management APIs
 */

/* ========================================================================== */
/*                           ADMIN COMPANY APIs                               */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/*                         1. Get Admin Companies                             */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies:
 *   get:
 *     summary: Get companies for Admin Dashboard
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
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
 *           maximum: 50
 *           default: 10
 *         description: Number of companies per page
 *
 *       - in: query
 *         name: search
 *         required: false
 *         schema:
 *           type: string
 *         description: Search companies by organization name
 *
 *       - in: query
 *         name: verificationStatus
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - PENDING
 *             - VERIFIED
 *             - REJECTED
 *         description: Filter companies by verification status
 *
 *     responses:
 *       200:
 *         description: Companies and dashboard statistics fetched successfully
 *
 *       400:
 *         description: Validation error
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 */

router.get(
  "/",
  authMiddleware,
  adminMiddleware,
  validateCompanyQuery,
  getAdminCompaniesController,
);

/* -------------------------------------------------------------------------- */
/*                         2. Admin Add Company                               */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/admin:
 *   post:
 *     summary: Add company from Admin Dashboard
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - organizationName
 *               - industry
 *               - officialEmail
 *               - contactNumber
 *               - location
 *               - registrationDate
 *             properties:
 *               organizationName:
 *                 type: string
 *               industry:
 *                 type: string
 *               officialEmail:
 *                 type: string
 *               contactNumber:
 *                 type: string
 *               location:
 *                 type: string
 *               companyDescription:
 *                 type: string
 *               linkedin:
 *                 type: string
 *               instagram:
 *                 type: string
 *               twitter:
 *                 type: string
 *               facebook:
 *                 type: string
 *               website:
 *                 type: string
 *               registrationDate:
 *                 type: string
 *                 format: date
 *
 *     responses:
 *       201:
 *         description: Company added successfully
 *
 *       400:
 *         description: Validation error
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 */

router.post(
  "/admin",
  authMiddleware,
  adminMiddleware,
  validateAdminCreateCompany,
  createAdminCompanyController,
);

/* -------------------------------------------------------------------------- */
/*                         3. Import Companies                               */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/import:
 *   post:
 *     summary: Import companies using CSV file
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - file
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *
 *     responses:
 *       201:
 *         description: Companies imported successfully
 *
 *       400:
 *         description: Invalid or missing CSV file
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 */

router.post(
  "/import",
  authMiddleware,
  adminMiddleware,
  uploadCSV("file"),
  rejectNoSqlOperators,
  importCompaniesController,
);

/* -------------------------------------------------------------------------- */
/*                         4. Export Companies                               */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/export:
 *   get:
 *     summary: Export companies as CSV
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: query
 *         name: search
 *         required: false
 *         schema:
 *           type: string
 *         description: Search companies by organization name
 *
 *       - in: query
 *         name: verificationStatus
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - PENDING
 *             - VERIFIED
 *             - REJECTED
 *         description: Filter companies by verification status
 *
 *     responses:
 *       200:
 *         description: CSV file downloaded successfully
 *
 *       400:
 *         description: Validation error
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 */

router.get(
  "/export",
  authMiddleware,
  adminMiddleware,
  requireExportCsvPermission,
  validateExportCompanyQuery,
  exportCompaniesController,
);

/* -------------------------------------------------------------------------- */
/*                         5. Admin Get Company By Id                         */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/admin/{id}:
 *   get:
 *     summary: Get company details from Admin Dashboard
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB company id
 *
 *     responses:
 *       200:
 *         description: Company details fetched successfully
 *
 *       400:
 *         description: Invalid company id
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 *
 *       404:
 *         description: Company not found
 */

router.get(
  "/admin/:id",
  authMiddleware,
  adminMiddleware,
  validateCompanyParams,
  getAdminCompanyByIdController,
);

/* ========================================================================== */
/*                           RECRUITER COMPANY APIs                           */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/*                              6. Create Company                             */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies:
 *   post:
 *     summary: Create a new company (Recruiter)
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - organizationName
 *               - industry
 *               - officialEmail
 *               - contactNumber
 *               - location
 *               - registrationDate
 *
 *     responses:
 *       201:
 *         description: Company created successfully
 *
 *       400:
 *         description: Validation error
 *
 *       401:
 *         description: Unauthorized
 */

router.post(
  "/",
  authMiddleware,
  recruiterOrAdminMiddleware,
  validateCreateCompany,
  createCompanyController,
);

/* -------------------------------------------------------------------------- */
/*                     7. Get All Verified Company Logos                     */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/logos:
 *   get:
 *     summary: Get all verified company logos
 *     tags: [Company]
 *
 *     responses:
 *       200:
 *         description: Company logos fetched successfully
 */

router.get("/logos", publicReadRateLimiter, getAllCompanyLogosController);

/* -------------------------------------------------------------------------- */
/*                     7.1 Get Homepage Visible Company Logos                 */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/homepage-logos:
 *   get:
 *     summary: Get company logos enabled for public homepage display
 *     tags: [Company]
 *     responses:
 *       200:
 *         description: Homepage company logos fetched successfully
 */
router.get("/homepage-logos", publicReadRateLimiter, getHomepageLogosController);

/* -------------------------------------------------------------------------- */
/*                     Website Logos CRUD (Admin & Public)                    */
/* -------------------------------------------------------------------------- */

router.get("/website-logos", publicReadRateLimiter, getWebsiteLogosController);
router.post("/website-logos", authMiddleware, adminMiddleware, createWebsiteLogoController);
router.put("/website-logos/:id", authMiddleware, adminMiddleware, validateCompanyParams, updateWebsiteLogoController);
router.patch("/website-logos/:id/visibility", authMiddleware, adminMiddleware, validateCompanyParams, updateWebsiteLogoVisibilityController);
router.delete("/website-logos/:id", authMiddleware, adminMiddleware, validateCompanyParams, deleteWebsiteLogoController);

/* -------------------------------------------------------------------------- */
/*                           7.5 Get Current Recruiter Company                */
/* -------------------------------------------------------------------------- */

router.get("/my", authMiddleware, getMyCompanyController);

/* -------------------------------------------------------------------------- */
/*                           7.6 Get Company Directory                        */
/* -------------------------------------------------------------------------- */

router.get(
  "/directory",
  publicReadRateLimiter,
  validateDirectoryQuery,
  getDirectoryCompaniesController,
);

/* -------------------------------------------------------------------------- */
/*                           7.7 Get Not Listed Companies (Admin)             */
/* -------------------------------------------------------------------------- */

router.get(
  "/not-listed",
  authMiddleware,
  adminMiddleware,
  validateNotListedQuery,
  getNotListedCompaniesController,
);

/* -------------------------------------------------------------------------- */
/*                           8. Get Company By Id                             */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}:
 *   get:
 *     summary: Get company details by id
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB company id
 *
 *     responses:
 *       200:
 *         description: Company fetched successfully
 *
 *       400:
 *         description: Invalid company id
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 *
 *       404:
 *         description: Company not found
 */

router.get(
  "/:id",
  authMiddleware,
  validateCompanyParams,
  adminOrCompanyOwnerMiddleware,
  getCompanyByIdController,
);

/* -------------------------------------------------------------------------- */
/*                             9. Update Company                              */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}:
 *   patch:
 *     summary: Update company details
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB company id
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *
 *     responses:
 *       200:
 *         description: Company updated successfully
 *
 *       400:
 *         description: Validation error
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 *
 *       404:
 *         description: Company not found
 */

router.patch(
  "/:id",
  authMiddleware,
  validateCompanyParams,
  validateUpdateCompany,
  companyOwnerMiddleware,
  updateCompanyController,
);

/* -------------------------------------------------------------------------- */
/*                           10. Upload Company Logo                          */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}/logo:
 *   post:
 *     summary: Upload company logo
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB company id
 *
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - logo
 *             properties:
 *               logo:
 *                 type: string
 *                 format: binary
 *
 *     responses:
 *       200:
 *         description: Company logo uploaded successfully
 *
 *       400:
 *         description: Logo not provided
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 *
 *       404:
 *         description: Company not found
 */

router.post(
  "/:id/logo",
  authMiddleware,
  validateCompanyParams,
  companyOwnerMiddleware,
  uploadRateLimiter,
  uploadSingle("logo"),
  rejectNoSqlOperators,
  uploadCompanyLogoController,
);

/* -------------------------------------------------------------------------- */
/*                           11. Verify Company                               */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}/verify:
 *   patch:
 *     summary: Verify company (Admin)
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *
 *     responses:
 *       200:
 *         description: Company verified successfully
 *
 *       400:
 *         description: Invalid company id
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 *
 *       404:
 *         description: Company not found
 */

router.patch(
  "/:id/verify",
  passiveAdminAccountabilityMiddleware,
  authMiddleware,
  adminMiddleware,
  validateCompanyParams,
  validatePromoteCompany,
  verifyCompanyController,
);

/* -------------------------------------------------------------------------- */
/*                       11.4 Promote Company (Admin)                         */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}/promote:
 *   patch:
 *     summary: Promote pending company to directory (Admin)
 *     tags: [Company]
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
 *         description: Company promoted to directory successfully
 *       400:
 *         description: Invalid company id
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Company not found
 *       409:
 *         description: Conflict
 */

router.patch(
  "/:id/promote",
  passiveAdminAccountabilityMiddleware,
  authMiddleware,
  adminMiddleware,
  validateCompanyParams,
  validatePromoteCompany,
  promoteCompanyController,
);

/* -------------------------------------------------------------------------- */
/*                 11.5 Update Company Homepage Visibility (Admin)            */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}/homepage-visibility:
 *   patch:
 *     summary: Update company homepage logo visibility (Admin)
 *     tags: [Company]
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
 *               - showOnWebsite
 *             properties:
 *               showOnWebsite:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Company homepage visibility updated successfully
 *       400:
 *         description: Invalid company ID or invalid request body
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Only admin can perform this action
 *       404:
 *         description: Company not found
 */

router.patch(
  "/:id/homepage-visibility",
  authMiddleware,
  adminMiddleware,
  validateUpdateHomepageVisibilityParams,
  validateUpdateHomepageVisibilityBody,
  validateDirectoryQuery,
  validateNotListedQuery,
  validatePromoteCompany,
  updateCompanyHomepageVisibilityController,
);

router.patch(
  "/:id/website-visibility",
  authMiddleware,
  adminMiddleware,
  validateUpdateHomepageVisibilityParams,
  validateUpdateHomepageVisibilityBody,
  validateDirectoryQuery,
  validateNotListedQuery,
  validatePromoteCompany,
  updateCompanyHomepageVisibilityController,
);

/* -------------------------------------------------------------------------- */
/*                 11.6 Update Company Directory Visibility (Admin)           */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}/directory-visibility:
 *   patch:
 *     summary: Show or hide company from partner/signup directory list (Admin)
 *     tags: [Company]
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
 *               - showInDirectory
 *             properties:
 *               showInDirectory:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Company directory visibility updated successfully
 *       400:
 *         description: Invalid company ID or invalid request body
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden - Only admin can perform this action
 *       404:
 *         description: Company not found
 */

router.patch(
  "/:id/directory-visibility",
  authMiddleware,
  adminMiddleware,
  validateUpdateDirectoryVisibilityParams,
  validateUpdateDirectoryVisibilityBody,
  updateCompanyDirectoryVisibilityController,
);

/* -------------------------------------------------------------------------- */
/*                             12. Delete Company                             */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/companies/{id}:
 *   delete:
 *     summary: Delete company
 *     tags: [Company]
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *
 *     responses:
 *       200:
 *         description: Company deleted successfully
 *
 *       400:
 *         description: Invalid company id
 *
 *       401:
 *         description: Unauthorized
 *
 *       403:
 *         description: Forbidden
 *
 *       404:
 *         description: Company not found
 */

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  validateCompanyParams,
  deleteCompanyController,
);

export default router;
