import mongoose from "mongoose";
import { z } from "zod";
import ApiError from "../../../utils/apiError.util.js";
import {
  JOB_WORK_MODES,
  JOB_STATUS,
  EMPLOYMENT_TYPES,
  JOB_POSTED_BY_TYPES,
} from "../models/job.model.js";
import {
  recruiterStatusQuerySchema,
  formatZodValidationIssues,
} from "../../../helpers/recruiterListingQuery.helper.js";
import {
  optionalBooleanSchema,
  optionalAllableEnumSchema,
} from "../../../utils/validation.util.js";
import {
  extractWorkModeTokens,
  preprocessWorkModeBody,
} from "../../../helpers/workMode.helper.js";


/* -------------------------------------------------------------------------- */
/*                               Common Schemas                               */
/* -------------------------------------------------------------------------- */
const objectIdSchema = z
  .string()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: "Invalid ObjectId",
  });

const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }

  return value;
};

const normalizeWorkMode = (value) => {
  if (typeof value === "string") {
    const trimmedValue = value.trim().toUpperCase();
    return trimmedValue === "" || trimmedValue === "ALL" ? undefined : trimmedValue;
  }

  return value;
};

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

const optionalSalarySchema = (fieldName) =>
  z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().finite().min(0, `${fieldName} cannot be negative`).optional(),
  );

const optionalLocationStateSchema = z.preprocess(
  emptyStringToUndefined,
  z
    .string()
    .trim()
    .min(1, "State cannot be empty")
    .max(100, "State cannot exceed 100 characters")
    .optional(),
);


/* -------------------------------------------------------------------------- */
/*                               Params Schema                                */
/* -------------------------------------------------------------------------- */
export const jobIdParamSchema = z.object({
  id: objectIdSchema,
});
/* -------------------------------------------------------------------------- */
/*                               Public Query                                 */
/* -------------------------------------------------------------------------- */
const buildJobQueryBaseObject = (maxLimit = 50) =>
  z.object({
    page: z.preprocess(
      emptyStringToUndefined,
      z.coerce
        .number()
        .int("Page must be an integer")
        .min(1, "Page must be at least 1")
        .default(1),
    ),

    limit: z.preprocess(
      emptyStringToUndefined,
      z.coerce
        .number()
        .int("Limit must be an integer")
        .min(1, "Limit must be at least 1")
        .max(maxLimit, `Limit cannot exceed ${maxLimit}`)
        .default(10),
    ),

    search: optionalFilterSchema("Search"),

    workMode: z.preprocess(
      normalizeWorkMode,
      z.enum(Object.values(JOB_WORK_MODES)).optional(),
    ),

    location: optionalFilterSchema("Location"),

    experience: optionalFilterSchema("Experience"),

    minSalary: optionalSalarySchema("Minimum salary"),

    maxSalary: optionalSalarySchema("Maximum salary"),

    // Keep unknown sort names harmless; the repository falls back to its default order.
    sort: z.preprocess(
      (value) => typeof value === "string" ? value.trim().toLowerCase() || undefined : value,
      z.string().max(100).optional(),
    ),

    status: recruiterStatusQuerySchema,
  });

const stripUndefinedEntries = (query) =>
  Object.fromEntries(
    Object.entries(query).filter(([, value]) => value !== undefined),
  );

const RECRUITER_JOB_QUERY_KEYS = new Set([
  "page",
  "limit",
  "search",
  "workMode",
  "location",
  "experience",
  "minSalary",
  "maxSalary",
  "sort",
  "status",
]);

export const publicJobQuerySchema = buildJobQueryBaseObject(50)
  .extend({
    department: optionalFilterSchema("Department"),
    category: optionalFilterSchema("Category"),
    status: optionalAllableEnumSchema(Object.values(JOB_STATUS)),
    isManaged: optionalBooleanSchema(),
    postedByType: optionalAllableEnumSchema(Object.values(JOB_POSTED_BY_TYPES)),
  })
  .refine(
    (query) => query.minSalary === undefined || query.maxSalary === undefined || query.minSalary <= query.maxSalary,
    { message: "Minimum salary cannot exceed maximum salary", path: ["minSalary"] },
  )
  .transform(stripUndefinedEntries);

export const recruiterJobQuerySchema = buildJobQueryBaseObject(100)
  .strict()
  .refine(
    (query) => query.minSalary === undefined || query.maxSalary === undefined || query.minSalary <= query.maxSalary,
    { message: "Minimum salary cannot exceed maximum salary", path: ["minSalary"] },
  )
  .transform(stripUndefinedEntries);

export const jobSuggestionQuerySchema = z.object({
  q: z.preprocess(
    (value) => typeof value === "string" ? value.trim() : value,
    z.string().min(1, "Search query is required").max(100, "Search query cannot exceed 100 characters"),
  ),
});

