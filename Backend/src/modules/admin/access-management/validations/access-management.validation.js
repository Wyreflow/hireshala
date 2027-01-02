import { z } from "zod";

export const ACCESS_ACTIONS = ["view", "create", "edit", "delete"];

// No `.default([])` here: an omitted permissions list must stay `undefined`
// so the service can fall back to the assigned role's template.
const permissionsSchema = z.array(z.object({
  module: z.string().trim().min(1).max(100),
  actions: z.array(z.enum(ACCESS_ACTIONS)).default([]),
}));

export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
  permissions: permissionsSchema.optional(),
});

export const updateRoleSchema = createRoleSchema.partial().refine((data) => Object.keys(data).length > 0, "At least one field is required");

const getLocalTodayStart = () => {
  const dt = new Date();
  dt.setHours(0, 0, 0, 0);
  return dt;
};

// Parse YYYY-MM-DD strings as local end-of-day so calendar-date comparisons
// never shift backwards across UTC midnight.
const coerceExpiryDate = (value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (match) {
      const y = Number(match[1]);
      const m = Number(match[2]);
      const d = Number(match[3]);
      const dt = new Date(y, m - 1, d, 23, 59, 59, 999);
      if (
        Number.isNaN(dt.getTime()) ||
        dt.getFullYear() !== y ||
        dt.getMonth() !== m - 1 ||
        dt.getDate() !== d
      ) {
        return new Date("invalid");
      }
      return dt;
    }
  }
  return value;
};

const subAdminFields = {
  
  fullName: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[A-Za-z][A-Za-z\s.'-]{1,119}$/, "Full name must contain letters only"),
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .refine(
      (val) => !val.includes("..") && val.split("@")[0].length >= 2,
      "Please enter a valid email address"
    ),
  roleId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid role ID"),
  permissions: permissionsSchema.optional(),
  expiryDate: z.preprocess(coerceExpiryDate, z.coerce.date().nullable().optional()),
  isActive: z.boolean().optional(),
  canExportCsv: z.boolean().optional(),
};

export const createSubAdminSchema = z.object({
  ...subAdminFields,
  password: z.string().min(8).max(128),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, { 
  message: "Passwords do not match", path: ["confirmPassword"] }).refine(
  (data) => !data.expiryDate || data.expiryDate.getTime() >= getLocalTodayStart().getTime(),
  { message: "Expiry date cannot be earlier than the current date.", path: ["expiryDate"] }
);

export const updateSubAdminSchema = z.object({
  ...subAdminFields,
  password: z.string().min(8).max(128).optional(),
  confirmPassword: z.string().optional(),
}).partial().refine((data) => 
  Object.keys(data).length > 0, "At least one field is required").refine((data) => 
    !data.password || data.password === data.confirmPassword, 
{ message: "Passwords do not match",
   path: ["confirmPassword"] });
