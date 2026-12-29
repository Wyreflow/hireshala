import express from "express";
import { validate } from "../../../middlewares/validate.middleware.js";
import {
  requireAccessPermission,
  requireAnyAccessPermission,
} from "../../../middlewares/sub-admin-access.middleware.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import { assertSubAdminPermission, getSubAdminAuthState } from "../access-management/services/access-management.service.js";
import {
  createCouponController,
  deleteCouponController,
  getCouponByIdController,
  listCouponsController,
  updateCouponController,
} from "./coupon.controller.js";
import { createCouponSchema, updateCouponSchema } from "./coupon.validation.js";

const MODULE_KEY = "coupon-management";

/**
 * The Sub-Admin Management UI grants `view` and `edit` checkboxes.
 * Allow either `edit` or the specific `create`/`delete` action so both
 * role templates and UI-configured sub-admins can manage coupons when
 * granted edit permission, while read-only sub-admins remain blocked.
 */
const requireCouponMutationPermission = (preferredAction) =>
  asyncHandler(async (req, res, next) => {
    const normalizedRole = String(req.user?.role || "")
      .toLowerCase()
      .replace(/[-_]/g, "");
    if (normalizedRole === "admin" || normalizedRole === "superadmin") {
      return next();
    }
    if (normalizedRole !== "subadmin") {
      return requireAnyAccessPermission([MODULE_KEY], preferredAction)(req, res, next);
    }

    if (!req.subAdminProfile) {
      req.subAdminProfile = await getSubAdminAuthState(req.user.id);
    }

    try {
      assertSubAdminPermission(req.subAdminProfile, MODULE_KEY, preferredAction);
      return next();
    } catch {
      assertSubAdminPermission(req.subAdminProfile, MODULE_KEY, "edit");
      return next();
    }
  });

const router = express.Router();

router.get("/", requireAccessPermission(MODULE_KEY, "view"), listCouponsController);
router.get("/:id", requireAccessPermission(MODULE_KEY, "view"), getCouponByIdController);
router.post(
  "/",
  requireCouponMutationPermission("create"),
  validate(createCouponSchema),
  createCouponController
);
router.patch(
  "/:id",
  requireAccessPermission(MODULE_KEY, "edit"),
  validate(updateCouponSchema),
  updateCouponController
);
router.delete(
  "/:id",
  requireCouponMutationPermission("delete"),
  deleteCouponController
);

export default router;
