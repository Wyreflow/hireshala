 import ApiError from "../../../utils/apiError.util.js";

export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => issue.message);

    throw new ApiError(
      400,
      "Validation failed",
      "VALIDATION_ERROR",
      errors
    );
  }

  // Replace body with validated/sanitized data
  req.body = result.data;

  next();
};