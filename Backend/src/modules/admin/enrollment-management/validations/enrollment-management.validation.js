
import { z } from "zod";
import {
  parseRequestPart,
  emptyStringToUndefined,
  objectIdSchema,
  strictQueryString,
  strictIntQuery,
} from "../../../../utils/validation.util.js";

const paginationSchema = {
  page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
  limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 1000 }),
};

export const ENROLLMENT_STATUSES = [
  "PENDING",
  "SELECTED",
  "REJECTED",
  "REFUND",
  "ONGOING",
  "RUNNING",
  "COMPLETED",
];

export const dateStringSchema = z.preprocess(
  emptyStringToUndefined,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
    .refine(
      (val) => {
        const [y, m, d] = val.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d));
        return (
          dt.getUTCFullYear() === y &&
          dt.getUTCMonth() === m - 1 &&
          dt.getUTCDate() === d
        );
      },
      { message: "Date must be a valid calendar date" }
    )
    .optional()
);

export const getEnrollmentsQuerySchema = z.object({
  search: strictQueryString("Search", 100),
  status: z
    .string({ invalid_type_error: "Status must be a string" })
    .transform((val) => {
      const normalized = val.trim().toUpperCase();
      if (normalized.includes("SELECTED")) return "SELECTED";
      if (normalized.includes("REJECTED")) return "REJECTED";
      if (normalized.includes("REFUND")) return "REFUND";
      if (normalized.includes("ONGOING")) return "ONGOING";
      if (normalized.includes("RUNNING")) return "RUNNING";
      if (normalized.includes("PENDING")) return "PENDING";
      if (normalized.includes("COMPLETED")) return "COMPLETED";
      return normalized;
    })
    .refine((val) => ENROLLMENT_STATUSES.includes(val), {
      message: "Invalid enrollment status",
    })
    .optional(),
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  ...paginationSchema,
}).strict();

const reviewApplicationSchema = z.object({
  reviewStatus: z.enum(["ACCEPTED", "REJECTED"]),
  rejectionReason: z.string().trim().max(500).optional(),
});

export const updateLaunchpadStatusSchema = z.object({
  status: z.enum(["PENDING", "ONGOING", "COMPLETED", "ONBOARDED", "CLOSED", "REJECTED", "REFUND"]),
  rejectionReason: z.string().trim().max(500).optional(),
  onboardingStartDate: z.string().trim().optional(),
  onboardingEndDate: z.string().trim().optional(),
  onboardingCompanyName: z.string().trim().max(150).optional(),
});

export const recordLaunchpadPaymentSchema = z.object({
  amount: z.coerce.number().positive("Amount must be greater than 0."),
  date: z.string().trim().min(1, "Payment date is required."),
  mode: z.string().trim().min(1, "Payment mode is required."),
  account: z.string().trim().min(1, "Payment Received In account is required."),
  verification: z
    .string()
    .trim()
    .min(1, "Verification status is required.")
    .default("Verified — Receipt confirmed"),
  reference: z.string().trim().max(200).optional().default(""),
  remarks: z.string().trim().max(500).optional().default(""),
});

export const updateLaunchpadPaymentSchema = recordLaunchpadPaymentSchema;



export const validateEnrollmentsQuery = parseRequestPart(getEnrollmentsQuerySchema, "query");

export const getRefundsQuerySchema = z.object({
  search: strictQueryString("Search", 100),
  status: z
    .string({ invalid_type_error: "Status must be a string" })
    .transform((val) => {
      const normalized = val.trim().toUpperCase();
      if (normalized.includes("PENDING")) return "PENDING";
      if (normalized.includes("APPROVED")) return "APPROVED";
      if (normalized.includes("REJECTED")) return "REJECTED";
      return normalized;
    })
    .refine((val) => ["PENDING", "APPROVED", "REJECTED"].includes(val), {
      message: "Invalid refund status",
    })
    .optional(),
  ...paginationSchema,
}).strict();

export const LAUNCHPAD_ENROLLMENT_STATUSES = [
  "PENDING",
  "ONGOING",
  "COMPLETED",
  "ONBOARDED",
  "CLOSED",
  "REJECTED",
  "REFUND",
];

