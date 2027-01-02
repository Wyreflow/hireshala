import mongoose from "mongoose";
import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import ApiError from "../../../../utils/apiError.util.js";
import {
  getStatsService,
  getPaymentSummaryService,
  getPaymentTrendsService,
  getPaymentAnalyticsService,
  getPaymentsService,
  getPaymentByIdService,
  exportPaymentsCsvService,
  downloadReceiptService,
} from "../services/payment-management.service.js";
import { normalizePaymentStatus } from "../utils/payment-management.utils.js";

const OFFLINE_ID_REGEX = /^lp_[0-9a-fA-F]{24}_[0-9a-fA-F]{24}$/;

const assertValidPaymentId = (id) => {
  if (!id) {
    throw new ApiError(400, "Payment ID is required.");
  }
  if (!mongoose.Types.ObjectId.isValid(id) && !OFFLINE_ID_REGEX.test(id)) {
    throw new ApiError(400, "Invalid payment ID format.");
  }
};

/**
 * GET /api/v1/admin/payments/stats
 */
export const getStats = asyncHandler(async (req, res) => {
  const { service, moduleType } = req.validatedQuery || req.query;
  const stats = await getStatsService({
    service: service?.trim(),
    moduleType: moduleType?.trim(),
  });
  return res.status(200).json(
    new ApiResponse(200, stats, "Payment dashboard stats fetched successfully.")
  );
});

/**
 * GET /api/v1/admin/payments/summary
 */
export const getPaymentSummaryController = asyncHandler(async (req, res) => {
  const summary = await getPaymentSummaryService();
  return res.status(200).json(
    new ApiResponse(200, summary, "Payment summary fetched successfully.")
  );
});

/**
 * GET /api/v1/admin/payments/trends
 */
export const getPaymentTrendsController = asyncHandler(async (req, res) => {
  const { period = "week", service, moduleType } = req.validatedQuery || req.query;
  const trends = await getPaymentTrendsService({
    period: period?.trim(),
    service: service?.trim(),
    moduleType: moduleType?.trim(),
  });
  return res.status(200).json(
    new ApiResponse(200, trends, "Payment trends fetched successfully.")
  );
});

/**
 * GET /api/v1/admin/payments/analytics
 */
export const getPaymentAnalyticsController = asyncHandler(async (req, res) => {
  const {
    trendPeriod = "week",
    revenuePeriod = "year",
    service,
    moduleType,
  } = req.validatedQuery || req.query;

  const analytics = await getPaymentAnalyticsService({
    trendPeriod: trendPeriod?.trim(),
    revenuePeriod: revenuePeriod?.trim(),
    service: service?.trim(),
    moduleType: moduleType?.trim(),
  });

  return res.status(200).json(
    new ApiResponse(200, analytics, "Payment analytics fetched successfully.")
  );
});

/**
 * GET /api/v1/admin/payments
 */
export const getPaymentsController = asyncHandler(async (req, res) => {
  let {
    search,
    status,
    service,
    moduleType,
    startDate,
    endDate,
    page = 1,
    limit = 10,
  } = req.validatedQuery || req.query;

  page = Number(page);
  limit = Number(limit);

  if (!Number.isInteger(page) || page < 1) {
    throw new ApiError(400, "Page must be a positive integer.");
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new ApiError(400, "Limit must be a positive integer between 1 and 200.");
  }

  const canonicalStatus = normalizePaymentStatus(status);
  if (
    status &&
    !["all", "all payments"].includes(String(status).trim().toLowerCase()) &&
    !["SUCCESS", "FAILED", "PENDING"].includes(canonicalStatus)
  ) {
    throw new ApiError(400, "Invalid payment status filter. Must be SUCCESS, FAILED, or PENDING.");
  }

  const data = await getPaymentsService({
    search: search?.trim(),
    status: canonicalStatus,
    service: service?.trim(),
    moduleType: moduleType?.trim(),
    startDate: startDate?.trim(),
    endDate: endDate?.trim(),
    page,
    limit,
  });

  return res.status(200).json(
    new ApiResponse(200, data, "Payments list fetched successfully.")
  );
});

/**
 * GET /api/v1/admin/payments/:id
 */
export const getPaymentByIdController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidPaymentId(id);

  const payment = await getPaymentByIdService(id);
  return res.status(200).json(
    new ApiResponse(200, payment, "Payment details fetched successfully.")
  );
});

/**
 * GET /api/v1/admin/payments/export
 */
export const exportPaymentsController = asyncHandler(async (req, res) => {
  const { search, status, service, moduleType, startDate, endDate } =
    req.validatedQuery || req.query;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename=payments_export_${Date.now()}.csv`
  );

  await exportPaymentsCsvService({
    search: search?.trim(),
    status: status?.trim(),
    service: service?.trim(),
    moduleType: moduleType?.trim(),
    startDate: startDate?.trim(),
    endDate: endDate?.trim(),
    writable: res,
  });

  return res.end();
});

/**
 * GET /api/v1/admin/payments/:id/download
 */
export const downloadReceiptController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidPaymentId(id);

  const receiptContent = await downloadReceiptService(id);

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename=receipt_${id}.txt`
  );

  return res.status(200).send(receiptContent);
});
