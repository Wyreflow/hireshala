import { z } from "zod";
import {
  parseRequestPart,
  strictQueryString,
  strictIntQuery,
} from "../../../utils/validation.util.js";

const validCategories = [
  "JOB_POSTING",
  "CANDIDATE_APPLICATIONS",
  "CANDIDATE_SCREENING",
  "PROFILE_VERIFICATION",
  "ACCOUNT_LOGIN",
  "PAYMENT_BILLING",
  "OTHER",
];

const normalizeCategory = (val) => {
  if (!val || typeof val !== "string") return val;
  let cleaned = val
    .trim()
    .toUpperCase()
    .replaceAll("&", "_")
    .replace(/[^A-Z0-9]+/g, "_");

  while (cleaned.startsWith("_")) {
    cleaned = cleaned.slice(1);
  }
  while (cleaned.endsWith("_")) {
    cleaned = cleaned.slice(0, -1);
  }

  return cleaned;
};

export const createTicketSchema = z
  .object({
    category: z.preprocess(
      (val) => normalizeCategory(val),
      z.enum(validCategories, { message: "Invalid ticket category" }),
    ),

    customCategory: z
      .string()
      .trim()
      .max(100, "Custom category cannot exceed 100 characters")
      .optional(),

    subject: z
      .string()
      .trim()
      .min(3, "Subject must be at least 3 characters")
      .max(150, "Subject cannot exceed 150 characters"),

    description: z
      .string()
      .trim()
      .min(5, "Description must be at least 5 characters")
      .max(2000, "Description cannot exceed 2000 characters")
      .optional(),

    message: z
      .string()
      .trim()
      .min(5, "Message must be at least 5 characters")
      .max(2000, "Message cannot exceed 2000 characters")
      .optional(),
  })
  .refine((data) => Boolean(data.description || data.message), {
    message: "Description or message is required",
    path: ["description"],
  })
  .transform((data) => {
    const finalDescription = data.description || data.message || "Support Request";
    const finalCustomCategory =
      data.category === "OTHER" && data.customCategory
        ? data.customCategory.trim()
        : "";
    return {
      ...data,
      customCategory: finalCustomCategory,
      description: finalDescription,
      message: finalDescription,
    };
  });

export const getRecruiterTicketsQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    status: strictQueryString("Status", 50),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  })
  .strict();

export const validateRecruiterTicketsQuery = parseRequestPart(
  getRecruiterTicketsQuerySchema,
  "query",
);