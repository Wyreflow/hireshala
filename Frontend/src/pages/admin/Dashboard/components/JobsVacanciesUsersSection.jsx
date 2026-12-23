import { memo } from "react";
import { DashboardCard, DashboardDataTable } from "./DashboardPrimitives";
import { createEmptyJobsAndInternships } from "../data/masterDashboardData";

const OPPORTUNITIES_STATUS_COLUMNS = [
  { key: "type", label: "Post Type", cellClassName: "font-semibold text-slate-800 whitespace-nowrap" },
  { key: "total", label: "Total Posts", cellClassName: "font-bold text-slate-900 tabular-nums" },
  { key: "free", label: "Free Posts", cellClassName: "text-slate-500 tabular-nums" },
  { key: "paid", label: "Paid Posts", cellClassName: "font-bold text-[#1D4ED8] tabular-nums" },
  {
    key: "active",
    label: "Active",
    render: (row) => (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-[#047857] text-[10.5px] font-semibold tabular-nums">
        {row.active}
      </span>
    ),
  },
  {
    key: "applications",
    label: "Total Applications",
    cellClassName: "font-bold text-[#4F46E5] tabular-nums",
  },
];

function JobsVacanciesUsersSection({ data }) {
  const payload = data || createEmptyJobsAndInternships();
  const kpis = payload.kpis || [];
  const statusRows = payload.statusRows || [];
  const mixItems = payload.freeVsPaidMix || [];

  return (
    <section id="sec-jobs-internships" className="space-y-4 min-w-0">
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          05. Jobs &amp; Internships Analysis
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Total postings, active vs expired status, and free vs paid stacked comparison
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((item) => (
          <div
            key={item.id}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between min-w-0"
          >
            <div className={`text-[11.5px] font-medium leading-snug ${item.labelClassName || "text-slate-800"}`}>
              {item.label}
            </div>
            <div
              className={`text-lg sm:text-xl font-bold tracking-tight mt-2 tabular-nums ${item.valueClassName || "text-slate-900"}`}
            >
              {item.value}
            </div>
            <div className={`text-[11px] mt-1 leading-snug ${item.subtextClassName || "text-slate-500"}`}>
              {item.subtext}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
        <div className="lg:col-span-7 min-w-0">
          <DashboardCard
            title="Opportunities Status Breakdown"
            className="h-full min-w-0 overflow-hidden text-[11.5px]"
          >
            <DashboardDataTable
              columns={OPPORTUNITIES_STATUS_COLUMNS}
              rows={statusRows}
              rowKey={(row) => row.type}
            />
          </DashboardCard>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <DashboardCard
            title="Free vs Paid Post Mix"
            subtitle="Stacked comparison across Full-Time and Internships"
            action={
              <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600 shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#94A3B8] inline-block" />
                  <span>Free</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8] inline-block" />
                  <span>Paid</span>
                </span>
              </div>
            }
            className="h-full min-w-0"
          >
            <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-3.5 space-y-3.5">
              {mixItems.map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className={`text-[11.5px] font-bold ${item.labelClassName || "text-slate-800"}`}>
                    {item.label}
                  </div>
                  <div className="h-3 w-full rounded-full bg-slate-200/70 overflow-hidden flex gap-0.5 p-0.5">
                    <div
                      className="h-full rounded-l-full bg-[#94A3B8] transition-all duration-300"
                      style={{ width: `${item.freePercent ?? 0}%` }}
                    />
                    <div
                      className="h-full rounded-r-full bg-[#1D4ED8] transition-all duration-300"
                      style={{ width: `${item.paidPercent ?? 0}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Free: <span className="font-semibold text-slate-700">{item.freeText}</span> · Paid:{" "}
                    <span className="font-semibold text-[#1D4ED8]">{item.paidText}</span>
                  </div>
                </div>
              ))}
            </div>
          </DashboardCard>
        </div>
      </div>
    </section>
  );
}

export default memo(JobsVacanciesUsersSection);
