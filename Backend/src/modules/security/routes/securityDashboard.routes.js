import express from "express";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../middlewares/admin.middleware.js";
import {
  requireAccessPermission,
  requireExportCsvPermission,
} from "../../../middlewares/sub-admin-access.middleware.js";
import securityAlertsRouter from "./securityAlerts.routes.js";
import {
  addIncidentNoteController,
  assignIncidentController,
  createSecurityCheckpointController,
  exportSecurityEventsController,
  getSecurityAnalyticsController,
  getSecurityEventDetailController,
  getSecurityIncidentDetailController,
  getSecurityStatsController,
  listFlaggedIpsController,
  listSecurityCheckpointsController,
  listSecurityEventsController,
  listSecurityIncidentsController,
  updateIncidentLegalHoldController,
  updateIncidentStatusController,
  verifySecurityChainController,
} from "../controllers/securityDashboard.controller.js";
import {
  validateAddIncidentNoteBody,
  validateAssignIncidentBody,
  validateCheckpointsQuery,
  validateCreateCheckpointBody,
  validateFlaggedIpsQuery,
  validateIncidentIdParam,
  validateLegalHoldIncidentBody,
  validateSecurityAnalyticsQuery,
  validateSecurityEventIdParam,
  validateSecurityEventsExportQuery,
  validateSecurityEventsQuery,
  validateSecurityIncidentsQuery,
  validateSecurityStatsQuery,
  validateUpdateIncidentStatusBody,
  validateVerifyChainBody,
} from "../validations/securityDashboard.validation.js";

const router = express.Router();

// Task 9 Real-Time Alerts & SSE (/api/v1/admin/security/alerts/*)
router.use("/alerts", securityAlertsRouter);

// Authenticate all Task 10 security dashboard endpoints
router.use(authMiddleware);

const canViewSecurity = requireAccessPermission("audit-logs", "view");
const canEditSecurity = requireAccessPermission("audit-logs", "edit");

// Overview KPIs, Analytics & Flagged IPs
router.get("/stats", canViewSecurity, validateSecurityStatsQuery, getSecurityStatsController);
router.get(
  "/analytics",
  canViewSecurity,
  validateSecurityAnalyticsQuery,
  getSecurityAnalyticsController,
);
router.get(
  "/flagged-ips",
  canViewSecurity,
  validateFlaggedIpsQuery,
  listFlaggedIpsController,
);

// Security Events (export registered before :eventId param)
router.get(
  "/events/export",
  canViewSecurity,
  requireExportCsvPermission,
  validateSecurityEventsExportQuery,
  exportSecurityEventsController,
);
router.get("/events", canViewSecurity, validateSecurityEventsQuery, listSecurityEventsController);
router.get(
  "/events/:eventId",
  canViewSecurity,
  validateSecurityEventIdParam,
  getSecurityEventDetailController,
);

// Security Incidents & Investigation Notes (manual investigation only; no account/session/IP containment)
router.get(
  "/incidents",
  canViewSecurity,
  validateSecurityIncidentsQuery,
  listSecurityIncidentsController,
);
router.get(
  "/incidents/:id",
  canViewSecurity,
  validateIncidentIdParam,
  getSecurityIncidentDetailController,
);
router.patch(
  "/incidents/:id/status",
  canEditSecurity,
  validateIncidentIdParam,
  validateUpdateIncidentStatusBody,
  updateIncidentStatusController,
);
router.patch(
  "/incidents/:id/assign",
  canEditSecurity,
  validateIncidentIdParam,
  validateAssignIncidentBody,
  assignIncidentController,
);
router.patch(
  "/incidents/:id/legal-hold",
  canEditSecurity,
  validateIncidentIdParam,
  validateLegalHoldIncidentBody,
  updateIncidentLegalHoldController,
);
router.post(
  "/incidents/:id/notes",
  canEditSecurity,
  validateIncidentIdParam,
  validateAddIncidentNoteBody,
  addIncidentNoteController,
);

// Hash-Chain Verification & HMAC Checkpoints
router.get(
  "/integrity/checkpoints",
  canViewSecurity,
  validateCheckpointsQuery,
  listSecurityCheckpointsController,
);
router.post(
  "/integrity/verify",
  canViewSecurity,
  validateVerifyChainBody,
  verifySecurityChainController,
);
router.post(
  "/integrity/checkpoints",
  adminMiddleware,
  validateCreateCheckpointBody,
  createSecurityCheckpointController,
);

export default router;
