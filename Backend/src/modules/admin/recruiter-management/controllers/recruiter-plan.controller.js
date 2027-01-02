import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import {
  getRecruiterPlansService,
  getRecruiterPlanDetailsService,
  updateRecruiterPlanService,
} from "../services/recruiter-plan.service.js";

export const getRecruiterPlansController = asyncHandler(async (req, res) => {
  const data = await getRecruiterPlansService(req.validatedQuery || req.query);
  return res
    .status(200)
    .json(
      new ApiResponse(200, data, "Recruiter plans fetched successfully")
    );
});

export const getRecruiterPlanDetailsController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    const data = await getRecruiterPlanDetailsService(recruiterId);
    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          data,
          "Recruiter plan details fetched successfully"
        )
      );
  }
);

export const updateRecruiterPlanController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;
  const data = await updateRecruiterPlanService(recruiterId, req.body);
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        data,
        `Updated plan for ${data.recruiterName} (${data.uniqueId}) to ${data.planType}.`
      )
    );
});
