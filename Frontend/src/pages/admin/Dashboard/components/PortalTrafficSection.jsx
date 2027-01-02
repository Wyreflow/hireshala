import { memo, useMemo, useState } from "react";
import { createEmptyPortalTraffic } from "../data/masterDashboardData";

const TIME_WINDOWS = [
  { key: "today", label: "Today" },
  { key: "thisMonth", label: "This Month" },
  { key: "thisYear", label: "This Year" },
];

const PORTAL_FILTER_OPTIONS = [
  { key: "combined", label: "All" },
  { key: "student", label: "Student" },
  { key: "recruiter", label: "Recruiter" },
];

const TOTAL_COLOR = "#0F172A";
const UNIQUE_COLOR = "#60A5FA";

const formatCount = (value) => {
  const num = Number(value);
  return Number.isFinite(num)
    ? Math.max(0, Math.round(num)).toLocaleString("en-IN")
    : "0";
};

const computeNiceYAxis = (maxVal) => {
  if (maxVal <= 0) return [0, 10, 20, 30, 40];
  const rawStep = maxVal / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const residual = rawStep / magnitude;
  let niceStep = magnitude;
  if (residual > 5) niceStep = 10 * magnitude;
  else if (residual > 2) niceStep = 5 * magnitude;
  else if (residual > 1) niceStep = 2 * magnitude;
  niceStep = Math.max(1, niceStep);
  return [0, niceStep, niceStep * 2, niceStep * 3, niceStep * 4];
};

function DualLineTrendChart({ points = [], ariaLabel }) {
  const safePoints = points.length > 0 ? points : [{ label: "-", total: 0, unique: 0 }];
  const maxVal = Math.max(
    ...safePoints.flatMap((p) => [Number(p.total) || 0, Number(p.unique) || 0]),
    0
  );
  const yTicks = computeNiceYAxis(maxVal);
  const yMax = yTicks[yTicks.length - 1] || 40;

  const width = 460;
  const height = 152;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 12;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xForIndex = (idx) => {
    if (safePoints.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (safePoints.length - 1)) * plotW;
  };
  const yForValue = (val) => {
    const ratio = Math.min(1, Math.max(0, (Number(val) || 0) / yMax));
    return padTop + plotH - ratio * plotH;
  };

  const coords = safePoints.map((pt, idx) => ({
    label: pt.label,
    total: Number(pt.total) || 0,
    unique: Number(pt.unique) || 0,
    x: xForIndex(idx),
    yTotal: yForValue(pt.total),
    yUnique: yForValue(pt.unique),
  }));

  const buildLinePath = (key) =>
    coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c[key].toFixed(1)}`)
      .join(" ");

  const buildAreaPath = (key) => {
    if (coords.length === 0) return "";
    const baseline = (padTop + plotH).toFixed(1);
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${buildLinePath(key)} L ${last.x.toFixed(1)} ${baseline} L ${first.x.toFixed(1)} ${baseline} Z`;
  };

  const showEveryNthLabel = safePoints.length > 14 ? 2 : 1;

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[148px] overflow-visible"
        role="img"
        aria-label={ariaLabel}
      >
        {yTicks.map((tick) => {
          const y = yForValue(tick);
          return (
            <g key={`y-${tick}`}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fill="#94A3B8"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {coords.map((c, idx) => (
          <g key={`x-${c.label}-${idx}`}>
            <line
              x1={c.x}
              x2={c.x}
              y1={padTop}
              y2={padTop + plotH}
              stroke="#F1F5F9"
              strokeWidth="1"
            />
            {idx % showEveryNthLabel === 0 && (
              <text
                x={c.x}
                y={height - 6}
                textAnchor="middle"
                fontSize="9"
                fill="#64748B"
              >
                {c.label}
              </text>
            )}
          </g>
        ))}

        <path d={buildAreaPath("yTotal")} fill="rgba(15, 23, 42, 0.05)" />
        <path d={buildAreaPath("yUnique")} fill="rgba(96, 165, 250, 0.08)" />

        <path
          d={buildLinePath("yTotal")}
          fill="none"
          stroke={TOTAL_COLOR}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={buildLinePath("yUnique")}
          fill="none"
          stroke={UNIQUE_COLOR}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {coords.map((c) => (
          <g key={`pts-${c.label}`}>
            <circle cx={c.x} cy={c.yTotal} r="2.7" fill="#FFFFFF" stroke={TOTAL_COLOR} strokeWidth="1.8">
              <title>{`${c.label} · Total: ${formatCount(c.total)}`}</title>
            </circle>
            <circle cx={c.x} cy={c.yUnique} r="2.7" fill="#FFFFFF" stroke={UNIQUE_COLOR} strokeWidth="1.8">
              <title>{`${c.label} · Unique: ${formatCount(c.unique)}`}</title>
            </circle>
          </g>
        ))}
      </svg>

      <div className="mt-1.5 flex items-center justify-center gap-5 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block w-5 h-2 rounded-[2px] border-2"
            style={{ borderColor: TOTAL_COLOR }}
          />
          <span>Total</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block w-5 h-2 rounded-[2px] border-2"
            style={{ borderColor: UNIQUE_COLOR }}
          />
          <span>Unique</span>
        </span>
      </div>
    </div>
  );
}

function DatePickerInput({ ariaLabel, value, min, max, onChange }) {
  const openPicker = (input) => {
    try {
      input?.showPicker?.();
    } catch {
      // Ignore browsers/test environments without showPicker support
    }
  };

  return (
    <input
      type="date"
      aria-label={ariaLabel}
      value={value}
      min={min || undefined}
      max={max || undefined}
      onChange={(e) => onChange(e.target.value)}
      onClick={(e) => openPicker(e.currentTarget)}
      onBeforeInput={(e) => e.preventDefault()}
      onPaste={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPicker(e.currentTarget);
          return;
        }
        if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete") {
          e.preventDefault();
        }
      }}
      className="px-2.5 py-1 text-[11.5px] font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-[#0F172A] cursor-pointer caret-transparent select-none"
    />
  );
}

