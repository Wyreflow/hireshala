import mongoose from "mongoose";
import { z } from "zod";

import ApiError from "../../../utils/apiError.util.js";
import { COMPANY_VERIFICATION_STATUS } from "../models/company.model.js";

/* -------------------------------------------------------------------------- */
/*                               Common Schemas                               */
/* -------------------------------------------------------------------------- */

// Validates MongoDB ObjectId.
const objectIdSchema = z
  .string()
  .refine(
    (value) => mongoose.Types.ObjectId.isValid(value),
    "Invalid Company Id",
  );

const HEADQUARTERS_LOCATION_REGEX = /^(?=.*[a-zA-Z])[a-zA-Z0-9\s,.\-/]+$/;

// Converts empty string to undefined.
// Useful for optional form fields.
const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }

  return value;
};

// Validates optional URL fields.
const optionalUrlSchema = z.preprocess(
  emptyStringToUndefined,
  z.string().trim().url("Invalid URL").optional(),
);

// Used for optional search/filter fields.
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

// Used for:
// Used for:
// GET    /companies/:id
// GET    /companies/admin/:id
// PATCH  /companies/:id
// DELETE /companies/:id
// PATCH  /companies/:id/verify
export const companyIdParamSchema = z.object({
  id: objectIdSchema,
});

/* -------------------------------------------------------------------------- */
/*                              Base Schema                                   */
/* -------------------------------------------------------------------------- */

// Common company fields.
// Recruiter and Admin company creation both use these fields.
const companyBaseSchema = z
  .object({
    organizationName: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters")
      .max(100, "Organization name cannot exceed 100 characters"),
    industry: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(100).optional().default("Technology"),
    ),
    officialEmail: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .email("Invalid email format")
        .transform((email) => email.toLowerCase())
        .optional(),
    ),

    companyDescription: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .max(2000, "Description cannot exceed 2000 characters")
        .optional(),
    ),

    contactNumber: z.preprocess(
      emptyStringToUndefined,
      z.coerce.string().trim().optional(),
    ),

    mobileNo: z.preprocess(
      emptyStringToUndefined,
      z.coerce.string().trim().optional(),
    ),

    whatsappNumber: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    location: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(200).optional().default("India"),
    ),

    headquartersLocation: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .max(200)
        .regex(
          HEADQUARTERS_LOCATION_REGEX,
          "Please enter a valid headquarters location containing at least one alphabetic character.",
        )
        .optional(),
    ),

    fullAddress: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(500).optional(),
    ),

    registrationNumber: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(100).optional(),
    ),

    cinNumber: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(100).optional(),
    ),

    yearFounded: z.preprocess(
      emptyStringToUndefined,
      z.coerce.string().trim().max(50).optional(),
    ),

    companySize: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(50).optional(),
    ),

    companyType: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(100).optional(),
    ),

    companyName: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(100).optional(),
    ),

    companyWebsite: optionalUrlSchema,

    companyIcon: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    contactEmail: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().email("Invalid email format").optional(),
    ),

    workEmail: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().email("Invalid email format").optional(),
    ),

    establishedYear: z.preprocess(
      emptyStringToUndefined,
      z.coerce.string().trim().max(50).optional(),
    ),

    companyId: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .refine(
          (val) => !val || mongoose.Types.ObjectId.isValid(val),
          "Invalid Company Id",
        )
        .optional()
        .nullable(),
    ),

    linkedin: optionalUrlSchema,

    instagram: optionalUrlSchema,

    twitter: optionalUrlSchema,

    facebook: optionalUrlSchema,

    website: optionalUrlSchema,

    registrationDate: z.coerce.date().optional(),
  });

/* -------------------------------------------------------------------------- */
/*                         Recruiter Create Schema                            */
/* -------------------------------------------------------------------------- */

// Recruiter selects existing verified company from directory by companyId
export const companySelectionSchema = z.object({
  companyId: objectIdSchema,
});

// Recruiter creates their company or selects existing company.
export const createCompanySchema = z.union([
  companySelectionSchema,
  companyBaseSchema,
]);

/* -------------------------------------------------------------------------- */
/*                           Admin Create Schema                              */
/* -------------------------------------------------------------------------- */

export const adminCreateCompanySchema = companyBaseSchema.extend({
  logo: optionalUrlSchema,
  verificationStatus: z.preprocess(
    emptyStringToUndefined,
    z.enum(Object.values(COMPANY_VERIFICATION_STATUS)).optional(),
  ),
  showInDirectory: z.boolean().optional(),
  showOnWebsite: z.boolean().optional(),
});

/* -------------------------------------------------------------------------- */
/*                               Update Schema                                */
/* -------------------------------------------------------------------------- */

// PATCH allows partial recruiter company profile updates while rejecting protected/unknown fields.
export const updateCompanySchema = companyBaseSchema.partial().strict();

/* -------------------------------------------------------------------------- */
/*                              Query Schema                                  */
/* -------------------------------------------------------------------------- */

// Used for Company listing in Admin Dashboard.
//
// Example:
// GET /api/v1/companies?page=1&limit=10&search=google
const strictIntQuery = (fieldName, { defaultValue, min = 1, max = 100 }) =>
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
          .regex(/^\d+$/, `${fieldName} must be a positive integer`)
          .transform(Number)
          .refine((n) => n >= min && n <= max, {
            message: `${fieldName} must be between ${min} and ${max}`,
          }),
      ])
      .optional()
      .default(defaultValue),
  );

export const companyQuerySchema = z
  .object({
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),

    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),

    search: optionalFilterSchema("Search"),

    verificationStatus: z.preprocess(
      (value) =>
        typeof value === "string" ? value.trim().toUpperCase() : value,
      z.enum(Object.values(COMPANY_VERIFICATION_STATUS)).optional(),
    ),
  })
  .strict()
  .transform((query) =>
    Object.fromEntries(
      Object.entries(query).filter(([, value]) => value !== undefined),
    ),
  );

