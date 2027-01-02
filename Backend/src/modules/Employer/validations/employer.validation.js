import { z } from "zod";
import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import { EMPLOYER_STATUS } from "../models/employer.model.js";

const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
};

const normalizeEnum = (value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed.replace(/[\s-]+/g, "_").toUpperCase();
  }
  return value;
};

const objectIdSchema = z.string().refine((value) => mongoose.Types.ObjectId.isValid(value), {
  message: "Invalid Employer ID format",
});

export const createEmployerSchema = z.object({
  // Company Information
  companyName: z
    .string({ error: "Company name is required" })
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(150, "Company name cannot exceed 150 characters"),
  companyEmail: z
    .string({ error: "Company email is required" })
    .trim()
    .toLowerCase()
    .email("Please provide a valid company email address"),
  website: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().url("Please provide a valid website URL").optional().or(z.literal(""))
  ),
  industry: z
    .string({ error: "Industry is required" })
    .trim()
    .min(1, "Industry is required")
    .max(100, "Industry cannot exceed 100 characters"),
  companySize: z
    .string({ error: "Company size is required" })
    .trim()
    .min(1, "Company size is required"),
  description: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(500, "Description cannot exceed 500 characters").optional()
  ),

  // Company Logo
  logo: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().optional()
  ),

  // Contact Person Information
  contactPerson: z.object({
    fullName: z
      .string({ error: "Contact person full name is required" })
      .trim()
      .min(1, "Contact person full name is required"),
    designation: z
      .string({ error: "Contact person designation is required" })
      .trim()
      .min(1, "Contact person designation is required"),
    workEmail: z
      .string({ error: "Contact person work email is required" })
      .trim()
      .toLowerCase()
      .email("Please provide a valid work email address"),
    phoneCode: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().default("+91")
    ),
    phoneNumber: z
      .string({ error: "Contact person phone number is required" })
      .trim()
      .min(5, "Phone number must be at least 5 digits"),
  }),

  // Company Address
  address: z.object({
    addressLine1: z
      .string({ error: "Address line 1 is required" })
      .trim()
      .min(1, "Address line 1 is required"),
    addressLine2: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional()
    ),
    country: z
      .string({ error: "Country is required" })
      .trim()
      .min(1, "Country is required"),
    state: z
      .string({ error: "State is required" })
      .trim()
      .min(1, "State is required"),
    city: z
      .string({ error: "City is required" })
      .trim()
      .min(1, "City is required"),
    pinCode: z
      .string({ error: "Pin / Postal code is required" })
      .trim()
      .min(1, "Pin / Postal code is required"),
  }),

  // Employer Account Settings
  accountSettings: z
    .object({
      sendWelcomeEmail: z.boolean().default(true),
      accountStatus: z.boolean().default(true),
    })
    .optional()
    .default({ sendWelcomeEmail: true, accountStatus: true }),

  status: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(EMPLOYER_STATUS)).optional().default(EMPLOYER_STATUS.ACTIVE)
  ),
});

export const updateEmployerSchema = z.object({
  companyName: createEmployerSchema.shape.companyName.optional(),
  companyEmail: createEmployerSchema.shape.companyEmail.optional(),
  website: createEmployerSchema.shape.website,
  industry: createEmployerSchema.shape.industry.optional(),
  companySize: createEmployerSchema.shape.companySize.optional(),
  description: createEmployerSchema.shape.description,
  logo: createEmployerSchema.shape.logo,

  contactPerson: createEmployerSchema.shape.contactPerson.partial().optional(),
  address: createEmployerSchema.shape.address.partial().optional(),

  accountSettings: createEmployerSchema.shape.accountSettings,
  status: createEmployerSchema.shape.status,
});

export const updateEmployerStatusSchema = z.object({
  accountStatus: z.boolean().optional(),
  status: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(EMPLOYER_STATUS)).optional()
  ),
});

export const employerParamsSchema = z.object({
  id: objectIdSchema,
});

export const employerQuerySchema = z
  .object({
    page: z.preprocess(
      emptyStringToUndefined,
      z.union([
        z.number().int().min(1),
        z.string().regex(/^\d+$/).transform(Number).refine((n) => n >= 1, "Page must be at least 1"),
      ]).optional().default(1)
    ),
    limit: z.preprocess(
      emptyStringToUndefined,
      z.union([
        z.number().int().min(1).max(100),
        z.string().regex(/^\d+$/).transform(Number).refine((n) => n >= 1 && n <= 100, "Limit must be between 1 and 100"),
      ]).optional().default(10)
    ),
    search: z.preprocess(emptyStringToUndefined, z.string().trim().max(100, "Search cannot exceed 100 characters").optional()),
    industry: z.preprocess(emptyStringToUndefined, z.string().trim().max(100, "Industry cannot exceed 100 characters").optional()),
    companySize: z.preprocess(emptyStringToUndefined, z.string().trim().max(100, "Company size cannot exceed 100 characters").optional()),
    status: z.preprocess(normalizeEnum, z.enum(Object.values(EMPLOYER_STATUS)).optional()),
    accountStatus: z.preprocess(
      emptyStringToUndefined,
      z.string().transform((val) => val === "true" || val === "1")
        .or(z.boolean())
        .optional()
    ),
    sortBy: z.enum(["createdAt", "companyName", "industry", "status"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .transform((query) =>
    Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined))
  );

export const parseRequestPart = (schema, key) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => issue.message);
    return next(new ApiError(400, "Validation failed", null, errors));
  }

  if (key === "query") req.validatedQuery = result.data;
  else if (key === "params") req.validatedParams = result.data;
  else if (key === "body") req.validatedBody = result.data;
  else req[key] = result.data;

  next();
};

export const validateCreateEmployer = parseRequestPart(createEmployerSchema, "body");
export const validateUpdateEmployer = parseRequestPart(updateEmployerSchema, "body");
export const validateUpdateEmployerStatus = parseRequestPart(updateEmployerStatusSchema, "body");
export const validateEmployerParams = parseRequestPart(employerParamsSchema, "params");
export const validateEmployerQuery = parseRequestPart(employerQuerySchema, "query");