import { memo } from "react";

/**
 * Reusable key-value detail list for Admin view modals.
 * Eliminates repeated label/value row JSX across detail modals.
 */
function AdminDetailList({
  rows = [],
  className = "rounded-2xl border border-slate-100 bg-slate-50/60 p-4 flex flex-col gap-3 text-xs",
  rowClassName = "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-4 py-1.5 border-b border-slate-100 min-w-0",
  labelClassName = "text-slate-500 font-normal shrink-0",
  valueClassName = "text-slate-700 font-medium min-w-0 break-words [overflow-wrap:anywhere] sm:text-right",
  children,
}) {
  const visibleRows = rows.filter((r) => !r.hidden);

  return (
    <div className={`min-w-0 ${className}`}>
      {visibleRows.map(({ label, value }) => (
        <div key={label} className={rowClassName}>
          <span className={labelClassName}>{label}</span>
          <span className={valueClassName}>{value ?? "—"}</span>
        </div>
      ))}
      {children}
    </div>
  );
}

export default memo(AdminDetailList);
