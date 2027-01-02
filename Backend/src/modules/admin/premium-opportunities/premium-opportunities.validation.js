import { z } from "zod";
import ApiError from "../../../utils/apiError.util.js";

const normalizePremiumStatus = (value) => {
  if (typeof value !== "string") return value;
  const normalized = value.trim().toUpperCase();
  if (normalized === "ACTIVE" || normalized === "PUBLISHED") return "Active";
  if (normalized === "INACTIVE" || normalized === "CLOSED") return "Inactive";
  return value.trim();
};

export const updatePremiumOpportunityStatusSchema = z.object({
  status: z.preprocess(
    normalizePremiumStatus,
    z.enum(["Active", "Inactive"], {
      error: "Invalid status. Expected 'Active' or 'Inactive'.",
    })
  ),
  reason: z
    .string()
    .trim()
    .max(500, "Reason cannot exceed 500 characters")
    .optional(),
});

export const validateUpdatePremiumOpportunityStatusBody = (req, _res, next) => {
  const result = updatePremiumOpportunityStatusSchema.safeParse(req.body || {});
  if (!result.success) {
    const errors = result.error.issues.map((issue) => issue.message);
    return next(new ApiError(400, errors[0] || "Validation failed", "VALIDATION_ERROR", errors));
  }
  req.validatedBody = result.data;
  next();
};