/* -------------------------------------------------------------------------- */
/*                            Validation Middleware                           */
/* -------------------------------------------------------------------------- */
const parseRequestPart = (schema, key, allowedKeys = null) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = formatZodValidationIssues(result.error.issues, key, allowedKeys);

    return next(new ApiError(400, "Validation failed", "VALIDATION_ERROR", errors));
  }

  switch (key) {
    case "query":
      req.validatedQuery = result.data;
      break;

    case "params":
      req.validatedParams = result.data;
      break;

    case "body":
      req.validatedBody = result.data;
      break;

    default:
      req[key] = result.data;
  }

  next();
};

/* -------------------------------------------------------------------------- */
/*                              Base Schema                                   */
/* -------------------------------------------------------------------------- */

const baseJobObject = z.object({
  title: z.preprocess(
    emptyStringToUndefined,
    z
      .string()
      .trim()
      .min(1, "Job title is required")
      .max(120, "Job title cannot exceed 120 characters"),
  ),


  workMode: z.preprocess(
    (value) => {
      const tokens = extractWorkModeTokens(value);
      return Array.isArray(tokens) ? tokens.join(", ") : value;
    },
    z
      .string({ error: "Work mode is required" })
      .trim()
      .min(1, "Work mode is required")
      .refine(
        (value) => {
          const tokens = extractWorkModeTokens(value);
          const allowed = Object.values(JOB_WORK_MODES);
          return (
            Array.isArray(tokens) &&
            tokens.length > 0 &&
            tokens.every((token) => allowed.includes(token))
          );
        },
        { message: "Work mode is required" },
      ),
  ),
  workModes: z
    .array(z.enum(Object.values(JOB_WORK_MODES)))
    .optional(),
  experience: z.preprocess(
    emptyStringToUndefined,
    z
      .string()
      .trim()
      .min(1, "Experience is required")
      .max(100, "Experience cannot exceed 100 characters"),
  ),
  location: z.object({
    city: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .min(1, "City is required")
        .max(100, "City cannot exceed 100 characters"),
    ),
    state: optionalLocationStateSchema,
    country: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .min(1, "Country is required")
        .max(100, "Country cannot exceed 100 characters"),
    ),
  }),
  package: z
    .object({
      isNotDisclosed: z.boolean().optional(),
      minCTC: z.coerce.number().int().min(0).nullable().optional(),
      maxCTC: z.coerce.number().int().min(0).nullable().optional(),
    })
    .refine(
      (p) => p.minCTC == null || p.maxCTC == null || p.minCTC <= p.maxCTC,
      {
        message: "Package minCTC cannot be greater than maxCTC",
        path: ["minCTC"],
      },
    ),
  aboutTheRole: z.preprocess(
    emptyStringToUndefined,
    z
      .string()
      .trim()
      .min(1, "About the role is required")
      .max(8000, "About the role cannot exceed 8000 characters"),
  ),
  preferredQualifications: z
    .array(z.string().trim())
    .optional()
    .default([]),
  roleResponsibilities: z
    .array(z.string().trim())
    .optional()
    .default([]),
  eligibility: z
    .array(z.string().trim())
    .optional()
    .default([]),
  requirements: z
    .array(z.string().trim())
    .optional()
    .default([]),
  skills: z
    .array(z.string().trim())
    .optional()
    .default([]),
  status: z.enum(Object.values(JOB_STATUS)).optional(),
  employeeBenefits: z
    .array(z.string().trim())
    .optional()
    .default([]),
  additionalEmployeeBenefits: z
    .string()
    .trim()
    .max(5000, "Additional employee benefits cannot exceed 5000 characters")
    .optional(),
  hiringHighlights: z
    .array(z.string().trim())
    .optional()
    .default([]),
  numberOfOpenings: z.coerce
    .number()
    .int()
    .min(1, "Number of openings must be at least 1")
    .optional()
    .default(1),
  applicationEndDate: z.preprocess(
    (val) => (val === null || val === undefined || val === "" ? null : val),
    z
      .union([
        z.null(),
        z.coerce
          .date()
          .refine(
            (date) => date.getTime() > Date.now(),
            "Application end date must be in the future",
          ),
      ])
      .optional(),
  ),

  additionalInfo: z
    .string()
    .trim()
    .max(5000, "Additional information cannot exceed 5000 characters")
    .optional(),
  employmentType: z.enum(Object.values(EMPLOYMENT_TYPES), "Employment type is required"),
  additionalCompensation: z
    .string()
    .trim()
    .max(5000, "Additional compensation cannot exceed 5000 characters")
    .optional(),
  contactEmail: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().email().or(z.literal("")).optional(),
  ),
  applicationInstructions: z.string().trim().max(4000).optional(),
  postingPlan: z.string().trim().optional(),
  plan: z.string().trim().optional(),
});


