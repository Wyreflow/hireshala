import { z } from "zod";

import ApiError from "../../../utils/apiError.util.js";
import { parseRequestPart as sharedParseRequestPart, objectIdSchema, normalizeEnum, emptyStringToUndefined } from "../../../utils/validation.util.js";

import {
  MANAGED_HIRING_MODELS,
  MANAGED_HIRING_STATUS,
} from "../models/managed-hiring.model.js";

export const MANAGED_HIRING_TYPE = {
  FULL_TIME: "FULL_TIME",
  INTERNSHIP: "INTERNSHIP",
  CONTRACT: "CONTRACT",
  PART_TIME: "PART_TIME",
};

export const MANAGED_CANDIDATE_TYPE = {
  FRESHER: "FRESHER",
  EXPERIENCED: "EXPERIENCED",
  BOTH: "BOTH",
};

export const MANAGED_JOB_LOCATION = {
  ONSITE: "ONSITE",
  HYBRID: "HYBRID",
  REMOTE: "REMOTE",
};

export const MANAGED_HIRING_MODEL = MANAGED_HIRING_MODELS;

export const MANAGED_HIRING_TIMELINE = {
  WITHIN_7_DAYS: "WITHIN_7_DAYS",
  WITHIN_15_DAYS: "WITHIN_15_DAYS",
  WITHIN_30_DAYS: "WITHIN_30_DAYS",
  MORE_THAN_30_DAYS: "MORE_THAN_30_DAYS",
};

/* -------------------------------------------------------------------------- */
/*                           Common Schemas                                   */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/*                            Base Schema                                     */
/* -------------------------------------------------------------------------- */

const managedHiringShape = {
  /* -------------------------- Company Details -------------------------- */

  companyName: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(100, "Company name cannot exceed 100 characters"),

  contactPersonName: z
    .string()
    .trim()
    .min(2, "Contact person name must be at least 2 characters")
    .max(100, "Contact person name cannot exceed 100 characters"),

  designation: z
    .string()
    .trim()
    .min(2, "Designation must be at least 2 characters")
    .max(100, "Designation cannot exceed 100 characters")
    .optional(),

  personDesignation: z
    .string()
    .trim()
    .min(2, "Designation must be at least 2 characters")
    .max(100, "Designation cannot exceed 100 characters")
    .optional(),

  workEmail: z
    .string()
    .trim()
    .email("Invalid work email")
    .max(150, "Work email cannot exceed 150 characters")
    .transform((value) => value.toLowerCase()),

  phoneNumber: z
    .string()
    .trim()
    .min(10, "Invalid phone number")
    .max(15, "Invalid phone number"),

  companyWebsite: z
    .string()
    .trim()
    .url("Invalid company website"),

  companyAddress: z
    .string()
    .trim()
    .min(2, "Company address is required")
    .max(300, "Company address cannot exceed 300 characters"),

  country: z
    .string()
    .trim()
    .min(2, "Country is required")
    .max(100, "Country cannot exceed 100 characters"),

  /* ------------------------ Hiring Requirements ------------------------ */

  jobRole: z
    .string()
    .trim()
    .min(2, "Job role is required")
    .max(150, "Job role cannot exceed 150 characters"),

  hiringType: z
    .array(
      z.enum(Object.values(MANAGED_HIRING_TYPE), {
        error: "Please select a valid hiring type",
      }),
    )
    .min(1, "Select at least one hiring type"),

  candidateType: z
    .array(
      z.enum(Object.values(MANAGED_CANDIDATE_TYPE), {
        error: "Please select a valid candidate type",
      }),
    )
    .min(1, "Select at least one candidate type"),

  jobLocation: z
    .array(
      z
        .string({ error: "Please enter a valid job location" })
        .trim()
        .min(1, "Job location is required")
        .max(150, "Job location cannot exceed 150 characters"),
    )
    .min(1, "Job location is required"),

  numberOfOpenings: z
    .union([
      z.number(),
      z.string().trim().regex(/^[1-9]\d*$/, {
        error: "Enter a valid number of openings",
      }).transform(Number),
    ])
    .pipe(
      z.number()
        .int("Number of openings must be a whole number")
        .min(1, "At least one opening is required"),
    ),

  experienceRequired: z
    .string()
    .trim()
    .max(100, "Experience required cannot exceed 100 characters")
    .optional()
    .default(""),

  salaryRange: z
    .string()
    .trim()
    .min(1, "Salary / stipend range is required")
    .max(100, "Salary / stipend range cannot exceed 100 characters"),

  expectedHiringTimeline: z.enum(
    Object.values(MANAGED_HIRING_TIMELINE),
    { error: "Please select a valid expected hiring timeline" },
  ),

  hiringModel: z.preprocess(
    emptyStringToUndefined,
    z.enum(Object.values(MANAGED_HIRING_MODELS), {
      error: "Please select a valid hiring model",
    }),
  ),

  hiringRequirement: z
    .string()
    .trim()
    .min(
      20,
      "Hiring requirement / job details must be at least 20 characters",
    )
    .max(5000, "Hiring requirement cannot exceed 5000 characters"),
};

