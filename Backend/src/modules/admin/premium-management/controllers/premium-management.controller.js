import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import ApiError from "../../../../utils/apiError.util.js";
import mongoose from "mongoose";
import premiumManagementService from "../services/premium-management.service.js";
import {
  getPremiumApplicationsQuerySchema,
} from "../validations/premium-management.validation.js";

const getPremiumInternshipApplications = asyncHandler(
  async (req, res) => {
    const parsedQuery =
      getPremiumApplicationsQuerySchema.safeParse(req.query);

    if (!parsedQuery.success) {
      throw new ApiError(
        400,
        "Invalid Premium Internship application query parameters",
        null,
        parsedQuery.error.issues
      );
    }

    const applications =
      await premiumManagementService.getPremiumInternshipApplications(
        parsedQuery.data
      );

    return res.status(200).json(
      new ApiResponse(
        200,
        applications,
        "Premium Internship applications fetched successfully"
      )
    );
  }
);

const getPremiumInternshipApplicationById = asyncHandler(
  async (req, res) => {
    const { applicationId } = req.params;

    if (!mongoose.isValidObjectId(applicationId)) {
      throw new ApiError(400, "Invalid Premium Internship application ID");
    }

    const application =
      await premiumManagementService.getPremiumInternshipApplicationById(
        applicationId
      );

    return res.status(200).json(
      new ApiResponse(
        200,
        application,
        "Premium Internship application fetched successfully"
      )
    );
  }
);

const reviewPremiumInternshipApplication = asyncHandler(
  async (req, res) => {
    const { applicationId } = req.params;

    if (!mongoose.isValidObjectId(applicationId)) {
      throw new ApiError(400, "Invalid Premium Internship application ID");
    }

    const application =
      await premiumManagementService.reviewPremiumInternshipApplication(
        applicationId,
        req.body.reviewStatus
      );

    return res.status(200).json(
      new ApiResponse(
        200,
        application,
        `Premium Internship application ${req.body.reviewStatus.toLowerCase()} successfully`
      )
    );
  }
);

const getEnquiryStats = (serviceMethod, message) =>
  asyncHandler(async (req, res) => {
    const stats = await serviceMethod();

    return res.status(200).json(
      new ApiResponse(200, stats, message)
    );
  });

const getEnquiries = (serviceMethod, message) =>
  asyncHandler(async (req, res) => {
    const page = Math.max(
      Number.parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(
        Number.parseInt(req.query.limit, 10) || 10,
        1
      ),
      100
    );

    const result = await serviceMethod(page, limit);

    return res.status(200).json(
      new ApiResponse(200, result, message)
    );
  });

const getEnquiryById = (serviceMethod, message) =>
  asyncHandler(async (req, res) => {
    const { ticketId } = req.params;

    const enquiry = await serviceMethod(ticketId);

    return res.status(200).json(
      new ApiResponse(200, enquiry, message)
    );
  });

const deleteEnquiry = (serviceMethod, message) =>
  asyncHandler(async (req, res) => {
    const { ticketId } = req.params;
    const deleted = await serviceMethod(ticketId);
    return res.status(200).json(new ApiResponse(200, deleted, message));
  });

const updateEnquiryStatus = (serviceMethod, message) =>
  asyncHandler(async (req, res) => {
    const { ticketId } = req.params;
    const { status } = req.body;

    const enquiry = await serviceMethod(
      ticketId,
      status
    );

    return res.status(200).json(
      new ApiResponse(200, enquiry, message)
    );
  });

const exportEnquiries = (
  serviceMethod,
  filename
) =>
  asyncHandler(async (req, res) => {
    const csv = await serviceMethod();

    res.setHeader(
      "Content-Type",
      "text/csv; charset=utf-8"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );

    return res.status(200).send(csv);
  });

/* Premium Internship */

const getPremiumInternshipEnquiryStats =
  getEnquiryStats(
    () =>
      premiumManagementService.getPremiumInternshipEnquiryStats(),
    "Premium internship enquiry stats fetched successfully"
  );

