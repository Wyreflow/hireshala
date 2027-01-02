import { z } from "zod";
import {
  adminAccountNameSchema,
  isValidEmailSyntax,
  isValidManagedHrEmail,
  normalizeEmail,
  strongPasswordSchema,
} from "../../../../utils/validation.util.js";
import {
  governmentIdZodFields,
  refineGovernmentIdPayload,
} from "../../../recruiter/helper/governmentId.helper.js";

const strictAccountEmailSchema = z
  .string({ error: "Enter a valid email address" })
  .transform((value) => normalizeEmail(value))
  .refine((value) => isValidEmailSyntax(value), {
    message: "Enter a valid email address",
  });

const managedHrEmailSchema = z
  .string({ error: "Enter a valid email address" })
  .transform((value) => normalizeEmail(value))
  .refine((value) => isValidManagedHrEmail(value), {
    message: "Enter a valid email address",
  });

export const createManagedHrAccountSchema = z
  .object({
    name: adminAccountNameSchema,
    email: strictAccountEmailSchema,
    mobile: z.string().trim().min(7, "Mobile number must be at least 7 digits"),
    role: z.string().trim().optional().default("Talent Acquisition HR"),
    password: strongPasswordSchema.optional(),
    hrId: z.string().trim().optional(),
    jobPostingLimit: z.coerce.number().min(1).default(25),
    portalExpiry: z.string().optional(),
    status: z.enum(["Active", "Inactive", "active", "inactive"]).default("Active"),
    categories: z.array(z.string()).optional(),
    ...governmentIdZodFields,
  })
  .superRefine(refineGovernmentIdPayload);

export const updateManagedHrAccountSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
    email: managedHrEmailSchema.optional(),
    mobile: z.string().trim().min(7, "Mobile number must be at least 7 digits").optional(),
    role: z.string().trim().optional(),
    hrId: z.string().trim().optional(),
    password: z.string().min(6, "Password must be at least 6 characters").optional(),
    status: z.enum(["Active", "Inactive", "active", "inactive"]).optional(),
    jobPostingLimit: z.coerce.number().min(1).optional(),
    portalExpiry: z.string().optional(),
    categories: z.array(z.string()).optional(),
    ...governmentIdZodFields,
  })
  .superRefine(refineGovernmentIdPayload);
