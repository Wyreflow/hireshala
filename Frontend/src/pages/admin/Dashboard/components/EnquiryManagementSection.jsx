import { memo, useMemo, useState } from "react";
import { DashboardCard, SimpleKpiGrid } from "./DashboardPrimitives";
import { SortDirectionIcon } from "../../../../components/admin/enquiry/PendingDaysHeader";
import {
  getNextPendingDaysSortOrder,
  PENDING_DAYS_SORT_VALUES,
} from "../../../../utils/helper/enquiryPendingDays";
import { createEmptyEnquiryManagement } from "../data/masterDashboardData";

const BREAKDOWN_COLUMNS = [
  { key: "category", label: "Enquiry Category", headerClassName: "py-2 pr-4" },
  { key: "today", label: "Today", headerClassName: "py-2 px-3" },
  { key: "thisMonth", label: "This Month", headerClassName: "py-2 px-3" },
  { key: "total", label: "Total", headerClassName: "py-2 px-3" },
  { key: "pending", label: "Pending Enquiries", headerClassName: "py-2 pl-3" },
];

const DONUT_COLORS = [
  "#1D63ED",
  "#0EA5E9",
  "#8B5CF6",
  "#10B981",
  "#F59E0B",
  "#EC4899",
];

const parseMetricCount = (value) => {
  const parsed = Number(String(value ?? "").replaceAll(",", "").trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const getPendingCount = (row) => {
  if (typeof row?.numericPending === "number" && Number.isFinite(row.numericPending)) {
    return row.numericPending;
  }
  return parseMetricCount(row?.pending);
};

const formatPendingCount = (row, count) => {
  if (typeof row?.pending === "string" && row.pending.trim() !== "") {
    return row.pending;
  }
  return count.toLocaleString("en-IN");
};

const DONUT_RADIUS = 17;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const getPendingBadgeClass = (pendingCount) =>
  pendingCount > 0
    ? "bg-amber-50 text-[#B45309]"
    : "bg-emerald-50 text-[#059669]";

const buildEnquiryDonutData = (rows) => {
  const totals = rows.map((row) => parseMetricCount(row?.total));
  const grandTotal = totals.reduce((sum, n) => sum + n, 0);
  const pendingSum = rows.reduce((sum, row) => sum + getPendingCount(row), 0);

  let cumulativeLength = 0;
  const segments = [];
  for (let idx = 0; idx < rows.length; idx += 1) {
    const row = rows[idx];
    const count = totals[idx];
    const pendingCount = getPendingCount(row);
    const sharePct = grandTotal > 0 ? Math.round((count / grandTotal) * 100) : 0;
    const arcLength = grandTotal > 0 ? (count / grandTotal) * DONUT_CIRCUMFERENCE : 0;
    const offset = -cumulativeLength;
    cumulativeLength += arcLength;

    segments.push({
      category: row.category,
      count,
      countLabel: count.toLocaleString("en-IN"),
      pendingCount,
      pendingLabel: formatPendingCount(row, pendingCount),
      sharePct,
      arcLength,
      offset,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    });
  }

  return { grandTotal, pendingSum, segments };
};

function EnquirySourceDonutCard({ rows }) {
  const chartItems = useMemo(() => buildEnquiryDonutData(rows), [rows]);

  return (
    <DashboardCard
      title="Enquiry Source Chart"
      subtitle="Category-wise distribution of inbound enquiries"
      className="h-full min-w-0 flex flex-col"
    >
      <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-4 flex-1 flex flex-col justify-center">
        <div className="flex items-start justify-between gap-2 mb-3">
          <span className="text-[11px] font-semibold text-slate-700 leading-snug">
            Category Share
          </span>
          <span className="text-[11px] font-bold text-amber-600 text-right leading-snug shrink-0 tabular-nums">
            {chartItems.pendingSum.toLocaleString("en-IN")} pending
          </span>
        </div>

        {chartItems.segments.length > 0 ? (
          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg
                viewBox="0 0 44 44"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label="Enquiry source breakdown donut chart"
              >
                <circle
                  cx="22"
                  cy="22"
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="5"
                />
                {chartItems.segments.map((seg) =>
                  seg.arcLength > 0 ? (
                    <circle
                      key={seg.category}
                      cx="22"
                      cy="22"
                      r={DONUT_RADIUS}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="5"
                      strokeDasharray={`${seg.arcLength} ${DONUT_CIRCUMFERENCE - seg.arcLength}`}
                      strokeDashoffset={seg.offset}
                    />
                  ) : null
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-[13px] font-bold text-slate-800 leading-none tabular-nums">
                  {chartItems.grandTotal.toLocaleString("en-IN")}
                </span>
                <span className="text-[9px] font-medium text-slate-400 mt-0.5">
                  Total
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2 text-[10.5px]">
              {chartItems.segments.map((seg) => (
                <div key={seg.category} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 font-medium text-slate-700">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="truncate">{seg.category}</span>
                    </span>
                    <span className="tabular-nums text-slate-600 shrink-0">
                      {seg.countLabel}
                      <span className="text-slate-400"> · {seg.pendingLabel} pending</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${seg.sharePct}%`, backgroundColor: seg.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="py-6 text-center text-[11.5px] text-slate-400">
            No enquiry records found yet.
          </p>
        )}
      </div>
    </DashboardCard>
  );
}

function EnquiryManagementSection({ data }) {
  const payload = data || createEmptyEnquiryManagement();
  const kpis = payload.kpis || [];
  const rows = useMemo(() => payload.sources || [], [payload.sources]);
  const [sortConfig, setSortConfig] = useState({
    key: "",
    direction: PENDING_DAYS_SORT_VALUES.DEFAULT,
  });

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key !== key) {
        return { key, direction: PENDING_DAYS_SORT_VALUES.ASC };
      }
      const nextDirection = getNextPendingDaysSortOrder(prev.direction);
      return nextDirection === PENDING_DAYS_SORT_VALUES.DEFAULT
        ? { key: "", direction: PENDING_DAYS_SORT_VALUES.DEFAULT }
        : { key, direction: nextDirection };
    });
  };

  const sortedRows = useMemo(() => {
    if (!sortConfig.key || sortConfig.direction === PENDING_DAYS_SORT_VALUES.DEFAULT) {
      return rows;
    }

    const factor = sortConfig.direction === PENDING_DAYS_SORT_VALUES.DESC ? -1 : 1;
    return [...rows].sort((a, b) => {
      if (sortConfig.key === "category") {
        return String(a?.category ?? "").localeCompare(String(b?.category ?? "")) * factor;
      }
      const valA =
        sortConfig.key === "pending" ? getPendingCount(a) : parseMetricCount(a?.[sortConfig.key]);
      const valB =
        sortConfig.key === "pending" ? getPendingCount(b) : parseMetricCount(b?.[sortConfig.key]);
      return (valA - valB) * factor;
    });
  }, [rows, sortConfig]);

  return (
    <section id="sec-enquiry-management" className="space-y-4 min-w-0">
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          02. Enquiry Management
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Inbound query volume and category-wise source breakdown
        </p>
      </div>

      <SimpleKpiGrid
        items={kpis}
        className="grid grid-cols-1 md:grid-cols-3 gap-3.5"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
        <div className="lg:col-span-7 min-w-0">
          <DashboardCard title="Enquiry Source Breakdown" className="h-full min-w-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-500">
                    {BREAKDOWN_COLUMNS.map((col) => {
                      const activeDirection =
                        sortConfig.key === col.key
                          ? sortConfig.direction
                          : PENDING_DAYS_SORT_VALUES.DEFAULT;
                      return (
                        <th
                          key={col.key}
                          onClick={() => handleSort(col.key)}
                          title={`Click to sort by ${col.label}`}
                          className={`${col.headerClassName} select-none cursor-pointer hover:text-slate-800 transition-colors whitespace-nowrap`}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <span>{col.label}</span>
                            <SortDirectionIcon sortOrder={activeDirection} />
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11.5px]">
                  {sortedRows.length > 0 ? (
                    sortedRows.map((row) => {
                      const pendingCount = getPendingCount(row);
                      const pendingDisplay = formatPendingCount(row, pendingCount);
                      return (
                        <tr key={row.category}>
                          <td className="py-2.5 pr-4 font-semibold text-slate-800 whitespace-nowrap">
                            {row.category}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                            {row.today}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                            {row.thisMonth}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-800 tabular-nums">
                            {row.total}
                          </td>
                          <td className="py-2.5 pl-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold whitespace-nowrap tabular-nums ${getPendingBadgeClass(
                                pendingCount
                              )}`}
                            >
                              {pendingDisplay}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No enquiry records found yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </DashboardCard>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <EnquirySourceDonutCard rows={rows} />
        </div>
      </div>
    </section>
  );
}

export default memo(EnquiryManagementSection);
