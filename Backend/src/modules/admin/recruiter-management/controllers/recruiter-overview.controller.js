import mongoose from "mongoose";

import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import ApiError from "../../../../utils/apiError.util.js";
import {
  getRecruiterOverviewService,
  updateRecruiterCompanyService,
  updateRecruiterProfileService,
} from "../services/recruiter-overview.service.js";

export const getRecruiterOverviewController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;

  if (!mongoose.isValidObjectId(recruiterId)) {
    throw new ApiError(400, "A valid recruiter ID is required");
  }

  const overview = await getRecruiterOverviewService(recruiterId);

  return res
    .status(200)
    .json(new ApiResponse(200, overview, "Recruiter overview fetched successfully"));
});

export const updateRecruiterCompanyController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;

  if (!mongoose.isValidObjectId(recruiterId)) {
    throw new ApiError(400, "A valid recruiter ID is required");
  }

  const result = await updateRecruiterCompanyService(
    recruiterId,
    req.validatedBody || req.body
  );

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Recruiter company details updated successfully"));
});

export const updateRecruiterProfileController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;

  if (!mongoose.isValidObjectId(recruiterId)) {
    throw new ApiError(400, "A valid recruiter ID is required");
  }

  const result = await updateRecruiterProfileService(
    recruiterId,
    req.validatedBody || req.body
  );

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Recruiter profile details updated successfully"));
});
