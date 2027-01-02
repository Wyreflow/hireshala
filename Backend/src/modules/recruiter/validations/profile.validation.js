import mongoose from "mongoose";
import { z } from "zod";
import {
  governmentIdZodFields,
  refineGovernmentIdPayload,
} from "../helper/governmentId.helper.js";
import {
  optionalRecruiterDesignation,
  optionalRecruiterEmployeeId,
} from "../../../utils/validation.util.js";

const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
};

export const updateRecruiterProfileSchema = z
  .object({
    firstName: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(2, "First name must be at least 2 characters").max(50).optional(),
    ),

    lastName: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(2, "Last name must be at least 2 characters").max(50).optional(),
    ),

    companyName: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(2, "Company name must be at least 2 characters").max(100).optional(),
    ),

    companyId: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .refine(
          (val) => !val || mongoose.Types.ObjectId.isValid(val),
          "Invalid Company Id",
        )
        .optional()
        .nullable(),
    ),

    companyEmail: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().email("Please enter a valid company email").optional(),
    ),

    personalEmail: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().email("Please enter a valid personal email").optional(),
    ),

    contactNumber: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    contactNo: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    whatsappNumber: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    whatsappNo: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    linkedinUrl: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    linkedInUrl: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional(),
    ),

    designation: optionalRecruiterDesignation(),

    employeeId: optionalRecruiterEmployeeId(),

    workLocation: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .max(200)
        .refine(
          (val) => /[a-zA-Z]/.test(val) && !/^\d+$/.test(val),
          "Work Location must contain valid alphabetic characters and cannot be numbers only",
        )
        .optional(),
    ),

    ...governmentIdZodFields,

    joiningDate: z.preprocess(
      emptyStringToUndefined,
      z.coerce.date().optional(),
    ),
  })
  .superRefine(refineGovernmentIdPayload);