export const getLaunchpadEnrollmentsQuerySchema = z.object({
  page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
  limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  search: strictQueryString("Search", 100),
  status: z.preprocess(
    emptyStringToUndefined,
    z.enum(LAUNCHPAD_ENROLLMENT_STATUSES, {
      error: "Invalid enrollment status.",
    }).optional()
  ),
  companyId: z.preprocess(
    emptyStringToUndefined,
    objectIdSchema.optional()
  ),
  sortBy: z.preprocess(
    emptyStringToUndefined,
    z.enum(["createdAt", "enrollmentId", "startDate", "status"]).default("createdAt")
  ),
  sortOrder: z.preprocess(
    emptyStringToUndefined,
    z.enum(["asc", "desc"]).default("desc")
  ),
}).strict();

export const validateLaunchpadEnrollmentsQuery = parseRequestPart(getLaunchpadEnrollmentsQuerySchema, "query");

export const updateRefundStatusSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "pending", "approved", "rejected"]).transform((val) => val.toUpperCase()),
});

export const validateRefundsQuery = parseRequestPart(getRefundsQuerySchema, "query");
export const validateRefundStatusUpdate = parseRequestPart(updateRefundStatusSchema, "body");

// Schema for updating enrollment status
export const updateEnrollmentStatusSchema = z
  .object({
    status: z
      .enum([
        "PENDING",
        "SELECTED",
        "REJECTED",
        "REFUND",
        "ONGOING",
        "RUNNING",
        "COMPLETED",
        "pending",
        "selected",
        "rejected",
        "refund",
        "ongoing",
        "running",
        "completed",
      ])
      .transform((val) => val.toUpperCase()),
    internshipStartDate: z.string().trim().optional(),
    internshipEndDate: z.string().trim().optional(),
    refundMode: z.string().trim().max(100).optional(),
    refundDate: z.string().trim().optional(),
    transactionId: z.string().trim().max(150).optional(),
    refundNotes: z.string().trim().max(1000).optional(),
    feedbackNotes: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "ONGOING" || data.status === "RUNNING") {
      if (!data.internshipStartDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["internshipStartDate"],
          message: "Internship start date is required for ongoing status.",
        });
      }
      if (!data.internshipEndDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["internshipEndDate"],
          message: "Internship end date is required for ongoing status.",
        });
      }
      if (data.internshipStartDate && data.internshipEndDate) {
        const start = new Date(data.internshipStartDate);
        const end = new Date(data.internshipEndDate);
        if (
          !Number.isNaN(start.getTime()) &&
          !Number.isNaN(end.getTime()) &&
          end < start
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["internshipEndDate"],
            message: "Internship end date cannot be before start date.",
          });
        }
      }
    }
  });
export const validateUpdateEnrollmentStatus = parseRequestPart(updateEnrollmentStatusSchema, "body");

// Schema for enrollment reconciliation
export const reconcileEnrollmentsQuerySchema = z.object({
  dryRun: z
    .union([
      z.boolean(),
      z.string().refine(
        (val) => {
          const lower = val.trim().toLowerCase();
          return lower === "true" || lower === "false";
        },
        {
          message: "dryRun must be a boolean ('true' or 'false')",
        }
      ).transform((val) => val.trim().toLowerCase() === "true"),
    ])
    .optional()
    .default(false),
  batchSize: z
    .union([
      z.number().int().min(1, "batchSize must be at least 1").max(1000, "batchSize cannot exceed 1000"),
      z.string().regex(/^\d+$/, "batchSize must be a valid positive integer").transform(Number),
    ])
    .optional()
    .default(100),
});
export const validateReconcileQuery = parseRequestPart(reconcileEnrollmentsQuerySchema, "query");

// Legacy placeholders for backward compatibility
const createEnrollmentSchema = z.object({}).passthrough();
const updateEnrollmentSchema = z.object({}).passthrough();
export const validateCreateEnrollment = parseRequestPart(createEnrollmentSchema, "body");
export const validateUpdateEnrollment = parseRequestPart(updateEnrollmentSchema, "body");

export {
  reviewApplicationSchema,
};

