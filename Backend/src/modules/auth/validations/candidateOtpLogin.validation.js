import { z } from "zod";

export const sendCandidateLoginOtpSchema = z.object({
  email: z
    .string({ error: "Please provide a valid email address." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Please provide a valid email address." })),
});

export const verifyCandidateLoginOtpSchema = z.object({
  email: z
    .string({ error: "Please provide a valid email address." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Please provide a valid email address." })),
  otp: z
    .string({ error: "OTP must be 6 digits" })
    .trim()
    .length(6, "OTP must be 6 digits")
    .regex(/^\d+$/, "OTP must contain only numbers"),
});
