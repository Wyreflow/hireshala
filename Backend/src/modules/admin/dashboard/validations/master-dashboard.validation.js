import { z } from "zod";
import ApiError from "../../../../utils/apiError.util.js";

const OPTIONAL_DATE_REGEX = /^(\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]))?$/;

const masterDashboardQuerySchema = z.object({
  month: z
    .string()
    .trim()
    .regex(
      /^(ALL_MONTHS|\d{4}-(0[1-9]|1[0-2]))$/,
      "Invalid month format. Expected ALL_MONTHS or YYYY-MM."
    )
    .optional()
    .default("ALL_MONTHS"),
  date: z
    .string()
    .trim()
    .regex(
      OPTIONAL_DATE_REGEX,
      "Invalid date format. Expected YYYY-MM-DD."
    )
    .optional()
    .default(""),
  trafficStartDate: z
    .string()
    .trim()
    .regex(
      OPTIONAL_DATE_REGEX,
      "Invalid trafficStartDate format. Expected YYYY-MM-DD."
    )
    .optional(),
  trafficEndDate: z
    .string()
    .trim()
    .regex(
      OPTIONAL_DATE_REGEX,
      "Invalid trafficEndDate format. Expected YYYY-MM-DD."
    )
    .optional(),
});

export const validateMasterDashboardQuery = (req, _res, next) => {
  const result = masterDashboardQuerySchema.safeParse(req.query || {});
  if (!result.success) {
    const message =
      result.error.issues?.[0]?.message || "Invalid dashboard query parameters";
    return next(new ApiError(400, message));
  }

  req.validatedQuery = result.data;
  return next();
};
