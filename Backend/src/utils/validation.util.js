import { z } from "zod";
import mongoose from "mongoose";
import ApiError from "./apiError.util.js";

export const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
};

export const EMAIL_REGEX =
  /^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

const MANAGED_HR_LOCAL_PART_REGEX = /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*$/;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const damerauLevenshteinDistance = (a, b) => {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
};

const isMisspelledGmailLabel = (label) => {
  if (!label || label === "gmail") return false;
  if (label === "gmailcom") return true;
  return label.startsWith("g") && damerauLevenshteinDistance(label, "gmail") <= 1;
};

export const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const RESERVED_INVALID_TLDS = new Set([
  "invalid",
  "localhost",
  "local",
  "internal",
  "example",
]);

export const ADMIN_ACCOUNT_NAME_MIN_LENGTH = 2;
export const ADMIN_ACCOUNT_NAME_MAX_LENGTH = 100;
export const ADMIN_ACCOUNT_NAME_REGEX = /^[A-Za-z][A-Za-z\s'-]{1,99}$/;
export const STRONG_PASSWORD_MIN_LENGTH = 8;
export const STRONG_PASSWORD_MAX_LENGTH = 128;

export const isValidEmailSyntax = (value) => {
  const normalized = normalizeEmail(value);
  if (!normalized || normalized.length > 254) return false;
  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex > 64) return false;
  if (!EMAIL_REGEX.test(normalized)) return false;

  const domain = normalized.slice(atIndex + 1);
  if (domain.length > 253) return false;
  const labels = domain.split(".");
  const tld = labels[labels.length - 1];
  if (RESERVED_INVALID_TLDS.has(tld)) return false;
  if (labels.some((label) => label === "gmail") && domain !== "gmail.com") {
    return false;
  }
  if (labels.some((label) => isMisspelledGmailLabel(label))) {
    return false;
  }
  return true;
};

export const strongPasswordSchema = z
  .string()
  .min(
    STRONG_PASSWORD_MIN_LENGTH,
    `Password must be at least ${STRONG_PASSWORD_MIN_LENGTH} characters long`
  )
  .max(
    STRONG_PASSWORD_MAX_LENGTH,
    `Password cannot exceed ${STRONG_PASSWORD_MAX_LENGTH} characters`
  )
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/\d/, "Password must contain at least one number")
  .regex(/[^A-Za-z0-9\s]/, "Password must contain at least one special character");

export const adminAccountNameSchema = z
  .string()
  .trim()
  .min(
    ADMIN_ACCOUNT_NAME_MIN_LENGTH,
    `Full name must be between ${ADMIN_ACCOUNT_NAME_MIN_LENGTH} and ${ADMIN_ACCOUNT_NAME_MAX_LENGTH} characters`
  )
  .max(
    ADMIN_ACCOUNT_NAME_MAX_LENGTH,
    `Full name must be between ${ADMIN_ACCOUNT_NAME_MIN_LENGTH} and ${ADMIN_ACCOUNT_NAME_MAX_LENGTH} characters`
  )
  .regex(
    ADMIN_ACCOUNT_NAME_REGEX,
    "Full name must contain only letters, spaces, hyphens, and apostrophes"
  );

export const isValidManagedHrEmail = (value) => {
  const normalized = normalizeEmail(value);
  if (!normalized || normalized.length > 254) return false;

  const parts = normalized.split("@");
  if (parts.length !== 2) return false;

  const [localPart, domain] = parts;
  if (!localPart || localPart.length > 64) return false;
  if (!MANAGED_HR_LOCAL_PART_REGEX.test(localPart)) return false;

  if (!domain || domain.length > 253) return false;
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  if (labels.some((label) => !DOMAIN_LABEL_REGEX.test(label))) return false;

  if (labels[labels.length - 1] !== "com") return false;
  const primaryLabel = labels[labels.length - 2];
  if (primaryLabel.length < 2 || !/^[a-z]/.test(primaryLabel)) return false;

  if (labels.some((label) => label === "gmail") && domain !== "gmail.com") {
    return false;
  }
  if (labels.some((label) => isMisspelledGmailLabel(label))) {
    return false;
  }

  return true;
};

export const optionalText = (fieldName, max = 120) => z.preprocess(
  emptyStringToUndefined,
  z.string().trim().min(1, `${fieldName} cannot be empty`).max(max, `${fieldName} cannot exceed ${max} characters`).optional()
);

export const requiredText = (fieldName, max = 120) => z.preprocess(
  emptyStringToUndefined,
  z.string({ required_error: `${fieldName} is required` }).trim().min(1, `${fieldName} cannot be empty`).max(max, `${fieldName} cannot exceed ${max} characters`)
);

export const normalizeEnum = (value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed.replace(/[\s-]+/g, "_").toUpperCase();
  }
  return value;
};

