import { z } from "zod";
import {
  emptyStringToUndefined,
  parseRequestPart,
} from "../../../../utils/validation.util.js";

export const RECRUITER_ACCOUNT_STATUSES = [
  "under_review",
  "approved",
  "rejected",
  "on_hold",
];

const strictSearchQuery = z.preprocess(
  emptyStringToUndefined,
  z
    .string({ invalid_type_error: "Search must be a string" })
    .trim()
    .max(100, "Search cannot exceed 100 characters")
    .optional(),
);

const intQuery = (fieldName, { defaultValue, min = 1, max = 100 }) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .union([
        z
          .number()
          .int(`${fieldName} must be an integer`)
          .min(min, `${fieldName} must be at least ${min}`)
          .max(max, `${fieldName} cannot exceed ${max}`),
        z
          .string()
          .regex(/^\d+$/, `${fieldName} must be a valid integer`)
          .transform(Number)
          .refine((n) => n >= min && n <= max, {
            message: `${fieldName} must be between ${min} and ${max}`,
          }),
      ])
      .optional()
      .default(defaultValue),
  );

export const getRecruitersQuerySchema = z
  .object({
    search: strictSearchQuery,
    status: z.preprocess(
      emptyStringToUndefined,
      z
        .enum(RECRUITER_ACCOUNT_STATUSES, {
          error: "Invalid recruiter status",
        })
        .optional(),
    ),
    dateRange: z.preprocess(
      emptyStringToUndefined,
      z.enum(["30"], { error: "Invalid date range" }).optional(),
    ),
    page: intQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: intQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  })
  .strict();

export const exportRecruitersQuerySchema = z
  .object({
    search: strictSearchQuery,
    status: z.preprocess(
      emptyStringToUndefined,
      z
        .enum(RECRUITER_ACCOUNT_STATUSES, {
          error: "Invalid recruiter status",
        })
        .optional(),
    ),
    dateRange: z.preprocess(
      emptyStringToUndefined,
      z.enum(["30"], { error: "Invalid date range" }).optional(),
    ),
  })
  .strict();

export const validateGetRecruitersQuery = parseRequestPart(
  getRecruitersQuerySchema,
  "query",
);

export const validateExportRecruitersQuery = parseRequestPart(
  exportRecruitersQuerySchema,
  "query",
);
