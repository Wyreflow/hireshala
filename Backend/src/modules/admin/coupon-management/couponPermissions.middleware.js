import asyncHandler from "../../../utils/asyncHandler.util.js";
import { requireAnyAccessPermission } from "../../../middlewares/sub-admin-access.middleware.js";
import {
  assertSubAdminPermission,
  getSubAdminAuthState,
} from "../access-management/services/access-management.service.js";

export const COUPON_MODULE_KEY = "coupon-management";

/**
 * Allows either `edit` or the action-specific permission (`create` / `delete`)
 * so both role templates and Sub-Admin UI view/edit checkboxes enforce access consistently.
 */
export const requireCouponMutationPermission = (preferredAction) =>
  asyncHandler(async (req, res, next) => {
    const normalizedRole = String(req.user?.role || "")
      .toLowerCase()
      .replace(/[-_]/g, "");
    if (normalizedRole === "admin" || normalizedRole === "superadmin") {
      return next();
    }
    if (normalizedRole !== "subadmin") {
      return requireAnyAccessPermission([COUPON_MODULE_KEY], preferredAction)(
        req,
        res,
        next
      );
    }

    if (!req.subAdminProfile) {
      req.subAdminProfile = await getSubAdminAuthState(req.user.id);
    }

    try {
      assertSubAdminPermission(
        req.subAdminProfile,
        COUPON_MODULE_KEY,
        preferredAction
      );
      return next();
    } catch {
      assertSubAdminPermission(req.subAdminProfile, COUPON_MODULE_KEY, "edit");
      return next();
    }
  });
