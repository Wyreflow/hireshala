import { memo } from "react";
import { DashboardCard, SimpleKpiGrid } from "./DashboardPrimitives";
import { createEmptyLiveVacancies } from "../data/masterDashboardData";

function LiveVacanciesSection({ data }) {
  const payload = data || createEmptyLiveVacancies();
  const kpis = payload.kpis || [];
  const vacancyTypeBars = payload.vacancyTypeBars || [];
  const workModeItems = payload.workModeItems || [];
  const maxBarCount = Math.max(...vacancyTypeBars.map((b) => Number(b.count) || 0), 1);

  return (
    <section id="sec-live-vacancies" className="space-y-4 min-w-0">
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          06. Live Vacancies on Hireshala
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Open seat counts by experience level, vacancy type, and work mode
        </p>
      </div>

      <SimpleKpiGrid
        items={kpis}
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
        <div className="lg:col-span-7 min-w-0">
          <DashboardCard
            title="Vacancy Type Distribution"
            subtitle="Full-Time, Internship, Fresher, Experienced & Premium Opportunities"
            className="h-full min-w-0"
          >
            <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-4 sm:p-5">
              <div className="grid grid-cols-5 gap-2 sm:gap-4 items-end h-56">
                {vacancyTypeBars.map((bar) => {
                  const count = Number(bar.count) || 0;
                  const fillPct =
                    count > 0 ? Math.max(10, Math.round((count / maxBarCount) * 100)) : 6;
                  return (
                    <div
                      key={bar.label}
                      className="flex flex-col items-center h-full justify-end min-w-0"
                    >
                      <span
                        className={`text-[10.5px] font-bold mb-1.5 tabular-nums ${bar.valueClassName || "text-slate-800"}`}
                      >
                        {bar.display}
                      </span>
                      <div className="w-full max-w-[44px] h-40 bg-slate-200/75 rounded-lg flex flex-col justify-end overflow-hidden">
                        <div
                          className="w-full rounded-t-md transition-all duration-300"
                          style={{
                            height: `${fillPct}%`,
                            backgroundColor: count > 0 ? bar.color : "#CBD5E1",
                          }}
                        />
                      </div>
                      <span
                        className={`text-[11px] font-medium mt-2 truncate max-w-full ${bar.labelClassName || "text-slate-600"}`}
                      >
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </DashboardCard>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <DashboardCard
            title="Work Mode Vacancy Distribution"
            subtitle="On-site, Remote, and Hybrid open seats across live roles"
            className="h-full min-w-0"
          >
            <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-4 sm:p-5 h-full flex flex-col justify-center space-y-4">
              {workModeItems.map((item) => (
                <div key={item.mode} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className={`font-semibold ${item.modeClassName || "text-slate-800"}`}>
                      {item.mode}
                    </span>
                    <span className={`font-bold tabular-nums ${item.valueClassName || "text-slate-900"}`}>
                      {item.countText}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${item.barClassName || "bg-[#1E3A8A]"}`}
                      style={{ width: `${item.percent ?? 0}%` }}
                    />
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

export default memo(LiveVacanciesSection);
