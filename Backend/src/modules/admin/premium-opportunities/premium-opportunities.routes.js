import express from "express";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../middlewares/admin.middleware.js";
import {
  deletePremiumOpportunityController,
  getPremiumOpportunitiesController,
} from "./premium-opportunities.controller.js";
import { validateDeleteJobBody } from "../job-management/validations/job-management.validation.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);
router.get("/", getPremiumOpportunitiesController);
router.delete("/:type/:id", validateDeleteJobBody, deletePremiumOpportunityController);

export default router;