/* -------------------------------------------------------------------------- */
/*                            Export Query Schema                             */
/* -------------------------------------------------------------------------- */

// Used for:
// GET /api/v1/companies/export
//
// Admin can export companies with optional filters.
export const exportCompanyQuerySchema = z
  .object({
    search: optionalFilterSchema("Search"),

    verificationStatus: z.preprocess(
      (value) =>
        typeof value === "string" ? value.trim().toUpperCase() : value,
      z.enum(Object.values(COMPANY_VERIFICATION_STATUS)).optional(),
    ),
  })
  .strict()
  .transform((query) =>
    Object.fromEntries(
      Object.entries(query).filter(([, value]) => value !== undefined),
    ),
  );

/* -------------------------------------------------------------------------- */
/*                            Import Validation                               */
/* -------------------------------------------------------------------------- */

// Import API receives CSV/Excel file instead of JSON body.
//
// File type, size and file presence should be handled
// by upload middleware.
//
// No Zod body schema is required here.

/* -------------------------------------------------------------------------- */
/*                            Validation Middleware                           */
/* -------------------------------------------------------------------------- */

// Generic middleware used throughout the Company module.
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
/*                               Export Middleware                            */
/* -------------------------------------------------------------------------- */

// Recruiter creates company.
export const validateCreateCompany = parseRequestPart(
  createCompanySchema,
  "body",
);

// Admin creates company.
export const validateAdminCreateCompany = parseRequestPart(
  adminCreateCompanySchema,
  "body",
);

// Recruiter/Admin updates company.
export const validateUpdateCompany = parseRequestPart(
  updateCompanySchema,
  "body",
);

// Validate company ID.
export const validateCompanyParams = parseRequestPart(
  companyIdParamSchema,
  "params",
);

// Admin company listing.
export const validateCompanyQuery = parseRequestPart(
  companyQuerySchema,
  "query",
);

// Admin company export.
export const validateExportCompanyQuery = parseRequestPart(
  exportCompanyQuerySchema,
  "query",
);

/* -------------------------------------------------------------------------- */
/*                 Update Homepage Visibility Validation                      */
/* -------------------------------------------------------------------------- */

export const updateHomepageVisibilityBodySchema = z.object({
  showOnWebsite: z.boolean({
    required_error: "showOnWebsite is required",
    invalid_type_error: "showOnWebsite must be a boolean",
  }),
});

export const companyVisibilityParamSchema = z
  .object({
    id: objectIdSchema.optional(),
    companyId: objectIdSchema.optional(),
  })
  .refine(
    (data) => Boolean(data.id || data.companyId),
    { message: "Invalid Company Id" },
  );

export const validateUpdateHomepageVisibilityBody = parseRequestPart(
  updateHomepageVisibilityBodySchema,
  "body",
);

export const validateUpdateHomepageVisibilityParams = parseRequestPart(
  companyVisibilityParamSchema,
  "params",
);

/* -------------------------------------------------------------------------- */
/*                 Update Directory Visibility Validation                     */
/* -------------------------------------------------------------------------- */

export const updateDirectoryVisibilityBodySchema = z.object({
  showInDirectory: z.boolean({
    required_error: "showInDirectory is required",
    invalid_type_error: "showInDirectory must be a boolean",
  }),
});

export const validateUpdateDirectoryVisibilityBody = parseRequestPart(
  updateDirectoryVisibilityBodySchema,
  "body",
);

export const validateUpdateDirectoryVisibilityParams = parseRequestPart(
  companyVisibilityParamSchema,
  "params",
);

/* -------------------------------------------------------------------------- */
/*                     Directory & Not Listed Schemas                         */
/* -------------------------------------------------------------------------- */

export const directoryQuerySchema = z
  .object({
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
    search: optionalFilterSchema("Search"),
    companyType: optionalFilterSchema("Company Type"),
    industry: optionalFilterSchema("Industry"),
  })
  .strict()
  .transform((query) =>
    Object.fromEntries(
      Object.entries(query).filter(([, value]) => value !== undefined),
    ),
  );

export const notListedQuerySchema = z
  .object({
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
    search: optionalFilterSchema("Search"),
  })
  .strict()
  .transform((query) =>
    Object.fromEntries(
      Object.entries(query).filter(([, value]) => value !== undefined),
    ),
  );

export const promoteCompanySchema = z
  .object({
    organizationName: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(2, "Company name must be at least 2 characters").max(100).optional(),
    ),
    companyName: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(2, "Company name must be at least 2 characters").max(100).optional(),
    ),
    companyType: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(100).optional(),
    ),
    industry: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(100).optional(),
    ),
    website: optionalUrlSchema,
    companyWebsite: optionalUrlSchema,
    location: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(200).optional(),
    ),
    logo: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),
    companyIcon: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),
    officialEmail: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().email("Invalid email format").optional(),
    ),
    contactEmail: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().email("Invalid email format").optional(),
    ),
    fullAddress: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().max(500).optional(),
    ),
    yearFounded: z.preprocess(
      emptyStringToUndefined,
      z.coerce.string().trim().max(50).optional(),
    ),
    establishedYear: z.preprocess(
      emptyStringToUndefined,
      z.coerce.string().trim().max(50).optional(),
    ),
  });

export const validateDirectoryQuery = parseRequestPart(
  directoryQuerySchema,
  "query",
);

export const validateNotListedQuery = parseRequestPart(
  notListedQuerySchema,
  "query",
);

export const validatePromoteCompany = parseRequestPart(
  promoteCompanySchema,
  "body",
);