/** Parse string/boolean query parameters ("true"/"false"/"") into an optional boolean. */
export const optionalBooleanSchema = () =>
  z.preprocess((value) => {
    if (typeof value === "string") {
      const lower = value.trim().toLowerCase();
      if (lower === "true") return true;
      if (lower === "false") return false;
      if (lower === "") return undefined;
    }
    return value;
  }, z.boolean().optional());

/** Parse an optional uppercase enum query parameter, treating "" and "ALL" as omitted. */
export const optionalAllableEnumSchema = (values) =>
  z.preprocess((value) => {
    if (typeof value === "string") {
      const upper = value.trim().toUpperCase();
      return upper === "" || upper === "ALL" ? undefined : upper;
    }
    return value;
  }, z.enum(values).optional());

export const objectIdSchema = z.string().refine((value) => mongoose.Types.ObjectId.isValid(value), {
  message: "Invalid ObjectId",
});

export const strictQueryString = (fieldName, max = 100) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .string({ invalid_type_error: `${fieldName} must be a string` })
      .trim()
      .max(max, `${fieldName} cannot exceed ${max} characters`)
      .optional()
  );

export const strictIntQuery = (
  fieldName,
  { defaultValue, min = 1, max = 100 } = {}
) => {
  const numericUnion = z.union([
    z
      .number({ invalid_type_error: `${fieldName} must be an integer` })
      .int(`${fieldName} must be an integer`)
      .min(min, `${fieldName} must be at least ${min}`)
      .max(max, `${fieldName} cannot exceed ${max}`),
    z
      .string()
      .trim()
      .regex(/^\d+$/, `${fieldName} must be a positive integer`)
      .transform(Number)
      .refine((n) => n >= min && n <= max, {
        message: `${fieldName} must be between ${min} and ${max}`,
      }),
  ]);

  if (defaultValue !== undefined) {
    return z.preprocess(emptyStringToUndefined, numericUnion.optional().default(defaultValue));
  }
  return z.preprocess(emptyStringToUndefined, numericUnion.optional());
};

export const scalarDateQuery = (fieldName, max = 40) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .string({ invalid_type_error: `${fieldName} must be a string` })
      .trim()
      .max(max, `${fieldName} cannot exceed ${max} characters`)
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: `${fieldName} must be a valid date`,
      })
      .optional()
  );

export const parseRequestPart = (schema, key) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => issue.message);
    return next(new ApiError(400, "Validation failed", "VALIDATION_ERROR", errors));
  }

  if (key === "query") req.validatedQuery = result.data;
  else if (key === "params") req.validatedParams = result.data;
  else if (key === "body") req.validatedBody = result.data;
  else req[key] = result.data;

  next();
};

/** Pick only explicitly whitelisted, defined keys from an input object. */
export const pickAllowedFields = (source = {}, allowedFields = []) => {
  if (!source || typeof source !== "object") return {};
  const sanitized = {};
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(source, field) && source[field] !== undefined) {
      sanitized[field] = source[field];
    }
  }
  return sanitized;
};

export const RECRUITER_DESIGNATION_MIN_LENGTH = 2;
export const RECRUITER_DESIGNATION_MAX_LENGTH = 100;
export const RECRUITER_EMPLOYEE_ID_MAX_LENGTH = 50;
export const RECRUITER_DESIGNATION_REGEX = /^[A-Za-z ]+$/;
export const RECRUITER_EMPLOYEE_ID_REGEX = /^[A-Za-z0-9_/-]+$/;

export const RECRUITER_DESIGNATION_ERROR_MESSAGE =
  "Designation must contain only alphabets and spaces (2–100 characters).";
export const RECRUITER_EMPLOYEE_ID_ERROR_MESSAGE =
  "Employee ID must contain only letters, numbers, hyphens, underscores or forward slashes (maximum 50 characters).";

export const optionalRecruiterDesignation = () =>
  z
    .string({ invalid_type_error: "Designation must be a string" })
    .trim()
    .refine(
      (val) =>
        val.length >= RECRUITER_DESIGNATION_MIN_LENGTH &&
        val.length <= RECRUITER_DESIGNATION_MAX_LENGTH &&
        RECRUITER_DESIGNATION_REGEX.test(val),
      RECRUITER_DESIGNATION_ERROR_MESSAGE,
    )
    .optional();

export const optionalRecruiterEmployeeId = () =>
  z
    .string({ invalid_type_error: "Employee ID must be a string" })
    .trim()
    .refine(
      (val) =>
        val === "" ||
        (val.length <= RECRUITER_EMPLOYEE_ID_MAX_LENGTH &&
          RECRUITER_EMPLOYEE_ID_REGEX.test(val)),
      RECRUITER_EMPLOYEE_ID_ERROR_MESSAGE,
    )
    .optional();
