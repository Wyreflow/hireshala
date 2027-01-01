import asyncHandler from "../../../utils/asyncHandler.util.js";
import * as interviewService from "../services/interview.service.js";

import ApiResponse from "../../../utils/apiResponse.util.js";

export const scheduleInterview = asyncHandler(async (req, res) => {
  const recruiterId = req.user.id;
  const interview = await interviewService.scheduleInterview(recruiterId, req.body);

  res
    .status(201)
    .json(new ApiResponse(201, interview, "Interview scheduled successfully."));
});

export const updateInterview = asyncHandler(async (req, res) => {
  const interview = await interviewService.updateInterview({
    interviewId: req.params.interviewId,
    recruiterId: req.user.id,
    payload: req.body,
  });

  res
    .status(200)
    .json(new ApiResponse(200, interview, "Interview updated successfully."));
});

export const getInterviewById = asyncHandler(async (req, res) => {
  const interview = await interviewService.getInterviewById(
    req.params.interviewId,
    req.user,
  );

  res.json(new ApiResponse(200, interview, "Interview fetched successfully."));
});

export const getRecruiterInterviews = asyncHandler(async (req, res) => {
  const interviews = await interviewService.getRecruiterInterviews(
    req.user.id,
    req.validatedQuery || req.query,
  );

  res.json(
    new ApiResponse(200, interviews, "Interviews fetched successfully."),
  );
});
