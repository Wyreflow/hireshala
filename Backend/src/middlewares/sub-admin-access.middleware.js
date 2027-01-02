import { ROLES } from "../constants/roles.constant.js";
import ApiError from "../utils/apiError.util.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import {
  assertSubAdminPermission,
  getSubAdminAuthState,
} from "../modules/admin/access-management/services/access-management.service.js";
import { detectRbacViolation } from "../modules/security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../modules/security/utils/passiveTelemetry.util.js";


export const subAdminAccountMiddleware = asyncHandler(async (req, _res, next) => {
  if (!req.user) throw new ApiError(401, "Authentication required");

  if (req.user.role === ROLES.SUB_ADMIN) {
    req.subAdminProfile = await getSubAdminAuthState(req.user.id);
  }

  next();
});

export const requireAccessPermission = (module, action) => asyncHandler(async (req, _res, next) => {
  if (!req.user) throw new ApiError(401, "Authentication required");

  const normalizedRole = String(req.user.role || "").toLowerCase().replace(/[-_]/g, "");
  if (normalizedRole === "admin" || normalizedRole === "superadmin") return next();
  if (normalizedRole !== "subadmin") {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: req.user,
          requiredRole: "admin",
          requiredModule: module,
          requiredAction: action,
          decisionSource: "requireAccessPermission",
          reason: "NON_ADMIN_ROLE",
          req,
        }),
      "requireAccessPermission.NON_ADMIN_ROLE",
    );
    throw new ApiError(403, "Admin or sub-admin access required. Please log in with an administrator account.");
  }

  try {
    if (!req.subAdminProfile) {
      req.subAdminProfile = await getSubAdminAuthState(req.user.id);
    }
    assertSubAdminPermission(req.subAdminProfile, module, action);
  } catch (err) {
    if (err?.statusCode === 403) {
      dispatchPassiveTelemetry(
        () =>
          detectRbacViolation({
            user: req.user,
            requiredRole: "subadmin",
            requiredModule: module,
            requiredAction: action,
            decisionSource: "requireAccessPermission",
            reason: err.message,
            req,
          }),
        "requireAccessPermission.SUBADMIN_DENIED",
      );
    }
    throw err;
  }
  next();
});

export const requireAnyAccessPermission = (modules = [], action) => asyncHandler(async (req, _res, next) => {
  if (!req.user) throw new ApiError(401, "Authentication required");

  const normalizedRole = String(req.user.role || "").toLowerCase().replace(/[-_]/g, "");
  if (normalizedRole === "admin" || normalizedRole === "superadmin") return next();
  if (normalizedRole !== "subadmin") {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: req.user,
          requiredRole: "admin",
          requiredModules: modules,
          requiredAction: action,
          decisionSource: "requireAnyAccessPermission",
          reason: "NON_ADMIN_ROLE",
          req,
        }),
      "requireAnyAccessPermission.NON_ADMIN_ROLE",
    );
    throw new ApiError(403, "Admin or sub-admin access required. Please log in with an administrator account.");
  }

  try {
    if (!req.subAdminProfile) {
      req.subAdminProfile = await getSubAdminAuthState(req.user.id);
    }
  } catch (err) {
    if (err?.statusCode === 403) {
      dispatchPassiveTelemetry(
        () =>
          detectRbacViolation({
            user: req.user,
            requiredRole: "subadmin",
            requiredModules: modules,
            requiredAction: action,
            decisionSource: "requireAnyAccessPermission",
            reason: err.message,
            req,
          }),
        "requireAnyAccessPermission.SUBADMIN_STATE_ERR",
      );
    }
    throw err;
  }

  let lastError = null;
  for (const mod of modules) {
    try {
      assertSubAdminPermission(req.subAdminProfile, mod, action);
      return next();
    } catch (err) {
      lastError = err;
    }
  }
  dispatchPassiveTelemetry(
    () =>
      detectRbacViolation({
        user: req.user,
        requiredRole: "subadmin",
        requiredModules: modules,
        requiredAction: action,
        decisionSource: "requireAnyAccessPermission",
        reason: lastError?.message || "MODULE_PERMISSION_DENIED",
        req,
      }),
    "requireAnyAccessPermission.MODULE_PERMISSION_DENIED",
  );
  throw lastError || new ApiError(403, "You do not have permission to perform this action");
});

/**
 * Enforce existing per-sub-admin CSV export permission (canExportCsv).
 * - Admin/Super Admin: unchanged (allowed).
 * - Sub-admin: must have canExportCsv === true (from trusted server-side profile).
 * - Fail closed if sub-admin profile cannot be verified or flag is not true.
 */
export const requireExportCsvPermission = asyncHandler(async (req, _res, next) => {
  if (!req.user) throw new ApiError(401, "Authentication required");

  const normalizedRole = String(req.user.role || "").toLowerCase().replace(/[-_]/g, "");
  if (normalizedRole === "admin" || normalizedRole === "superadmin") return next();
  if (normalizedRole !== "subadmin") {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: req.user,
          requiredRole: "admin",
          requiredAction: "export_csv",
          decisionSource: "requireExportCsvPermission",
          reason: "NON_ADMIN_ROLE",
          req,
        }),
      "requireExportCsvPermission.NON_ADMIN_ROLE",
    );
    throw new ApiError(403, "Admin or sub-admin access required. Please log in with an administrator account.");
  }

  try {
    if (!req.subAdminProfile) {
      req.subAdminProfile = await getSubAdminAuthState(req.user.id);
    }
  } catch (_err) {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: req.user,
          requiredRole: "subadmin",
          requiredAction: "export_csv",
          decisionSource: "requireExportCsvPermission",
          reason: "SUBADMIN_STATE_INVALID",
          req,
        }),
      "requireExportCsvPermission.SUBADMIN_STATE_INVALID",
    );
    throw new ApiError(403, "You do not have permission to export CSV data.");
  }

  if (!req.subAdminProfile) {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: req.user,
          requiredRole: "subadmin",
          requiredAction: "export_csv",
          decisionSource: "requireExportCsvPermission",
          reason: "SUBADMIN_PROFILE_MISSING",
          req,
        }),
      "requireExportCsvPermission.SUBADMIN_PROFILE_MISSING",
    );
    throw new ApiError(403, "You do not have permission to export CSV data.");
  }

  if (req.subAdminProfile.canExportCsv !== true) {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: req.user,
          requiredRole: "subadmin",
          requiredAction: "export_csv",
          decisionSource: "requireExportCsvPermission",
          reason: "EXPORT_CSV_NOT_GRANTED",
          req,
        }),
      "requireExportCsvPermission.EXPORT_CSV_NOT_GRANTED",
    );
    throw new ApiError(403, "You do not have permission to export CSV data.");
  }

  next();
});
