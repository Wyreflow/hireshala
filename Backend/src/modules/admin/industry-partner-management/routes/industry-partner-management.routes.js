import express from "express";
import {
  getAllPartnersController,
  getPartnerByIdController,
  createPartnerController,
  updatePartnerController,
  toggleVisibilityController,
  deletePartnerController,
  getPartnerStatsController,
} from "../controllers/industry-partner-management.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import {
  validateCreatePartner,
  validatePartnerParams,
  validatePartnersQuery,
  validateUpdatePartner,
} from "../validations/industry-partner-management.validation.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/stats", getPartnerStatsController);
router.get("/", validatePartnersQuery, getAllPartnersController);
router.post("/", validateCreatePartner, createPartnerController);
router.get("/:id", validatePartnerParams, getPartnerByIdController);
router.patch("/:id/visibility", validatePartnerParams, toggleVisibilityController);
router.put("/:id/visibility", validatePartnerParams, toggleVisibilityController);
router.patch("/:id", validatePartnerParams, validateUpdatePartner, updatePartnerController);
router.put("/:id", validatePartnerParams, validateUpdatePartner, updatePartnerController);
router.delete("/:id", validatePartnerParams, deletePartnerController);

export default router;
