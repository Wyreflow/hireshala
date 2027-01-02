import { memo } from "react";
import CommonPagination from "./CommonPagination";
import EmptyTableRow from "./EmptyTableRow";
import ExportButton from "./ExportButton";

const VARIANT_STYLES = {
  default: {
    container: "font-['Inter',sans-serif]",
    theadRow:
      "bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 uppercase tracking-wider select-none",
    tbody: "divide-y divide-slate-100 font-normal text-slate-600 bg-white",
    row: "hover:bg-blue-50/30 transition-colors group",
  },
  card: {
    container:
      "bg-white rounded-xl border border-slate-200/70 shadow-2xs overflow-hidden font-['Inter',sans-serif]",
    theadRow:
      "bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 uppercase tracking-wider select-none",
    tbody: "divide-y divide-slate-100 font-normal text-slate-600 bg-white",
    row: "hover:bg-blue-50/30 transition-colors group",
  },
  spacious: {
    container: "font-['Inter',sans-serif]",
    theadRow:
      "border-b border-[#F1F5F9] bg-[#F8FAFC]/40 text-[11px] font-semibold text-[#64748B] uppercase tracking-wider select-none",
    tbody: "divide-y divide-[#F8FAFC]",
    row: "hover:bg-slate-50/60 transition-colors",
  },
};

/**
 * Reusable, prop-driven data table for Admin pages.
 * Supports `variant`, `minWidth`, `title`/`onExport`, `paginationProps`,
 * sticky action columns, and loading/empty states without duplicating boilerplate.
 */
function AdminDataTable({
  columns = [],
  data = [],
  rowKey,
  variant = "default",
  minWidth,
  title,
  badge,
  onExport,
  exportLabel = "Export",
  isLoading = false,
  loadingText = "Loading...",
  emptyText = "No records found.",
  emptyContent = null,
  emptyRowClassName = "px-4 py-12 text-center text-xs text-slate-400",
  headerSlot = null,
  pagination = null,
  paginationProps = null,
  containerClassName,
  scrollContainerClassName = "overflow-x-auto",
  tableClassName,
  theadRowClassName,
  tbodyClassName,
  rowClassName,
  onRowClick,
}) {
  const preset = VARIANT_STYLES[variant] || VARIANT_STYLES.default;

  const resolveRowKey = (row, index) => {
    if (typeof rowKey === "function") return rowKey(row, index);
    if (typeof rowKey === "string" && row?.[rowKey] != null) return row[rowKey];
    return row?.id ?? row?._id ?? index;
  };

  const baseRowClass =
    rowClassName ??
    (onRowClick ? `${preset.row} cursor-pointer` : preset.row);

  const resolveRowClass = (row, index) =>
    typeof baseRowClass === "function" ? baseRowClass(row, index) : baseRowClass;

  const resolvedTableClass =
    tableClassName ??
    "w-full text-left border-collapse text-[11px] font-['Inter',sans-serif]";

  const renderedHeader =
    headerSlot ??
    (title || onExport || badge ? (
      <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-center justify-between gap-3">
        {title && (
          <h2 className="text-sm sm:text-base font-medium text-slate-700">
            {title}
          </h2>
        )}
        <div className="flex items-center gap-2 ml-auto">
          {badge}
          {onExport && <ExportButton onClick={onExport} label={exportLabel} />}
        </div>
      </div>
    ) : null);

  const renderedPagination =
    pagination ?? (paginationProps ? <CommonPagination {...paginationProps} /> : null);

  return (
    <div className={containerClassName ?? preset.container}>
      {renderedHeader}

      <div className={scrollContainerClassName}>
        <table
          className={resolvedTableClass}
          style={minWidth ? { minWidth } : undefined}
        >
          <thead>
            <tr className={theadRowClassName ?? preset.theadRow}>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={
                    col.headerClassName ??
                    (col.stickyRight
                      ? "py-3 px-3 text-center whitespace-nowrap sticky right-0 bg-[#FAFBFD] border-l border-slate-200/70 text-slate-400 font-medium z-20"
                      : "py-3 px-3 whitespace-nowrap")
                  }
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className={tbodyClassName ?? preset.tbody}>
            {data.length === 0 ? (
              emptyContent && !isLoading ? (
                <tr>
                  <td colSpan={columns.length} className={emptyRowClassName}>
                    {emptyContent}
                  </td>
                </tr>
              ) : (
                <EmptyTableRow
                  colSpan={columns.length}
                  isLoading={isLoading}
                  loadingText={loadingText}
                  emptyText={emptyText}
                />
              )
            ) : (
              data.map((row, rowIndex) => (
                <tr
                  key={resolveRowKey(row, rowIndex)}
                  onClick={onRowClick ? () => onRowClick(row, rowIndex) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onRowClick(row, rowIndex);
                          }
                        }
                      : undefined
                  }
                  tabIndex={onRowClick ? 0 : undefined}
                  className={resolveRowClass(row, rowIndex)}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={
                        col.cellClassName ??
                        (col.stickyRight
                          ? "py-3 px-3 text-center whitespace-nowrap sticky right-0 bg-white border-l border-slate-100 z-10"
                          : "py-3 px-3 whitespace-nowrap")
                      }
                    >
                      {col.render ? col.render(row, rowIndex) : (row?.[col.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {renderedPagination}
    </div>
  );
}

export default memo(AdminDataTable);
