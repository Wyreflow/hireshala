import asyncHandler from "../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../utils/apiResponse.util.js";
import {
  deletePremiumOpportunityService,
  getPremiumOpportunitiesService,
  updatePremiumOpportunityStatusService,
} from "./premium-opportunities.service.js";

export const getPremiumOpportunitiesController = asyncHandler(async (req, res) => {
  const result = await getPremiumOpportunitiesService(req.query);
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Premium opportunities fetched successfully."));
});

export const updatePremiumOpportunityStatusController = asyncHandler(async (req, res) => {
  const { type, id } = req.params;
  const { status, reason } = req.validatedBody || req.body || {};
  const adminUserId = req.user?._id || req.user?.id || null;

  const updated = await updatePremiumOpportunityStatusService({
    type,
    id,
    status,
    reason,
    adminUserId,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, updated, "Opportunity status updated successfully."));
});

export const deletePremiumOpportunityController = asyncHandler(async (req, res) => {
  const { type, id } = req.params;
  const { reason } = req.validatedBody || req.body || {};
  const adminUserId = req.user?._id || req.user?.id || null;

  const deleted = await deletePremiumOpportunityService({
    type,
    id,
    reason,
    adminUserId,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, deleted, "Opportunity deleted successfully."));
});
