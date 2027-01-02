import { z } from "zod";
import { PAYMENT_MODULES } from "../../../payment/models/payment.model.js";
import {
  emptyStringToUndefined,
  strictQueryString,
  strictIntQuery,
  scalarDateQuery,
} from "../../../../utils/validation.util.js";

const parseRequestPart = (schema, key) => (req, res, next) => {
  try {
    const result = schema.parse(req[key]);
    if (key === "query") req.validatedQuery = result;
    else if (key === "params") req.validatedParams = result;
    else if (key === "body") req.validatedBody = result;
    else req[key] = result;
    next();
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: error.errors || error.issues,
    });
  }
};

export const getPaymentStatsQuerySchema = z
  .object({
    service: strictQueryString("Service", 100),
    moduleType: z.preprocess(
      emptyStringToUndefined,
      z.enum(Object.values(PAYMENT_MODULES)).optional()
    ),
  })
  .strict();

const TREND_PERIOD_MAP = {
  today: "today",
  daily: "today",
  week: "week",
  weekly: "week",
  "this week": "week",
  month: "month",
  monthly: "month",
  "this month": "month",
  year: "year",
  yearly: "year",
  "this year": "year",
};

const REVENUE_PERIOD_MAP = {
  ...TREND_PERIOD_MAP,
  all: "all",
};

const normalizePeriodQuery = (periodMap) => (value) => {
  const cleaned = emptyStringToUndefined(value);
  if (typeof cleaned !== "string") return cleaned;
  const normalizedKey = cleaned.trim().toLowerCase().replace(/\s+/g, " ");
  return periodMap[normalizedKey] ?? cleaned;
};

export const getPaymentTrendsQuerySchema = z
  .object({
    period: z.preprocess(
      normalizePeriodQuery(TREND_PERIOD_MAP),
      z.enum(["today", "week", "month", "year"]).default("week")
    ),
    trendPeriod: z.preprocess(
      normalizePeriodQuery(TREND_PERIOD_MAP),
      z.enum(["today", "week", "month", "year"]).optional()
    ),
    revenuePeriod: z.preprocess(
      normalizePeriodQuery(REVENUE_PERIOD_MAP),
      z.enum(["today", "week", "month", "year", "all"]).optional()
    ),
    service: strictQueryString("Service", 100),
    moduleType: z.preprocess(
      emptyStringToUndefined,
      z.enum(Object.values(PAYMENT_MODULES)).optional()
    ),
  })
  .strict();

export const getPaymentsQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    status: z
      .enum([
        "ALL",
        "All Payments",
        "SUCCESS",
        "FAILED",
        "PENDING",
        "Success",
        "Failed",
        "Pending",
        "Payment Done",
        "success",
        "failed",
        "pending",
      ])
      .optional(),
    service: strictQueryString("Service", 100),
    moduleType: z.preprocess(
      emptyStringToUndefined,
      z.enum(Object.values(PAYMENT_MODULES)).optional()
    ),
    startDate: scalarDateQuery("startDate"),
    endDate: scalarDateQuery("endDate"),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 200 }),
  })
  .strict();

export const getPaymentByIdParamsSchema = z.object({
  id: z
    .string()
    .regex(
      /^(?:[0-9a-fA-F]{24}|lp_[0-9a-fA-F]{24}_[0-9a-fA-F]{24})$/,
      "Invalid Payment ID format"
    ),
});

export const validatePaymentStatsQuery = parseRequestPart(getPaymentStatsQuerySchema, "query");
export const validatePaymentTrendsQuery = parseRequestPart(getPaymentTrendsQuerySchema, "query");
export const validatePaymentsQuery = parseRequestPart(getPaymentsQuerySchema, "query");
export const validatePaymentByIdParams = parseRequestPart(getPaymentByIdParamsSchema, "params");
