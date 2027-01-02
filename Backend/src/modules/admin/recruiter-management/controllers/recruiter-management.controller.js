 import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import ApiError from "../../../../utils/apiError.util.js";

import {
  updateRecruiterStatusService,
  getRecruiterDetailsService,
  getRecruiterManagementStatsService,
  exportRecruitersService,
  provisionManagedRecruiterService,
} from "../services/recruiter-management.service.js";
import { recordRecruiterRejection } from "../services/recruiter-access.service.js";
import { sendRecruiterAccountStatusEmail } from "../../../../services/recruiter-email.service.js";
import { findFreeJobPricing } from "../repositories/recruiter-overview.repository.js";
import { mapRecruiterToPlanDto } from "../repositories/recruiter-plan.repository.js";
import { sanitizeCsvCell } from "../../reports/exporters/csv.exporter.js";

export const updateRecruiterStatusController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    const { status, reason } = req.body;

    if (!recruiterId) {
      throw new ApiError(
        400,
        "Recruiter ID is required"
      );
    }

    const allowedStatuses = [
      "under_review", 
      "approved",
      "rejected",
      "on_hold",
    ];

    if (!status) {
      throw new ApiError(
        400,
        "Status is required"
      );
    }

    if (!allowedStatuses.includes(status)) {
      throw new ApiError(
        400,
        "Invalid recruiter status"
      );
    }

    // Only used to avoid emailing twice for the same status, so a failed read must not stop the update.
    const previous = await getRecruiterDetailsService(recruiterId).catch(() => null);

    const recruiter =
      await updateRecruiterStatusService(
        recruiterId,
        status,
        reason
      );

    if (!recruiter) {
      throw new ApiError(
        404,
        "Recruiter not found"
      );
    }

    if (status === "rejected") {
      await recordRecruiterRejection({
        recruiterId: recruiter._id,
        userId: recruiter.userId,
        reason,
        adminId: req.user?.id,
      });
    }

    void sendRecruiterAccountStatusEmail({
      recruiterId: recruiter._id,
      previousStatus: previous?.accountStatus,
      status,
      reason,
    });

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          recruiterId: recruiter._id,
          accountStatus: recruiter.accountStatus,
        },
        "Recruiter account status updated successfully"
      )
    );
  }
);

export const getRecruiterDetailsController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;

    if (!recruiterId) {
      throw new ApiError(
        400,
        "Recruiter ID is required"
      );
    }

    const recruiter =
      await getRecruiterDetailsService(recruiterId);

    if (!recruiter) {
      throw new ApiError(
        404,
        "Recruiter not found"
      );
    }

    const freePricing = await findFreeJobPricing();
    const plan = mapRecruiterToPlanDto(recruiter, null, freePricing, new Date());

    const formattedRecruiter = {
      id: recruiter._id,

      recruiterName: `${recruiter.firstName || ""} ${
        recruiter.lastName || ""
      }`.trim(),

      companyName: recruiter.companyName || null,

      companyEmail: recruiter.userId?.email || null,

      personalEmail: recruiter.personalEmail || null,

      contactNumber: recruiter.contactNumber || null,

      lastLogin: recruiter.userId?.lastLogin || null,

      accountCreated: recruiter.createdAt || null,

      accountStatus:
        recruiter.accountStatus || "under_review",

      accountType: recruiter.accountType || null,

      enquiryDate: recruiter.enquiryDate || null,

      industry: recruiter.industry || null,

      companySize: recruiter.companySize || null,

      website: recruiter.website || null,

      location: recruiter.location || null,

      joiningDate: recruiter.joiningDate || null,

      planConfig: recruiter.planConfig || { planType: "Default" },

      plan,
    };

    return res.status(200).json(
      new ApiResponse(
        200,
        formattedRecruiter,
        "Recruiter details fetched successfully"
      )
    );
  }
);

export const getRecruiterManagementStatsController =
  asyncHandler(async (req, res) => {
    const stats =
      await getRecruiterManagementStatsService();

    return res.status(200).json(
      new ApiResponse(
        200,
        stats,
        "Recruiter management statistics fetched successfully"
      )
    );
  }); 

export const exportRecruitersController = asyncHandler(
  async (req, res) => {
    const {
      search,
      status,
      dateRange,
    } = req.validatedQuery || req.query;

    const allowedStatuses = [
      "under_review",
      "approved",
      "rejected",
      "on_hold",
    ];

    if (
      status &&
      !allowedStatuses.includes(status)
    ) {
      throw new ApiError(
        400,
        "Invalid recruiter status"
      );
    }

    if (
      dateRange &&
      dateRange !== "30"
    ) {
      throw new ApiError(
        400,
        "Invalid date range"
      );
    }

    const recruiters =
      await exportRecruitersService({
        search,
        status,
        dateRange,
      });

    const csvRows = [];

    // CSV header
    csvRows.push(
      [
        "S.No",
        "Recruiter",
        "Company",
        "Email",
        "Status",
        "Account Type",
        "Created Date",
      ].join(",")
    );

    // CSV data
    recruiters.forEach(
      (recruiter, index) => {
        const recruiterName =
          `${recruiter.firstName || ""} ${
            recruiter.lastName || ""
          }`.trim();

        const row = [
          index + 1,
          recruiterName,
          recruiter.companyName || "",
          recruiter.userId?.email || "",
          recruiter.accountStatus || "under_review",
          recruiter.accountType || "",
          recruiter.createdAt
            ? new Date(
                recruiter.createdAt
              ).toISOString()
            : "",
        ];

        const escapedRow = row.map(
          (value) => {
            const stringValue = sanitizeCsvCell(value);

            return `"${stringValue.replace(
              /"/g,
              '""'
            )}"`;
          }
        );

        csvRows.push(
          escapedRow.join(",")
        );
      }
    );

    const csv = csvRows.join("\n");

    res.setHeader(
      "Content-Type",
      "text/csv"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="recruiters.csv"'
    );

    return res.status(200).send(csv);
  }
);

export const provisionManagedRecruiterController = asyncHandler(
  async (req, res) => {
    const { recruiterId } = req.params;
    const { companyId } = req.body;

    const result = await provisionManagedRecruiterService({
      recruiterId,
      companyId,
    });

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          result,
          "Managed recruiter provisioned successfully"
        )
      );
  }
);