function MetricCard({ label, value, subtext }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 shadow-2xs min-w-0">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
        {formatCount(value)}
      </div>
      <div className="mt-0.5 text-[10.5px] text-slate-400 truncate">{subtext}</div>
    </div>
  );
}

function PortalTrafficSection({
  data,
  startDate = "",
  endDate = "",
  onDateRangeChange,
  onResetDates,
}) {
  const [period, setPeriod] = useState("today");
  const [portalFilter, setPortalFilter] = useState("combined");

  const payload = data || createEmptyPortalTraffic();
  const emptyDefaults = useMemo(() => createEmptyPortalTraffic(), []);
  const hasCustomDates = Boolean(startDate || endDate);
  const customData = hasCustomDates ? payload.custom : null;

  const activeLogins =
    customData?.logins ||
    payload.logins?.[period] ||
    emptyDefaults.logins.today;
  const activeVisits =
    customData?.preLoginVisits ||
    payload.preLoginVisits?.[period] ||
    emptyDefaults.preLoginVisits.today;
  const rawTrend =
    customData?.trend ||
    payload.trends?.[period] ||
    emptyDefaults.trends.today;

  const selectedLoginStats = activeLogins?.[portalFilter] || { unique: 0, total: 0 };

  const loginTrendPoints = useMemo(() => {
    const keyMap = {
      combined: ["loginsTotal", "loginsUnique"],
      student: ["studentTotal", "studentUnique"],
      recruiter: ["recruiterTotal", "recruiterUnique"],
    };
    const [totalKey, uniqueKey] = keyMap[portalFilter] || keyMap.combined;
    return (rawTrend || []).map((row) => ({
      label: row.label,
      total: Number(row[totalKey]) || 0,
      unique: Number(row[uniqueKey]) || 0,
    }));
  }, [rawTrend, portalFilter]);

  const visitTrendPoints = useMemo(
    () =>
      (rawTrend || []).map((row) => ({
        label: row.label,
        total: Number(row.visitsTotal) || 0,
        unique: Number(row.visitsUnique) || 0,
      })),
    [rawTrend]
  );

  const handlePeriodSelect = (nextPeriod) => {
    setPeriod(nextPeriod);
    if (hasCustomDates) {
      onResetDates?.();
    }
  };

  return (
    <section id="sec-portal-traffic" className="space-y-3.5 min-w-0">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 mr-1">
            01. Portal Logins &amp; Website Traffic
          </h2>
          <div className="inline-flex items-center gap-1.5">
            {TIME_WINDOWS.map((win) => {
              const isActive = !hasCustomDates && period === win.key;
              return (
                <button
                  key={win.key}
                  type="button"
                  onClick={() => handlePeriodSelect(win.key)}
                  aria-pressed={isActive}
                  className={`px-3 py-1 rounded-lg text-[11.5px] font-semibold transition cursor-pointer ${
                    isActive
                      ? "bg-[#0F172A] text-white shadow-2xs"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {win.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DatePickerInput
            ariaLabel="Start date"
            value={startDate}
            max={endDate}
            onChange={(val) => onDateRangeChange?.(val, endDate)}
          />
          <DatePickerInput
            ariaLabel="End date"
            value={endDate}
            min={startDate}
            onChange={(val) => onDateRangeChange?.(startDate, val)}
          />
          {hasCustomDates && (
            <button
              type="button"
              onClick={() => onResetDates?.()}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 min-w-0">
        {/* Left: Portal Logins */}
        <div className="xl:col-span-6 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900">Portal Logins</h3>
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
              {PORTAL_FILTER_OPTIONS.map((opt) => {
                const active = portalFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPortalFilter(opt.key)}
                    aria-pressed={active}
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#0F172A] text-white"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="Total Logins"
              value={selectedLoginStats.total}
              subtext={`Student ${formatCount(activeLogins.student?.total)} · Recruiter ${formatCount(activeLogins.recruiter?.total)}`}
            />
            <MetricCard
              label="Unique Users"
              value={selectedLoginStats.unique}
              subtext={`Student ${formatCount(activeLogins.student?.unique)} · Recruiter ${formatCount(activeLogins.recruiter?.unique)}`}
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-900">
                Portal Logins Trend
              </span>
              <span className="text-[10.5px] text-slate-400">
                Total &amp; Unique Logins
              </span>
            </div>
            <DualLineTrendChart
              points={loginTrendPoints}
              ariaLabel="Portal logins trend chart"
            />
          </div>
        </div>

        {/* Right: Website Traffic Before Login */}
        <div className="xl:col-span-6 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900">Website Traffic</h3>
            <span className="text-[11px] text-slate-400">
              Before Login · Main Website
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="Total Page Views"
              value={activeVisits.overallViews}
              subtext="Overall pre-login page views"
            />
            <MetricCard
              label="Unique Visitors"
              value={activeVisits.uniqueVisitors}
              subtext="Distinct pre-login visitors"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-900">
                Website Traffic Trend
              </span>
              <span className="text-[10.5px] text-slate-400">
                Page Views &amp; Unique Visitors
              </span>
            </div>
            <DualLineTrendChart
              points={visitTrendPoints}
              ariaLabel="Website traffic trend chart"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export default memo(PortalTrafficSection);
