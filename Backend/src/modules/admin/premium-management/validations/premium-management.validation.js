import { z } from "zod";

export const getEnquiriesQuerySchema = z.object({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1),

  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(10),

  sortBy: z.enum(["createdAt", "pendingDays"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export const getPremiumApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  reviewStatus: z.enum([
    "UNDER_REVIEW",
    "ACCEPTED",
    "REJECTED",
  ]).optional(),
});

export const reviewPremiumApplicationSchema = z.object({
  reviewStatus: z.enum(["ACCEPTED", "REJECTED"]),
});

export const updateCorporateLaunchpadEnquiryStatusSchema = z.object({
    status: z.enum([
      "PENDING",
      "IN_PROGRESS",
      "RESOLVED",
      "CLOSED",
    ]),
  });

export const updateEnquiryStatusSchema = z.object({
  status: z.enum([
    "PENDING",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED",
  ]),
});