import express from "express";
import {
  getStats,
  getPaymentSummaryController,
  getPaymentTrendsController,
  getPaymentAnalyticsController,
  getPaymentsController,
  getPaymentByIdController,
  exportPaymentsController,
  downloadReceiptController,
} from "../controllers/payment-management.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { requireExportCsvPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import {
  validatePaymentStatsQuery,
  validatePaymentTrendsQuery,
  validatePaymentsQuery,
  validatePaymentByIdParams,
} from "../validations/payment-management.validation.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Admin - Payment Management
 *   description: Payment management endpoints for the Admin Dashboard
 */

router.get("/stats", authMiddleware, adminMiddleware, validatePaymentStatsQuery, getStats);
router.get("/summary", authMiddleware, adminMiddleware, getPaymentSummaryController);
router.get("/trends", authMiddleware, adminMiddleware, validatePaymentTrendsQuery, getPaymentTrendsController);
router.get("/analytics", authMiddleware, adminMiddleware, validatePaymentTrendsQuery, getPaymentAnalyticsController);
router.get("/export", authMiddleware, adminMiddleware, validatePaymentsQuery, requireExportCsvPermission, exportPaymentsController);
router.get("/", authMiddleware, adminMiddleware, validatePaymentsQuery, getPaymentsController);
router.get("/:id", authMiddleware, adminMiddleware, validatePaymentByIdParams, getPaymentByIdController);
router.get("/:id/download", authMiddleware, adminMiddleware, validatePaymentByIdParams, downloadReceiptController);

export default router;