const getPremiumInternshipEnquiries =
  asyncHandler(async (req, res) => {
    const page = Math.max(
      Number.parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(
        Number.parseInt(req.query.limit, 10) || 10,
        1
      ),
      100
    );

    const { search, status, fromDate, toDate, sortBy, sortOrder } = req.query;

    const result = await premiumManagementService.getPremiumInternshipEnquiries(
      page,
      limit,
      {
        search,
        status,
        fromDate,
        toDate,
        ...(sortBy !== undefined ? { sortBy } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
      }
    );

    return res.status(200).json(
      new ApiResponse(200, result, "Premium internship enquiries fetched successfully")
    );
  });

const getPremiumInternshipEnquiryById =
  getEnquiryById(
    (ticketId) =>
      premiumManagementService.getPremiumInternshipEnquiryById(
        ticketId
      ),
    "Premium internship enquiry fetched successfully"
  );

const updatePremiumInternshipEnquiryStatus =
  updateEnquiryStatus(
    (ticketId, status) =>
      premiumManagementService.updatePremiumInternshipEnquiryStatus(
        ticketId,
        status
      ),
    "Premium internship enquiry status updated successfully"
  );

const deletePremiumInternshipEnquiry =
  deleteEnquiry(
    (ticketId) =>
      premiumManagementService.deletePremiumInternshipEnquiry(ticketId),
    "Premium Internship enquiry deleted permanently"
  );

const exportPremiumInternshipEnquiries =
  exportEnquiries(
    () =>
      premiumManagementService.exportPremiumInternshipEnquiries(),
    "premium-internship-enquiries.csv"
  );

/* Corporate Launchpad */

const getCorporateLaunchpadEnquiryStats =
  getEnquiryStats(
    () =>
      premiumManagementService.getCorporateLaunchpadEnquiryStats(),
    "Corporate Launchpad enquiry stats fetched successfully"
  );

const getCorporateLaunchpadEnquiries =
  asyncHandler(async (req, res) => {
    const page = Math.max(
      Number.parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(
        Number.parseInt(req.query.limit, 10) || 10,
        1
      ),
      100
    );

    const { sortBy, sortOrder } = req.query;
    const filters =
      sortBy !== undefined || sortOrder !== undefined
        ? {
            ...(sortBy !== undefined ? { sortBy } : {}),
            ...(sortOrder !== undefined ? { sortOrder } : {}),
          }
        : undefined;

    const result =
      await premiumManagementService.getCorporateLaunchpadEnquiries(
        page,
        limit,
        filters
      );

    return res.status(200).json(
      new ApiResponse(
        200,
        result,
        "Corporate Launchpad enquiries fetched successfully"
      )
    );
  });

const getCorporateLaunchpadEnquiryById =
  getEnquiryById(
    (ticketId) =>
      premiumManagementService.getCorporateLaunchpadEnquiryById(
        ticketId
      ),
    "Corporate Launchpad enquiry fetched successfully"
  );

const updateCorporateLaunchpadEnquiryStatus =
  updateEnquiryStatus(
    (ticketId, status) =>
      premiumManagementService.updateCorporateLaunchpadEnquiryStatus(
        ticketId,
        status
      ),
    "Corporate Launchpad enquiry status updated successfully"
  );

const deleteCorporateLaunchpadEnquiry =
  deleteEnquiry(
    (ticketId) =>
      premiumManagementService.deleteCorporateLaunchpadEnquiry(ticketId),
    "Corporate Launchpad enquiry deleted permanently"
  );

const exportCorporateLaunchpadEnquiries =
  exportEnquiries(
    () =>
      premiumManagementService.exportCorporateLaunchpadEnquiries(),
    "corporate-launchpad-enquiries.csv"
  );

/* Contact Us (Student Enquiries - GENERAL) */

const getContactUsEnquiryStats =
  getEnquiryStats(
    () =>
      premiumManagementService.getContactUsEnquiryStats(),
    "Contact Us enquiry stats fetched successfully"
  );

const getContactUsEnquiries =
  asyncHandler(async (req, res) => {
    const page = Math.max(
      Number.parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(
        Number.parseInt(req.query.limit, 10) || 10,
        1
      ),
      1000
    );

    const { search, status, fromDate, toDate, sortBy, sortOrder } = req.query;

    const result = await premiumManagementService.getContactUsEnquiries(
      page,
      limit,
      {
        search,
        status,
        fromDate,
        toDate,
        ...(sortBy !== undefined ? { sortBy } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
      }
    );

    return res.status(200).json(
      new ApiResponse(200, result, "Contact Us enquiries fetched successfully")
    );
  });

const getContactUsEnquiryById =
  getEnquiryById(
    (ticketId) =>
      premiumManagementService.getContactUsEnquiryById(
        ticketId
      ),
    "Contact Us enquiry fetched successfully"
  );

const updateContactUsEnquiryStatus =
  updateEnquiryStatus(
    (ticketId, status) =>
      premiumManagementService.updateContactUsEnquiryStatus(
        ticketId,
        status
      ),
    "Contact Us enquiry status updated successfully"
  );

const deleteContactUsEnquiry =
  deleteEnquiry(
    (ticketId) =>
      premiumManagementService.deleteContactUsEnquiry(ticketId),
    "Contact Us enquiry deleted permanently"
  );

const exportContactUsEnquiries =
  exportEnquiries(
    () =>
      premiumManagementService.exportContactUsEnquiries(),
    "contact-us-enquiries.csv"
  );

export default {
  getPremiumInternshipApplications,
  getPremiumInternshipApplicationById,
  reviewPremiumInternshipApplication,
  getPremiumInternshipEnquiryStats,
  getPremiumInternshipEnquiries,
  getPremiumInternshipEnquiryById,
  updatePremiumInternshipEnquiryStatus,
  deletePremiumInternshipEnquiry,
  exportPremiumInternshipEnquiries,

  getCorporateLaunchpadEnquiryStats,
  getCorporateLaunchpadEnquiries,
  getCorporateLaunchpadEnquiryById,
  updateCorporateLaunchpadEnquiryStatus,
  deleteCorporateLaunchpadEnquiry,
  exportCorporateLaunchpadEnquiries,

  getContactUsEnquiryStats,
  getContactUsEnquiries,
  getContactUsEnquiryById,
  updateContactUsEnquiryStatus,
  deleteContactUsEnquiry,
  exportContactUsEnquiries,
};