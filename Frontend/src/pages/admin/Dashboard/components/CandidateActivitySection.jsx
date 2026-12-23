import { memo } from "react";
import { DashboardCard, SimpleKpiGrid } from "./DashboardPrimitives";
import { createEmptyCandidateActivity } from "../data/masterDashboardData";

function CandidateActivitySection({ data }) {
  const payload = data || createEmptyCandidateActivity();
  const kpis = payload.kpis || [];
  const preferenceRows = payload.preferenceRows || [];
  const activityRows = payload.platformActivityRows || [];
  const maxPrefCount = Math.max(...preferenceRows.map((r) => Number(r.count) || 0), 1);

  return (
    <section id="sec-candidate-activity" className="space-y-4 min-w-0">
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          07. Candidate Activity &amp; User Management
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Student registrations, profile completion, opportunity preferences, and platform activity summary
        </p>
      </div>

      <SimpleKpiGrid
        items={kpis}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
        <div className="lg:col-span-7 min-w-0">
          <DashboardCard
            title="Candidate Opportunities Preference"
            className="h-full min-w-0 flex flex-col justify-between"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-500">
                    <th className="py-2 pr-4">Category</th>
                    <th className="py-2 text-right">Candidates Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11.5px]">
                  {preferenceRows.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-800">
                        {row.category}
                      </td>
                      <td
                        className={`py-2.5 text-right font-bold tabular-nums ${row.countClassName || "text-slate-900"}`}
                      >
                        {row.display}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100">
              <div className="grid grid-cols-4 gap-3 sm:gap-5 items-end h-44 px-2">
                {preferenceRows.map((bar) => {
                  const count = Number(bar.count) || 0;
                  const fillPct =
                    count > 0 ? Math.max(14, Math.round((count / maxPrefCount) * 100)) : 8;
                  return (
                    <div
                      key={bar.shortLabel}
                      className="flex flex-col items-center justify-end h-full min-w-0"
                    >
                      <div className="w-full max-w-[44px] h-32 bg-slate-200/75 rounded-lg flex flex-col justify-end overflow-hidden p-0">
                        <span className="text-[10px] font-bold text-slate-800 text-center pb-1 tabular-nums">
                          {bar.display}
                        </span>
                        <div
                          className="w-full rounded-t-md transition-all duration-300"
                          style={{
                            height: `${fillPct}%`,
                            backgroundColor: count > 0 ? bar.color : "#CBD5E1",
                          }}
                        />
                      </div>
                      <span className="text-[10.5px] font-medium text-slate-500 mt-2 truncate max-w-full">
                        {bar.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </DashboardCard>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <DashboardCard title="Platform Activity Summary" className="h-full min-w-0">
            <div className="divide-y divide-slate-100">
              {activityRows.map((row) => (
                <div
                  key={row.label}
                  className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4 text-[11.5px]"
                >
                  <span
                    className={
                      row.isTotal ? "font-bold text-slate-900" : "font-medium text-slate-600"
                    }
                  >
                    {row.label}
                  </span>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${row.valueClassName || "text-slate-900"}`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </DashboardCard>
        </div>
      </div>
    </section>
  );
}

export default memo(CandidateActivitySection);
