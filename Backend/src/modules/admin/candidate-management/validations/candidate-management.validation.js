import { z } from "zod";
import {
  emptyStringToUndefined,
  parseRequestPart,
} from "../../../../utils/validation.util.js";

const strictQueryString = (fieldName, max = 100) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .string({ invalid_type_error: `${fieldName} must be a string` })
      .trim()
      .max(max, `${fieldName} cannot exceed ${max} characters`)
      .optional(),
  );

const scalarDateQuery = (fieldName) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .string({ invalid_type_error: `${fieldName} must be a string` })
      .trim()
      .max(40, `${fieldName} cannot exceed 40 characters`)
      .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: `${fieldName} must be a valid date`,
      })
      .optional(),
  );

const intRangeQuery = (fieldName, { defaultValue, min = 1, max = 1000 }) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .union([
        z
          .number()
          .int(`${fieldName} must be an integer`)
          .min(min, `${fieldName} must be at least ${min}`)
          .max(max, `${fieldName} cannot exceed ${max}`),
        z
          .string()
          .regex(/^\d+$/, `${fieldName} must be a valid integer`)
          .transform(Number)
          .refine((n) => n >= min && n <= max, {
            message: `${fieldName} must be between ${min} and ${max}`,
          }),
      ])
      .optional()
      .default(defaultValue),
  );

export const PERIOD_VALUES = [
  "today",
  "yesterday",
  "this_week",
  "this_month",
  "this_year",
  "last_month",
  "last_3_months",
  "custom",
  "all",
];

const periodQuery = z.preprocess(
  emptyStringToUndefined,
  z.enum(PERIOD_VALUES).optional(),
);

export const candidateStatsQuerySchema = z
  .object({
    period: periodQuery,
    startDate: scalarDateQuery("startDate"),
    endDate: scalarDateQuery("endDate"),
  })
  .strict();

const studentFilterShape = {
  period: periodQuery,
  startDate: scalarDateQuery("startDate"),
  endDate: scalarDateQuery("endDate"),
  search: strictQueryString("Search", 100),
  gender: strictQueryString("Gender", 50),
  passingYear: z.preprocess(
    emptyStringToUndefined,
    z
      .union([
        z.literal("All Years"),
        z.literal("all"),
        z.number().int().min(1950).max(2100),
        z.string().regex(/^\d{4}$/, "Passing year must be a 4-digit year"),
      ])
      .optional(),
  ),
  lookingFor: strictQueryString("Looking For", 60),
  profileStatus: z.preprocess(
    emptyStringToUndefined,
    z
      .union([
        z.boolean(),
        z.enum([
          "All",
          "all",
          "Complete",
          "complete",
          "Incomplete",
          "incomplete",
          "true",
          "false",
        ]),
      ])
      .optional(),
  ),
  program: strictQueryString("Program", 100),
  currentState: strictQueryString("Current State", 100),
  birthplaceState: strictQueryString("Birthplace State", 100),
  collegeState: strictQueryString("College State", 100),
  degree: strictQueryString("Degree", 100),
  tenthPercentage: strictQueryString("10th Percentage", 50),
  twelfthPercentage: strictQueryString("12th Percentage", 50),
  totalExp: z.preprocess(
    emptyStringToUndefined,
    z.union([z.number().min(0).max(80), z.string().trim().max(50)]).optional(),
  ),
  internshipExp: z.preprocess(
    emptyStringToUndefined,
    z.union([z.number().min(0).max(80), z.string().trim().max(50)]).optional(),
  ),
  fullTimeExp: z.preprocess(
    emptyStringToUndefined,
    z.union([z.number().min(0).max(80), z.string().trim().max(50)]).optional(),
  ),
  openToWork: z.preprocess(
    emptyStringToUndefined,
    z
      .union([
        z.boolean(),
        z.enum(["All", "all", "Yes", "yes", "No", "no", "true", "false"]),
      ])
      .optional(),
  ),
  lastLoginStartDate: scalarDateQuery("lastLoginStartDate"),
  lastLoginEndDate: scalarDateQuery("lastLoginEndDate"),
  recentLogin: z.preprocess(
    emptyStringToUndefined,
    z.union([z.number().int().min(1).max(3650), z.string().trim().max(40)]).optional(),
  ),
};

