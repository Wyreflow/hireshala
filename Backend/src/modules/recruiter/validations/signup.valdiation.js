// TODO: Implement
import mongoose from "mongoose";
import { z } from "zod";
import { isStrictEmailSyntax } from "../../../utils/emailValidation.util.js";

const emptyStringToUndefined = (value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
};

const COMPANY_NAME_REGEX = /^(?=.*[a-zA-Z])[a-zA-Z0-9\s.,&'’"()\-/+:!#]+$/;

export const recruiterSignupSchema = z
  .object({
    firstName: z
      .string()
      .min(2, "First name must be at least 2 characters")
      .max(50)
      .trim(),

    lastName: z
      .string()
      .min(2, "Last name must be at least 2 characters")
      .max(50)
      .trim(),

    companyName: z
      .string({ error: "Company name is required" })
      .trim()
      .min(1, "Company name is required")
      .max(100, "Company name cannot exceed 100 characters")
      .refine(
        (val) => val.length >= 2 && COMPANY_NAME_REGEX.test(val),
        {
          message: "Please enter a valid company name.",
        }
      ),

    companyId: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .refine(
          (val) => !val || mongoose.Types.ObjectId.isValid(val),
          "Invalid Company Id"
        )
        .optional()
        .nullable(),
    ),

    email: z
      .string({ error: "Email address is required" })
      .trim()
      .toLowerCase()
      .min(1, "Email address is required")
      .max(100, "Email address cannot exceed 100 characters")
      .refine((email) => isStrictEmailSyntax(email, { maxLength: 100 }), {
        message: "Please enter a valid email address.",
      }),

    password: z.string().min(8, "Password must be at least 8 characters"),

    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
