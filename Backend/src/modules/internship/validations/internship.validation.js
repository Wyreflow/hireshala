import mongoose from "mongoose";
import { z } from "zod";

import ApiError from "../../../utils/apiError.util.js";
import {
  INTERNSHIP_STATUS,
  INTERNSHIP_WORK_MODES,
  INTERNSHIP_POSTED_BY_TYPES,
} from "../models/internship.model.js";
import { INTERNSHIP_REPORT_REASONS } from "../models/internship-report.model.js";
import { INTERNSHIP_EVENT_TYPES } from "../models/internship-event.model.js";
import {
  INTERNSHIP_ERROR_CODES,
  normalizeInternshipDeadline,
  decodeCursor,
} from "../utils/internship.utils.js";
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

/* Input limits */
const MAX_OPENINGS = 1000;
const MAX_STIPEND = 1_000_000;
const MAX_SKILLS = 20;
const MAX_PERKS = 20;
const MAX_PAGE = 10000;

const deadlineSchema = z.preprocess(
  (val) => (val === null || val === undefined || val === "" ? null : val),
  z
    .union([
      z.null(),
      z.coerce
        .date()
        .transform(normalizeInternshipDeadline)
        .refine(
          (value) => value.getTime() > Date.now(),
          "Application deadline must be in the future",
        ),
    ])
    .optional(),
);

/* -------------------------------------------------------------------------- */
/*                               Common Schemas                               */
/* -------------------------------------------------------------------------- */

const objectIdSchema = z
  .string()
  .refine(
    (value) => mongoose.Types.ObjectId.isValid(value),
    "Invalid Object Id",
  );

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

/* -------------------------------------------------------------------------- */
/*                               Params Schema                                */
/* -------------------------------------------------------------------------- */

export const internshipIdParamSchema = z.object({
  id: objectIdSchema,
});

/* -------------------------------------------------------------------------- */
/*                              Base Schema                                   */
/* -------------------------------------------------------------------------- */

const preferredQualificationSchema = z.preprocess(
  (val) =>
    Array.isArray(val)
      ? val
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
          .join("\n")
      : val,
  z.string().trim().max(4000).optional(),
);

const internshipBaseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(120, "Title cannot exceed 120 characters"),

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
            const allowed = Object.values(INTERNSHIP_WORK_MODES);
            return (
              Array.isArray(tokens) &&
              tokens.length > 0 &&
              tokens.every((token) => allowed.includes(token))
            );
          },
          { message: "Invalid work mode" },
        ),
    ),

    workModes: z
      .array(z.enum(Object.values(INTERNSHIP_WORK_MODES)))
      .optional(),

    numberOfOpenings: z.coerce
      .number()
      .int()
      .min(1, "At least one opening is required")
      .max(MAX_OPENINGS, `Openings cannot exceed ${MAX_OPENINGS}`),

    internshipDuration: z
      .string()
      .trim()
      .min(1, "Internship duration is required")
      .max(100),

    department: z.string().trim().min(2, "Department is required").max(100),

    category: z.string().trim().min(2, "Category is required").max(100),

    location: z.string().trim().min(2, "Location is required").max(250),

    applicationDeadline: deadlineSchema,

    aboutRole: z
      .string()
      .trim()
      .min(3, "About role must be at least 3 characters")
      .max(5000),

    rolesAndResponsibilities: z
      .string()
      .trim()
      .max(5000)
      .optional()
      .default(""),

    requirements: z
      .string()
      .trim()
      .max(4000)
      .optional()
      .default(""),

    preferredQualification: preferredQualificationSchema.default(""),

    eligibility: z
      .string()
      .trim()
      .max(4000)
      .optional()
      .default(""),

    additionalInfo: z.string().trim().max(4000).optional(),

    skills: z
      .array(
        z.string().trim().min(1, "Skill cannot be empty").max(50, "Skill is too long"),
      )
      .max(MAX_SKILLS, `You can add at most ${MAX_SKILLS} skills`)
      .optional()
      .default([]),

    internshipType: z
      .string()
      .trim()
      .min(2, "Internship type is required")
      .max(50),

    stipend: z.object({
      min: z.coerce.number().min(0).max(MAX_STIPEND, "Stipend is too high"),
      max: z.coerce.number().min(0).max(MAX_STIPEND, "Stipend is too high"),
    }),

    perks: z
      .array(z.string().trim().min(1).max(100, "Perk is too long"))
      .max(MAX_PERKS, `You can add at most ${MAX_PERKS} perks`)
      .optional(),

    additionalPerks: z.string().trim().max(1000).optional(),

    contactEmail: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().email().or(z.literal("")).optional(),
    ),

    applicationInstructions: z.string().trim().max(4000).optional(),

    status: z.enum(Object.values(INTERNSHIP_STATUS)).optional(),
    postingPlan: z.string().trim().optional(),
    plan: z.string().trim().optional(),
  });
