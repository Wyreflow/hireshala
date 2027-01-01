import express from "express";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { actionForMethod, adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { requireAccessPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import { ROLES } from "../../../../constants/roles.constant.js";
import ApiError from "../../../../utils/apiError.util.js";
import { detectRbacViolation } from "../../../security/services/accessControlThreatDetection.service.js";
import { verifyManagerPortalExpiry } from "../services/manager-access.service.js";

import {
  validateCreateManager,
  validateUpdateManager,
  validateAssignHr,
  validateUnassignHr,
  validateSetTarget,
  validateManagersQuery,
  validateManagerPortalQuery,
  validateTargetHistoryQuery,
} from "../validations/manager.validation.js";

import {
  createManager,
  getAllManagers,
  getManagerStats,
  getManagerById,
  updateManager,
  toggleManagerStatus,
  deleteManager,
  assignHr,
  unassignHr,
  getManagerPortalDashboard,
  setHrTarget,
  getTargetHistory,
  getHrJobPosts,
  getManagedOpportunityById,
} from "../controllers/manager.controller.js";

const router = express.Router();

export const allowAdminOrManager = (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, "Authentication required"));
  }

  const normalizedRole = String(req.user.role || "")
    .toLowerCase()
    .replace(/[-_]/g, "");

  if (
    normalizedRole === "admin" ||
    normalizedRole === "superadmin"
  ) {
    return next();
  }

  if (normalizedRole === ROLES.MANAGER) {
    return verifyManagerPortalExpiry(req.user.id)
      .then(() => next())
      .catch(next);
  }

  if (normalizedRole === "subadmin") {
    return requireAccessPermission(
      "manager-management",
      actionForMethod(req.method)
    )(req, res, next);
  }

  void Promise.resolve(
    detectRbacViolation({
      user: req.user,
      requiredRole: "admin_or_manager",
      decisionSource: "allowAdminOrManager",
      reason: "NON_MANAGER_OR_ADMIN_ROLE",
      req,
    }),
  ).catch(() => {});

  return next(
    new ApiError(403, "Admin or Manager access required.")
  );
};

router.use(authMiddleware);

// KPI Stats
router.get("/stats", adminMiddleware, getManagerStats);

// Assignment management
router.put("/assign-hr", adminMiddleware, validateAssignHr, assignHr);
router.post("/assign-hr", adminMiddleware, validateAssignHr, assignHr);
router.put("/unassign-hr", adminMiddleware, validateUnassignHr, unassignHr);
router.post("/unassign-hr", adminMiddleware, validateUnassignHr, unassignHr);

// HR Manager Portal Dashboard
router.get("/portal-dashboard", allowAdminOrManager, validateManagerPortalQuery, getManagerPortalDashboard);

// Target Setting & Audit History
router.post("/targets", allowAdminOrManager, validateSetTarget, setHrTarget);
router.get("/targets/history", allowAdminOrManager, validateTargetHistoryQuery, getTargetHistory);

// HR Posted Opportunities
router.get("/hr-accounts/:hrId/jobs", allowAdminOrManager, getHrJobPosts);
router.get(
  "/opportunities/:opportunityType/:opportunityId",
  allowAdminOrManager,
  getManagedOpportunityById
);

// Manager CRUD
router.get("/", adminMiddleware, validateManagersQuery, getAllManagers);
router.post("/", adminMiddleware, validateCreateManager, createManager);
router.get("/:id/portal-dashboard", allowAdminOrManager, validateManagerPortalQuery, getManagerPortalDashboard);
router.get("/:id", adminMiddleware, getManagerById);
router.put("/:id", adminMiddleware, validateUpdateManager, updateManager);
router.patch("/:id/status", adminMiddleware, toggleManagerStatus);
router.delete("/:id", adminMiddleware, deleteManager);

export default router;
