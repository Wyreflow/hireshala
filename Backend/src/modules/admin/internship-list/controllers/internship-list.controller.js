import ApiResponse from "../../../../utils/apiResponse.util.js";
import asyncHandler from "../../../../utils/asyncHandler.util.js";

import {
  getAdminInternshipListService,
  getAdminInternshipDetailsService,
  updateAdminInternshipStatusService,
  deleteAdminInternshipService,
} from "../services/internship-list.service.js";


/* -------------------------------------------------------------------------- */
/*                    Get Admin Internship List                               */
/* -------------------------------------------------------------------------- */

/**
 * GET /api/v1/admin/internships
 *
 * Returns:
 * - Dashboard statistics
 * - Internship list
 * - Pagination
 */
export const getAdminInternshipsController = asyncHandler(async (req, res) => {
  const result = await getAdminInternshipListService(req.validatedQuery);

  return res
    .status(200)
    .json(
      new ApiResponse(200, result, "Admin internships fetched successfully."),
    );
});

/* -------------------------------------------------------------------------- */
/*                    Get Admin Internship Details                            */
/* -------------------------------------------------------------------------- */

/**
 * GET /api/v1/admin/internships/:id
 *
 * Admin jab "View" par click karega tab
 * complete internship details fetch hongi.
 */
export const getAdminInternshipDetailsController = asyncHandler(
  async (req, res) => {
    const internship = await getAdminInternshipDetailsService(
      req.validatedParams.id,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          internship,
          "Admin internship details fetched successfully.",
        ),
      );
  },
);

/* -------------------------------------------------------------------------- */
/*                  Update Admin Internship Status                            */
/* -------------------------------------------------------------------------- */

/**
 * PATCH /api/v1/admin/internships/:id/status
 *
 * Supported:
 * - PUBLISHED  -> Approve
 * - REJECTED   -> Reject
 * - ON_HOLD    -> On Hold
 */
export const updateAdminInternshipStatusController = asyncHandler(
  async (req, res) => {
    const { status, reason, rejectionReason, comment, applicationDeadline, deadline } = req.validatedBody;
    const resolvedReason = reason || rejectionReason || comment || "";

    const updatedInternship = await updateAdminInternshipStatusService(
      req.validatedParams.id,
      status,
      {
        reason: resolvedReason,
        adminUserId: req.user?.id || null,
        applicationDeadline: applicationDeadline || deadline || undefined,
      },
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          updatedInternship,
          "Internship status updated successfully.",
        ),
      );
  },
);

/**
 * PATCH /api/v1/admin/internship-list/:id/delete
 *
 * Soft-deletes an internship post with a mandatory admin reason.
 */
export const deleteAdminInternshipController = asyncHandler(
  async (req, res) => {
    const deletedInternship = await deleteAdminInternshipService(
      req.validatedParams.id,
      req.validatedBody.reason,
      req.user?.id || null,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          deletedInternship,
          "Internship post deleted successfully.",
        ),
      );
  },
);
