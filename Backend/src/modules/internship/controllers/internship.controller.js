import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import {
  getPublicInternships,
  getPublicInternshipByIdService,
  createInternshipService,
  getRecruiterInternshipsService,
  getRecruiterInternshipByIdService,
  updateInternshipService,
  deleteInternshipService,
  getInternshipDashboardStatsService,
} from "../services/internship.service.js";

export const getPublicInternshipsController = asyncHandler(async (req, res) => {
  const result = await getPublicInternships(req.validatedQuery);
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Internships fetched successfully."));
});

export const getPublicInternshipByIdController = asyncHandler(
  async (req, res) => {
    const internship = await getPublicInternshipByIdService(
      req.validatedParams.id,
      req,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(200, internship, "Internship fetched successfully."),
      );
  },
);

export const createInternshipController = asyncHandler(async (req, res) => {
  const internship = await createInternshipService(
    req.validatedBody,
    req.user,
    req.company,
  );

  return res
    .status(201)
    .json(new ApiResponse(201, internship, "Internship created successfully."));
});

export const getRecruiterInternshipsController = asyncHandler(
  async (req, res) => {
    const internships = await getRecruiterInternshipsService(
      req.user.id,
      req.validatedQuery,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          internships,
          "Recruiter internships fetched successfully.",
        ),
      );
  },
);

export const getRecruiterInternshipByIdController = asyncHandler(
  async (req, res) => {
    const internship = await getRecruiterInternshipByIdService(
      req.user.id,
      req.validatedParams.id,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          internship,
          "Recruiter internship fetched successfully.",
        ),
      );
  },
);

export const updateInternshipController = asyncHandler(async (req, res) => {
  const internship = await updateInternshipService(
    req.validatedParams.id,
    req.validatedBody,
    req.user.id,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, internship, "Internship updated successfully."));
});

export const deleteInternshipController = asyncHandler(async (req, res) => {
  await deleteInternshipService(req.validatedParams.id, req.user);
  return res
    .status(200)
    .json(new ApiResponse(200, null, "Internship deleted successfully."));
});

/* -------------------------------------------------------------------------- */
/*                    Internship Dashboard Stats                              */
/* -------------------------------------------------------------------------- */

export const getInternshipDashboardStatsController = asyncHandler(
  async (req, res) => {
    const stats = await getInternshipDashboardStatsService(req.user.id);

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          stats,
          "Internship dashboard statistics fetched successfully.",
        ),
      );
  },
);
