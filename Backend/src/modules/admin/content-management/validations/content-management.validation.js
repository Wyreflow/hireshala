
import { z } from "zod";
import { MAX_PLAN_SESSIONS, normalizePlanSessions } from "../../../career-guidance/career-guidance-plans.util.js";
import { PRICING_KEYS } from "../models/pricing-model.model.js";
import { PORTALS, BANNER_TYPES, BANNER_STATUS } from "../models/banner.model.js";
import {
  COMMUNICATION_TYPES,
  AUDIENCE_TYPES,
  COMMUNICATION_STATUS,
} from "../models/platform-communication.model.js";
import {
  emptyStringToUndefined,
  optionalText,
  requiredText,
  normalizeEnum,
  objectIdSchema,
  parseRequestPart,
} from "../../../../utils/validation.util.js";

/* =========================================================================
   BANNERS VALIDATIONS
   ========================================================================= */

const bannerQuerySchema = z.object({
  page: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).default(1)
  ),
  limit: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).max(100).default(10)
  ),
  portal: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(PORTALS)).optional()
  ),
});

const bannerParamsSchema = z.object({
  bannerId: objectIdSchema,
});

const createBannerSchema = z.object({
  title: requiredText("Banner title", 120),
  portal: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(PORTALS), {
      required_error: "Portal is required",
    })
  ),
  type: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(BANNER_TYPES))
      .optional()
      .default(BANNER_TYPES.SINGLE_BANNER)
  ),
  status: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(BANNER_STATUS))
      .optional()
      .default(BANNER_STATUS.ACTIVE)
  ),
  description: optionalText("Description", 500),
  heading: optionalText("Heading", 200),
  subHeading: optionalText("Sub Heading", 500),
  ctaText: optionalText("CTA Text", 100),
  ctaUrl: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(1000).optional()
  ),
  imageUrl: z.preprocess(
    emptyStringToUndefined,
    z.string().url("Invalid image URL").optional()
  ),
  linkUrl: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(1000).optional()
  ),
  order: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().optional().default(0)
  ),
  startDate: z.preprocess(
    emptyStringToUndefined,
    z.coerce.date().optional()
  ),
  endDate: z.preprocess(
    emptyStringToUndefined,
    z.coerce.date().optional()
  ),
});

const updateBannerSchema = createBannerSchema.partial();

export const validateBannerQuery = parseRequestPart(
  bannerQuerySchema,
  "query"
);
export const validateBannerParams = parseRequestPart(
  bannerParamsSchema,
  "params"
);
export const validateCreateBanner = parseRequestPart(
  createBannerSchema,
  "body"
);
export const validateUpdateBanner = parseRequestPart(
  updateBannerSchema,
  "body"
);

/* =========================================================================
   PLATFORM COMMUNICATIONS VALIDATIONS
   ========================================================================= */

const commQuerySchema = z.object({
  page: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).default(1)
  ),
  limit: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().min(1).max(100).default(10)
  ),
  type: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(COMMUNICATION_TYPES)).optional()
  ),
  status: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(COMMUNICATION_STATUS)).optional()
  ),
});

const commParamsSchema = z.object({
  commId: objectIdSchema,
});

const createCommSchema = z.object({
  title: requiredText("Title", 100),
  message: requiredText("Message", 2000),
  type: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(COMMUNICATION_TYPES), {
      required_error: "Type is required",
    })
  ),
  audience: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(AUDIENCE_TYPES), {
      required_error: "Audience is required",
    })
  ),
  category: optionalText("Category", 100),
  attachmentUrl: z.preprocess(
    emptyStringToUndefined,
    z.string().url("Invalid attachment URL").optional()
  ),
  status: z.preprocess(
    normalizeEnum,
    z.enum(Object.values(COMMUNICATION_STATUS))
      .optional()
      .default(COMMUNICATION_STATUS.PUBLISHED)
  ),
});

const updateCommSchema = createCommSchema.partial();

export const validateCommQuery = parseRequestPart(
  commQuerySchema,
  "query"
);
export const validateCommParams = parseRequestPart(
  commParamsSchema,
  "params"
);
export const validateCreateComm = parseRequestPart(
  createCommSchema,
  "body"
);
export const validateUpdateComm = parseRequestPart(
  updateCommSchema,
  "body"
);

/* =========================================================================
   PRICING MODELS VALIDATIONS
   ========================================================================= */

const pricingParamsSchema = z.object({
  pricingId: objectIdSchema,
});

