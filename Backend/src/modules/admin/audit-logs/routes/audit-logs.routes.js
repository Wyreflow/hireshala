import express from "express";
import {
  getAuditLogsController,
  getAuditLogByIdController,
  createAuditLogController,
  getAuditLogStatsController,
} from "../controllers/audit-logs.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import {
  validateAuditLogParams,
  validateAuditLogsQuery,
  validateCreateAuditLog,
} from "../validations/audit-logs.validation.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/stats", getAuditLogStatsController);
router.get("/", validateAuditLogsQuery, getAuditLogsController);
router.get("/:id", validateAuditLogParams, getAuditLogByIdController);
router.post("/", validateCreateAuditLog, createAuditLogController);

export default router;
