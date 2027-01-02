import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import ApiError from "../../../../utils/apiError.util.js";


import {
  getRecruiterStatsService,
  getRecruiters 
} from "../services/recruiter.service.js";

export const getRecruiterStats = asyncHandler(async (req, res) => {
  const stats = await getRecruiterStatsService();

  return res.status(200).json(
    new ApiResponse(
      200,
      stats,
      "Recruiter statistics fetched successfully"
    )
  );
});

export const getRecruitersController = asyncHandler(
  async (req, res) => {
    let {
      search,
      status,
      dateRange,
      page = 1,
      limit = 10,
    } = req.validatedQuery || req.query;

    page = Number(page);
    limit = Number(limit);

    if (!Number.isInteger(page) || page < 1) {
      throw new ApiError(400, "Page must be a positive integer");
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new ApiError(
        400,
        "Limit must be between 1 and 100"
      );
    }

    const allowedStatuses = [
      "under_review",
      "approved",
      "rejected",
      "on_hold",
    ];

    if (status && !allowedStatuses.includes(status)) {
      throw new ApiError(400, "Invalid recruiter status");
    }

    const data = await getRecruiters({
      search: search?.trim(),
      status,
      dateRange,
      page,
      limit,
    });

    return res.status(200).json(
      new ApiResponse(
        200,
        data,
        "Recruiters fetched successfully"
      )
    );
  }
);