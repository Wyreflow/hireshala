import { z } from "zod";
import {
  parseRequestPart,
  strictQueryString,
  strictIntQuery,
  optionalRecruiterDesignation,
  optionalRecruiterEmployeeId,
} from "../../../../utils/validation.util.js";

export const getManagedHrAccountsQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    status: strictQueryString("Status", 50),
  })
  .strict();

export const getRecruiterPlansQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    filter: strictQueryString("Filter", 50),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  })
  .strict();

const optionalCompanyText = (label, max = 200) =>
  z
    .string({ invalid_type_error: `${label} must be a string` })
    .trim()
    .max(max, `${label} cannot exceed ${max} characters`)
    .optional();

const optionalSafeUrl = (label, max = 500) =>
  z
    .string({ invalid_type_error: `${label} must be a string` })
    .trim()
    .max(max, `${label} cannot exceed ${max} characters`)
    .refine(
      (val) => !val || /^https?:\/\//i.test(val) || !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(val),
      `${label} must use http or https`
    )
    .optional();

export const updateRecruiterCompanySchema = z
  .object({
    organizationName: z
      .string({ invalid_type_error: "Company name must be a string" })
      .trim()
      .min(1, "Company name is required")
      .max(200, "Company name cannot exceed 200 characters"),
    officialEmail: z
      .string({ invalid_type_error: "Official email must be a string" })
      .trim()
      .email("Invalid official email")
      .max(254, "Official email cannot exceed 254 characters"),
    contactNumber: optionalCompanyText("Contact number", 30),
    whatsappNumber: optionalCompanyText("WhatsApp number", 30),
    website: optionalSafeUrl("Website URL"),
    linkedin: optionalSafeUrl("LinkedIn URL"),
    instagram: optionalSafeUrl("Instagram URL"),
    registrationNumber: optionalCompanyText("Registration number", 100),
    cinNumber: optionalCompanyText("CIN number", 100),
    yearFounded: optionalCompanyText("Year founded", 20),
    companySize: optionalCompanyText("Company size", 100),
    headquartersLocation: optionalCompanyText("Headquarters", 200),
    fullAddress: optionalCompanyText("Full company address", 500),
  })
  .strict();

export const validateManagedHrAccountsQuery = parseRequestPart(
  getManagedHrAccountsQuerySchema,
  "query"
);

export const validateRecruiterPlansQuery = parseRequestPart(
  getRecruiterPlansQuerySchema,
  "query"
);

export const validateUpdateRecruiterCompany = parseRequestPart(
  updateRecruiterCompanySchema,
  "body"
);

const optionalProfileEmail = z
  .string({ invalid_type_error: "Work email must be a string" })
  .trim()
  .max(254, "Work email cannot exceed 254 characters")
  .refine(
    (val) => !val || /^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]+$/.test(val),
    "Invalid work email"
  )
  .optional();

export const updateRecruiterProfileSchema = z
  .object({
    firstName: optionalCompanyText("First name", 100),
    lastName: optionalCompanyText("Last name", 100),
    personalEmail: optionalProfileEmail,
    contactNumber: optionalCompanyText("Phone number", 30),
    whatsappNumber: optionalCompanyText("WhatsApp number", 30),
    designation: optionalRecruiterDesignation(),
    employeeId: optionalRecruiterEmployeeId(),
    workLocation: optionalCompanyText("Work location", 200),
    linkedinUrl: optionalSafeUrl("LinkedIn URL"),
  })
  .strict();

export const validateUpdateRecruiterProfile = parseRequestPart(
  updateRecruiterProfileSchema,
  "body"
);
