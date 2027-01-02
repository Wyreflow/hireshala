// TODO: Implement controller
import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import {
  getAllInterviewsService,
  getInterviewByIdService,
  updateInterviewService,
  cancelInterviewService,
  getInterviewStatsService,
} from "../services/interview-management.service.js";

export const getAllInterviewsController = asyncHandler(async (req, res) => {
  const { status, interviewType, startDate, endDate, page = 1, limit = 10 } =
    req.validatedQuery || req.query;

  const result = await getAllInterviewsService({
    status: status?.trim(),
    interviewType: interviewType?.trim(),
    startDate: startDate?.trim(),
    endDate: endDate?.trim(),
    page: Number(page),
    limit: Number(limit),
  });

  return res.status(200).json(
    new ApiResponse(200, result, "Interviews fetched successfully.")
  );
});

export const getInterviewByIdController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const interview = await getInterviewByIdService(id);
  return res.status(200).json(
    new ApiResponse(200, interview, "Interview details fetched successfully.")
  );
});

export const updateInterviewController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updatedInterview = await updateInterviewService(id, req.body);
  return res.status(200).json(
    new ApiResponse(200, updatedInterview, "Interview updated successfully.")
  );
});

export const cancelInterviewController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  const cancelledInterview = await cancelInterviewService(id, { reason });
  return res.status(200).json(
    new ApiResponse(200, cancelledInterview, "Interview cancelled successfully.")
  );
});

export const getInterviewStatsController = asyncHandler(async (req, res) => {
  const stats = await getInterviewStatsService();
  return res.status(200).json(
    new ApiResponse(200, stats, "Interview stats fetched successfully.")
  );
});
