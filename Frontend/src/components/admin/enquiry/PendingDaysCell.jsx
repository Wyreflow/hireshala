import {
  calculatePendingDays,
  DEFAULT_TERMINAL_ENQUIRY_STATUSES,
  formatPendingDays,
  getPendingDaysToneClass,
} from "../../../utils/helper/enquiryPendingDays";

/**
 * Shared table cell for rendering enquiry pending days consistently across all admin enquiry tables.
 */
export default function PendingDaysCell({
  record,
  terminalStatuses = DEFAULT_TERMINAL_ENQUIRY_STATUSES,
  className = "px-3 py-2.5 text-center whitespace-nowrap",
}) {
  const days = calculatePendingDays(record, { terminalStatuses });
  const tone = getPendingDaysToneClass(days, record?.status, terminalStatuses);
  return <td className={`${className} ${tone}`}>{formatPendingDays(days)}</td>;
}
