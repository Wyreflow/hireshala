import { z } from "zod";
import mongoose from "mongoose";
import {Status} from "../models/application.model.js";
import {
  emptyStringToUndefined,
  strictQueryString,
  strictIntQuery,
} from "../../../utils/validation.util.js";

const objectId = z.string().refine((value) => mongoose.Types.ObjectId.isValid(value), "Invalid ObjectId");
export const createApplicationSchema = z.object({

  applicationType: z.enum([
    "JOB",
    "INTERNSHIP"
  ]),

  jobId: objectId.optional(),

  internshipId: objectId.optional(),
  resumeId: z.any().optional(),

  resume: z.union([
    z.string().trim(),
    z.object({
      url: z.string().trim(),
      fileName: z.string().optional(),
      fileType: z.string().optional(),
      publicId: z.string().optional(),
    }).passthrough(),
  ]).optional(),

  resumeUrl: z.string().trim().optional(),
}).refine(
  (data)=>{

    if(data.applicationType === "JOB") return !!data.jobId && !data.internshipId;

    if(data.applicationType === "INTERNSHIP") return !!data.internshipId && !data.jobId;

    return false;

  },
  {
    message: "Provide only the matching jobId or internshipId for the application type",
  }
);


export const getRecruiterApplicationStatsSchema = z
  .object({
    jobId: z.preprocess(emptyStringToUndefined, objectId.optional()),
    internshipId: z.preprocess(emptyStringToUndefined, objectId.optional()),
    applicationType: z.preprocess(
      emptyStringToUndefined,
      z.enum(["JOB", "INTERNSHIP"]).optional(),
    ),
    type: z.preprocess(
      emptyStringToUndefined,
      z.enum(["JOB", "INTERNSHIP"]).optional(),
    ),
  })
  .strict();

export const getRecruiterApplicationsSchema = z.object({
  query: z
    .object({
      type: z.preprocess(
        emptyStringToUndefined,
        z.enum(["JOB", "INTERNSHIP"]).optional(),
      ),
      applicationType: z.preprocess(
        emptyStringToUndefined,
        z.enum(["JOB", "INTERNSHIP"]).optional(),
      ),
      page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
      limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
      status: strictQueryString("Status", 50),
      search: strictQueryString("Search", 100),
      jobId: strictQueryString("Job ID", 100),
      job: strictQueryString("Job", 100),
    })
    .strict(),
});

export const getCandidateApplicationsSchema = z.object({

  query: z.object({

    type: z.enum([
      "JOB",
      "INTERNSHIP"
    ]).optional(),

    page: z.preprocess(
      (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
      z.coerce.number().int().min(1).default(1),
    ),

    limit: z.preprocess(
      (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
      z.coerce.number().int().min(1).max(100).default(10),
    ),

  }),

});


export const getApplicationByIdSchema = z.object({

  params: z.object({

    applicationId: z.string(),

  }),

});

const normalizeApplicationStatus = (val) => {
  if (typeof val !== "string") return val;
  const upper = val.trim().toUpperCase().replace(/\s+/g, "_");
  if (upper === "HIRED") return "JOINED";
  if (upper === "PENDING_INTERVIEW") return "INTERVIEW_SCHEDULED";
  return upper;
};

export const updateApplicationStatusSchema = z.object({
  params: z
    .object({
      applicationId: z.string().optional(),
      id: z.string().optional(),
    })
    .passthrough(),

  body: z
    .object({
      status: z.preprocess(
        normalizeApplicationStatus,
        z.enum(Object.values(Status)).or(z.string()),
      ),
      note: z.string().trim().max(1000).optional(),
      joiningDate: z.coerce.date().optional(),
      workMode: z.string().trim().max(50).optional(),
      joiningWorkMode: z.string().trim().max(50).optional(),
    })
    .refine(
      (data) => Object.values(Status).includes(data.status),
      { message: "Invalid status value", path: ["status"] },
    )
    .passthrough(),
});


export const getCandidateProfileSchema = z.object({

  params: z.object({

    applicationId: z.string(),

  }),

});

const parseQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query);
  if (!result.success) {
    return res.status(400).json({ success: false, message: "Validation failed", errors: result.error.issues });
  }
  req.validatedQuery = result.data;
  next();
};

export const validateRecruiterApplicationStatsQuery = parseQuery(getRecruiterApplicationStatsSchema);
export const validateRecruiterApplicationsQuery = parseQuery(getRecruiterApplicationsSchema.shape.query);
export const validateCandidateApplicationsQuery = parseQuery(getCandidateApplicationsSchema.shape.query);
export const validateApplicationStatusBody = (req, res, next) => {
  const result = updateApplicationStatusSchema.shape.body.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ success: false, message: "Validation failed", errors: result.error.issues });
  }
  req.body = result.data;
  next();
};
