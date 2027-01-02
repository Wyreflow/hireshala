import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import {
  getAllPartnersService,
  getPartnerByIdService,
  createPartnerService,
  updatePartnerService,
  toggleVisibilityService,
  deletePartnerService,
  getPartnerStatsService,
} from "../services/industry-partner-management.service.js";

export const getAllPartnersController = asyncHandler(async (req, res) => {
  const { search, visible, category, page = 1, limit = 20 } = req.validatedQuery || req.query;

  const result = await getAllPartnersService({
    search: search?.trim(),
    visible,
    category: category?.trim(),
    page: Number(page),
    limit: Number(limit),
  });

  return res.status(200).json(
    new ApiResponse(200, result, "Industry partners fetched successfully.")
  );
});

export const getPartnerByIdController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const partner = await getPartnerByIdService(id);
  return res.status(200).json(
    new ApiResponse(200, partner, "Industry partner details fetched successfully.")
  );
});

export const createPartnerController = asyncHandler(async (req, res) => {
  const newPartner = await createPartnerService(req.validatedBody || req.body);
  return res.status(201).json(
    new ApiResponse(201, newPartner, "Industry partner created successfully.")
  );
});

export const updatePartnerController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const updatedPartner = await updatePartnerService(id, req.validatedBody || req.body);
  return res.status(200).json(
    new ApiResponse(200, updatedPartner, "Industry partner updated successfully.")
  );
});

export const toggleVisibilityController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const updatedPartner = await toggleVisibilityService(id);
  return res.status(200).json(
    new ApiResponse(200, updatedPartner, "Partner visibility toggled successfully.")
  );
});

export const deletePartnerController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const deletedPartner = await deletePartnerService(id);
  return res.status(200).json(
    new ApiResponse(200, deletedPartner, "Industry partner deleted successfully.")
  );
});

export const getPartnerStatsController = asyncHandler(async (req, res) => {
  const stats = await getPartnerStatsService();
  return res.status(200).json(
    new ApiResponse(200, stats, "Industry partner stats fetched successfully.")
  );
});
