import express from "express";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireAccessPermission } from "../../../middlewares/sub-admin-access.middleware.js";
import {
  getRecentSecurityAlerts,
  registerSecuritySseClient,
} from "../services/securityAlertSse.service.js";

const router = express.Router();

const requireSecurityAlertReadAccess = requireAccessPermission("audit-logs", "view");

export const getRecentSecurityAlertsController = async (req, res, next) => {
  try {
    const limit = Math.max(1, Math.min(50, Number(req.query?.limit) || 25));
    const alerts = await getRecentSecurityAlerts({ limit });
    return res.status(200).json({
      success: true,
      data: {
        alerts,
        count: alerts.length,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const streamSecurityAlertsController = async (req, res) => {
  const lastEventId = req.headers?.["last-event-id"] || req.query?.lastEventId || null;

  const outcome = await registerSecuritySseClient({
    userId: req.user?.id || req.user?._id,
    role: req.user?.role,
    res,
    req,
    lastEventId,
  });

  if (!outcome.accepted && !res.headersSent) {
    return res.status(outcome.statusCode || 429).json({
      success: false,
      code: outcome.code || "SSE_REJECTED",
      message: outcome.message || "Unable to open security alert stream.",
    });
  }
};

router.use(authMiddleware, requireSecurityAlertReadAccess);

router.get("/recent", getRecentSecurityAlertsController);
router.get(["/stream", "/events/stream"], streamSecurityAlertsController);

export default router;
