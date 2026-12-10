import { z } from "zod";
import mongoose from "mongoose";
import ApiError from "./apiError.util.js";

export const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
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

export const objectIdSchema = z.string().refine((value) => mongoose.Types.ObjectId.isValid(value), {
  message: "Invalid ObjectId",
});

export const EMAIL_SYNTAX_REGEX =
  /^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

/** Validates standard email syntax (local part <= 64, total <= 254, valid domain labels & alphabetic TLD). */
export const isValidEmailSyntax = (value) => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 254) return false;
  const [localPart] = trimmed.split("@");
  return Boolean(localPart && localPart.length <= 64 && EMAIL_SYNTAX_REGEX.test(trimmed));
};

/** Reusable Zod email field schema that trims whitespace, lowercases, and enforces valid email syntax. */
export const validEmailSchema = (message = "Enter a valid email address") =>
  z
    .string({ error: message })
    .trim()
    .toLowerCase()
    .max(254, message)
    .pipe(z.email(message))
    .refine(isValidEmailSyntax, message);

export const parseRequestPart = (schema, key) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => issue.message);
    return next(new ApiError(400, "Validation failed", errors));
  }

  if (key === "query") req.validatedQuery = result.data;
  else if (key === "params") req.validatedParams = result.data;
  else if (key === "body") req.validatedBody = result.data;
  else req[key] = result.data;

  next();
};
