import express from "express";
import { validate } from "../../../middlewares/validate.middleware.js";
import { requireAccessPermission } from "../../../middlewares/sub-admin-access.middleware.js";
import {
  COUPON_MODULE_KEY,
  requireCouponMutationPermission,
} from "./couponPermissions.middleware.js";

/**
 * Builds an Express router for CRUD and commission transfers on a partner voucher type.
 */
export const createPartnerVoucherRouter = ({ controllers, schemas }) => {
  const router = express.Router();

  router.get(
    "/",
    requireAccessPermission(COUPON_MODULE_KEY, "view"),
    controllers.listController
  );
  router.get(
    "/:id",
    requireAccessPermission(COUPON_MODULE_KEY, "view"),
    controllers.getByIdController
  );
  router.post(
    "/",
    requireCouponMutationPermission("create"),
    validate(schemas.createSchema),
    controllers.createController
  );
  router.patch(
    "/:id",
    requireAccessPermission(COUPON_MODULE_KEY, "edit"),
    validate(schemas.updateSchema),
    controllers.updateController
  );
  router.post(
    "/:id/transfers",
    requireAccessPermission(COUPON_MODULE_KEY, "edit"),
    validate(schemas.recordTransferSchema),
    controllers.recordTransferController
  );
  router.delete(
    "/:id",
    requireCouponMutationPermission("delete"),
    controllers.deleteController
  );

  return router;
};
