import { Activity, AlertCircle, BarChart3, RefreshCw, ShieldAlert } from "lucide-react";
import {
  getCategoryLabel,
  getCorrelationLabel,
  getRulePlainTitle,
} from "../securityThreatDescriptions";
import SeverityBadge from "./SeverityBadge";

const SEVERITY_COLORS = {
  CRITICAL: "bg-rose-600",
  HIGH: "bg-orange-500",
  MEDIUM: "bg-amber-400",
  LOW: "bg-slate-400",
};

export default function SecurityAnalyticsSection({
  analytics,
  stats,
  loading,
  error,
  onRetry,
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" aria-busy="true">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-52 rounded-xl border border-slate-200/80 bg-slate-50/70 animate-pulse p-4"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-rose-700 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        )}
      </div>
    );
  }

  const timelineRows = Array.isArray(analytics?.timeline) ? analytics.timeline : [];
  const topRules = Array.isArray(analytics?.topRules) ? analytics.topRules : [];
  const topCategories = Array.isArray(analytics?.topCategories) ? analytics.topCategories : [];
  const topCorrelations = Array.isArray(analytics?.topCorrelations)
    ? analytics.topCorrelations
    : [];
  const severityCounts = stats?.events?.bySeverity || {};
  const totalSeverityEvents = Object.values(severityCounts).reduce(
    (sum, n) => sum + Number(n || 0),
    0,
  );

  // Group hourly buckets cleanly across severities
  const hourlyMap = new Map();
  for (const row of timelineRows) {
    const hour = row?._id?.hour;
    const sev = row?._id?.severity || "LOW";
    if (!hour) continue;
    const bucket = hourlyMap.get(hour) || {
      hour,
      total: 0,
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
    };
    const count = Number(row.count || 0);
    bucket[sev] = (bucket[sev] || 0) + count;
    bucket.total += count;
    hourlyMap.set(hour, bucket);
  }
  const hourlySeries = Array.from(hourlyMap.values()).slice(-18);
  const maxHourlyTotal = Math.max(1, ...hourlySeries.map((b) => b.total));

  const maxRuleCount = Math.max(1, ...topRules.map((r) => Number(r.count || 0)));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Hourly Trends */}
        <section
          aria-label="Hourly security event trends"
          className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#005DF6]" />
              <h3 className="text-sm font-semibold text-slate-800">
                Hourly Security Event Trends
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              Last {analytics?.windowHours || 24}h
            </span>
          </div>

          {hourlySeries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No hourly trend activity recorded for the selected window.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="overflow-x-auto">
                <div
                  className="h-36 flex items-end gap-1.5 border-b border-slate-100 pb-2 pt-2 min-w-full"
                  role="img"
                  aria-label="Bar chart of hourly security events by severity"
                >
                  {hourlySeries.map((bucket) => {
                    const pct = Math.max(6, Math.round((bucket.total / maxHourlyTotal) * 100));
                    const labelHour = bucket.hour.slice(11, 16);
                    return (
                      <div
                        key={bucket.hour}
                        className="flex-1 flex flex-col items-center justify-end h-full min-w-[14px]"
                        title={`${labelHour} UTC: ${bucket.total} events (Critical: ${bucket.CRITICAL}, High: ${bucket.HIGH})`}
                      >
                        <div
                          className="w-full rounded-t-sm overflow-hidden flex flex-col-reverse bg-slate-100"
                          style={{ height: `${pct}%` }}
                        >
                          {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((sev) => {
                            const segCount = bucket[sev] || 0;
                            if (!segCount) return null;
                            const segPct = Math.round((segCount / bucket.total) * 100);
                            return (
                              <div
                                key={sev}
                                className={SEVERITY_COLORS[sev]}
                                style={{ height: `${segPct}%` }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>{hourlySeries[0]?.hour?.slice(11, 16)} UTC</span>
                <div className="flex items-center gap-3">
                  {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((sev) => (
                    <span key={sev} className="inline-flex items-center gap-1">
                      <span className={`w-2 h-2 rounded-full ${SEVERITY_COLORS[sev]}`} />
                      {sev}
                    </span>
                  ))}
                </div>
                <span>{hourlySeries[hourlySeries.length - 1]?.hour?.slice(11, 16)} UTC</span>
              </div>
            </div>
          )}
        </section>

        {/* Severity & Category Distribution */}
        <section
          aria-label="Severity and category distribution"
          className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#005DF6]" />
            <h3 className="text-sm font-semibold text-slate-800">
              Severity &amp; Category Distribution
            </h3>
          </div>

          {totalSeverityEvents === 0 && topCategories.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No severity or category telemetry recorded in this window.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((sev) => {
                  const count = Number(severityCounts[sev] || 0);
                  const pct =
                    totalSeverityEvents > 0
                      ? Math.round((count / totalSeverityEvents) * 100)
                      : 0;
                  return (
                    <div key={sev} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{sev}</span>
                        <span className="text-slate-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${SEVERITY_COLORS[sev]}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {topCategories.length > 0 && (
                <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                  {topCategories.slice(0, 8).map((cat) => (
                    <span
                      key={cat._id}
                      className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] text-slate-700"
                    >
                      {getCategoryLabel(cat._id)}: <strong>{cat.count}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Top Detection Rules & Correlation Patterns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section
          aria-label="Top triggered detection rules"
          className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#005DF6]" />
            <h3 className="text-sm font-semibold text-slate-800">
              Top Detection Rules
            </h3>
          </div>
          {topRules.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No triggered detection rules in this window.
            </p>
          ) : (
            <div className="space-y-2.5">
              {topRules.slice(0, 8).map((rule) => {
                const count = Number(rule.count || 0);
                const widthPct = Math.max(4, Math.round((count / maxRuleCount) * 100));
                return (
                  <div key={rule._id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-700 block truncate">
                          {getRulePlainTitle(rule._id)}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 block truncate">
                          {rule._id}
                        </span>
                      </div>
                      <span className="text-slate-500 shrink-0">
                        {count}
                        {rule.highOrCritical ? ` (${rule.highOrCritical} High/Crit)` : ""}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#005DF6]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-label="Active risk correlation patterns"
          className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3"
        >
          <h3 className="text-sm font-semibold text-slate-800">
            Observed Correlation Patterns
          </h3>
          {topCorrelations.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No multi-signal incident correlation patterns observed in this window.
            </p>
          ) : (
            <div className="space-y-2">
              {topCorrelations.map((corr) => (
                <div
                  key={corr._id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/60 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-700 block truncate">
                      {getCorrelationLabel(corr._id)}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 block truncate">
                      {corr._id}
                    </span>
                  </div>
                  <SeverityBadge value="HIGH" label={`${corr.count} incidents`} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
