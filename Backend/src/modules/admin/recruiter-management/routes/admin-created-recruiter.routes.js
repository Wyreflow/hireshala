import express from "express";
import { requireAccessPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import { validate } from "../../../../middlewares/validate.middleware.js";
import {
  validateUpdateRecruiterCompany,
  validateUpdateRecruiterProfile,
} from "../validations/recruiter-management.validation.js";
import { updateRecruiterPlanSchema } from "../validations/recruiter-plan.validation.js";
import {
  validateAdminCreatedRecruitersQuery,
  validateCreateAdminCreatedRecruiter,
} from "../validations/admin-created-recruiter.validation.js";
import {
  createAdminCreatedRecruiterController,
  getAdminCreatedRecruiterOverviewController,
  listAdminCreatedRecruitersController,
  updateAdminCreatedRecruiterAccessController,
  updateAdminCreatedRecruiterCompanyController,
  updateAdminCreatedRecruiterPlanController,
  updateAdminCreatedRecruiterProfileController,
  updateAdminCreatedRecruiterStatusController,
} from "../controllers/admin-created-recruiter.controller.js";

const MODULE_KEY = "admin-created-recruiters";

const router = express.Router();

router.get(
  "/",
  requireAccessPermission(MODULE_KEY, "view"),
  validateAdminCreatedRecruitersQuery,
  listAdminCreatedRecruitersController,
);

router.post(
  "/",
  requireAccessPermission(MODULE_KEY, "edit"),
  validateCreateAdminCreatedRecruiter,
  createAdminCreatedRecruiterController,
);

router.get(
  "/:recruiterId/overview",
  requireAccessPermission(MODULE_KEY, "view"),
  getAdminCreatedRecruiterOverviewController,
);

router.patch(
  "/:recruiterId/profile",
  requireAccessPermission(MODULE_KEY, "edit"),
  validateUpdateRecruiterProfile,
  updateAdminCreatedRecruiterProfileController,
);

router.patch(
  "/:recruiterId/company",
  requireAccessPermission(MODULE_KEY, "edit"),
  validateUpdateRecruiterCompany,
  updateAdminCreatedRecruiterCompanyController,
);

router.patch(
  "/:recruiterId/access",
  requireAccessPermission(MODULE_KEY, "edit"),
  updateAdminCreatedRecruiterAccessController,
);

router.patch(
  "/:recruiterId/status",
  requireAccessPermission(MODULE_KEY, "edit"),
  updateAdminCreatedRecruiterStatusController,
);

router.patch(
  "/:recruiterId/plan",
  requireAccessPermission(MODULE_KEY, "edit"),
  validate(updateRecruiterPlanSchema),
  updateAdminCreatedRecruiterPlanController,
);

export default router;
