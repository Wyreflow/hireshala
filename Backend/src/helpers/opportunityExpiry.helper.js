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

const DAY_MS = 24 * 60 * 60 * 1000;

export const isDeadlinePassed = (deadline, now = new Date()) => {
  if (!deadline) return false;
  const parsed = new Date(deadline);
  return !Number.isNaN(parsed.getTime()) && parsed.getTime() < now.getTime();
};

export const resolvePaidVisibilityDays = (paidPricing, record) => {
  const fromRecord = Number(record?.paidVisibilityDays);
  if (Number.isFinite(fromRecord) && fromRecord > 0) {
    return Math.trunc(fromRecord);
  }
  const fromPricing = Number(paidPricing?.visibilityDuration);
  if (Number.isFinite(fromPricing) && fromPricing > 0) {
    return Math.trunc(fromPricing);
  }
  return 30;
};

export const computePaidVisibilityExpiresAt = (publishedAt, visibilityDays) => {
  const start = publishedAt ? new Date(publishedAt) : new Date();
  if (Number.isNaN(start.getTime())) return null;
  const days = Number(visibilityDays) > 0 ? Math.trunc(Number(visibilityDays)) : 30;
  return new Date(start.getTime() + days * DAY_MS);
};

export const resolvePaidExpiresAt = (record, defaultVisibilityDays = 30) => {
  if (!record?.isPaid) return null;
  if (record.paidExpiresAt) {
    const parsed = new Date(record.paidExpiresAt);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  // Paid visibility starts only once the opportunity is published, never from createdAt while UNDER_REVIEW.
  if (record.publishedAt) {
    return computePaidVisibilityExpiresAt(
      record.publishedAt,
      record.paidVisibilityDays || defaultVisibilityDays
    );
  }
  return null;
};

export const getRemainingPaidDays = (record, defaultVisibilityDays = 30, now = new Date()) => {
  if (!record?.isPaid) return null;
  const expiresAt = resolvePaidExpiresAt(record, defaultVisibilityDays);
  if (!expiresAt) {
    return resolvePaidVisibilityDays({ visibilityDuration: defaultVisibilityDays }, record);
  }
  const diffMs = expiresAt.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / DAY_MS);
};

export const attachPaidVisibilityMeta = (record, defaultVisibilityDays = 30, now = new Date()) => {
  if (!record) return record;
  const obj = record.toObject ? record.toObject() : { ...record };
  if (!obj.isPaid) {
    return {
      ...obj,
      remainingPaidDays: null,
    };
  }
  const paidExpiresAt = resolvePaidExpiresAt(obj, defaultVisibilityDays);
  const remainingPaidDays = getRemainingPaidDays(obj, defaultVisibilityDays, now);
  return {
    ...obj,
    paidVisibilityDays: obj.paidVisibilityDays || defaultVisibilityDays,
    paidExpiresAt,
    remainingPaidDays,
  };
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
export const normalizeExpiredOpportunity = (
  record,
  deadlineField,
  now = new Date(),
  defaultVisibilityDays = 30
) => {
  if (!record) return record;
  const obj = record.toObject ? record.toObject() : { ...record };
  const deadlinePassed = isDeadlinePassed(obj[deadlineField], now);
  const isExpired = obj.status === "EXPIRED" || deadlinePassed;
  const status =
    deadlinePassed && AUTO_EXPIRABLE_STATUSES.has(obj.status)
      ? "EXPIRED"
      : obj.status;
  const closedAt =
    obj.closedAt ||
    (isExpired && obj[deadlineField] ? new Date(obj[deadlineField]) : null);

  return {
    ...obj,
    status,
    isExpired,
    closedAt,
    paidVisibilityDays: obj.paidVisibilityDays || (obj.isPaid ? defaultVisibilityDays : null),
    remainingPaidDays: getRemainingPaidDays(obj, defaultVisibilityDays, now),
    paidExpiresAt: resolvePaidExpiresAt(obj, defaultVisibilityDays),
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
