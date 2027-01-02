export const MS_PER_DAY = 86_400_000;

export const ENQUIRY_TERMINAL_STATUSES = Object.freeze({
  PREMIUM_ENQUIRY: Object.freeze(["RESOLVED", "CLOSED"]),
  LAUNCHPAD_HELP: Object.freeze(["RESOLVED", "CLOSED"]),
  SUPPORT_TICKET: Object.freeze(["RESOLVED", "CLOSED"]),
  COLLEGE_ENQUIRY: Object.freeze(["CONTACTED", "COMPLETED", "CLOSED"]),
  MANAGED_HIRING: Object.freeze(["COMPLETED", "CANCELLED"]),
});

export const ALL_TERMINAL_ENQUIRY_STATUSES = Object.freeze([
  "RESOLVED",
  "CLOSED",
  "COMPLETED",
  "CANCELLED",
]);

const toValidDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const isTerminalEnquiryStatus = (
  status,
  terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES
) => {
  const normalized = String(status || "").trim().toUpperCase();
  if (!normalized) return false;
  return Array.isArray(terminalStatuses)
    ? terminalStatuses.includes(normalized)
    : terminalStatuses.has(normalized);
};

export const resolveStatusTransition = (
  existingDoc,
  nextStatus,
  terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES,
  now = new Date()
) => {
  if (nextStatus === undefined || nextStatus === null) {
    return {};
  }

  if (isTerminalEnquiryStatus(nextStatus, terminalStatuses)) {
    return { resolvedAt: existingDoc?.resolvedAt || now };
  }

  return { resolvedAt: null };
};

export const resolveEffectiveResolvedAt = (
  record,
  terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES
) => {
  const explicitResolvedAt = toValidDate(record?.resolvedAt);
  if (explicitResolvedAt) {
    return explicitResolvedAt;
  }

  if (isTerminalEnquiryStatus(record?.status, terminalStatuses)) {
    return (
      toValidDate(record?.updatedAt) ||
      toValidDate(record?.createdAt) ||
      null
    );
  }

  return null;
};

const resolveElapsedMs = (
  record,
  terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES,
  now = new Date()
) => {
  const createdAt = toValidDate(record?.createdAt);
  if (!createdAt) return 0;

  const isResolved = isTerminalEnquiryStatus(record?.status, terminalStatuses);
  const endDate = isResolved
    ? toValidDate(record?.resolvedAt) ||
      toValidDate(record?.updatedAt) ||
      createdAt
    : now;

  return Math.max(0, endDate.getTime() - createdAt.getTime());
};

export const computePendingDays = (
  record,
  terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES,
  now = new Date()
) => Math.floor(resolveElapsedMs(record, terminalStatuses, now) / MS_PER_DAY);

export const attachEnquiryResolution = (
  record,
  terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES,
  now = new Date()
) => {
  if (!record || typeof record !== "object") return record;
  const plain =
    typeof record.toObject === "function" ? record.toObject() : { ...record };

  const resolvedAt = resolveEffectiveResolvedAt(plain, terminalStatuses);
  const pendingDays = computePendingDays(
    { ...plain, resolvedAt },
    terminalStatuses,
    now
  );

  return {
    ...plain,
    resolvedAt,
    pendingDays,
  };
};

export const normalizeEnquirySort = ({ sortBy, sortOrder } = {}) => {
  const normalizedBy = String(sortBy || "").trim().toLowerCase();
  const normalizedOrder =
    String(sortOrder || "").trim().toLowerCase() === "asc" ? "asc" : "desc";
  const isPendingDaysSort = normalizedBy === "pendingdays";

  return {
    isPendingDaysSort,
    sortBy: isPendingDaysSort ? "pendingDays" : "createdAt",
    sortOrder: normalizedOrder,
    sortDirection: normalizedOrder === "asc" ? 1 : -1,
  };
};

export const buildPendingDaysSortPipeline = (
  matchQuery = {},
  {
    sortOrder = "desc",
    skip = 0,
    limit = 0,
    terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES,
  } = {}
) => {
  const { sortDirection } = normalizeEnquirySort({
    sortBy: "pendingDays",
    sortOrder,
  });

  const pipeline = [];
  if (matchQuery && Object.keys(matchQuery).length > 0) {
    pipeline.push({ $match: matchQuery });
  }

  pipeline.push(
    {
      $addFields: {
        _elapsedSortMs: {
          $subtract: [
            {
              $cond: [
                { $in: ["$status", [...terminalStatuses]] },
                {
                  $ifNull: [
                    "$resolvedAt",
                    { $ifNull: ["$updatedAt", "$createdAt"] },
                  ],
                },
                { $ifNull: ["$resolvedAt", "$$NOW"] },
              ],
            },
            "$createdAt",
          ],
        },
      },
    },
    { $sort: { _elapsedSortMs: sortDirection, createdAt: -1 } }
  );

  if (skip > 0) {
    pipeline.push({ $skip: skip });
  }
  if (limit > 0) {
    pipeline.push({ $limit: limit });
  }

  pipeline.push({ $unset: "_elapsedSortMs" });
  return pipeline;
};

export const sortEnquiries = (
  items = [],
  { sortBy, sortOrder } = {},
  terminalStatuses = ALL_TERMINAL_ENQUIRY_STATUSES,
  now = new Date()
) => {
  const { isPendingDaysSort, sortDirection } = normalizeEnquirySort({
    sortBy,
    sortOrder,
  });

  return [...items].sort((a, b) => {
    if (isPendingDaysSort) {
      const daysDiff =
        computePendingDays(a, terminalStatuses, now) -
        computePendingDays(b, terminalStatuses, now);
      if (daysDiff !== 0) return daysDiff * sortDirection;

      const msDiff =
        resolveElapsedMs(a, terminalStatuses, now) -
        resolveElapsedMs(b, terminalStatuses, now);
      if (msDiff !== 0) return msDiff * sortDirection;
    }

    const timeA = toValidDate(a?.createdAt)?.getTime() || 0;
    const timeB = toValidDate(b?.createdAt)?.getTime() || 0;
    return timeB - timeA;
  });
};
