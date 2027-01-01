import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import ApiError from "../../../../utils/apiError.util.js";
import {
  assertAdminCreatedRecruiterExists,
  createAdminCreatedRecruiterService,
  listAdminCreatedRecruitersService,
} from "../services/admin-created-recruiter.service.js";
import {
  getRecruiterOverviewService,
  updateRecruiterCompanyService,
  updateRecruiterProfileService,
} from "../services/recruiter-overview.service.js";
import { applyRecruiterAccessAction, recordRecruiterRejection } from "../services/recruiter-access.service.js";
import { updateRecruiterStatusService } from "../services/recruiter-management.service.js";
import { updateRecruiterPlanService } from "../services/recruiter-plan.service.js";

export const listAdminCreatedRecruitersController = asyncHandler(
  async (req, res) => {
    const query = req.validatedQuery || req.query;
    const data = await listAdminCreatedRecruitersService(query);
    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          data,
          "Admin-created recruiters fetched successfully",
        ),
      );
  },
);

export const createAdminCreatedRecruiterController = asyncHandler(
  async (req, res) => {
    const payload = req.validatedBody || req.body;
    const recruiter = await createAdminCreatedRecruiterService(
      payload,
      req.user?.id || null,
    );
    return res
      .status(201)
      .json(
        new ApiResponse(
          201,
          { recruiter },
          "Verified recruiter account created successfully",
        ),
      );
  },
);

export const getAdminCreatedRecruiterOverviewController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    await assertAdminCreatedRecruiterExists(recruiterId);
    const overview = await getRecruiterOverviewService(recruiterId);
    return res
      .status(200)
      .json(
        new ApiResponse(200, overview, "Recruiter overview fetched successfully"),
      );
  },
);

export const updateAdminCreatedRecruiterProfileController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    await assertAdminCreatedRecruiterExists(recruiterId);
    const result = await updateRecruiterProfileService(
      recruiterId,
      req.validatedBody || req.body,
    );
    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          result,
          "Recruiter profile details updated successfully",
        ),
      );
  },
);

export const updateAdminCreatedRecruiterCompanyController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    await assertAdminCreatedRecruiterExists(recruiterId);
    const result = await updateRecruiterCompanyService(
      recruiterId,
      req.validatedBody || req.body,
    );
    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          result,
          "Recruiter company details updated successfully",
        ),
      );
  },
);

export const updateAdminCreatedRecruiterAccessController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    await assertAdminCreatedRecruiterExists(recruiterId);
    const { action, reason } = req.body || {};
    const result = await applyRecruiterAccessAction({
      recruiterId,
      action,
      reason,
      adminId: req.user?.id,
    });
    return res
      .status(200)
      .json(
        new ApiResponse(200, result, "Recruiter access updated successfully"),
      );
  },
);

export const updateAdminCreatedRecruiterStatusController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    await assertAdminCreatedRecruiterExists(recruiterId);
    const { status, reason } = req.body || {};
    const allowedStatuses = ["under_review", "approved", "rejected", "on_hold"];
    if (!status || !allowedStatuses.includes(status)) {
      throw new ApiError(400, "Invalid recruiter status");
    }

    const recruiter = await updateRecruiterStatusService(
      recruiterId,
      status,
      reason,
    );
    if (!recruiter) {
      throw new ApiError(404, "Recruiter not found");
    }

    if (status === "rejected") {
      await recordRecruiterRejection({
        recruiterId: recruiter._id,
        userId: recruiter.userId,
        reason,
        adminId: req.user?.id,
      });
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          recruiterId: recruiter._id,
          accountStatus: recruiter.accountStatus,
        },
        "Recruiter account status updated successfully",
      ),
    );
  },
);

export const updateAdminCreatedRecruiterPlanController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    await assertAdminCreatedRecruiterExists(recruiterId);
    const data = await updateRecruiterPlanService(recruiterId, req.body);
    return res.status(200).json(
      new ApiResponse(
        200,
        data,
        `Updated plan for ${data.recruiterName} (${data.uniqueId}) to ${data.planType}.`,
      ),
    );
  },
);