const refineDesignation = (data, ctx) => {
  if (!data.designation && !data.personDesignation) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["designation"],
      message: "Designation is required",
    });
  }
};

const normalizeDesignation = (data) => {
  const { personDesignation, ...rest } = data;
  return {
    ...rest,
    designation: (data.designation || personDesignation || "").trim(),
  };
};

const buildManagedHiringSchema = (extraShape = {}) =>
  z
    .object({ ...managedHiringShape, ...extraShape })
    .strict()
    .superRefine(refineDesignation)
    .transform(normalizeDesignation);

const managedHiringBaseSchema = buildManagedHiringSchema();

/* -------------------------------------------------------------------------- */
/*                              Create Schema                                 */
/* -------------------------------------------------------------------------- */

export const createManagedHiringSchema = z.preprocess(
  (data) => {
    if (data && typeof data === "object") {
      return {
        ...data,
        // Public managed hiring request always starts as NEW
        status: MANAGED_HIRING_STATUS.NEW,
      };
    }

    return data;
  },
  buildManagedHiringSchema({
    status: z.literal(MANAGED_HIRING_STATUS.NEW),
  }),
);

/* -------------------------------------------------------------------------- */
/*                         Validation Middleware                              */
/* -------------------------------------------------------------------------- */

const parseRequestPart = (schema, key) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => { return { [issue.path.join(".")]: issue.message }; });

    return next(new ApiError(400, "Validation failed", "VALIDATION_ERROR", errors));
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

const managedHiringQuerySchema = z.object({
  page: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).default(1),
  ),
  limit: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).max(100).default(10),
  ),
  search: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().min(1).max(100).optional(),
  ),
  status: z.preprocess(
    (value) => (value === undefined ? undefined : normalizeEnum(value)),
    z.enum(Object.values(MANAGED_HIRING_STATUS)).optional(),
  ),
  sortBy: z.preprocess(
    emptyStringToUndefined,
    z.enum(["createdAt", "pendingDays"]).optional(),
  ),
  sortOrder: z.preprocess(
    (value) => {
      const cleaned = emptyStringToUndefined(value);
      return typeof cleaned === "string" ? cleaned.trim().toLowerCase() : cleaned;
    },
    z.enum(["asc", "desc"]).optional(),
  ),
});

const managedHiringIdParamsSchema = z.object({
  id: objectIdSchema,
});

const managedHiringStatusSchema = z.object({
  status: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(MANAGED_HIRING_STATUS), {
      error: "Please select a valid status",
    }),
  ),
});

/* -------------------------------------------------------------------------- */
/*                           Export Middleware                                */
/* -------------------------------------------------------------------------- */

export const validateCreateManagedHiring = parseRequestPart(
  createManagedHiringSchema,
  "body",
);

export const validateManagedHiringQuery = sharedParseRequestPart(
  managedHiringQuerySchema,
  "query",
);

export const validateManagedHiringParams = sharedParseRequestPart(
  managedHiringIdParamsSchema,
  "params",
);

export const validateManagedHiringStatus = sharedParseRequestPart(
  managedHiringStatusSchema,
  "body",
);
