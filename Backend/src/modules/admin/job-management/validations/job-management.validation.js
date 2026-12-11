import { z } from "zod";
import { JOB_STATUS , JOB_WORK_MODES } from "../../../job/models/job.model.js";
import mongoose from "mongoose";
import ApiError from "../../../../utils/apiError.util.js"

const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
};

const optionalText = (fieldName, max = 120) => z.preprocess(
  emptyStringToUndefined,
  z.string().trim().min(1, `${fieldName} cannot be empty`).max(max, `${fieldName} cannot exceed ${max} characters`).optional()
);

const normalizeEnum = (value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const upper = trimmed.replace(/[\s-]+/g, "_").toUpperCase();
    if (upper === "APPROVED" || upper === "LIVE") return JOB_STATUS.PUBLISHED;
    return upper;
  }

  return value;
};




const jobQuerySchema = z.object({
    page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
    limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(100).default(10)),
    search: optionalText("Search", 100),
    workMode: z.preprocess(normalizeEnum, z.enum(Object.values(JOB_WORK_MODES)).optional()),
    status: z.preprocess(normalizeEnum, z.enum(Object.values(JOB_STATUS)).optional()),
});

const objectIdSchema = z.string().refine((value) => mongoose.Types.ObjectId.isValid(value), {
  message: "Invalid ObjectId",
});

const jobIdSchema = z.object({
  jobId: objectIdSchema,
});

const updateJobStatusSchema = z.object({
  status: z.preprocess(normalizeEnum, z.enum([JOB_STATUS.PUBLISHED, JOB_STATUS.REJECTED , JOB_STATUS.CLOSED, JOB_STATUS.ON_HOLD]))
})

const deleteJobBodySchema = z.object({
  reason: z
    .string({ error: "Deletion reason is required" })
    .trim()
    .min(5, "Deletion reason must be at least 5 characters")
    .max(500, "Deletion reason cannot exceed 500 characters"),
});

const parseRequestPart = (schema, key) => (req, res, next) => {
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
}



export const validateJobQuery = parseRequestPart(jobQuerySchema, "query");
export const validateJobParams = parseRequestPart(jobIdSchema, "params");
export const validateJobBody = parseRequestPart(updateJobStatusSchema, "body");
export const validateDeleteJobBody = parseRequestPart(deleteJobBodySchema, "body");