export const candidateStudentsQuerySchema = z
  .object({
    ...studentFilterShape,
    createdAtOrder: z.enum(["asc", "desc"]).optional(),
    page: intRangeQuery("page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: intRangeQuery("limit", { defaultValue: 10, min: 1, max: 1000 }),
  })
  .strict();

export const candidateStudentsExportQuerySchema = z
  .object({
    ...studentFilterShape,
    page: intRangeQuery("page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: intRangeQuery("limit", { defaultValue: 100, min: 1, max: 1000 }),
    format: z.preprocess(
      (val) => {
        const cleaned = emptyStringToUndefined(val);
        return typeof cleaned === "string" ? cleaned.trim().toLowerCase() : cleaned;
      },
      z
        .enum(["csv", "xlsx", "excel"], {
          error: "Format must be csv, xlsx, or excel",
        })
        .optional(),
    ),
  })
  .strict();

export const updateStudentParamsSchema = z
  .object({
    id: z.string().trim().min(1, "Student identifier is required").max(64),
  })
  .strict();

const scalarOrNullString = (max = 200) =>
  z.union([z.string().trim().max(max), z.null()]).optional();

const feedbackObjectIdQuery = z.preprocess(
  (value) => {
    if (value === null || (typeof value === "string" && value.trim() === "")) {
      return undefined;
    }
    return value;
  },
  z
    .string()
    .trim()
    .regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId")
    .transform((value) => value.toLowerCase())
    .optional(),
);

const feedbackEmail = z.preprocess(
  (value) => {
    if (value === null || (typeof value === "string" && value.trim() === "")) {
      return undefined;
    }
    return value;
  },
  z.string().trim().max(254).optional(),
);

export const candidateFeedbackQuerySchema = z
  .object({
    candidateId: feedbackObjectIdQuery,
    userId: feedbackObjectIdQuery,
    email: feedbackEmail,
  })
  .strict();

export const updateCandidateFeedbackBodySchema = z
  .object({
    candidateId: feedbackObjectIdQuery,
    userId: feedbackObjectIdQuery,
    email: feedbackEmail,
    feedbackNotes: z.union([
      z.string().trim().max(2000),
      z.null(),
    ]).optional(),
  })
  .passthrough();

export const updateStudentBodySchema = z
  .object({
    firstName: z.string().trim().max(100).optional(),
    lastName: z.string().trim().max(100).optional(),
    name: z.string().trim().max(200).optional(),
    email: z.string().trim().email("Valid email is required").max(254).optional(),
    gender: z.string().trim().max(50).optional(),
    dob: scalarOrNullString(40),
    dateOfBirth: scalarOrNullString(40),
    mobileNo: scalarOrNullString(20),
    contactNumber: scalarOrNullString(20),
    phone: scalarOrNullString(20),
    birthplaceState: z.string().trim().max(100).optional(),
    currentCity: z.string().trim().max(100).optional(),
    currentState: z.string().trim().max(100).optional(),
    address: z.string().trim().max(500).optional(),
    collegeName: z.string().trim().max(200).optional(),
    collegeState: z.string().trim().max(100).optional(),
    degree: z.string().trim().max(120).optional(),
    currentAcademicYear: z.string().trim().max(50).optional(),
    passingYear: z.union([z.number().int().min(1950).max(2100), z.string().trim().max(10), z.null()]).optional(),
    tenthPercentage: z.string().trim().max(50).optional(),
    twelfthPercentage: z.string().trim().max(50).optional(),
    workingExperience: scalarOrNullString(100),
    totalExperience: scalarOrNullString(100),
    totalExp: z.union([z.number().min(0).max(80), z.string().trim().max(100), z.null()]).optional(),
    internshipExp: z.union([z.boolean(), z.string().trim().max(20)]).optional(),
    fullTimeExp: z.union([z.boolean(), z.string().trim().max(20)]).optional(),
    experience: z
      .object({
        workingExperience: scalarOrNullString(100),
        totalExperience: scalarOrNullString(100),
        hasInternshipExperience: z.union([z.boolean(), z.string().trim().max(20)]).optional(),
        hasFullTimeExperience: z.union([z.boolean(), z.string().trim().max(20)]).optional(),
      })
      .strict()
      .optional(),
    whichRoleLookingFor: z.union([z.array(z.string().trim().max(100)), z.string().trim().max(500)]).optional(),
    opportunities: z.union([z.array(z.string().trim().max(100)), z.string().trim().max(500)]).optional(),
    workMode: z.string().trim().max(60).optional(),
    availability: z.string().trim().max(60).optional(),
    openToWork: z.union([z.boolean(), z.string().trim().max(20)]).optional(),
    resumeUrl: z.string().trim().max(1000).optional(),
    resume: z
      .object({
        url: z.string().trim().max(1000).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const validateCandidateStatsQuery = parseRequestPart(
  candidateStatsQuerySchema,
  "query",
);

export const validateCandidateStudentsQuery = parseRequestPart(
  candidateStudentsQuerySchema,
  "query",
);

export const validateCandidateStudentsExportQuery = parseRequestPart(
  candidateStudentsExportQuerySchema,
  "query",
);

export const validateUpdateStudentParams = parseRequestPart(
  updateStudentParamsSchema,
  "params",
);

export const validateUpdateStudentBody = parseRequestPart(
  updateStudentBodySchema,
  "body",
);

export const validateCandidateFeedbackQuery = parseRequestPart(
  candidateFeedbackQuerySchema,
  "query",
);

export const validateUpdateCandidateFeedbackBody = parseRequestPart(
  updateCandidateFeedbackBodySchema,
  "body",
);