const pricingEditableFields = {
  name: optionalText("Program name", 150),

  description: optionalText("Description", 1000),

  price: z.number().min(0, "Price cannot be negative").optional(),

  discountedPrice: z
    .number()
    .min(0, "Discounted amount cannot be negative")
    .nullable()
    .optional(),

  discountDurationDays: z
    .number()
    .int("Discount duration must be a whole number")
    .positive("Discount duration must be greater than zero")
    .nullable()
    .optional(),

  currency: optionalText("Currency", 10),

  selectionTimeline: z.number()
    .int("Selection timeline must be a whole number")
    .positive("Selection timeline must be greater than zero")
    .optional(),

  programDuration: z.number()
    .int("Program duration must be a whole number")
    .min(1, "Program duration must be at least 1 month")
    .optional(),
    
  registrationCharge: z.number()
  .min(0, "Registration charge cannot be negative")
  .optional(),

  candidateWaitlist: z.number()
  .int("Candidate waitlist must be a whole number")
  .min(0, "Candidate waitlist cannot be negative")
  .optional(),

  deploymentCommitment: z.number()
  .int("Deployment commitment must be a whole number")
  .min(1, "Deployment commitment must be at least 1 day")
  .optional(),

  features: z.array(
    z.string()
      .trim()
      .min(1, "Feature cannot be empty")
      .max(200, "Feature cannot exceed 200 characters")
  )
    .max(20, "Maximum 20 features are allowed")
    .optional(),

  isActive: z.boolean().optional(),

  couponCelebrationEnabled: z.boolean().optional(),

  disabledDescription: optionalText("Disabled description", 500),

  jobPostsPerMonth: z.number().int("Job posts per month must be an integer").min(0).optional(),

  applicationsPerJob: z.number().int("Applications per job must be an integer").min(0).optional(),

  postLiveDuration: z.number().int("Post live duration must be an integer").min(0).optional(),

  visibilityDuration: z.number().int("Visibility duration must be an integer").min(0).optional(),

  reapplyCooldownValue: z
    .number()
    .int("Re-apply cooldown value must be a whole number")
    .min(0, "Re-apply cooldown cannot be negative")
    .max(10000, "Re-apply cooldown cannot exceed 10000")
    .optional(),

  reapplyCooldownUnit: z
    .preprocess(normalizeEnum, z.enum(["DAYS", "HOURS", "MINUTES"]))
    .optional(),

  applicationCapacity: z.string().trim().max(100, "Application capacity cannot exceed 100 characters").optional(),

  plans: z
    .record(z.any())
    .superRefine((plans, ctx) => {
      for (const [planId, plan] of Object.entries(plans)) {
        const sessions = plan?.sessions;
        if (sessions === undefined || sessions === null) continue;

        if (normalizePlanSessions(sessions) === null) {
          ctx.addIssue({
            code: "custom",
            message: `Sessions for ${plan?.label || planId} must be a whole number from 1 to ${MAX_PLAN_SESSIONS}`,
          });
        }
      }
    })
    .optional(),

  candidateType: z.string().trim().max(200, "Candidate type cannot exceed 200 characters").optional(),

  profiles: z
    .array(
      z.object({
        profileName: z
          .string()
          .trim()
          .min(1, "Profile name cannot be empty")
          .max(150, "Profile name cannot exceed 150 characters"),
        locationAndWorkmode: z
          .string()
          .trim()
          .max(400, "Location & workmode cannot exceed 400 characters")
          .optional()
          .default(""),
        description: z
          .string()
          .trim()
          .max(1500, "Profile description cannot exceed 1500 characters")
          .optional()
          .default(""),
        candidateType: z.enum(["FRESHER", "EXPERIENCED", "BOTH"]).optional(),
        isActive: z.boolean().optional(),
      })
    )
    .max(30, "Maximum 30 profiles are allowed")
    .optional(),
};

const createPricingSchema = z
  .object({
    ...pricingEditableFields,
    key: z.preprocess(
      normalizeEnum,
      z.enum(Object.values(PRICING_KEYS), {
        error: "Valid pricing model key is required",
      })
    ),
    name: requiredText("Pricing model name", 150),
    description: requiredText("Pricing model description", 1000),
    price: z.number().min(0, "Price cannot be negative").nullable().optional(),
  })
  .strict();

const updatePricingSchema = z
  .object(pricingEditableFields)
  .superRefine((data, ctx) => {
    if (data.discountedPrice !== undefined && data.discountedPrice !== null) {
      if (data.discountedPrice <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["discountedPrice"],
          message: "Discounted amount must be greater than zero",
        });
      }
      if (
        data.price !== undefined &&
        data.price !== null &&
        data.discountedPrice >= data.price
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["discountedPrice"],
          message: "Discounted amount must be less than actual amount",
        });
      }
    }

    if (
      data.discountedPrice === null &&
      data.discountDurationDays !== undefined &&
      data.discountDurationDays !== null
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["discountDurationDays"],
        message: "Enter a discounted amount before setting discount duration",
      });
    }
  });

export const validatePricingParams = parseRequestPart(
  pricingParamsSchema,
  "params"
);

export const validateCreatePricing = parseRequestPart(
  createPricingSchema,
  "body"
);

export const validateUpdatePricing = parseRequestPart(
  updatePricingSchema,
  "body"
);
