import { z } from "zod";
import {
  objectIdSchema,
  optionalText,
  parseRequestPart,
  requiredText,
  strictQueryString,
  strictIntQuery,
} from "../../../../utils/validation.util.js";

const SUBSCRIPTION_STATUSES = ["ACTIVE", "EXPIRED", "CANCELLED", "PENDING"];

export const getSubscriptionsQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    status: strictQueryString("Status", 50),
    planName: strictQueryString("Plan name", 100),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  })
  .strict();

export const subscriptionIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

const subscriptionEditableFields = {
  userName: optionalText("User name", 120),
  userEmail: z.string().trim().email("Valid email is required").max(254).optional(),
  userMobile: z.string().trim().max(20).optional(),
  planName: optionalText("Plan name", 120),
  planDuration: optionalText("Plan duration", 60),
  price: z.coerce.number().min(0).optional(),
  currency: optionalText("Currency", 10),
  startDate: z.coerce.date().optional(),
  expiryDate: z.coerce.date().optional(),
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  assignedMentor: z.string().trim().max(120).optional(),
  goals: z.string().trim().max(1000).optional(),
  college: z.string().trim().max(200).optional(),
  branch: z.string().trim().max(120).optional(),
  degree: z.string().trim().max(120).optional(),
  yearOfPassing: z.string().trim().max(20).optional(),
};

export const createSubscriptionBodySchema = z
  .object({
    ...subscriptionEditableFields,
    userId: objectIdSchema.nullable().optional(),
    userName: requiredText("User name", 120),
    userEmail: z.string().trim().email("Valid email is required").max(254),
    planName: requiredText("Plan name", 120),
    price: z.coerce.number().min(0).default(0),
    nextSession: z.string().trim().max(120).optional(),
  })
  .strict();

export const updateSubscriptionBodySchema = z
  .object(subscriptionEditableFields)
  .strict();

export const validateSubscriptionsQuery = parseRequestPart(
  getSubscriptionsQuerySchema,
  "query"
);
export const validateSubscriptionParams = parseRequestPart(
  subscriptionIdParamsSchema,
  "params"
);
export const validateCreateSubscription = parseRequestPart(
  createSubscriptionBodySchema,
  "body"
);
export const validateUpdateSubscription = parseRequestPart(
  updateSubscriptionBodySchema,
  "body"
);
