import { z } from "zod";

export const RECRUITER_LISTING_STATUS_FILTERS = Object.freeze([
  "PUBLISHED",
  "ACTIVE",
  "ACCEPTED",
  "DRAFT",
  "UNDER_REVIEW",
  "RECHECK",
  "ON_HOLD",
  "CLOSED",
  "EXPIRED",
  "REJECTED",
  "PENDING_PAYMENT",
  "DELETED",
]);

const STATUS_ERROR_MESSAGE = `Invalid status. Allowed values: ${RECRUITER_LISTING_STATUS_FILTERS.join(", ")}, ALL`;

/**
 * Validates and normalizes recruiter listing status query params to uppercase.
 * Treats empty string and "ALL" (case-insensitive) as no status filter.
 */
export const recruiterStatusQuerySchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      const upper = value.trim().toUpperCase();
      return upper === "" || upper === "ALL" ? undefined : upper;
    }
    return value;
  },
  z
    .enum(RECRUITER_LISTING_STATUS_FILTERS, {
      error: () => STATUS_ERROR_MESSAGE,
    })
    .optional(),
);

/**
 * Converts Zod validation issues into field-level error entries, expanding
 * `unrecognized_keys` into one clear message per unsupported parameter.
 */
export const formatZodValidationIssues = (issues = [], fallbackField = "query", allowedKeys = null) => {
  const allowedList = allowedKeys ? [...allowedKeys].join(", ") : null;

  return issues.flatMap((issue) => {
    if (issue.code === "unrecognized_keys" && Array.isArray(issue.keys)) {
      return issue.keys.map((key) => ({
        field: key,
        message: allowedList
          ? `Unsupported query parameter '${key}'. Allowed parameters: ${allowedList}`
          : `Unsupported query parameter '${key}'`,
      }));
    }

    return [
      {
        field: issue.path.join(".") || fallbackField,
        message: issue.message,
      },
    ];
  });
};

/**
 * Builds the MongoDB status/deadline filter matching frontend Active/Closed semantics.
 */
export const buildRecruiterStatusFilter = ({
  status,
  deadlineField,
  allStatuses,
  now = new Date(),
}) => {
  if (!status) {
    return { status: { $in: allStatuses } };
  }

  if (status === "CLOSED" || status === "EXPIRED") {
    return {
      $or: [
        { status: { $in: ["CLOSED", "EXPIRED"] } },
        { [deadlineField]: { $lt: now } },
      ],
    };
  }

  if (status === "PUBLISHED" || status === "ACTIVE" || status === "ACCEPTED") {
    return {
      status: { $in: ["PUBLISHED", "ACCEPTED", "ACTIVE"] },
      $or: [
        { [deadlineField]: null },
        { [deadlineField]: { $gte: now } },
      ],
    };
  }

  return { status };
};

/**
 * Merges a status filter into a MongoDB query without clobbering an existing `$or` (e.g. search).
 */
export const applyRecruiterStatusFilter = (query, statusFilter) => {
  if (statusFilter.$or && query.$or) {
    query.$and = [...(query.$and || []), { $or: statusFilter.$or }];
    if (statusFilter.status !== undefined) {
      query.status = statusFilter.status;
    }
    return query;
  }

  return Object.assign(query, statusFilter);
};
