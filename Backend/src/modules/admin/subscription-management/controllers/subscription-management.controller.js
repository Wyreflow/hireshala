import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import {
  getAllSubscriptionsService,
  getSubscriptionByIdService,
  createSubscriptionService,
  updateSubscriptionService,
  deleteSubscriptionService,
  getSubscriptionStatsService,
} from "../services/subscription-management.service.js";

export const getAllSubscriptionsController = asyncHandler(async (req, res) => {
  const { search, status, planName, page = 1, limit = 10 } = req.validatedQuery || req.query;

  const result = await getAllSubscriptionsService({
    search: search?.trim(),
    status: status?.trim(),
    planName: planName?.trim(),
    page: Number(page),
    limit: Number(limit),
  });

  return res.status(200).json(
    new ApiResponse(200, result, "Subscriptions fetched successfully.")
  );
});

export const getSubscriptionByIdController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const subscription = await getSubscriptionByIdService(id);
  return res.status(200).json(
    new ApiResponse(200, subscription, "Subscription details fetched successfully.")
  );
});

export const createSubscriptionController = asyncHandler(async (req, res) => {
  const newSub = await createSubscriptionService(req.validatedBody || req.body);
  return res.status(201).json(
    new ApiResponse(201, newSub, "Subscription created successfully.")
  );
});

export const updateSubscriptionController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const updatedSub = await updateSubscriptionService(id, req.validatedBody || req.body);
  return res.status(200).json(
    new ApiResponse(200, updatedSub, "Subscription updated successfully.")
  );
});

export const deleteSubscriptionController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const deletedSub = await deleteSubscriptionService(id);
  return res.status(200).json(
    new ApiResponse(200, deletedSub, "Subscription deleted successfully.")
  );
});

export const getSubscriptionStatsController = asyncHandler(async (req, res) => {
  const stats = await getSubscriptionStatsService();
  return res.status(200).json(
    new ApiResponse(200, stats, "Subscription stats fetched successfully.")
  );
});
