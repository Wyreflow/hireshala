/**
 * Real-Time HR Manager Portal Data Initializers
 * Hardcoded data removed - populated dynamically via Manager Management Backend API.
 */

export const INITIAL_HR_DATA = [];

export const INITIAL_TARGET_HISTORY = [];

const ISO_WITH_TZ_REGEX = /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Formats a target-history timestamp in IST (Asia/Kolkata) so deployed UTC servers
 * and local environments display the exact same local Indian time.
 */
export function formatTargetHistoryDateTime(entry) {
  if (!entry) return "—";

  const isObj = typeof entry === "object" && !(entry instanceof Date);
  const rawTimestamp = isObj
    ? entry.createdAt || entry.updatedAt || entry.timestamp || entry.dateTime
    : entry;

  if (!rawTimestamp) return "—";

  const hasExplicitTimestamp =
    isObj && Boolean(entry.createdAt || entry.updatedAt || entry.timestamp);
  const isDateOrNumber =
    rawTimestamp instanceof Date || typeof rawTimestamp === "number";
  const isIsoWithTz =
    typeof rawTimestamp === "string" && ISO_WITH_TZ_REGEX.test(rawTimestamp.trim());

  if (!hasExplicitTimestamp && !isDateOrNumber && !isIsoWithTz) {
    return String(rawTimestamp);
  }

  const parsed = rawTimestamp instanceof Date ? rawTimestamp : new Date(rawTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return String((isObj ? entry.dateTime : rawTimestamp) || "—");
  }

  return parsed.toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default {
  INITIAL_HR_DATA,
  INITIAL_TARGET_HISTORY,
  formatTargetHistoryDateTime,
};
