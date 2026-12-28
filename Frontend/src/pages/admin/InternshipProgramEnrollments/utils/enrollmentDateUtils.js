/**
 * Formats a date string (YYYY-MM-DD, ISO timestamp, or pre-formatted label)
 * into `DD Mon YYYY` in IST (or UTC for date-only strings).
 */
export const formatDisplayDate = (value) => {
  if (!value) return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      });
    }
  }
  return value;
};

/**
 * Formats an ISO/Date timestamp into `hh:mm AM/PM` in IST, or returns
 * `"Time not recorded"` when unavailable.
 */
export const formatDisplayTime = (value) => {
  if (!value) return "Time not recorded";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Time not recorded";
  return parsed.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
};

/**
 * Combines a formatted date and time into a single timeline string.
 */
export const formatTimelineTimestamp = (dateVal, timeVal, fallbackIsoTime) => {
  const formattedDate = formatDisplayDate(dateVal);
  const resolvedTime =
    timeVal || (fallbackIsoTime ? formatDisplayTime(fallbackIsoTime) : null);
  return (
    [formattedDate, resolvedTime]
      .filter((v) => v && v !== "—" && v !== "Time not recorded")
      .join(", ") || "—"
  );
};

/**
 * Resolves the unified Enrolled / Payment date, time, and combined timestamp
 * for an internship enrollment record.
 */
export const resolveEnrolledPaymentInfo = (record) => {
  if (!record) {
    return { date: "—", time: "Time not recorded", timestamp: "—" };
  }
  const rawDate =
    record.paymentCompletedDate ||
    record.paymentDate ||
    record.enrollmentDate ||
    record.createdAt;
  const date = formatDisplayDate(rawDate);
  const time =
    record.paymentTime ||
    record.enrollmentTime ||
    formatDisplayTime(record.paymentDate || record.createdAt);
  const timestamp =
    [date, time]
      .filter((v) => v && v !== "—" && v !== "Time not recorded")
      .join(", ") || "—";

  return { date, time, timestamp };
};
