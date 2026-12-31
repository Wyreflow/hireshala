import {
  loadAllEnrichedPayments,
  loadPaginatedEnrichedPayments,
  loadPaymentKpiStats,
  loadPaymentAnalyticsData,
  findEnrichedPaymentById,
} from "../repositories/payment-management.repository.js";
import {
  matchesPaymentFilters,
  formatPaymentReceiptText,
} from "../utils/payment-management.utils.js";
import ApiError from "../../../../utils/apiError.util.js";
import { sanitizeCsvCell } from "../../reports/exporters/csv.exporter.js";

const CSV_HEADERS = [
  "S.No",
  "HS Unique ID",
  "Name",
  "Email ID",
  "Mobile No",
  "Transaction ID",
  "Service Name",
  "Role / Job Role",
  "Amount",
  "Discount Amount",
  "Discount Voucher Name",
  "Payment Method",
  "UTR No",
  "Payment Date",
  "Service Expiry Date",
  "Payment Status",
];

const escapeCsvValue = (val) => {
  if (val === null || val === undefined) return "";
  const raw = String(val);
  const str = sanitizeCsvCell(raw);
  if (str !== raw || str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
};

/**
 * Get dashboard stats scoped optionally by service/moduleType.
 */
export const getStatsService = async ({ service, moduleType } = {}) => {
  return await loadPaymentKpiStats({ service, moduleType });
};

/**
 * Get overall payment summary KPIs across all services.
 */
export const getPaymentSummaryService = async () => {
  return await loadPaymentKpiStats({});
};

/**
 * Get real collection trend buckets ("today", "week", "month", "year").
 */
export const getPaymentTrendsService = async ({ period = "week", service, moduleType } = {}) => {
  const { trends } = await loadPaymentAnalyticsData({ trendPeriod: period, service, moduleType });
  return trends;
};

/**
 * Get full collection analytics payload: trend series + revenue breakdown by service.
 */
export const getPaymentAnalyticsService = async ({
  trendPeriod = "week",
  revenuePeriod = "year",
  service,
  moduleType,
} = {}) => {
  return await loadPaymentAnalyticsData({ trendPeriod, revenuePeriod, service, moduleType });
};

/**
 * Get paginated, enriched list of payments matching filters.
 */
export const getPaymentsService = async ({
  search,
  status,
  service,
  moduleType,
  startDate,
  endDate,
  page = 1,
  limit = 10,
} = {}) => {
  return await loadPaginatedEnrichedPayments({
    search,
    status,
    service,
    moduleType,
    startDate,
    endDate,
    page,
    limit,
  });
};

/**
 * Get individual enriched payment details by ID.
 */
export const getPaymentByIdService = async (id) => {
  const payment = await findEnrichedPaymentById(id);
  if (!payment) {
    throw new ApiError(404, "Payment transaction record not found.");
  }
  return { ...payment, sNo: 1 };
};

/**
 * Export filtered, enriched payment records to a writable CSV stream.
 */
export const exportPaymentsCsvService = async ({
  search,
  status,
  service,
  moduleType,
  startDate,
  endDate,
  writable,
}) => {
  const allPayments = await loadAllEnrichedPayments();
  const filtered = allPayments.filter((row) =>
    matchesPaymentFilters(row, { search, status, service, moduleType, startDate, endDate })
  );

  writable.write(CSV_HEADERS.join(",") + "\n");

  filtered.forEach((row, index) => {
    const csvRow = [
      index + 1,
      row.hsUniqueId,
      row.name,
      row.email,
      row.mobile,
      row.transactionId,
      row.serviceName,
      row.jobRole || "—",
      row.formattedAmount,
      row.formattedDiscountAmount || "NA",
      row.discountVoucherName || "NA",
      row.paymentMethod,
      row.utrNo,
      row.paymentDate,
      row.serviceExpiryDate,
      row.paymentStatus,
    ]
      .map(escapeCsvValue)
      .join(",");

    writable.write(csvRow + "\n");
  });
};

/**
 * Generate plain text transaction receipt from real enriched payment fields.
 */
export const downloadReceiptService = async (id) => {
  const payment = await findEnrichedPaymentById(id);
  if (!payment) {
    throw new ApiError(404, "Payment transaction record not found.");
  }
  return formatPaymentReceiptText(payment);
};
