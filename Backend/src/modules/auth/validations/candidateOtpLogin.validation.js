import { z } from "zod";
import { isStrictEmailSyntax } from "../../../utils/emailValidation.util.js";

const otpLoginEmailSchema = z
  .string({ error: "Please provide a valid email address." })
  .trim()
  .toLowerCase()
  .refine((email) => isStrictEmailSyntax(email, { maxLength: 100 }), {
    message: "Please provide a valid email address.",
  });

export const sendCandidateLoginOtpSchema = z.object({
  email: otpLoginEmailSchema,
});

export const verifyCandidateLoginOtpSchema = z.object({
  email: otpLoginEmailSchema,
  otp: z
    .string({ error: "OTP must be 6 digits" })
    .trim()
    .length(6, "OTP must be 6 digits")
    .regex(/^\d+$/, "OTP must contain only numbers"),
});
