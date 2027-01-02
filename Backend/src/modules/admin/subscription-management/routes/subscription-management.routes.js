import express from "express";
import {
  getAllSubscriptionsController,
  getSubscriptionByIdController,
  createSubscriptionController,
  updateSubscriptionController,
  deleteSubscriptionController,
  getSubscriptionStatsController,
} from "../controllers/subscription-management.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import {
  validateCreateSubscription,
  validateSubscriptionParams,
  validateSubscriptionsQuery,
  validateUpdateSubscription,
} from "../validations/subscription-management.validation.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/stats", getSubscriptionStatsController);
router.get("/", validateSubscriptionsQuery, getAllSubscriptionsController);
router.post("/", validateCreateSubscription, createSubscriptionController);
router.get("/:id", validateSubscriptionParams, getSubscriptionByIdController);
router.patch("/:id", validateSubscriptionParams, validateUpdateSubscription, updateSubscriptionController);
router.put("/:id", validateSubscriptionParams, validateUpdateSubscription, updateSubscriptionController);
router.delete("/:id", validateSubscriptionParams, deleteSubscriptionController);

export default router;
