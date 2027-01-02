import ApiError from "../../../../utils/apiError.util.js";
import { z } from "zod";
import {
  parseRequestPart,
  strictQueryString,
  strictIntQuery,
  scalarDateQuery,
  objectIdSchema,
  emptyStringToUndefined,
} from "../../../../utils/validation.util.js";

// schema for expiry date
const expiryDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry date must use YYYY-MM-DD format")
  .refine((value) => {
    const year = Number(value.slice(0, 4));
    if (!Number.isInteger(year) || year < 1900 || year > 9999) {
      return false;
    }
    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Invalid calendar date or year");

// schema for create manager
export const createManagerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must contain at least 2 characters")
      .max(100, "Full name cannot exceed 100 characters")
      .optional(),

    name: z
      .string()
      .trim()
      .min(2, "Name must contain at least 2 characters")
      .max(100, "Name cannot exceed 100 characters")
      .optional(),

    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(
        z.email({
          error: "Invalid email address",
        })
      ),

    mobileNumber: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number")
      .optional(),

    mobile: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number")
      .optional(),

    password: z
      .string()
      .min(8, "Password must contain at least 8 characters"),

    confirmPassword: z.string(),

    status: z.enum(["active", "inactive", "Active", "Inactive"]).default("active"),

    expiryDate: expiryDateSchema.nullable().optional().default(null),
  })
  .refine(
    (data) => Boolean(data.fullName || data.name),
    {
      message: "Full name is required",
      path: ["fullName"],
    }
  )
  .refine(
    (data) => Boolean(data.mobileNumber || data.mobile),
    {
      message: "Mobile number is required",
      path: ["mobileNumber"],
    }
  )
  .refine(
    (data) => data.password === data.confirmPassword,
    {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    }
  );

export const validateCreateManager = (req, res, next) => {
  const result = createManagerSchema.safeParse(req.body);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));

    return next(
      new ApiError(
        400,
        "Invalid manager details",
        "VALIDATION_ERROR",
        errors
      )
    );
  }

  req.validatedData = result.data;
  // Normalize fields
  req.body.fullName = result.data.fullName || result.data.name;
  req.body.mobileNumber = result.data.mobileNumber || result.data.mobile;
  req.body.status = result.data.status.toLowerCase();
  req.body.expiryDate = result.data.expiryDate;

  next();
};

export const updateManagerSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  mobileNumber: z.string().trim().regex(/^\d{10}$/).optional(),
  mobile: z.string().trim().regex(/^\d{10}$/).optional(),
  status: z.enum(["active", "inactive", "Active", "Inactive"]).optional(),
  expiryDate: expiryDateSchema.nullable().optional(),
});

export const validateUpdateManager = (req, res, next) => {
  const result = updateManagerSchema.safeParse(req.body);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));

    return next(
      new ApiError(400, "Invalid update data", "VALIDATION_ERROR", errors)
    );
  }

  req.validatedData = result.data;
  next();
};

export const assignHrSchema = z.object({
  recruiterId: z.string().min(1, "Recruiter ID is required"),
  managerId: z.string().min(1, "Manager ID is required"),
});

export const validateAssignHr = (req, res, next) => {
  const result = assignHrSchema.safeParse(req.body);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));

    return next(
      new ApiError(400, "Invalid assignment parameters", "VALIDATION_ERROR", errors)
    );
  }

  req.validatedData = result.data;
  next();
};

export const unassignHrSchema = z.object({
  recruiterId: z.string().min(1, "Recruiter ID is required"),
});

export const validateUnassignHr = (req, res, next) => {
  const result = unassignHrSchema.safeParse(req.body);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));

    return next(
      new ApiError(400, "Invalid unassign parameters", "VALIDATION_ERROR", errors)
    );
  }

  req.validatedData = result.data;
  next();
};

export default {
  createManagerSchema,
  validateCreateManager,
  updateManagerSchema,
  validateUpdateManager,
  assignHrSchema,
  validateAssignHr,
  unassignHrSchema,
  validateUnassignHr,
};


export const setTargetSchema = z.object({
  recruiterId: z.string().trim().min(1, "Recruiter ID is required"),
  managerId: z.string().trim().optional(),
  targetApplications: z.coerce.number().min(0, "Target must be a non-negative number"),
  month: z.string().trim().min(1, "Month is required"),
  note: z.string().trim().optional().default(""),
  changedBy: z.string().trim().optional().default("Manager"),
});

export const validateSetTarget = (req, res, next) => {
  const result = setTargetSchema.safeParse(req.body);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));

    return next(
      new ApiError(
        400,
        "Invalid target details",
        "VALIDATION_ERROR",
        errors
      )
    );
  }

  req.body = result.data;
  return next();
};

export const getManagersQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    status: strictQueryString("Status", 50),
  })
  .strict();

export const getManagerPortalQuerySchema = z
  .object({
    period: strictQueryString("Period", 40),
    managerId: z.preprocess(emptyStringToUndefined, objectIdSchema.optional()),
    from: scalarDateQuery("from"),
    to: scalarDateQuery("to"),
  })
  .strict();

export const getTargetHistoryQuerySchema = z
  .object({
    managerId: z.preprocess(emptyStringToUndefined, objectIdSchema.optional()),
    limit: strictIntQuery("Limit", { defaultValue: 50, min: 1, max: 200 }),
  })
  .strict();

export const validateManagersQuery = parseRequestPart(
  getManagersQuerySchema,
  "query"
);
export const validateManagerPortalQuery = parseRequestPart(
  getManagerPortalQuerySchema,
  "query"
);
export const validateTargetHistoryQuery = parseRequestPart(
  getTargetHistoryQuerySchema,
  "query"
);
