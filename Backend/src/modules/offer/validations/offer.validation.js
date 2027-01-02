import mongoose from "mongoose";
import { z } from "zod";

import ApiError from "../../../utils/apiError.util.js";
import {
  COMPENSATION_TYPES,
  OFFER_STATUSES,
  OFFER_TYPES,
} from "../models/offer.model.js";

const emptyStringToUndefined = (value) =>
   {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
};

const normalizeEnum = (value) => 
  {
  if (typeof value === "string")
     {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed.replace(/[\s-]+/g, "_").toUpperCase();
  }

  return value;
};

const normalizeOfferFilter = (value) => {
  const normalized = normalizeEnum(value);
  const aliases = {
    ALL: undefined,
    JOBS: OFFER_TYPES.JOB,
    INTERNSHIPS: OFFER_TYPES.INTERNSHIP,
    ONHOLD: OFFER_STATUSES.ON_HOLD,
  };

  return Object.hasOwn(aliases, normalized) ? aliases[normalized] : normalized;
};
const objectIdSchema = z.string().refine((value) => 
  mongoose.Types.ObjectId.isValid(value), 
{
  message: "Invalid ObjectId",
});

const offerFilterValues = [...Object.values(OFFER_STATUSES),
   ...Object.values(OFFER_TYPES)];

const optionalText = (fieldName, max = 120) => 
  z.preprocess(
  emptyStringToUndefined,
  z.string().trim().min(1, 
  `${fieldName} cannot be empty`).max(max, `${fieldName} 
    cannot exceed ${max} characters`).optional()
);

const parseRequestPart = (schema, key) => (req, res, next) =>
 {
  const result = schema.safeParse(req[key]);

  if (!result.success) 
    {
    const errors = result.error.issues.map((issue) => issue.message);
    return next(new ApiError(400, "Validation failed", "VALIDATION_ERROR", errors));
  }

  if (key === "query") req.validatedQuery = result.data;
  else if (key === "params") req.validatedParams = result.data;
  else if (key === "body") req.validatedBody = result.data;
  else req[key] = result.data;

  next();
};

const querySchema = z.object({
  page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(100).default(10)),
  search: optionalText("Search", 100),
  
  status: z.preprocess(normalizeEnum, z.enum(Object.values(OFFER_STATUSES)).optional()),
  offerType: z.preprocess(normalizeEnum, z.enum(Object.values(OFFER_TYPES)).optional()),
  // Restrict shortcut filters to known offer status/type values after normalization.
  filter: z.preprocess(normalizeOfferFilter, z.enum(offerFilterValues).optional()),
  sortBy: z.enum(["createdAt", "candidateName", "role", "department", "compensation", 
  "targetDoj", "status"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
})
.transform((query) =>
   Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined)));

const offerIdParamsSchema = z.object({
  offerId: objectIdSchema,
});

const candidateParamsSchema = z.object({
  candidateId: objectIdSchema,
});

const sendOfferBodySchema = z.object({
  offerType: z.preprocess(normalizeEnum, z.enum(Object.values(OFFER_TYPES))),
  jobId: objectIdSchema.nullable().optional(),
  internshipId: objectIdSchema.nullable().optional(),
  
  candidateName: optionalText("Candidate name", 120),
  candidateEmail: z.preprocess(emptyStringToUndefined,
    z.string().trim().max(160).pipe(z.email()).optional()),
  
  role: optionalText("Role", 120),
  department: optionalText("Department", 100),
  compensation: z.coerce.number().min(0).optional(),
  compensationType: z.preprocess(normalizeEnum, 
  z.enum(Object.values(COMPENSATION_TYPES)).optional()),
  targetDoj: z.coerce.date(),
  
  companyName: optionalText("Company name", 120),
  sendEmail: z.boolean().default(true),
  
  deliverEmail: z.boolean().optional(),
  
  emailSubject: optionalText("Email subject", 180),
  metadata: z.record(z.string(), z.any()).optional(),
}).superRefine((data, ctx) => 
  {
 
    if (data.offerType === OFFER_TYPES.JOB) {
      if (!data.jobId) {
        ctx.addIssue({
          code: "custom",
          path: ["jobId"],
          message: "jobId or complete job offer details are required",
        });
      }
      if (data.internshipId) {
        ctx.addIssue({
          code: "custom",
          path: ["internshipId"],
          message: "internshipId cannot be provided for job offers",
        });
      }
    }

  if (data.offerType === OFFER_TYPES.INTERNSHIP) {
    if (!data.internshipId) {
      ctx.addIssue({
        code: "custom",
        path: ["internshipId"],
        message: "internshipId or complete internship offer details are required",
      });
    }
    if (data.jobId) {
      ctx.addIssue({
        code: "custom",
        path: ["jobId"],
        message: "jobId cannot be provided for internship offers",
      });
    }
  }
});

const updateStatusBodySchema = z.object({
  status: z.preprocess(normalizeEnum, z.enum(Object.values(OFFER_STATUSES))),
  reason: optionalText("Reason", 500),
});

export { querySchema as offerQuerySchema, sendOfferBodySchema };

export const validateOfferQuery = parseRequestPart(querySchema, "query");
export const validateOfferParams = parseRequestPart(offerIdParamsSchema, "params");
export const validateSendOfferParams = parseRequestPart(candidateParamsSchema, "params");
export const validateSendOfferBody = parseRequestPart(sendOfferBodySchema, "body");
export const validateUpdateOfferStatusBody = parseRequestPart(updateStatusBodySchema, "body");


