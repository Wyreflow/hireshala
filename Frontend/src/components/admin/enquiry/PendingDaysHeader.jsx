import { ChevronsUpDown, ArrowUp, ArrowDown } from "lucide-react";
import {
  getNextPendingDaysSortOrder,
  PENDING_DAYS_SORT_VALUES,
} from "../../../utils/helper/enquiryPendingDays";

export function SortDirectionIcon({ sortOrder }) {
  if (sortOrder === PENDING_DAYS_SORT_VALUES.ASC) {
    return <ArrowUp className="w-3 h-3 text-[#0A58D0]" />;
  }
  if (sortOrder === PENDING_DAYS_SORT_VALUES.DESC) {
    return <ArrowDown className="w-3 h-3 text-[#0A58D0]" />;
  }
  return <ChevronsUpDown className="w-3 h-3 text-slate-400 opacity-80" />;
}

/**
 * Clickable table header cell for sorting enquiries by Pending Days (Increasing / Decreasing / Default).
 */
export default function PendingDaysHeader({
  sortOrder = PENDING_DAYS_SORT_VALUES.DEFAULT,
  onSortChange,
  className = "px-3.5 py-3 text-center whitespace-nowrap",
}) {
  let ariaSort = "none";
  if (sortOrder === PENDING_DAYS_SORT_VALUES.ASC) ariaSort = "ascending";
  else if (sortOrder === PENDING_DAYS_SORT_VALUES.DESC) ariaSort = "descending";

  return (
    <th
      onClick={() => onSortChange?.(getNextPendingDaysSortOrder(sortOrder))}
      aria-sort={ariaSort}
      title="Click to sort by Pending Days"
      className={`${className} select-none ${
        onSortChange ? "cursor-pointer hover:text-slate-800 transition-colors" : ""
      }`}
    >
      <div className="inline-flex items-center justify-center gap-1.5">
        <span>Pending Days</span>
        <SortDirectionIcon sortOrder={sortOrder} />
      </div>
    </th>
  );
}
