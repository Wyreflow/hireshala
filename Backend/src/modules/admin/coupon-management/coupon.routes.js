import express from "express";
import { validate } from "../../../middlewares/validate.middleware.js";
import { requireAccessPermission } from "../../../middlewares/sub-admin-access.middleware.js";
import {
  COUPON_MODULE_KEY,
  requireCouponMutationPermission,
} from "./couponPermissions.middleware.js";
import {
  createCouponController,
  deleteCouponController,
  getCouponByIdController,
  listCouponsController,
  updateCouponController,
} from "./coupon.controller.js";
import { createCouponSchema, updateCouponSchema } from "./coupon.validation.js";

const router = express.Router();

router.get("/", requireAccessPermission(COUPON_MODULE_KEY, "view"), listCouponsController);
router.get("/:id", requireAccessPermission(COUPON_MODULE_KEY, "view"), getCouponByIdController);
router.post(
  "/",
  requireCouponMutationPermission("create"),
  validate(createCouponSchema),
  createCouponController
);
router.patch(
  "/:id",
  requireAccessPermission(COUPON_MODULE_KEY, "edit"),
  validate(updateCouponSchema),
  updateCouponController
);
router.delete(
  "/:id",
  requireCouponMutationPermission("delete"),
  deleteCouponController
);

export default router;
