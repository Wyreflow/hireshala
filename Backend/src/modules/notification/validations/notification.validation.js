import mongoose from "mongoose";
import { z } from "zod";

import ApiError from "../../../utils/apiError.util.js";
import { NOTIFICATION_TYPES } from "../models/notification.model.js";

const objectIdSchema = z
  .string()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), "Invalid notification id");

const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }

  return value;
};

export const notificationIdParamSchema = z.object({
  id: objectIdSchema,
});

export const notificationQuerySchema = z.object({
  page: z.preprocess(
    emptyStringToUndefined,
    z
      .coerce
      .number()
      .int("Page must be an integer")
      .min(1, "Page must be at least 1")
      .default(1)
  ),

  limit: z.preprocess(
    emptyStringToUndefined,
    z
      .coerce
      .number()
      .int("Limit must be an integer")
      .min(1, "Limit must be at least 1")
      .max(100, "Limit cannot exceed 100")
      .default(20)
  ),

  isRead: z.preprocess(
    emptyStringToUndefined,
    z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional()
  ),

  type: z.preprocess(
    emptyStringToUndefined,
    z
      .enum(Object.values(NOTIFICATION_TYPES))
      .optional()
  ),
}).transform((query) => Object.fromEntries(
  Object.entries(query).filter(([, value]) => value !== undefined)
));

export const createNotificationSchema = z.object({
  recipient: objectIdSchema,

  title: z
    .string()
    .trim()
    .min(1, "Notification title is required")
    .max(120, "Notification title cannot exceed 120 characters"),

  message: z
    .string()
    .trim()
    .min(1, "Notification message is required")
    .max(500, "Notification message cannot exceed 500 characters"),

  type: z.enum(Object.values(NOTIFICATION_TYPES)),

  metadata: z
    .record(z.string(), z.any())
    .optional(),
});

const parseRequestPart = (schema, key) => (req, res, next) => {
  const result = schema.safeParse(req[key]);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => issue.message);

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

export const validateNotificationParams = parseRequestPart(
  notificationIdParamSchema,
  "params"
);

export const validateNotificationQuery = parseRequestPart(
  notificationQuerySchema,
  "query"
);

export const validateCreateNotificationBody = parseRequestPart(
  createNotificationSchema,
  "body"
);
