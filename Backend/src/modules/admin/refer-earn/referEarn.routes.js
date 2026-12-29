import express from "express";
import { validate } from "../../../middlewares/validate.middleware.js";
import { requireAccessPermission } from "../../../middlewares/sub-admin-access.middleware.js";
import {
  getAdminReferEarnOverviewController,
  recordReferralPayoutController,
  updateDefaultReferralSettingsController,
  updateReferralAccountBankController,
  updateReferralAccountController,
} from "./referEarn.controller.js";
import {
  adminUpdateBankDetailsSchema,
  recordReferralPayoutSchema,
  updateDefaultReferralSettingsSchema,
  updateReferralAccountSchema,
} from "./referEarn.validation.js";

const MODULE_KEY = "coupon-management";

const router = express.Router();

router.get(
  "/overview",
  requireAccessPermission(MODULE_KEY, "view"),
  getAdminReferEarnOverviewController
);

router.put(
  "/settings",
  requireAccessPermission(MODULE_KEY, "edit"),
  validate(updateDefaultReferralSettingsSchema),
  updateDefaultReferralSettingsController
);

router.patch(
  "/accounts/:id",
  requireAccessPermission(MODULE_KEY, "edit"),
  validate(updateReferralAccountSchema),
  updateReferralAccountController
);

router.patch(
  "/accounts/:id/bank",
  requireAccessPermission(MODULE_KEY, "edit"),
  validate(adminUpdateBankDetailsSchema),
  updateReferralAccountBankController
);

router.post(
  "/accounts/:id/payouts",
  requireAccessPermission(MODULE_KEY, "edit"),
  validate(recordReferralPayoutSchema),
  recordReferralPayoutController
);

export default router;
