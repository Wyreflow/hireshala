import express from "express";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireRecruiter } from "../../recruiter/permissions/recruiter.permissions.js";
import { uploadSingle } from "../../../middlewares/upload.middleware.js";
import { rejectNoSqlOperators } from "../../../middlewares/noSqlInjection.middleware.js";
import { uploadRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../utils/apiResponse.util.js";
import ApiError from "../../../utils/apiError.util.js";

import {
  createCompanyController,
  getMyCompanyController,
  updateMyCompanyController,
  getCompanyByIdController,
  uploadCompanyLogoController,
} from "../controllers/company.controller.js";

import {
  getMyCompanyService,
  uploadCompanyLogoService,
} from "../services/company.service.js";

import {
  validateCreateCompany,
  validateUpdateCompany,
  validateCompanyParams,
} from "../validations/company.validation.js";

const router = express.Router();

/**
 * Company Info Router
 * Dedicated endpoints for recruiter company profile management:
 * GET    /api/v1/company-info
 * POST   /api/v1/company-info
 * PATCH  /api/v1/company-info
 * POST   /api/v1/company-info/logo
 * POST   /api/v1/company-info/:id/logo
 * GET    /api/v1/company-info/:id
 */

// 1. Get current recruiter's company info
router.get("/", authMiddleware, requireRecruiter, getMyCompanyController);

// 2. Create or upsert recruiter's company info
router.post("/", authMiddleware, requireRecruiter, validateCreateCompany, createCompanyController);

// 3. Update recruiter's company info
router.patch("/", authMiddleware, requireRecruiter, validateUpdateCompany, updateMyCompanyController);

// 4. Logo upload without needing company ID in URL (auto-detects recruiter company)
router.post(
  "/logo",
  authMiddleware,
  requireRecruiter,
  uploadRateLimiter,
  uploadSingle("logo"),
  rejectNoSqlOperators,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, "Company logo is required.");
    }
    const myCompany = await getMyCompanyService(req.user.id);
    if (!myCompany) {
      throw new ApiError(404, "Company not found. Please save company info first.");
    }
    const updated = await uploadCompanyLogoService(
      myCompany._id,
      req.user.id,
      req.file.path
    );
    return res
      .status(200)
      .json(new ApiResponse(200, updated, "Company logo uploaded successfully."));
  })
);

// 5. Logo upload with explicit company ID
router.post(
  "/:id/logo",
  authMiddleware,
  requireRecruiter,
  validateCompanyParams,
  uploadRateLimiter,
  uploadSingle("logo"),
  rejectNoSqlOperators,
  uploadCompanyLogoController
);

// 6. Get company by ID
router.get("/:id", authMiddleware, requireRecruiter, validateCompanyParams, getCompanyByIdController);

export default router;
