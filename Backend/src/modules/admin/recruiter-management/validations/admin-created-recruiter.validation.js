import { z } from "zod";
import { isStrictEmailSyntax } from "../../../../utils/emailValidation.util.js";
import {
  emptyStringToUndefined,
  optionalRecruiterDesignation,
  optionalRecruiterEmployeeId,
  parseRequestPart,
  strictIntQuery,
  strictQueryString,
} from "../../../../utils/validation.util.js";

const COMPANY_NAME_REGEX = /^(?=.*[a-zA-Z])[a-zA-Z0-9\s.,&'’"()\-/+:!#]+$/;
const PHONE_REGEX = /^[+\d\s()-]{7,20}$/;

const optionalTextField = (label, max = 200) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .string({ invalid_type_error: `${label} must be a string` })
      .trim()
      .max(max, `${label} cannot exceed ${max} characters`)
      .optional(),
  );

const optionalSafeUrl = (label, max = 500) =>
  z.preprocess(
    emptyStringToUndefined,
    z
      .string({ invalid_type_error: `${label} must be a string` })
      .trim()
      .max(max, `${label} cannot exceed ${max} characters`)
      .refine(
        (val) =>
          !val ||
          /^https?:\/\//i.test(val) ||
          !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(val),
        `${label} must use http or https`,
      )
      .optional(),
  );

export const getAdminCreatedRecruitersQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    status: strictQueryString("Status", 50),
    dateRange: strictQueryString("Date range", 20),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  })
  .strict();

export const createAdminCreatedRecruiterSchema = z
  .object({
    firstName: z
      .string({ error: "First name is required" })
      .trim()
      .min(2, "First name must be at least 2 characters")
      .max(50, "First name cannot exceed 50 characters"),

    lastName: z
      .string({ error: "Last name is required" })
      .trim()
      .min(2, "Last name must be at least 2 characters")
      .max(50, "Last name cannot exceed 50 characters"),

    email: z
      .string({ error: "Email address is required" })
      .trim()
      .toLowerCase()
      .min(1, "Email address is required")
      .max(100, "Email address cannot exceed 100 characters")
      .refine((email) => isStrictEmailSyntax(email, { maxLength: 100 }), {
        message: "Please enter a valid email address.",
      }),

    password: z
      .string({ error: "Password is required" })
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password cannot exceed 128 characters"),

    confirmPassword: z
      .string({ error: "Confirm password is required" })
      .min(1, "Confirm password is required"),

    contactNumber: z
      .string({ error: "Contact number is required" })
      .trim()
      .min(7, "Contact number must be at least 7 characters")
      .max(20, "Contact number cannot exceed 20 characters")
      .refine((val) => PHONE_REGEX.test(val) && val.replace(/\D/g, "").length >= 7, {
        message: "Please enter a valid contact number.",
      }),

    whatsappNumber: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .max(20, "WhatsApp number cannot exceed 20 characters")
        .refine(
          (val) => PHONE_REGEX.test(val) && val.replace(/\D/g, "").length >= 7,
          "Please enter a valid WhatsApp number.",
        )
        .optional(),
    ),

    designation: z.preprocess(
      emptyStringToUndefined,
      optionalRecruiterDesignation(),
    ),

    employeeId: optionalRecruiterEmployeeId(),

    linkedinUrl: optionalSafeUrl("LinkedIn profile", 500),

    workLocation: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .min(2, "Work location must be at least 2 characters")
        .max(200, "Work location cannot exceed 200 characters")
        .refine(
          (val) => /[a-zA-Z]/.test(val) && !/^\d+$/.test(val),
          "Work location must contain valid alphabetic characters",
        )
        .optional(),
    ),

    companyName: z
      .string({ error: "Company name is required" })
      .trim()
      .min(2, "Company name must be at least 2 characters")
      .max(100, "Company name cannot exceed 100 characters")
      .refine(
        (val) => COMPANY_NAME_REGEX.test(val),
        "Please enter a valid company name.",
      ),

    companyEmail: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .toLowerCase()
        .max(254, "Official email cannot exceed 254 characters")
        .refine((email) => isStrictEmailSyntax(email), {
          message: "Please enter a valid company email address.",
        })
        .optional(),
    ),

    companySize: optionalTextField("Company size", 50),
    website: optionalSafeUrl("Website URL", 500),
    registrationNumber: optionalTextField("CIN/Registration number", 100),
    headquartersLocation: optionalTextField("Headquarters location", 200),
    fullAddress: optionalTextField("Full company address", 500),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const validateAdminCreatedRecruitersQuery = parseRequestPart(
  getAdminCreatedRecruitersQuerySchema,
  "query",
);

export const validateCreateAdminCreatedRecruiter = parseRequestPart(
  createAdminCreatedRecruiterSchema,
  "body",
);
