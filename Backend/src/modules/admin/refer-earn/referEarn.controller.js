import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import {
  getAdminReferEarnOverview,
  getCandidateReferEarnOverview,
  recordReferralPayoutById,
  updateCandidateReferralBankDetails,
  updateDefaultReferralSettings,
  updateReferralAccountBankById,
  updateReferralAccountById,
  validateReferralCodeForCheckout,
} from "./referEarn.service.js";

export const getAdminReferEarnOverviewController = asyncHandler(async (_req, res) => {
  const data = await getAdminReferEarnOverview();
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Refer & Earn overview fetched successfully."));
});

export const updateDefaultReferralSettingsController = asyncHandler(async (req, res) => {
  const settings = await updateDefaultReferralSettings({
    type: req.body.type,
    value: req.body.value,
    updatedBy: req.user?.id || null,
  });
  return res
    .status(200)
    .json(new ApiResponse(200, settings, "Default referral commission settings saved."));
});

export const updateReferralAccountController = asyncHandler(async (req, res) => {
  const account = await updateReferralAccountById(req.params.id, req.body);
  return res
    .status(200)
    .json(new ApiResponse(200, account, "Referral account updated successfully."));
});

export const updateReferralAccountBankController = asyncHandler(async (req, res) => {
  const account = await updateReferralAccountBankById(req.params.id, req.body);
  return res
    .status(200)
    .json(new ApiResponse(200, account, "Bank details updated successfully."));
});

export const recordReferralPayoutController = asyncHandler(async (req, res) => {
  const recordedBy =
    req.user?.name || req.user?.email || req.user?.role || "Admin";
  const account = await recordReferralPayoutById(
    req.params.id,
    req.body,
    recordedBy
  );
  return res
    .status(201)
    .json(new ApiResponse(201, account, "Commission payout recorded successfully."));
});

export const validateCandidateReferralCodeController = asyncHandler(
  async (req, res) => {
    const data = await validateReferralCodeForCheckout({
      code: req.body.code,
      currentUserId: req.user?.id || null,
      program: req.body.program,
    });
    return res
      .status(200)
      .json(new ApiResponse(200, data, "Referral code applied successfully."));
  }
);

export const getCandidateReferEarnOverviewController = asyncHandler(
  async (req, res) => {
    const data = await getCandidateReferEarnOverview(
      req.user.id,
      req.query?.program || null
    );
    return res
      .status(200)
      .json(new ApiResponse(200, data, "Candidate Refer & Earn status fetched."));
  }
);

export const updateCandidateReferralBankController = asyncHandler(
  async (req, res) => {
    const account = await updateCandidateReferralBankDetails(
      req.user.id,
      req.body,
      req.body?.program || null
    );
    return res
      .status(200)
      .json(new ApiResponse(200, account, "Bank details saved for verification."));
  }
);