// Unknown keys (companyId, recruiterId, views, isActive, plan, ...) are
// stripped on purpose: only the fields above may come from the client.

const draftInternshipObject = internshipBaseSchema.partial().extend({
  title: internshipBaseSchema.shape.title,
  department: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  location: z.string().trim().max(250).optional(),
  internshipDuration: z.string().trim().max(100).optional(),
  internshipType: z.string().trim().max(50).optional(),
  applicationDeadline: z.preprocess(
    (val) => (val === null || val === undefined || val === "" ? null : val),
    z
      .union([
        z.null(),
        z.coerce.date().transform(normalizeInternshipDeadline),
      ])
      .optional(),
  ),
  aboutRole: z.string().trim().max(5000).optional(),
  rolesAndResponsibilities: z.string().trim().max(5000).optional(),
  requirements: z.string().trim().max(4000).optional(),
  eligibility: z.string().trim().max(4000).optional(),
  skills: z
    .array(z.string().trim().min(1, "Skill cannot be empty").max(50, "Skill is too long"))
    .max(MAX_SKILLS, `You can add at most ${MAX_SKILLS} skills`)
    .optional(),
});

/* -------------------------------------------------------------------------- */
/*                               Create Schema                                */
/* -------------------------------------------------------------------------- */

export const createInternshipSchema = z
  .preprocess(
    (data) => {
      const normalized = preprocessWorkModeBody(data);
      if (normalized && typeof normalized === "object") {
        // Default status = DRAFT
        if (
          normalized.status === undefined ||
          normalized.status === null ||
          normalized.status === ""
        ) {
          return {
            ...normalized,
            status: INTERNSHIP_STATUS.DRAFT,
          };
        }

        // Normalize status
        if (typeof normalized.status === "string") {
          return {
            ...normalized,
            status: normalized.status.trim().toUpperCase(),
          };
        }
      }

      return normalized;
    },

    z.discriminatedUnion("status", [
      // Draft → partial fields allowed
      draftInternshipObject.extend({
        status: z.literal(INTERNSHIP_STATUS.DRAFT),
      }),

      // Under_Review → all fields required
      internshipBaseSchema.extend({
        status: z.literal(INTERNSHIP_STATUS.UNDER_REVIEW),
      }),

      // Pending_Payment → all fields required
      internshipBaseSchema.extend({
        status: z.literal(INTERNSHIP_STATUS.PENDING_PAYMENT),
      }),

      // Published → for premium / direct managed hiring posting
      internshipBaseSchema.extend({
        status: z.literal(INTERNSHIP_STATUS.PUBLISHED),
      })
    ]),
  )
  .refine(
    (data) => {
      if (!data.stipend) return true;

      const { min, max } = data.stipend;

      if (min === undefined || max === undefined) {
        return true;
      }

      return max >= min;
    },
    {
      path: ["stipend", "max"],
      message:
        "Maximum stipend must be greater than or equal to minimum stipend",
    },
  );
/* -------------------------------------------------------------------------- */
/*                               Public Query                                 */
/* -------------------------------------------------------------------------- */

