import mongoose from "mongoose";
import { z } from "zod";

import ApiError from "../../../../utils/apiError.util.js";

import {
  INTERNSHIP_STATUS,
  INTERNSHIP_WORK_MODES,
} from "../../../internship/models/internship.model.js";

/* -------------------------------------------------------------------------- */
/*                               Common Schemas                               */
/* -------------------------------------------------------------------------- */

/**
 * Validates MongoDB ObjectId.
 */
const objectIdSchema = z
  .string()
  .refine(
    (value) => mongoose.Types.ObjectId.isValid(value),
    "Invalid Internship Id",
  );

/**
 * Converts empty string into undefined.
 *
 * Useful for optional query parameters.
 */
const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }

  return value;
};

/**
 * Validates optional search/filter fields.
 */
const optionalFilterSchema = (fieldName) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .string()
      .trim()
      .min(1, `${fieldName} cannot be empty`)
      .max(100, `${fieldName} cannot exceed 100 characters`)
      .optional(),
  );

const normalizeInternshipStatus = (value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const upper = trimmed.replace(/[\s-]+/g, "_").toUpperCase();
    if (upper === "APPROVED" || upper === "LIVE") return INTERNSHIP_STATUS.PUBLISHED;
    return upper;
  }

  return value;
};

const optionalReasonSchema = z.preprocess(
  emptyStringToUndefined,
  z
    .string()
    .trim()
    .max(500, "Rejection reason cannot exceed 500 characters")
    .optional(),
);
/**
 * Normalizes work mode.
 *
 * Example:
 * remote  -> REMOTE
 * Remote  -> REMOTE
 * REMOTE  -> REMOTE
 */
const normalizeWorkMode = (value) => {
  if (typeof value === "string") {
    const trimmedValue = value.trim();

    return trimmedValue === "" ? undefined : trimmedValue.toUpperCase();
  }

  return value;
};

/* -------------------------------------------------------------------------- */
/*                         Admin Internship List Query                        */
/* -------------------------------------------------------------------------- */

/**
 * Used for:
 *
 * GET /api/v1/admin/internships
 *
 * Supports:
 * - pagination
 * - search
 * - status filter
 * - work mode filter
 */
export const adminInternshipListQuerySchema = z
  .object({
    page: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().min(1).default(1),
    ),

    limit: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().min(1).max(50).default(10),
    ),

    search: optionalFilterSchema("Search"),

    status: z.preprocess(
      normalizeInternshipStatus,
      z.enum(Object.values(INTERNSHIP_STATUS)).optional(),
    ),

    workMode: z.preprocess(
      normalizeWorkMode,
      z.enum(Object.values(INTERNSHIP_WORK_MODES)).optional(),
    ),
  })
  .transform((query) =>
    Object.fromEntries(
      Object.entries(query).filter(([, value]) => value !== undefined),
    ),
  );

/* -------------------------------------------------------------------------- */
/*                        Admin Internship Params                             */
/* -------------------------------------------------------------------------- */

/**
 * Used for:
 *
 * GET /api/v1/admin/internships/:id
 * PATCH /api/v1/admin/internships/:id/status
 */
export const adminInternshipIdParamSchema = z.object({
  id: objectIdSchema,
});

/* -------------------------------------------------------------------------- */
/*                    Admin Internship Status Update                          */
/* -------------------------------------------------------------------------- */

/**
 * Used for:
 *
 * PATCH /api/v1/admin/internship-list/:id/status
 *
 * Admin can change internship status to:
 *
 * - PUBLISHED    -> Approve
 * - REJECTED     -> Reject (requires reason/comment)
 * - ON_HOLD      -> On Hold
 * - CLOSED       -> Close
 * - UNDER_REVIEW -> Recheck
 */
export const adminInternshipStatusUpdateSchema = z
  .object({
    status: z.preprocess(
      normalizeInternshipStatus,
      z.enum([
        INTERNSHIP_STATUS.PUBLISHED,
        INTERNSHIP_STATUS.REJECTED,
        INTERNSHIP_STATUS.ON_HOLD,
        INTERNSHIP_STATUS.CLOSED,
        INTERNSHIP_STATUS.UNDER_REVIEW,
        INTERNSHIP_STATUS.RECHECK,
      ]),
    ),
    reason: optionalReasonSchema,
    rejectionReason: optionalReasonSchema,
    comment: optionalReasonSchema,
    applicationDeadline: z.coerce.date().optional(),
    deadline: z.coerce.date().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === INTERNSHIP_STATUS.REJECTED) {
      const resolved = (data.reason || data.rejectionReason || data.comment || "").trim();
      if (resolved.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reason"],
          message: "Rejection reason must be at least 5 characters",
        });
      }
    }
  });

export const adminInternshipDeleteSchema = z.object({
  reason: z
    .string({ error: "Deletion reason is required" })
    .trim()
    .min(5, "Deletion reason must be at least 5 characters")
    .max(500, "Deletion reason cannot exceed 500 characters"),
});

/* -------------------------------------------------------------------------- */
/*                         Validation Middleware                              */
/* -------------------------------------------------------------------------- */

/**
 * Generic request-part validation middleware.
 */
const parseRequestPart = (schema, key) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => issue.message);

    return next(new ApiError(400, "Validation failed", errors));
  }

  switch (key) {
    case "body":
      req.validatedBody = result.data;
      break;

    case "params":
      req.validatedParams = result.data;
      break;

    case "query":
      req.validatedQuery = result.data;
      break;

    default:
      req[key] = result.data;
  }

  next();
};

/* -------------------------------------------------------------------------- */
/*                            Export Middleware                                */
/* -------------------------------------------------------------------------- */

/**
 * Admin internship list validation.
 *
 * GET /api/v1/admin/internships
 */
export const validateAdminInternshipListQuery = parseRequestPart(
  adminInternshipListQuerySchema,
  "query",
);

/**
 * Admin internship ID validation.
 *
 * GET /api/v1/admin/internships/:id
 * PATCH /api/v1/admin/internships/:id/status
 */
export const validateAdminInternshipParams = parseRequestPart(
  adminInternshipIdParamSchema,
  "params",
);

/**
 * Admin internship status update validation.
 *
 * PATCH /api/v1/admin/internships/:id/status
 */
export const validateAdminInternshipStatusUpdate = parseRequestPart(
  adminInternshipStatusUpdateSchema,
  "body",
);

export const validateAdminInternshipDelete = parseRequestPart(
  adminInternshipDeleteSchema,
  "body",
);
