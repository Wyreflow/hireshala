import express from "express";
import {
  getAllInterviewsController,
  getInterviewByIdController,
  updateInterviewController,
  cancelInterviewController,
  getInterviewStatsController,
} from "../controllers/interview-management.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { validateInterviewsQuery } from "../validations/interview-management.validation.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/stats", getInterviewStatsController);
router.get("/", validateInterviewsQuery, getAllInterviewsController);
router.get("/:id", getInterviewByIdController);
router.patch("/:id/cancel", cancelInterviewController);
router.post("/:id/cancel", cancelInterviewController);
router.patch("/:id", updateInterviewController);
router.put("/:id", updateInterviewController);
router.delete("/:id", cancelInterviewController);

export default router;
