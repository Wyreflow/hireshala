import { z } from "zod";
import { validEmailSchema } from "../../../../utils/validation.util.js";

const managedHrEmailSchema = validEmailSchema("Enter a valid email address");

export const createManagedHrAccountSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: managedHrEmailSchema,
  mobile: z.string().min(7, "Mobile number must be at least 7 digits"),
  role: z.string().optional().default("Talent Acquisition HR"),
  password: z.string().min(6, "Password must be at least 6 characters").optional(),
  hrId: z.string().optional(),
  jobPostingLimit: z.coerce.number().min(1).default(25),
  portalExpiry: z.string().optional(),
  status: z.enum(["Active", "Inactive", "active", "inactive"]).default("Active"),
  categories: z.array(z.string()).optional(),
});

export const updateManagedHrAccountSchema = z.object({
  params: z.object({
    recruiterId: z.string().min(1, "Recruiter ID is required"),
  }),
  body: z.object({
    name: z.string().min(2).optional(),
    email: managedHrEmailSchema.optional(),
    mobile: z.string().optional(),
    role: z.string().optional(),
    status: z.enum(["Active", "Inactive", "active", "inactive"]).optional(),
    jobPostingLimit: z.coerce.number().min(1).optional(),
    portalExpiry: z.string().optional(),
    categories: z.array(z.string()).optional(),
  }),
});
