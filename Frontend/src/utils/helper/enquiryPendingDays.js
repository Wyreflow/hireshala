const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const DEFAULT_TERMINAL_ENQUIRY_STATUSES = [
  "RESOLVED",
  "CLOSED",
  "COMPLETED",
  "CANCELLED",
];

export const COLLEGE_TPO_TERMINAL_STATUSES = [
  "CONTACTED",
  "COMPLETED",
  "CLOSED",
  "RESOLVED",
];

export const PENDING_DAYS_SORT_VALUES = {
  DEFAULT: "default",
  ASC: "asc",
  DESC: "desc",
};

export const getNextPendingDaysSortOrder = (
  currentOrder = PENDING_DAYS_SORT_VALUES.DEFAULT
) => {
  if (currentOrder === PENDING_DAYS_SORT_VALUES.ASC) {
    return PENDING_DAYS_SORT_VALUES.DESC;
  }
  if (currentOrder === PENDING_DAYS_SORT_VALUES.DESC) {
    return PENDING_DAYS_SORT_VALUES.DEFAULT;
  }
  return PENDING_DAYS_SORT_VALUES.ASC;
};

const normalizeStatusKey = (status) =>
  String(status ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

export const isTerminalEnquiryStatus = (
  status,
  terminalStatuses = DEFAULT_TERMINAL_ENQUIRY_STATUSES
) => {
  const key = normalizeStatusKey(status);
  if (!key) return false;
  return terminalStatuses.some((s) => normalizeStatusKey(s) === key);
};

const toTimestamp = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

/**
 * Computes whole pending days for an enquiry:
 * - Prefers server-supplied numeric `pendingDays` when available.
 * - Active enquiries count from `createdAt` up to `nowMs`.
 * - Resolved/terminal enquiries freeze between `createdAt` and `resolvedAt` (or `updatedAt`/`createdAt` fallback).
 */
export const calculatePendingDays = (record = {}, options = {}) => {
  if (!record || typeof record !== "object") return null;

  if (
    typeof record.pendingDays === "number" &&
    Number.isFinite(record.pendingDays) &&
    record.pendingDays >= 0
  ) {
    return Math.floor(record.pendingDays);
  }

  const startMs =
    toTimestamp(record.createdAt) ??
    toTimestamp(record.submittedAt) ??
    toTimestamp(record.rawDate);
  if (startMs === null) return null;

  const terminalStatuses =
    options.terminalStatuses || DEFAULT_TERMINAL_ENQUIRY_STATUSES;
  const resolved = isTerminalEnquiryStatus(record.status, terminalStatuses);

  let endMs;
  if (resolved) {
    endMs =
      toTimestamp(record.resolvedAt) ??
      toTimestamp(record.closedAt) ??
      toTimestamp(record.updatedAt);
    if (endMs === null) return null;
  } else {
    endMs =
      typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
        ? options.nowMs
        : Date.now();
  }

  return Math.max(0, Math.floor((endMs - startMs) / MS_PER_DAY));
};

/**
 * Unwraps an updated enquiry/ticket record returned by a status PATCH response.
 */
export const extractServerEnquiryRecord = (response) => {
  if (!response || typeof response !== "object") return null;
  return (
    response?.data?.data?.enquiry ||
    response?.data?.enquiry ||
    response?.data?.ticket ||
    response?.data?.data ||
    response?.data ||
    null
  );
};

/**
 * Returns updated enquiry fields after a status change so resolved enquiries keep constant pendingDays.
 */
export const applyEnquiryStatusChange = (
  item,
  nextStatus,
  serverRecord = null,
  options = {}
) => {
  const terminalStatuses =
    options.terminalStatuses || DEFAULT_TERMINAL_ENQUIRY_STATUSES;
  const isNowTerminal = isTerminalEnquiryStatus(nextStatus, terminalStatuses);
  const resolvedAt = isNowTerminal
    ? serverRecord?.resolvedAt ||
      item?.resolvedAt ||
      serverRecord?.updatedAt ||
      new Date().toISOString()
    : null;

  const serverDays =
    typeof serverRecord?.pendingDays === "number" &&
    Number.isFinite(serverRecord.pendingDays)
      ? Math.max(0, Math.floor(serverRecord.pendingDays))
      : null;

  let nextPendingDays;
  if (serverDays !== null) {
    nextPendingDays = serverDays;
  } else if (isNowTerminal) {
    nextPendingDays =
      typeof item?.pendingDays === "number" && Number.isFinite(item.pendingDays)
        ? item.pendingDays
        : calculatePendingDays(
            { ...item, pendingDays: undefined, status: nextStatus, resolvedAt },
            options
          );
  } else {
    nextPendingDays = calculatePendingDays(
      { ...item, pendingDays: undefined, status: nextStatus, resolvedAt: null },
      options
    );
  }

  return {
    ...item,
    status: nextStatus,
    resolvedAt,
    pendingDays: nextPendingDays,
  };
};

export const formatPendingDays = (days) => {
  if (days === null || days === undefined || days === "") return "—";
  const parsed = Number(days);
  if (!Number.isFinite(parsed) || parsed < 0) return "—";
  const whole = Math.floor(parsed);
  return `${whole} ${whole === 1 ? "Day" : "Days"}`;
};

export const getPendingDaysToneClass = (
  days,
  status,
  terminalStatuses = DEFAULT_TERMINAL_ENQUIRY_STATUSES
) => {
  if (days === null || days === undefined || !Number.isFinite(Number(days))) {
    return "text-slate-400";
  }
  if (isTerminalEnquiryStatus(status, terminalStatuses)) {
    return "text-slate-500";
  }
  const n = Number(days);
  if (n >= 7) return "font-semibold text-rose-600";
  if (n >= 3) return "font-medium text-amber-600";
  return "text-slate-700";
};

export const sortByPendingDays = (items = [], sortOrder = PENDING_DAYS_SORT_VALUES.DEFAULT, options = {}) => {
  if (
    !Array.isArray(items) ||
    !sortOrder ||
    sortOrder === PENDING_DAYS_SORT_VALUES.DEFAULT
  ) {
    return items;
  }

  const direction = sortOrder === PENDING_DAYS_SORT_VALUES.DESC ? -1 : 1;
  return [...items].sort((a, b) => {
    const daysA = calculatePendingDays(a, options);
    const daysB = calculatePendingDays(b, options);

    if (daysA === null && daysB === null) return 0;
    if (daysA === null) return 1;
    if (daysB === null) return -1;
    return (daysA - daysB) * direction;
  });
};
