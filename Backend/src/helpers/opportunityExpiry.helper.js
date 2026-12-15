const NON_EXPIRING_STATUSES = new Set([
  "DELETED",
  "REJECTED",
  "DRAFT",
  "PENDING_PAYMENT",
]);

const AUTO_EXPIRABLE_STATUSES = new Set([
  "PUBLISHED",
  "UNDER_REVIEW",
  "RECHECK",
  "ON_HOLD",
]);

export const isDeadlinePassed = (deadline, now = new Date()) => {
  if (!deadline) return false;
  const parsed = new Date(deadline);
  return !Number.isNaN(parsed.getTime()) && parsed.getTime() < now.getTime();
};

/**
 * Determines whether a job/internship should be treated as expired based on
 * explicit EXPIRED status or a passed deadline on non-terminal postings.
 */
export const isOpportunityExpired = (record, deadlineField, now = new Date()) => {
  if (!record) return false;
  if (record.status === "EXPIRED") return true;
  if (NON_EXPIRING_STATUSES.has(record.status)) return false;
  return isDeadlinePassed(record[deadlineField], now);
};

/**
 * Normalizes stale PUBLISHED / UNDER_REVIEW / ON_HOLD listings whose deadline
 * has passed to status: "EXPIRED" and attaches consistent `isExpired` boolean.
 */
export const normalizeExpiredOpportunity = (record, deadlineField, now = new Date()) => {
  if (!record) return record;
  const obj = record.toObject ? record.toObject() : { ...record };
  const deadlinePassed = isDeadlinePassed(obj[deadlineField], now);
  const isExpired = obj.status === "EXPIRED" || deadlinePassed;
  const status =
    deadlinePassed && AUTO_EXPIRABLE_STATUSES.has(obj.status)
      ? "EXPIRED"
      : obj.status;

  return {
    ...obj,
    status,
    isExpired,
  };
};

/**
 * Builds a status filter that also catches stale active listings whose deadline passed
 * when filtering specifically for status=EXPIRED.
 */
export const buildExpiredStatusCondition = (deadlineField, now = new Date()) => ({
  $or: [
    { status: "EXPIRED" },
    {
      status: { $in: Array.from(AUTO_EXPIRABLE_STATUSES) },
      [deadlineField]: { $lt: now },
    },
  ],
});
