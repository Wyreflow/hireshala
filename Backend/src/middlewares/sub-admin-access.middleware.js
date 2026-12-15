import { ROLES } from "../constants/roles.constant.js";
import ApiError from "../utils/apiError.util.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import {
  assertSubAdminPermission,
  getSubAdminAuthState,
} from "../modules/admin/access-management/services/access-management.service.js";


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
    throw new ApiError(403, "Admin or sub-admin access required. Please log in with an administrator account.");
  }

  if (!req.subAdminProfile) {
    req.subAdminProfile = await getSubAdminAuthState(req.user.id);
  }
  assertSubAdminPermission(req.subAdminProfile, module, action);
  next();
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
    throw new ApiError(403, "Admin or sub-admin access required. Please log in with an administrator account.");
  }

  try {
    if (!req.subAdminProfile) {
      req.subAdminProfile = await getSubAdminAuthState(req.user.id);
    }
  } catch (_err) {
    throw new ApiError(403, "You do not have permission to export CSV data.");
  }

  if (!req.subAdminProfile) {
    throw new ApiError(403, "You do not have permission to export CSV data.");
  }

  if (req.subAdminProfile.canExportCsv !== true) {
    throw new ApiError(403, "You do not have permission to export CSV data.");
  }

  next();
});