const internshipQueryObject = z.object({
  page: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).max(MAX_PAGE).default(1),
  ),

  limit: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).max(100).default(10),
  ),

  search: optionalFilterSchema("Search"),

  workMode: z.preprocess(
    normalizeWorkMode,
    z.enum(Object.values(INTERNSHIP_WORK_MODES)).optional(),
  ),

  department: optionalFilterSchema("Department"),

  category: optionalFilterSchema("Category"),

  location: optionalFilterSchema("Location"),

  duration: optionalFilterSchema("Duration"),

  // internships that pay at least this much (compared with the top of the range)
  minStipend: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().min(0).max(MAX_STIPEND).optional(),
  ),

  featured: optionalBooleanSchema(),

  sort: z.preprocess((value) => {
    if (typeof value === "string") {
      return value.trim().toLowerCase() || undefined;
    }
    return value;
  }, z.enum(["newest", "stipend", "deadline"]).optional()),

  // "load more" without skip: pass the nextCursor of the previous page
  cursor: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(100).optional(),
  ),

  status: recruiterStatusQuerySchema,
});

const validateCursorRules = (query, ctx) => {
  if (query.cursor === undefined) return;

  if (!decodeCursor(query.cursor)) {
    ctx.addIssue({ code: "custom", path: ["cursor"], message: "Invalid cursor" });
  } else if (query.sort && query.sort !== "newest") {
    ctx.addIssue({
      code: "custom",
      path: ["cursor"],
      message: "cursor works only with sort=newest",
    });
  }
};

const stripUndefinedQueryEntries = (query) =>
  Object.fromEntries(
    Object.entries(query).filter(([, value]) => value !== undefined),
  );

const RECRUITER_INTERNSHIP_QUERY_KEYS = new Set([
  "page",
  "limit",
  "search",
  "workMode",
  "department",
  "category",
  "location",
  "duration",
  "minStipend",
  "featured",
  "sort",
  "cursor",
  "status",
]);

export const publicInternshipQuerySchema = internshipQueryObject
  .extend({
    isManaged: optionalBooleanSchema(),
    postedByType: optionalAllableEnumSchema(Object.values(INTERNSHIP_POSTED_BY_TYPES)),
    status: optionalAllableEnumSchema(Object.values(INTERNSHIP_STATUS)),
  })
  .superRefine(validateCursorRules)
  .transform(stripUndefinedQueryEntries);

export const recruiterInternshipQuerySchema = internshipQueryObject
  .strict()
  .superRefine(validateCursorRules)
  .transform(stripUndefinedQueryEntries);
/* -------------------------------------------------------------------------- */
/*                               Update Schema                                */
/* -------------------------------------------------------------------------- */

export const updateInternshipSchema = z
  .preprocess((data) => {
    const normalized = preprocessWorkModeBody(data);
    if (normalized && typeof normalized === "object" && typeof normalized.status === "string") {
      return { ...normalized, status: normalized.status.trim().toUpperCase() };
    }
    return normalized;
  }, z.union([
    draftInternshipObject
      .partial()
      .extend({
        status: z.literal(INTERNSHIP_STATUS.DRAFT),
        preferredQualification: preferredQualificationSchema,
      }),
    internshipBaseSchema
      .partial()
      .extend({
        rolesAndResponsibilities: z.string().trim().max(5000).optional(),
        requirements: z.string().trim().max(4000).optional(),
        eligibility: z.string().trim().max(4000).optional(),
        skills: z
          .array(
            z.string().trim().min(1, "Skill cannot be empty").max(50, "Skill is too long"),
          )
          .max(MAX_SKILLS, `You can add at most ${MAX_SKILLS} skills`)
          .optional(),
        preferredQualification: preferredQualificationSchema,
      }),
  ]))
  .refine(
    (data) => {
      if (!data.stipend) return true;

      const { min, max } = data.stipend;

      if (min === undefined || max === undefined) {
        return true;
      }

      return max >= min;
    },
    {
      path: ["stipend", "max"],
      message: "Maximum stipend must be greater than or equal to minimum stipend",
    },
  )
  .refine((data) => Object.keys(data).length > 0, {
    message: "No valid fields to update",
  });

