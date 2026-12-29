import express from "express";
import { validate } from "../../../middlewares/validate.middleware.js";
import { requireAccessPermission } from "../../../middlewares/sub-admin-access.middleware.js";
import {
  COUPON_MODULE_KEY,
  requireCouponMutationPermission,
} from "./couponPermissions.middleware.js";
import {
  createBrokerVoucherController,
  deleteBrokerVoucherController,
  getBrokerVoucherByIdController,
  listBrokerVouchersController,
  recordBrokerTransferController,
  updateBrokerVoucherController,
} from "./brokerVoucher.controller.js";
import {
  createBrokerVoucherSchema,
  recordBrokerTransferSchema,
  updateBrokerVoucherSchema,
} from "./brokerVoucher.validation.js";

const router = express.Router();

router.get(
  "/",
  requireAccessPermission(COUPON_MODULE_KEY, "view"),
  listBrokerVouchersController
);
router.get(
  "/:id",
  requireAccessPermission(COUPON_MODULE_KEY, "view"),
  getBrokerVoucherByIdController
);
router.post(
  "/",
  requireCouponMutationPermission("create"),
  validate(createBrokerVoucherSchema),
  createBrokerVoucherController
);
router.patch(
  "/:id",
  requireAccessPermission(COUPON_MODULE_KEY, "edit"),
  validate(updateBrokerVoucherSchema),
  updateBrokerVoucherController
);
router.post(
  "/:id/transfers",
  requireAccessPermission(COUPON_MODULE_KEY, "edit"),
  validate(recordBrokerTransferSchema),
  recordBrokerTransferController
);
router.delete(
  "/:id",
  requireCouponMutationPermission("delete"),
  deleteBrokerVoucherController
);

export default router;
