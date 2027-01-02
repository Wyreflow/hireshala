import ApiError from "../../../utils/apiError.util.js";
import logger from "../../../config/logger.config.js";
import { escapeSearchTerm } from "../../../utils/regex.util.js";

/* -------------------------------------------------------------------------- */
/*                                Error codes                                 */
/* -------------------------------------------------------------------------- */

export const INTERNSHIP_ERROR_CODES = Object.freeze({
  VALIDATION: "VALIDATION_ERROR",
  AUTH_REQUIRED: "AUTH_REQUIRED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "INTERNSHIP_NOT_FOUND",
  RECRUITER_NOT_FOUND: "RECRUITER_NOT_FOUND",
  COMPANY_REQUIRED: "COMPANY_REQUIRED",
  NOT_OWNER: "INTERNSHIP_NOT_OWNER",
  NOT_EDITABLE: "INTERNSHIP_NOT_EDITABLE",
  STATUS_NOT_ALLOWED: "INTERNSHIP_STATUS_NOT_ALLOWED",
  HAS_APPLICATIONS: "INTERNSHIP_HAS_APPLICATIONS",
  COMPANY_NOT_FOUND: "COMPANY_NOT_FOUND",
  ALREADY_REPORTED: "INTERNSHIP_ALREADY_REPORTED",
});

/* -------------------------------------------------------------------------- */
/*                         Application deadline (IST)                         */
/* -------------------------------------------------------------------------- */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A date-only deadline ("2026-11-05") means "until the end of that day in
 * India time". Date pickers send either UTC midnight (2026-11-05T00:00:00Z) or
 * IST midnight (2026-11-04T18:30:00Z); both are stored as 23:59:59.999 IST.
 * A deadline with a real time of day is kept as it is.
 */
export const normalizeInternshipDeadline = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();

  if (Number.isNaN(time)) return date;

  if (time % DAY_MS === 0) {
    // UTC midnight -> end of that calendar day in IST
    return new Date(time + DAY_MS - IST_OFFSET_MS - 1);
  }

  if ((time + IST_OFFSET_MS) % DAY_MS === 0) {
    // IST midnight -> end of that IST day
    return new Date(time + DAY_MS - 1);
  }

  return date;
};

/* -------------------------------------------------------------------------- */
/*                              Paging cursor                                 */
/* -------------------------------------------------------------------------- */

/** Opaque "where the last page ended" marker: createdAt + _id of the last item. */
export const encodeCursor = (item) =>
  Buffer.from(
    `${new Date(item.createdAt).getTime()}_${String(item._id)}`,
  ).toString("base64url");

/** Returns { createdAt: Date, id: string } or null when the cursor is not valid. */
export const decodeCursor = (cursor) => {
  try {
    const [time, id] = Buffer.from(String(cursor), "base64url").toString().split("_");
    const createdAt = new Date(Number(time));

    if (!/^\d+$/.test(time) || Number.isNaN(createdAt.getTime())) return null;
    if (!/^[a-f0-9]{24}$/i.test(id || "")) return null;

    return { createdAt, id };
  } catch {
    return null;
  }
};

/* -------------------------------------------------------------------------- */
/*                                 Helpers                                    */
/* -------------------------------------------------------------------------- */

export const escapeRegex = (value) => escapeSearchTerm(value);

/** Log only unexpected failures. Normal 4xx answers are not errors. */
export const logUnexpected = (message, error) => {
  if (error instanceof ApiError && error.statusCode < 500) return;
  if (error?.name === "ValidationError" || error?.name === "CastError") return;

  logger.error(message, { message: error?.message });
};

/** Turn Mongoose validation / cast errors into a clean 400. */
export const toClientError = (error) => {
  if (error?.name === "ValidationError" && error.errors) {
    return new ApiError(
      400,
      "Validation failed",
      INTERNSHIP_ERROR_CODES.VALIDATION,
      Object.values(error.errors).map((item) => ({
        field: item.path,
        message: item.message,
      })),
    );
  }

  if (error?.name === "CastError") {
    return new ApiError(
      400,
      "Validation failed",
      INTERNSHIP_ERROR_CODES.VALIDATION,
      [{ field: error.path, message: `Invalid ${error.path}` }],
    );
  }

  return error;
};