/* -------------------------------------------------------------------------- */
/*                     Discovery / engagement schemas                         */
/* -------------------------------------------------------------------------- */

const intParam = (fallback, min, max) =>
  z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(min).max(max).default(fallback),
  );

export const paginationQuerySchema = z.object({
  page: intParam(1, 1, MAX_PAGE),
  limit: intParam(10, 1, 100),
});

export const companyParamSchema = z.object({
  companyId: objectIdSchema,
});

export const suggestionsQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, "Query must be at least 2 characters")
    .max(50, "Query cannot exceed 50 characters"),
});

export const trendingQuerySchema = z.object({
  days: intParam(7, 1, 30),
  limit: intParam(10, 1, 20),
});

export const closingSoonQuerySchema = z.object({
  days: intParam(3, 1, 30),
  page: intParam(1, 1, MAX_PAGE),
  limit: intParam(10, 1, 100),
});

export const limitQuerySchema = (fallback) =>
  z.object({ limit: intParam(fallback, 1, 20) });

export const reportBodySchema = z.object({
  reason: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
    z.enum(INTERNSHIP_REPORT_REASONS),
  ),
  note: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(500, "Note cannot exceed 500 characters").optional(),
  ),
});

export const eventBodySchema = z.object({
  type: z.enum(INTERNSHIP_EVENT_TYPES),
});

const MAX_ANALYTICS_DAYS = 366;

export const analyticsQuerySchema = z
  .object({
    from: z.preprocess(emptyStringToUndefined, z.coerce.date().optional()),
    to: z.preprocess(emptyStringToUndefined, z.coerce.date().optional()),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    path: ["from"],
    message: "from must be before to",
  })
  .refine(
    (data) =>
      !data.from ||
      !data.to ||
      data.to.getTime() - data.from.getTime() <=
        MAX_ANALYTICS_DAYS * 24 * 60 * 60 * 1000,
    { path: ["to"], message: `Date range cannot exceed ${MAX_ANALYTICS_DAYS} days` },
  );

/* -------------------------------------------------------------------------- */
/*                            Validation Middleware                           */
/* -------------------------------------------------------------------------- */

const parseRequestPart = (schema, key, allowedKeys = null) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = formatZodValidationIssues(result.error.issues, key, allowedKeys);

    return next(
      new ApiError(
        400,
        "Validation failed",
        INTERNSHIP_ERROR_CODES.VALIDATION,
        errors,
      ),
    );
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
/*                               Export Middleware                            */
/* -------------------------------------------------------------------------- */

export const validateCreateInternship = parseRequestPart(
  createInternshipSchema,
  "body",
);
export const validateUpdateInternship = parseRequestPart(
  updateInternshipSchema,
  "body",
);

export const validateInternshipParams = parseRequestPart(
  internshipIdParamSchema,
  "params",
);

export const validatePublicInternshipQuery = parseRequestPart(
  publicInternshipQuerySchema,
  "query",
);

export const validateRecruiterInternshipQuery = parseRequestPart(
  recruiterInternshipQuerySchema,
  "query",
  RECRUITER_INTERNSHIP_QUERY_KEYS,
);

export const validatePaginationQuery = parseRequestPart(
  paginationQuerySchema,
  "query",
);

export const validateCompanyParams = parseRequestPart(
  companyParamSchema,
  "params",
);

export const validateSuggestionsQuery = parseRequestPart(
  suggestionsQuerySchema,
  "query",
);

export const validateTrendingQuery = parseRequestPart(
  trendingQuerySchema,
  "query",
);

export const validateClosingSoonQuery = parseRequestPart(
  closingSoonQuerySchema,
  "query",
);

export const validateSimilarQuery = parseRequestPart(
  limitQuerySchema(6),
  "query",
);

export const validateRecommendedQuery = parseRequestPart(
  limitQuerySchema(10),
  "query",
);

export const validateReportBody = parseRequestPart(reportBodySchema, "body");

export const validateEventBody = parseRequestPart(eventBodySchema, "body");

export const validateAnalyticsQuery = parseRequestPart(
  analyticsQuerySchema,
  "query",
);
