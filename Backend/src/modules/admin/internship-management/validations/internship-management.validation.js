import mongoose from "mongoose";
import { z } from "zod";
import ApiError from "../../../../utils/apiError.util.js";
export * from "../../internship-list/validations/internship-list.validation.js";
import {
  validateAdminInternshipListQuery,
} from "../../internship-list/validations/internship-list.validation.js";

export const validateInternshipQuery = validateAdminInternshipListQuery;

const objectIdSchema = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), "Invalid ObjectId");

export const validateInternshipParams = (req, res, next) => {
  const params = req.params || {};
  const targetId = params.internshipId || params.id;

  if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
    return next(new ApiError(400, "Invalid ObjectId"));
  }

  req.validatedParams = {
    ...params,
    internshipId: targetId,
    id: targetId,
  };
  next();
};

export const validateInternshipBody = (req, res, next) => {
  const schema = z.object({
    status: z.enum(["PUBLISHED", "REJECTED", "CLOSED", "ON_HOLD", "RECHECK"]).optional().default("ON_HOLD"),
  });

  const result = schema.safeParse(req.body || {});
  if (!result.success) {
    return next(new ApiError(400, "Validation failed", result.error.issues));
  }
  req.validatedBody = result.data;
  next();
};