const draftJobObject = baseJobObject
  .partial()
  .extend({
    location: z
      .object({
        city: z.string().trim().max(100).optional(),
        state: optionalLocationStateSchema,
        country: z.string().trim().max(100).optional(),
      })
      .optional(),
    aboutTheRole: z
      .string()
      .trim()
      .max(8000, "About the role cannot exceed 8000 characters")
      .optional(),
    roleResponsibilities: z.array(z.string().trim()).optional(),
    eligibility: z.array(z.string().trim()).optional(),
    requirements: z.array(z.string().trim()).optional(),
    skills: z.array(z.string().trim()).optional(),
    applicationEndDate: z.preprocess(
      (val) => (val === null || val === undefined || val === "" ? null : val),
      z.union([z.null(), z.coerce.date()]).optional(),
    ),
  });

/* -------------------------------------------------------------------------- */
/*                               Create Schema                                */
/* -------------------------------------------------------------------------- */
export const createJobSchema = z.preprocess(
  (data) => {
    const normalized = preprocessWorkModeBody(data);
    if (normalized && typeof normalized === "object") {
      // Default missing/empty status to DRAFT
      if (
        normalized.status === undefined ||
        normalized.status === null ||
        normalized.status === ""
      ) {
        return { ...normalized, status: JOB_STATUS.DRAFT };
      }
      // Ensure string status is trimmed and uppercased
      if (typeof normalized.status === "string") {
        return { ...normalized, status: normalized.status.trim().toUpperCase() };
      }
    }
    return normalized;
  },
  z.discriminatedUnion("status", [
    draftJobObject.extend({ status: z.literal(JOB_STATUS.DRAFT) }),
    baseJobObject.extend({ status: z.literal(JOB_STATUS.PUBLISHED) }),
    baseJobObject.extend({ status: z.literal(JOB_STATUS.UNDER_REVIEW) }),
    baseJobObject.extend({ status: z.literal(JOB_STATUS.PENDING_PAYMENT) }),
  ])
).refine(
  (data) => {
    if (!data.package) return true;

    const { minCTC, maxCTC } = data.package;
    if (minCTC == null || maxCTC == null) return true;

    return minCTC <= maxCTC;
  },
  {
    path : ["package", "minCTC"],
    message: "Package minCTC cannot be greater than maxCTC",
  }
)

/* -------------------------------------------------------------------------- */
/*                               Update Schema                                */
/* -------------------------------------------------------------------------- */
const partialUpdateJobSchema = baseJobObject.partial().extend({
  preferredQualifications: z.array(z.string().trim()).optional(),
  roleResponsibilities: z.array(z.string().trim()).optional(),
  eligibility: z.array(z.string().trim()).optional(),
  requirements: z.array(z.string().trim()).optional(),
  skills: z.array(z.string().trim()).optional(),
  employeeBenefits: z.array(z.string().trim()).optional(),
  hiringHighlights: z.array(z.string().trim()).optional(),
  numberOfOpenings: z.coerce
    .number()
    .int()
    .min(1, "Number of openings must be at least 1")
    .optional(),
});
const draftUpdateJobSchema = draftJobObject;

export const updateJobSchema = z
  .preprocess((data) => {
    const normalized = preprocessWorkModeBody(data);
    if (normalized && typeof normalized === "object" && typeof normalized.status === "string") {
      return { ...normalized, status: normalized.status.trim().toUpperCase() };
    }
    return normalized;
  }, z.union([
    draftUpdateJobSchema.extend({ status: z.literal(JOB_STATUS.DRAFT) }),
    partialUpdateJobSchema,
  ]))
  .refine(
    (data) => {
      if (!data.package) return true;

      const { minCTC, maxCTC } = data.package;
      if (minCTC == null || maxCTC == null) return true;

      return minCTC <= maxCTC;
    },
    {
      path: ["package", "minCTC"],
      message: "Package minCTC cannot be greater than maxCTC",
    }
  )
  .refine((data) => Object.keys(data).length > 0, {
    message: "No valid fields to update",
  });

/* -------------------------------------------------------------------------- */
/*                               Export Middleware                            */
/* -------------------------------------------------------------------------- */
export const validateCreateJobBody = parseRequestPart(
  createJobSchema,
  "body"
);

export const validateUpdateJobBody = parseRequestPart(
  updateJobSchema,
  "body"
);

export const validatePublicJobQuery = parseRequestPart(
  publicJobQuerySchema,
  "query",
);

export const validateRecruiterJobQuery = parseRequestPart(
  recruiterJobQuerySchema,
  "query",
  RECRUITER_JOB_QUERY_KEYS,
);

export const validateJobSuggestionQuery = parseRequestPart(
  jobSuggestionQuerySchema,
  "query",
);

export const validateJobParams = parseRequestPart(
  jobIdParamSchema,
  "params"
);

