import mongoose from "mongoose";
import { z } from "zod";
import { Status } from "../models/interview.model.js";

const objectIdSchema = z
  .string()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: "Invalid ObjectId.",
  });

export const scheduleInterviewSchema = z.object({
  body: z
    .object({
      applicationId: objectIdSchema,
      scheduledAt: z.coerce.date({
        errorMap: (issue, { defaultError }) => ({
          message:
            issue.code === "invalid_type"
              ? "Scheduled date is required."
              : defaultError,
        }),
      }),
      interviewType: z.enum(["PHONE", "VIDEO", "ONSITE", "TECHNICAL", "HR"]).optional(),
      durationMinutes: z.coerce.number().int().min(10).max(240).optional(),
      meetingLink: z.string().trim().max(2048).optional(),
      location: z.string().trim().max(300).optional(),
      notes: z.string().trim().max(2000).optional(),
      timezone: z.string().trim().max(100).optional(),
    })
    .refine((data) => data.scheduledAt.getTime() > Date.now(), {
      message: "Scheduled date cannot be in the past.",
      path: ["scheduledAt"], // Associates the error directly with the field
    }),
});

export const updateInterviewSchema = z.object({
  params: z.object({
    interviewId: objectIdSchema,
  }),

  body: z
    .object({
      scheduledAt: z.coerce.date().optional(),
      interviewType: z.enum(["PHONE", "VIDEO", "ONSITE", "TECHNICAL", "HR"]).optional(),
      durationMinutes: z.coerce.number().int().min(10).max(240).optional(),
      meetingLink: z.string().trim().max(2048).optional(),
      location: z.string().trim().max(300).optional(),
      notes: z.string().trim().max(2000).optional(),
      timezone: z.string().trim().max(100).optional(),
      status: z.enum(Object.values(Status)).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      message: "At least one field must be provided.",
    }),
});

export const interviewIdSchema = z.object({
  params: z.object({
    interviewId: objectIdSchema,
  }),
});

export const interviewListSchema = z.object({
  query: z.object({
    status: z.enum(Object.values(Status)).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

const formatZodIssues = (issues = []) =>
  issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));

const createValidator = (schema) => (req, res, next) => {
  const result = schema.safeParse(req);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      statusCode: 400,
      message: "Validation failed.",
      code: "VALIDATION_ERROR",
      errors: formatZodIssues(result.error.issues),
    });
  }

  if (result.data.body) req.body = result.data.body;
  if (result.data.params) req.params = result.data.params;
  if (result.data.query) req.validatedQuery = result.data.query;

  next();
};

export const scheuleInterviewValidation = createValidator(scheduleInterviewSchema);

export const updateInterviewValidation = createValidator(updateInterviewSchema);

export const interviewIdValidation = createValidator(interviewIdSchema);

export const interviewListValidation = createValidator(interviewListSchema);
