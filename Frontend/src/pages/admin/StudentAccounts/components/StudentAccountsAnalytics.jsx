import { useState, useEffect, useMemo, useRef } from "react";
import {
  TrendingUp,
  BarChart3,
  PieChart,
  MapPin,
  GraduationCap,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Calendar,
  BookOpen,
  Compass,
  CircleDot,
} from "lucide-react";
import { getStudentAnalytics } from "../../../../services/admin/candidate-management";
import {
  buildAcademicYearSeries,
  buildAreaChartPaths,
  buildDegreeBreakdown,
  buildLookingForDistribution,
  buildOpenToWorkStats,
  buildPassingYearSeries,
  buildPieSlices,
  buildPolarRoseSectors,
  buildRegistrationTrendData,
  buildStateBreakdown,
  computeTrendScale,
  formatCompactCount,
  getBarHeightPercent,
} from "../utils/studentAnalyticsUtils";

const PERIOD_OPTIONS = [
  { id: "all", label: "All Time" },
  { id: "this_year", label: "This Year" },
  { id: "this_month", label: "This Month" },
  { id: "this_week", label: "This Week" },
];

const STATE_VIEW_TABS = [
  {
    id: "current",
    shortLabel: "Current",
    subtitle: "Current residence state",
    field: "stateDistribution",
  },
  {
    id: "birthplace",
    shortLabel: "Birthplace",
    subtitle: "Birthplace / permanent state",
    field: "birthplaceStateDistribution",
  },
  {
    id: "college",
    shortLabel: "College",
    subtitle: "College institution state",
    field: "collegeStateDistribution",
  },
];

const BAR_CHART_THEMES = {
  blue: {
    barDefault:
      "bg-gradient-to-t from-[#003996] via-[#0A58D0] to-[#60A5FA] shadow-[0_3px_10px_rgba(10,88,208,0.18)]",
    barActive:
      "bg-gradient-to-t from-[#003996] via-[#0A58D0] to-[#3B82F6] shadow-[0_6px_16px_rgba(10,88,208,0.32)] scale-[1.03]",
    ring: "ring-[#003996]/40",
    hoverCell: "bg-blue-50/70",
    cellIdleHover: "hover:bg-blue-50/40",
    guideLine: "border-blue-300/80",
    accentText: "text-[#003996]",
    badge: "bg-blue-50/80 border-blue-200/60 text-[#003996]",
    tickActive: "bg-[#003996]",
    pillActive: "font-bold text-[#003996] bg-blue-50",
  },
  indigo: {
    barDefault:
      "bg-gradient-to-t from-[#312E81] via-[#4F46E5] to-[#818CF8] shadow-[0_3px_10px_rgba(79,70,229,0.18)]",
    barActive:
      "bg-gradient-to-t from-[#312E81] via-[#4338CA] to-[#6366F1] shadow-[0_6px_16px_rgba(79,70,229,0.30)] scale-[1.03]",
    ring: "ring-indigo-600/40",
    hoverCell: "bg-indigo-50/70",
    cellIdleHover: "hover:bg-indigo-50/40",
    guideLine: "border-indigo-300/80",
    accentText: "text-indigo-700",
    badge: "bg-indigo-50/80 border-indigo-200/60 text-indigo-700",
    tickActive: "bg-indigo-700",
    pillActive: "font-bold text-indigo-700 bg-indigo-50",
  },
  teal: {
    barDefault:
      "bg-gradient-to-t from-[#0F766E] via-[#0D9488] to-[#2DD4BF] shadow-[0_3px_10px_rgba(13,148,136,0.18)]",
    barActive:
      "bg-gradient-to-t from-[#115E59] via-[#0D9488] to-[#14B8A6] shadow-[0_6px_16px_rgba(13,148,136,0.30)] scale-[1.03]",
    ring: "ring-teal-700/40",
    hoverCell: "bg-teal-50/70",
    cellIdleHover: "hover:bg-teal-50/40",
    guideLine: "border-teal-300/80",
    accentText: "text-teal-700",
    badge: "bg-teal-50/80 border-teal-200/60 text-teal-700",
    tickActive: "bg-teal-700",
    pillActive: "font-bold text-teal-700 bg-teal-50",
  },
};

const LOOKING_FOR_STYLES = {
  Internship: {
    fill: "#2563EB",
    dot: "bg-blue-600",
    bar: "bg-blue-600",
    track: "bg-blue-50",
    badge: "bg-blue-50 text-blue-700 border-blue-200/80",
    activeCard: "border-blue-300 bg-blue-50/70 shadow-xs",
  },
  Job: {
    fill: "#4F46E5",
    dot: "bg-indigo-600",
    bar: "bg-indigo-600",
    track: "bg-indigo-50",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    activeCard: "border-indigo-300 bg-indigo-50/70 shadow-xs",
  },
  Both: {
    fill: "#0D9488",
    dot: "bg-teal-600",
    bar: "bg-teal-600",
    track: "bg-teal-50",
    badge: "bg-teal-50 text-teal-700 border-teal-200/80",
    activeCard: "border-teal-300 bg-teal-50/70 shadow-xs",
  },
  "Not Specified": {
    fill: "#CBD5E1",
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    track: "bg-slate-100",
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    activeCard: "border-slate-300 bg-slate-100/80 shadow-xs",
  },
  Other: {
    fill: "#D97706",
    dot: "bg-amber-600",
    bar: "bg-amber-600",
    track: "bg-amber-50",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    activeCard: "border-amber-300 bg-amber-50/70 shadow-xs",
  },
};

const STATE_BAR_COLORS = [
  {
    bar: "bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#2DD4BF]",
    barActive: "bg-gradient-to-r from-[#115E59] via-[#0F766E] to-[#14B8A6] shadow-[0_4px_12px_rgba(13,148,136,0.28)]",
    dot: "bg-teal-600",
  },
  {
    bar: "bg-gradient-to-r from-[#0369A1] via-[#0284C7] to-[#38BDF8]",
    barActive: "bg-gradient-to-r from-[#075985] via-[#0369A1] to-[#0EA5E9] shadow-[0_4px_12px_rgba(2,132,199,0.28)]",
    dot: "bg-sky-600",
  },
  {
    bar: "bg-gradient-to-r from-[#1E40AF] via-[#2563EB] to-[#60A5FA]",
    barActive: "bg-gradient-to-r from-[#1E3A8A] via-[#1D4ED8] to-[#3B82F6] shadow-[0_4px_12px_rgba(37,99,235,0.28)]",
    dot: "bg-blue-600",
  },
  {
    bar: "bg-gradient-to-r from-[#3730A3] via-[#4F46E5] to-[#818CF8]",
    barActive: "bg-gradient-to-r from-[#312E81] via-[#4338CA] to-[#6366F1] shadow-[0_4px_12px_rgba(79,70,229,0.28)]",
    dot: "bg-indigo-600",
  },
  {
    bar: "bg-gradient-to-r from-[#047857] via-[#059669] to-[#34D399]",
    barActive: "bg-gradient-to-r from-[#065F46] via-[#047857] to-[#10B981] shadow-[0_4px_12px_rgba(5,150,105,0.28)]",
    dot: "bg-emerald-600",
  },
  {
    bar: "bg-gradient-to-r from-[#475569] via-[#64748B] to-[#94A3B8]",
    barActive: "bg-gradient-to-r from-[#334155] via-[#475569] to-[#64748B] shadow-[0_4px_12px_rgba(71,85,105,0.28)]",
    dot: "bg-slate-600",
  },
];

const DEGREE_ROSE_PALETTE = [
  { fill: "#4F46E5", dot: "bg-indigo-600", badge: "bg-indigo-50 text-indigo-700 border-indigo-200/80" },
  { fill: "#0284C7", dot: "bg-sky-600", badge: "bg-sky-50 text-sky-700 border-sky-200/80" },
  { fill: "#0D9488", dot: "bg-teal-600", badge: "bg-teal-50 text-teal-700 border-teal-200/80" },
  { fill: "#D97706", dot: "bg-amber-600", badge: "bg-amber-50 text-amber-700 border-amber-200/80" },
  { fill: "#E11D48", dot: "bg-rose-600", badge: "bg-rose-50 text-rose-700 border-rose-200/80" },
  { fill: "#7C3AED", dot: "bg-violet-600", badge: "bg-violet-50 text-violet-700 border-violet-200/80" },
];

const getTooltipAlignmentClass = (idx, total) => {
  if (idx <= 1) return "left-0";
  if (idx >= total - 2) return "right-0";
  return "left-1/2 -translate-x-1/2";
};

const getBarFillClass = (count, isActive, theme) => {
  if (count <= 0) {
    return isActive ? "bg-slate-300/90" : "bg-slate-200/80";
  }
  return isActive ? theme.barActive : theme.barDefault;
};

const useAxisSelection = (resetKey) => {
  const [interaction, setInteraction] = useState({
    key: resetKey,
    hoveredIdx: null,
    selectedIdx: null,
  });

  const hoveredIdx = interaction.key === resetKey ? interaction.hoveredIdx : null;
  const selectedIdx = interaction.key === resetKey ? interaction.selectedIdx : null;

  const setHoveredIdx = (idx) =>
    setInteraction((prev) => ({
      key: resetKey,
      hoveredIdx: idx,
      selectedIdx: prev.key === resetKey ? prev.selectedIdx : null,
    }));

  const toggleSelectedIdx = (idx) =>
    setInteraction((prev) => {
      const currentSelected = prev.key === resetKey ? prev.selectedIdx : null;
      return {
        key: resetKey,
        hoveredIdx: prev.key === resetKey ? prev.hoveredIdx : null,
        selectedIdx: currentSelected === idx ? null : idx,
      };
    });

  return { hoveredIdx, selectedIdx, setHoveredIdx, toggleSelectedIdx };
};

function AnimatedCount({ value = 0, duration = 220 }) {
  const numericTarget = Number(value) || 0;
  const [displayed, setDisplayed] = useState(numericTarget);
  const currentRef = useRef(numericTarget);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === numericTarget) return undefined;

    if (
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    ) {
      return undefined;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + (numericTarget - startVal) * eased);
      currentRef.current = nextVal;
      setDisplayed(nextVal);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = numericTarget;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [numericTarget, duration]);

  return <>{displayed.toLocaleString("en-IN")}</>;
}

function ChartInspectionBar({ activeItem, totalCount, theme }) {
  const activeShare =
    activeItem && totalCount > 0
      ? Math.round((activeItem.count / totalCount) * 100)
      : 0;

  return (
    <div className="mb-2 h-8 flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white/90 px-3 text-[11px] overflow-hidden transition-colors duration-200">
      {activeItem ? (
        <>
          <span className="font-semibold text-slate-700 truncate transition-opacity duration-150">
            {activeItem.fullLabel}:{" "}
            <strong className={`${theme.accentText} tabular-nums`}>
              <AnimatedCount value={activeItem.count} />
            </strong>
          </span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border tabular-nums shrink-0 leading-none transition-all duration-200 ${theme.badge}`}
          >
            <AnimatedCount value={activeShare} />% share
          </span>
        </>
      ) : (
        <span className="text-slate-500 truncate">
          Hover or click any point to inspect exact count &amp; share
        </span>
      )}
    </div>
  );
}

function ChartAxesLayout({ points, ticks, hoveredIdx, selectedIdx, theme, children }) {
  return (
    <div className="relative pt-7 pb-1">
      <div className="relative h-44 pl-12">
        {/* Y-Axis Labels & Gridlines */}
        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
          {ticks.map((tick, tickIdx) => (
            <div key={`${tickIdx}-${tick}`} className="relative w-full h-0">
              <span className="absolute left-0 -top-2 w-10 text-[11px] font-semibold tabular-nums text-slate-600 text-right pr-1.5">
                {formatCompactCount(tick)}
              </span>
              <span className="absolute left-[44px] top-0 w-1 border-t-2 border-slate-400" />
              <div
                className={`ml-12 border-b ${
                  tick === 0 ? "border-transparent" : "border-slate-200 border-dashed"
                }`}
              />
            </div>
          ))}
        </div>

        {/* Clear Y-axis & X-axis border */}
        <div className="relative z-10 h-full border-l-2 border-b-2 border-slate-400/90">
          {children}
        </div>
      </div>

      {/* X-Axis Labels & Tick Marks */}
      <div className="pl-12 flex items-start">
        {points.map((item, idx) => {
          const isActive = hoveredIdx === idx || selectedIdx === idx;
          return (
            <div key={item.key} className="flex-1 min-w-0 flex flex-col items-center">
              {item.showTick && (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-0.5 mb-1 ${
                    isActive ? theme.tickActive : "bg-slate-400"
                  }`}
                />
              )}
              <span
                className={
                  item.showTick
                    ? `text-[11px] whitespace-nowrap transition-colors px-1 rounded ${
                        isActive
                          ? theme.pillActive
                          : item.count > 0
                            ? "font-bold text-slate-800"
                            : "font-semibold text-slate-600"
                      }`
                    : "sr-only"
                }
              >
                {item.shortLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function InteractiveAreaLineChart({
  points = [],
  totalCount = 0,
  resetKey = "",
  unitSingular = "candidate",
  unitPlural = "candidates",
}) {
  const { hoveredIdx, selectedIdx, setHoveredIdx, toggleSelectedIdx } =
    useAxisSelection(resetKey);
  const scale = useMemo(() => computeTrendScale(points), [points]);
  const theme = BAR_CHART_THEMES.blue;
  const chartGeometry = useMemo(
    () => buildAreaChartPaths(points, scale.maxScale, 600, 176),
    [points, scale.maxScale]
  );

  const activeIdx = hoveredIdx ?? selectedIdx;
  const activeItem = activeIdx !== null ? points[activeIdx] : null;

  return (
    <div>
      <ChartInspectionBar
        activeItem={activeItem}
        totalCount={totalCount}
        theme={theme}
      />

      <ChartAxesLayout
        points={points}
        ticks={scale.ticks}
        hoveredIdx={hoveredIdx}
        selectedIdx={selectedIdx}
        theme={theme}
      >
        {/* Smooth Gradient Area & Line */}
        <svg
          viewBox="0 0 600 176"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="registrationAreaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0A58D0" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0A58D0" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {chartGeometry.areaPath && (
            <path d={chartGeometry.areaPath} fill="url(#registrationAreaGradient)" />
          )}
          {chartGeometry.linePath && (
            <path
              d={chartGeometry.linePath}
              fill="none"
              stroke="#0A58D0"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Interactive Point Hit Columns & Crisp Circular Nodes */}
        <div className="relative z-10 h-full flex items-stretch">
          {points.map((item, idx) => {
            const coord = chartGeometry.coords[idx];
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedIdx === idx;
            const isActive = isHovered || isSelected;
            const countLabel = item.count === 1 ? unitSingular : unitPlural;
            const tooltipAlign = getTooltipAlignmentClass(idx, points.length);
            const topPct = coord ? coord.yPct : 98;

            return (
              <button
                key={item.key}
                type="button"
                aria-label={`${item.fullLabel}: ${item.count} ${countLabel}`}
                aria-pressed={isSelected}
                onClick={() => toggleSelectedIdx(idx)}
                className="flex-1 min-w-0 h-full relative group cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed border-blue-400/90 pointer-events-none"
                  />
                )}
                {isHovered && (
                  <div
                    className={`absolute -top-8 ${tooltipAlign} bg-slate-900 text-white text-[10.5px] font-semibold px-2.5 py-1 rounded-lg shadow-lg whitespace-nowrap z-20 pointer-events-none ring-1 ring-white/15`}
                  >
                    {item.fullLabel}: {item.count.toLocaleString("en-IN")} {countLabel}
                  </div>
                )}
                {item.count > 0 && points.length <= 15 && (
                  <span
                    style={{ top: `${Math.max(4, topPct - 12)}%` }}
                    className="absolute left-1/2 -translate-x-1/2 text-[10px] font-bold tabular-nums text-[#003996] bg-white/90 px-1 rounded pointer-events-none leading-none"
                  >
                    {formatCompactCount(item.count)}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  style={{ top: `${topPct}%` }}
                  className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[top,width,height,background-color,box-shadow,transform] duration-300 ease-out pointer-events-none ${
                    isActive
                      ? "w-3.5 h-3.5 bg-[#003996] ring-4 ring-blue-200/80 border-2 border-white shadow-sm"
                      : item.count > 0
                        ? "w-2.5 h-2.5 bg-[#0A58D0] border-2 border-white shadow-2xs"
                        : "w-2 h-2 bg-slate-300 border border-white"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </ChartAxesLayout>
    </div>
  );
}

function InteractiveVerticalBarChart({
  points = [],
  totalCount = 0,
  themeKey = "blue",
  variant = "column",
  resetKey = "",
  unitSingular = "candidate",
  unitPlural = "candidates",
  emptyMessage = "No data available for this breakdown",
}) {
  const { hoveredIdx, selectedIdx, setHoveredIdx, toggleSelectedIdx } =
    useAxisSelection(resetKey);
  const scale = useMemo(() => computeTrendScale(points), [points]);
  const theme = BAR_CHART_THEMES[themeKey] || BAR_CHART_THEMES.blue;

  if (!points.length) {
    return <p className="text-xs text-slate-400 py-14 text-center">{emptyMessage}</p>;
  }

  const activeIdx = hoveredIdx ?? selectedIdx;
  const activeItem = activeIdx !== null ? points[activeIdx] : null;
  const isLollipop = variant === "lollipop";

  return (
    <div>
      <ChartInspectionBar
        activeItem={activeItem}
        totalCount={totalCount}
        theme={theme}
      />

      <ChartAxesLayout
        points={points}
        ticks={scale.ticks}
        hoveredIdx={hoveredIdx}
        selectedIdx={selectedIdx}
        theme={theme}
      >
        <div className="relative z-10 h-full flex items-end">
          {points.map((item, idx) => {
            const heightPct = getBarHeightPercent(item.count, scale.maxScale);
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedIdx === idx;
            const isActive = isHovered || isSelected;
            const countLabel = item.count === 1 ? unitSingular : unitPlural;
            const tooltipAlign = getTooltipAlignmentClass(idx, points.length);
            const barFill = getBarFillClass(item.count, isActive, theme);

            return (
              <button
                key={item.key}
                type="button"
                aria-label={`${item.fullLabel}: ${item.count} ${countLabel}`}
                aria-pressed={isSelected}
                onClick={() => toggleSelectedIdx(idx)}
                className={`flex-1 min-w-0 h-full flex flex-col items-center justify-end relative group cursor-pointer focus:outline-none rounded-t-lg transition-colors duration-200 ${
                  points.length > 15 ? "px-[1px]" : "px-1 sm:px-1.5"
                } ${isActive ? theme.hoverCell : theme.cellIdleHover}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-1/2 -translate-x-1/2 border-l border-dashed ${theme.guideLine} pointer-events-none`}
                  />
                )}
                {isHovered && (
                  <div
                    className={`absolute -top-8 ${tooltipAlign} bg-slate-900 text-white text-[10.5px] font-semibold px-2.5 py-1 rounded-lg shadow-lg whitespace-nowrap z-20 pointer-events-none ring-1 ring-white/15`}
                  >
                    {item.fullLabel}: {item.count.toLocaleString("en-IN")} {countLabel}
                  </div>
                )}
                {item.count > 0 && points.length <= 15 && (
                  <span
                    className={`relative z-10 text-[10.5px] font-bold tabular-nums ${theme.accentText} mb-1 leading-none bg-white/85 px-1 rounded`}
                  >
                    {formatCompactCount(item.count)}
                  </span>
                )}
                {isLollipop ? (
                  <div
                    className={`relative z-10 flex flex-col items-center justify-end transition-all duration-300 ${
                      heightPct === 0 ? "h-[8px]" : ""
                    }`}
                    style={heightPct > 0 ? { height: `${heightPct}%` } : undefined}
                  >
                    <span
                      aria-hidden="true"
                      className={`rounded-full shrink-0 transition-transform border-2 border-white shadow-sm ${
                        item.count > 0
                          ? isActive
                            ? "w-4 h-4 bg-teal-700 scale-110 ring-4 ring-teal-100"
                            : "w-3.5 h-3.5 bg-teal-600"
                          : "w-2.5 h-2.5 bg-slate-300"
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`w-[3px] flex-1 rounded-b-full ${
                        item.count > 0
                          ? isActive
                            ? "bg-teal-600"
                            : "bg-gradient-to-b from-teal-500 to-teal-200"
                          : "bg-slate-200"
                      }`}
                    />
                  </div>
                ) : (
                  <div
                    className={`relative z-10 w-full max-w-[26px] rounded-t-lg transition-all duration-300 ${barFill} ${
                      isSelected ? `ring-2 ${theme.ring} ring-offset-1` : ""
                    } ${heightPct === 0 ? "h-[3px]" : ""}`}
                    style={heightPct > 0 ? { height: `${heightPct}%` } : undefined}
                  />
                )}
              </button>
            );
          })}
        </div>
      </ChartAxesLayout>
    </div>
  );
}

function InteractiveHorizontalStateChart({
  states = [],
  stateTypeLabel = "current",
  resetKey = "",
}) {
  const { hoveredIdx, selectedIdx, setHoveredIdx, toggleSelectedIdx } =
    useAxisSelection(resetKey);

  const visibleStates = useMemo(() => states.slice(0, 6), [states]);
  const scale = useMemo(() => computeTrendScale(visibleStates), [visibleStates]);
  const xTicks = useMemo(() => [...scale.ticks].reverse(), [scale.ticks]);
  const totalCount = useMemo(
    () => states.reduce((sum, st) => sum + (Number(st.count) || 0), 0),
    [states]
  );

  if (!visibleStates.length) {
    return (
      <p className="text-xs text-slate-400 py-10 text-center">
        No {stateTypeLabel} state data available
      </p>
    );
  }

  const activeIdx = hoveredIdx ?? selectedIdx;
  const activeState = activeIdx !== null ? visibleStates[activeIdx] : null;
  const topState = visibleStates[0];
  const theme = BAR_CHART_THEMES.teal;

  return (
    <div>
      {/* Top Interactive Inspection Strip */}
      <div className="mb-3 h-8 flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white/90 px-3 text-[11px] overflow-hidden">
        {activeState ? (
          <>
            <span className="font-semibold text-slate-700 truncate">
              {activeState.name}:{" "}
              <strong className="text-teal-700 tabular-nums">
                <AnimatedCount value={activeState.count} />{" "}
                {activeState.count === 1 ? "candidate" : "candidates"}
              </strong>
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border tabular-nums shrink-0 leading-none transition-all duration-200 ${theme.badge}`}
            >
              <AnimatedCount value={activeState.percentage} />% share
            </span>
          </>
        ) : (
          <>
            <span className="text-slate-500 truncate">
              Top hub: <strong className="text-slate-700">{topState.name}</strong> (<AnimatedCount value={topState.count} />)
            </span>
            <span className="text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">
              Total: <AnimatedCount value={totalCount} />
            </span>
          </>
        )}
      </div>

      {/* Unified Single-Row Horizontal Axis Bar Plot (1:1 label-to-bar lock) */}
      <div className="relative">
        <div className="relative">
          {/* Background Vertical Gridlines aligned strictly with Center Plot Column */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex"
          >
            <div className="w-28 sm:w-32 shrink-0 border-r-2 border-slate-400/90" />
            <div className="flex-1 min-w-0 relative">
              <div className="absolute inset-0 flex justify-between">
                {xTicks.map((tick, idx) => (
                  <div
                    key={`vgrid-${idx}-${tick}`}
                    className={`h-full ${
                      idx === 0
                        ? "border-l border-transparent"
                        : "border-l border-slate-200 border-dashed"
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="w-[72px] sm:w-20 shrink-0" />
          </div>

          {/* Interactive Rows (State Label + Plot Bar + Count Pill per row) */}
          <div className="relative z-10 py-1 space-y-0.5">
            {visibleStates.map((st, idx) => {
              const isHovered = hoveredIdx === idx;
              const isSelected = selectedIdx === idx;
              const isActive = isHovered || isSelected;
              const widthPct =
                st.count > 0 && scale.maxScale > 0
                  ? Math.min(100, Math.max(4, Math.round((st.count / scale.maxScale) * 100)))
                  : 0;
              const palette = STATE_BAR_COLORS[idx % STATE_BAR_COLORS.length];

              return (
                <button
                  key={`bar-slot-${idx}`}
                  type="button"
                  aria-label={`${st.name}: ${st.count} (${st.percentage}%)`}
                  aria-pressed={isSelected}
                  onClick={() => toggleSelectedIdx(idx)}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  className={`h-8 w-full flex items-center cursor-pointer focus:outline-none rounded-r-lg transition-colors duration-200 ${
                    isActive ? "bg-teal-50/75" : "hover:bg-teal-50/40"
                  }`}
                >
                  {/* Y-Axis State Label + Tick Notch */}
                  <span className="w-28 sm:w-32 shrink-0 pr-2.5 h-full flex items-center justify-end relative">
                    <span
                      title={st.name}
                      className={`text-[11px] truncate transition-colors ${
                        isActive
                          ? "font-bold text-teal-700"
                          : idx === 0
                            ? "font-bold text-slate-800"
                            : "font-semibold text-slate-600"
                      }`}
                    >
                      {st.name}
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute right-0 top-1/2 -translate-y-1/2 w-1 border-t-2 border-slate-400"
                    />
                  </span>

                  {/* Center Plot Bar (aligned 1:1 to X-axis ticks) */}
                  <span className="flex-1 min-w-0 h-4.5 flex items-center">
                    <span
                      className={`block h-full rounded-r-lg transition-[width,background-color,box-shadow] duration-300 ease-out ${
                        st.count > 0
                          ? isActive
                            ? palette.barActive
                            : palette.bar
                          : "bg-slate-200"
                      } ${isSelected ? "ring-2 ring-teal-700/40 ring-offset-1" : ""}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </span>

                  {/* Right Count & Share Pill */}
                  <span className="w-[72px] sm:w-20 shrink-0 pl-2 flex justify-end">
                    <span
                      className={`text-[10.5px] font-bold tabular-nums px-1.5 py-0.5 rounded bg-white/95 border transition-colors duration-200 whitespace-nowrap ${
                        isActive
                          ? "text-teal-800 border-teal-200"
                          : "text-slate-600 border-slate-200/70"
                      }`}
                    >
                      <AnimatedCount value={st.count} /> (<AnimatedCount value={st.percentage} />%)
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom X-Axis Border + Numeric Scale Ticks */}
        <div className="flex items-start w-full">
          <div className="w-28 sm:w-32 shrink-0" />
          <div className="flex-1 min-w-0 border-t-2 border-slate-400/90 flex items-start justify-between">
            {xTicks.map((tick, idx) => (
              <div
                key={`xtick-${idx}-${tick}`}
                className={`flex flex-col ${
                  idx === 0
                    ? "items-start"
                    : idx === xTicks.length - 1
                      ? "items-end"
                      : "items-center"
                }`}
              >
                <span aria-hidden="true" className="h-1.5 w-0.5 bg-slate-400 mb-0.5" />
                <span className="text-[10.5px] font-semibold tabular-nums text-slate-600 leading-none">
                  {formatCompactCount(tick)}
                </span>
              </div>
            ))}
          </div>
          <div className="w-[72px] sm:w-20 shrink-0" />
        </div>
      </div>
    </div>
  );
}

function InteractiveLookingForPieChart({
  items = [],
  total = 0,
  resetKey = "",
}) {
  const { hoveredIdx, selectedIdx, setHoveredIdx, toggleSelectedIdx } =
    useAxisSelection(resetKey);

  const slices = useMemo(() => buildPieSlices(items, 64, 64, 50), [items]);
  const indexByKey = useMemo(
    () => new Map(items.map((item, idx) => [item.key, idx])),
    [items]
  );

  if (!total || !items.length) {
    return (
      <p className="text-xs text-slate-400 py-10 text-center">
        No preference data available
      </p>
    );
  }

  const activeIdx = hoveredIdx ?? selectedIdx;
  const activeItem = activeIdx !== null ? items[activeIdx] : null;
  const leadItem =
    [...items].sort((a, b) => (b.count || 0) - (a.count || 0))[0] || items[0];

  return (
    <div className="space-y-3 my-auto">
      {/* Top Inspection Strip */}
      <div className="h-8 flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white/90 px-3 text-[11px] overflow-hidden">
        {activeItem ? (
          <>
            <span className="font-semibold text-slate-700 truncate">
              {activeItem.label}:{" "}
              <strong className="text-sky-700 tabular-nums">
                <AnimatedCount value={activeItem.count} />{" "}
                {activeItem.count === 1 ? "candidate" : "candidates"}
              </strong>
            </span>
            <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 border border-sky-200/70 tabular-nums shrink-0 leading-none transition-all duration-200">
              <AnimatedCount value={activeItem.percentage} />% share
            </span>
          </>
        ) : (
          <>
            <span className="text-slate-500 truncate">
              Primary goal: <strong className="text-slate-700">{leadItem.label}</strong> ({leadItem.percentage}%)
            </span>
            <span className="text-[10px] font-semibold text-slate-400 shrink-0">
              Click slice to pin
            </span>
          </>
        )}
      </div>

      {/* Interactive Pie Chart + Category Breakdown */}
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative w-36 h-36 sm:w-40 sm:h-40 shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 128 128"
            className="w-full h-full overflow-visible"
            role="img"
            aria-label={`Opportunity preferences: ${items.map((i) => `${i.label} ${i.count}`).join(", ")}`}
          >
            <circle cx="64" cy="64" r="50" fill="#F1F5F9" />
            {slices.map((slice) => {
              const itemIdx = indexByKey.get(slice.key) ?? 0;
              const style = LOOKING_FOR_STYLES[slice.label] || LOOKING_FOR_STYLES.Other;
              const isActive = activeIdx === itemIdx;
              const transform = isActive
                ? `translate(${slice.popOffsetX}px, ${slice.popOffsetY}px)`
                : "translate(0px, 0px)";
              const opacity = activeIdx !== null && !isActive ? 0.72 : 1;

              return slice.isFullCircle ? (
                <circle
                  key={`pie-${slice.key}`}
                  cx="64"
                  cy="64"
                  r="50"
                  fill={style.fill}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  style={{ opacity }}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(itemIdx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => toggleSelectedIdx(itemIdx)}
                />
              ) : (
                <path
                  key={`pie-${slice.key}`}
                  d={slice.path}
                  fill={style.fill}
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  style={{ transform, opacity }}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(itemIdx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => toggleSelectedIdx(itemIdx)}
                />
              );
            })}
          </svg>
        </div>

        {/* Interactive Legend Rows */}
        <div className="flex-1 w-full space-y-2">
          {items.map((item, idx) => {
            const style = LOOKING_FOR_STYLES[item.label] || LOOKING_FOR_STYLES.Other;
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedIdx === idx;
            const isActive = isHovered || isSelected;

            return (
              <button
                key={item.key}
                type="button"
                aria-label={`${item.label}: ${item.count} (${item.percentage}%)`}
                aria-pressed={isSelected}
                onClick={() => toggleSelectedIdx(idx)}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className={`w-full text-left rounded-xl border px-3 py-2 transition-all cursor-pointer ${
                  isActive
                    ? style.activeCard
                    : "bg-white border-slate-200/70 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span className="flex items-center gap-2 font-semibold text-slate-700 truncate">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} />
                    {item.label}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold border tabular-nums shrink-0 ${style.badge}`}
                  >
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className={`w-full h-1.5 ${style.track} rounded-full overflow-hidden`}>
                  <div
                    className={`h-full ${style.bar} rounded-full transition-all duration-500`}
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function InteractiveDegreeRoseChart({ degrees = [], resetKey = "" }) {
  const { hoveredIdx, selectedIdx, setHoveredIdx, toggleSelectedIdx } =
    useAxisSelection(resetKey);

  const visibleDegrees = useMemo(() => degrees, [degrees]);
  const sectors = useMemo(
    () => buildPolarRoseSectors(visibleDegrees, 64, 64, 16, 52),
    [visibleDegrees]
  );
  const totalCount = useMemo(
    () => degrees.reduce((sum, deg) => sum + (Number(deg.count) || 0), 0),
    [degrees]
  );

  if (!visibleDegrees.length) {
    return (
      <p className="text-xs text-slate-400 py-10 text-center">
        No academic data available
      </p>
    );
  }

  const activeIdx = hoveredIdx ?? selectedIdx;
  const activeDegree = activeIdx !== null ? visibleDegrees[activeIdx] : null;
  const topDegree = visibleDegrees[0];

  return (
    <div className="space-y-3 my-auto">
      {/* Fixed-Height Inspection Strip */}
      <div className="h-8 flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white/90 px-3 text-[11px] overflow-hidden">
        {activeDegree ? (
          <>
            <span className="font-semibold text-slate-700 truncate">
              {activeDegree.name}:{" "}
              <strong className="text-purple-700 tabular-nums">
                <AnimatedCount value={activeDegree.count} />{" "}
                {activeDegree.count === 1 ? "candidate" : "candidates"}
              </strong>
            </span>
            <span className="rounded-md bg-purple-50 px-1.5 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200/70 tabular-nums shrink-0 leading-none">
              <AnimatedCount value={activeDegree.percentage} />% share
            </span>
          </>
        ) : (
          <>
            <span className="text-slate-500 truncate">
              Top stream: <strong className="text-slate-700">{topDegree.name}</strong> (<AnimatedCount value={topDegree.percentage} />%)
            </span>
            <span className="text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">
              Total: <AnimatedCount value={totalCount} />
            </span>
          </>
        )}
      </div>

      {/* Polar Area (Nightingale Rose) Chart + Compact Interactive Legend */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-40 h-40 sm:w-44 sm:h-44 shrink-0 flex items-center justify-center mx-auto sm:mx-0">
          <svg
            viewBox="0 0 128 128"
            className="w-full h-full overflow-visible"
            role="img"
            aria-label={`Degree breakdown: ${visibleDegrees.map((d) => `${d.name} ${d.count}`).join(", ")}`}
          >
            {/* Concentric Reference Rings */}
            {[18, 35, 52].map((ringR) => (
              <circle
                key={`ring-${ringR}`}
                cx="64"
                cy="64"
                r={ringR}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
              />
            ))}

            {sectors.map((sector, idx) => {
              const palette = DEGREE_ROSE_PALETTE[idx % DEGREE_ROSE_PALETTE.length];
              const isActive = activeIdx === idx;
              const transform = isActive
                ? `translate(${sector.popOffsetX}px, ${sector.popOffsetY}px)`
                : "translate(0px, 0px)";
              const opacity = activeIdx !== null && !isActive ? 0.68 : 0.92;

              return sector.isFullCircle ? (
                <circle
                  key={`rose-${sector.name}`}
                  cx="64"
                  cy="64"
                  r={sector.radius}
                  fill={palette.fill}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  style={{ opacity }}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => toggleSelectedIdx(idx)}
                />
              ) : (
                <path
                  key={`rose-${sector.name}`}
                  d={sector.path}
                  fill={palette.fill}
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  style={{ transform, opacity }}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => toggleSelectedIdx(idx)}
                />
              );
            })}
            <circle cx="64" cy="64" r="6" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="2" />
          </svg>
        </div>

        {/* Compact Synchronized Ranked Degree Legend */}
        <div className="w-full sm:max-w-[235px] max-h-[210px] overflow-y-auto pr-0.5 space-y-1">
          {visibleDegrees.map((deg, idx) => {
            const palette = DEGREE_ROSE_PALETTE[idx % DEGREE_ROSE_PALETTE.length];
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedIdx === idx;
            const isActive = isHovered || isSelected;

            return (
              <button
                key={`deg-row-${idx}`}
                type="button"
                aria-label={`${deg.name}: ${deg.count} (${deg.percentage}%)`}
                aria-pressed={isSelected}
                onClick={() => toggleSelectedIdx(idx)}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className={`w-full text-left rounded-lg border px-2 py-1 transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "bg-purple-50/75 border-purple-300 shadow-2xs"
                    : "bg-white border-slate-200/70 hover:border-purple-200"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700 min-w-0 truncate">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${palette.dot}`} />
                    <span className="truncate">{deg.name}</span>
                  </span>
                  <span
                    className={`px-1.5 py-px rounded text-[10px] font-bold border tabular-nums shrink-0 ${palette.badge}`}
                  >
                    <AnimatedCount value={deg.count} /> (<AnimatedCount value={deg.percentage} />%)
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive Real-Time Student Accounts Analytics & Visual Insights
 * Lightweight SVG-based charts with responsive tooltips and zero external heavy libraries.
 */
export default function StudentAccountsAnalytics({
  period = "all",
  onRefreshStats,
}) {
  const [selectedPeriod, setSelectedPeriod] = useState(period || "all");
  const [refreshCount, setRefreshCount] = useState(0);
  const [activeStateTab, setActiveStateTab] = useState("current");
  const [activeDonutSlice, setActiveDonutSlice] = useState(null);

  const requestKey = `${selectedPeriod}|${refreshCount}`;
  const [analyticsState, setAnalyticsState] = useState({
    key: "",
    data: null,
    error: "",
  });

  useEffect(() => {
    let active = true;
    const loadAnalytics = async () => {
      try {
        const res = await getStudentAnalytics({ period: selectedPeriod });
        if (!active) return;
        if (res?.success && res.data) {
          setAnalyticsState({
            key: requestKey,
            data: res.data.data || res.data,
            error: "",
          });
        } else {
          setAnalyticsState({
            key: requestKey,
            data: null,
            error: res?.message || "Failed to load analytics data.",
          });
        }
      } catch (err) {
        if (!active) return;
        console.error("Failed to fetch analytics:", err);
        setAnalyticsState({
          key: requestKey,
          data: null,
          error: "Failed to load analytics data.",
        });
      }
    };

    void loadAnalytics();
    return () => {
      active = false;
    };
  }, [selectedPeriod, requestKey]);

  const isLoading = analyticsState.key !== requestKey;
  const analyticsData = analyticsState.data;
  const errorMessage = isLoading ? "" : analyticsState.error;

  const handlePeriodChange = (newPeriod) => {
    setActiveDonutSlice(null);
    if (newPeriod === selectedPeriod) {
      setRefreshCount((prev) => prev + 1);
    } else {
      setSelectedPeriod(newPeriod);
    }
    if (onRefreshStats) {
      void onRefreshStats(newPeriod);
    }
  };

  // Complete Registration Trend Data (all 12 months or daily buckets)
  const trendData = useMemo(
    () => buildRegistrationTrendData(analyticsData, selectedPeriod),
    [analyticsData, selectedPeriod]
  );

  // Profile Completion Breakdown (also provides true total verified candidate count)
  const completionStats = useMemo(() => {
    const list = analyticsData?.profileCompletion || [];
    let complete = 0;
    let incomplete = 0;
    list.forEach((item) => {
      if (item._id === true || String(item._id) === "true") {
        complete += item.count || 0;
      } else {
        incomplete += item.count || 0;
      }
    });
    const total = complete + incomplete || 1;
    return {
      complete,
      incomplete,
      completePct: Math.round((complete / total) * 100),
      incompletePct: Math.round((incomplete / total) * 100),
      total: complete + incomplete,
    };
  }, [analyticsData]);

  // Degree Distribution against true candidate total
  const degreeDistribution = useMemo(
    () => buildDegreeBreakdown(analyticsData?.degreeDistribution, completionStats.total),
    [analyticsData, completionStats.total]
  );

  // Geographical State Breakdown (Current / Birthplace / College) against true candidate total
  const activeStateConfig =
    STATE_VIEW_TABS.find((t) => t.id === activeStateTab) || STATE_VIEW_TABS[0];

  const stateDistribution = useMemo(
    () =>
      buildStateBreakdown(
        analyticsData?.[activeStateConfig.field],
        completionStats.total
      ),
    [analyticsData, activeStateConfig.field, completionStats.total]
  );

  // Academic Year Distribution
  const academicYearData = useMemo(
    () => buildAcademicYearSeries(analyticsData?.academicYearDistribution),
    [analyticsData]
  );

  // Passing Year Distribution
  const passingYearData = useMemo(
    () => buildPassingYearSeries(analyticsData?.passingYearDistribution),
    [analyticsData]
  );

  // Open to Work Stats
  const openToWorkStats = useMemo(
    () => buildOpenToWorkStats(analyticsData?.openToWorkBreakdown),
    [analyticsData]
  );

  // Looking For (Internship / Job / Both)
  const lookingForData = useMemo(
    () => buildLookingForDistribution(analyticsData?.lookingForDistribution),
    [analyticsData]
  );

  // Experience breakdown
  const experienceStats = useMemo(() => {
    const list = analyticsData?.experienceBreakdown || [];
    let experienced = 0;
    let freshers = 0;
    list.forEach((item) => {
      if (item._id === true || String(item._id) === "true") {
        experienced += item.count || 0;
      } else {
        freshers += item.count || 0;
      }
    });
    const total = experienced + freshers || 1;
    return {
      experienced,
      freshers,
      experiencedPct: Math.round((experienced / total) * 100),
      freshersPct: Math.round((freshers / total) * 100),
      total: experienced + freshers,
    };
  }, [analyticsData]);

  const donutRadius = 44;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const openArcLength =
    openToWorkStats.total > 0
      ? (openToWorkStats.open / openToWorkStats.total) * donutCircumference
      : 0;
  const notOpenArcLength =
    openToWorkStats.total > 0 ? donutCircumference - openArcLength : 0;

  const readinessRadius = 42;
  const readinessCircumference = 2 * Math.PI * readinessRadius;
  const readinessArcLength =
    completionStats.total > 0
      ? (completionStats.completePct / 100) * readinessCircumference
      : 0;

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-6">
      {/* Analytics Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#003996] to-[#005DF6] text-white shadow-xs flex items-center justify-center shrink-0">
              <BarChart3 className="w-4.5 h-4.5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Candidate Analytics & Visual Distribution
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time visual insights on candidate registration trends, academic streams, preferences, and completion rates.
              </p>
            </div>
          </div>
        </div>

        {/* Period Selector & Refresh Button */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/70 p-1 text-xs">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePeriodChange(p.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  selectedPeriod === p.id
                    ? "bg-white text-[#003996] shadow-xs ring-1 ring-slate-200/70"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setRefreshCount((prev) => prev + 1)}
            disabled={isLoading}
            className="p-2 rounded-xl border border-slate-200/90 bg-white hover:bg-blue-50/60 hover:border-blue-200 text-slate-600 hover:text-[#003996] transition-all cursor-pointer shadow-2xs"
            title="Refresh Analytics"
            aria-label="Refresh Analytics"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#0A58D0]" : ""}`} />
          </button>
        </div>
      </div>

      {isLoading && !analyticsData && (
        <div className="py-16 text-center text-slate-400">
          <div className="inline-flex items-center gap-2 text-sm">
            <div className="w-4 h-4 border-2 border-[#0A58D0] border-t-transparent rounded-full animate-spin" />
            <span>Loading real-time analytics data...</span>
          </div>
        </div>
      )}

      {!isLoading && errorMessage && (
        <div className="py-10 text-center space-y-3">
          <p className="text-sm text-rose-600 font-medium">{errorMessage}</p>
          <button
            type="button"
            onClick={() => setRefreshCount((prev) => prev + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {analyticsData && !errorMessage && (
        <div
          className={`grid grid-cols-1 lg:grid-cols-2 gap-5 transition-opacity duration-200 ${
            isLoading ? "opacity-65 pointer-events-none" : "opacity-100"
          }`}
        >
          {/* 1. Registration Growth Trend (Area / Line Chart) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-100 text-[#0A58D0] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-3.5 h-3.5" />
                </span>
                <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">Registration Growth Trend</h4>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50/80 border border-blue-200/60 text-[11px] font-semibold text-[#003996]">
                {trendData.subtitle} · Total: {trendData.totalCount.toLocaleString("en-IN")}
              </span>
            </div>

            <InteractiveAreaLineChart
              points={trendData.points}
              totalCount={trendData.totalCount}
              resetKey={requestKey}
            />
          </div>

          {/* 2. Profile Completion & Readiness (Radial Progress Ring + Experience Split) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <PieChart className="w-3.5 h-3.5" />
                </span>
                <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">Profile Completion & Readiness</h4>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/70 text-[11px] font-semibold text-slate-600">
                Total: {completionStats.total}
              </span>
            </div>

            <div className="space-y-4 my-auto">
              <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl bg-white border border-slate-200/70 p-4 shadow-2xs">
                {/* SVG Radial Gauge Ring */}
                <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90" aria-hidden="true">
                    <circle
                      cx="55"
                      cy="55"
                      r={readinessRadius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="10"
                    />
                    {completionStats.total > 0 && (
                      <circle
                        cx="55"
                        cy="55"
                        r={readinessRadius}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={`${readinessArcLength} ${readinessCircumference}`}
                        className="transition-all duration-500"
                      />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-xl font-extrabold text-emerald-700 tabular-nums leading-none">
                      {completionStats.completePct}%
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 mt-1">
                      Completed
                    </span>
                  </div>
                </div>

                {/* Completion Status Summary */}
                <div className="flex-1 w-full space-y-2.5">
                  <div className="flex items-center justify-between rounded-lg bg-emerald-50/70 border border-emerald-200/70 px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Complete Profile
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700">
                      {completionStats.complete} ({completionStats.completePct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-lg bg-amber-50/70 border border-amber-200/70 px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-700 font-semibold">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                      Incomplete Profile
                    </span>
                    <span className="font-bold tabular-nums text-amber-700">
                      {completionStats.incomplete} ({completionStats.incompletePct}%)
                    </span>
                  </div>
                </div>
              </div>

              {/* Experience split meter */}
              <div className="rounded-xl bg-white border border-slate-200/70 p-3 shadow-2xs space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Briefcase className="w-3.5 h-3.5 text-[#0A58D0]" />
                    Experienced: <strong className="text-slate-900 tabular-nums">{experienceStats.experienced} ({experienceStats.experiencedPct}%)</strong>
                  </span>
                  <span className="font-medium">
                    Freshers: <strong className="text-slate-900 tabular-nums">{experienceStats.freshers} ({experienceStats.freshersPct}%)</strong>
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-gradient-to-r from-[#003996] to-[#0A58D0] transition-all duration-500"
                    style={{ width: `${experienceStats.experiencedPct}%` }}
                  />
                  <div
                    className="h-full bg-sky-200 transition-all duration-500"
                    style={{ width: `${experienceStats.freshersPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. Current Academic Year Graph (Vertical Column Bars) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <BookOpen className="w-3.5 h-3.5" />
                </span>
                <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">Current Academic Year</h4>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50/80 border border-indigo-200/60 text-[11px] font-semibold text-indigo-700">
                1st Year to PG · Total: {academicYearData.totalCount.toLocaleString("en-IN")}
              </span>
            </div>

            <InteractiveVerticalBarChart
              points={academicYearData.points}
              totalCount={academicYearData.totalCount}
              themeKey="indigo"
              variant="column"
              resetKey={`${requestKey}|academicYear`}
              emptyMessage="No academic year data available"
            />
          </div>

          {/* 4. Passing Year-Wise Enrollment (Interactive Lollipop Chart) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center shrink-0">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
                <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">Passing Year-Wise Enrollment</h4>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50/80 border border-teal-200/60 text-[11px] font-semibold text-teal-700">
                Graduation batches · Total: {passingYearData.totalCount.toLocaleString("en-IN")}
              </span>
            </div>

            <InteractiveVerticalBarChart
              points={passingYearData.points}
              totalCount={passingYearData.totalCount}
              themeKey="teal"
              variant="lollipop"
              resetKey={`${requestKey}|passingYear`}
              emptyMessage="No passing year enrollment data available"
            />
          </div>

          {/* 5. Open to Work vs Not Open (Donut Chart) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <CircleDot className="w-3.5 h-3.5" />
                </span>
                <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">Open to Work Status</h4>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/70 text-[11px] font-semibold text-slate-600">
                Total: {openToWorkStats.total}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
              {/* Interactive SVG Donut Chart */}
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 120 120"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={`Open to Work: ${openToWorkStats.open} (${openToWorkStats.openPct}%), Not Open to Work: ${openToWorkStats.notOpen} (${openToWorkStats.notOpenPct}%)`}
                >
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="16"
                  />
                  {openToWorkStats.total > 0 && openArcLength > 0 && (
                    <circle
                      cx="60"
                      cy="60"
                      r={donutRadius}
                      fill="none"
                      stroke="#059669"
                      strokeWidth={activeDonutSlice === "open" ? 19 : 16}
                      strokeDasharray={`${openArcLength} ${donutCircumference}`}
                      strokeDashoffset={0}
                      className="transition-all duration-300 cursor-pointer"
                      onMouseEnter={() => setActiveDonutSlice("open")}
                      onMouseLeave={() => setActiveDonutSlice(null)}
                    />
                  )}
                  {openToWorkStats.total > 0 && notOpenArcLength > 0 && (
                    <circle
                      cx="60"
                      cy="60"
                      r={donutRadius}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth={activeDonutSlice === "closed" ? 19 : 16}
                      strokeDasharray={`${notOpenArcLength} ${donutCircumference}`}
                      strokeDashoffset={-openArcLength}
                      className="transition-all duration-300 cursor-pointer"
                      onMouseEnter={() => setActiveDonutSlice("closed")}
                      onMouseLeave={() => setActiveDonutSlice(null)}
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                  <span className="text-xl font-extrabold text-slate-900 tabular-nums leading-none">
                    {activeDonutSlice === "closed"
                      ? `${openToWorkStats.notOpenPct}%`
                      : `${openToWorkStats.openPct}%`}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 mt-1">
                    {activeDonutSlice === "closed" ? "Not Open" : "Open to Work"}
                  </span>
                </div>
              </div>

              {/* Donut Breakdown Legend Cards */}
              <div className="flex-1 w-full space-y-2.5">
                <button
                  type="button"
                  onMouseEnter={() => setActiveDonutSlice("open")}
                  onMouseLeave={() => setActiveDonutSlice(null)}
                  onFocus={() => setActiveDonutSlice("open")}
                  onBlur={() => setActiveDonutSlice(null)}
                  className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                    activeDonutSlice === "open"
                      ? "bg-emerald-50/70 border-emerald-300 shadow-xs"
                      : "bg-white border-slate-200/70 hover:border-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-2 font-semibold text-slate-800">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0" />
                      Open to Work
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700">
                      {openToWorkStats.open} ({openToWorkStats.openPct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-emerald-50 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                      style={{ width: `${openToWorkStats.openPct}%` }}
                    />
                  </div>
                </button>

                <button
                  type="button"
                  onMouseEnter={() => setActiveDonutSlice("closed")}
                  onMouseLeave={() => setActiveDonutSlice(null)}
                  onFocus={() => setActiveDonutSlice("closed")}
                  onBlur={() => setActiveDonutSlice(null)}
                  className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer ${
                    activeDonutSlice === "closed"
                      ? "bg-amber-50/70 border-amber-300 shadow-xs"
                      : "bg-white border-slate-200/70 hover:border-amber-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-2 font-semibold text-slate-800">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                      Not Open to Work
                    </span>
                    <span className="font-bold tabular-nums text-amber-700">
                      {openToWorkStats.notOpen} ({openToWorkStats.notOpenPct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-amber-50 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all duration-500"
                      style={{ width: `${openToWorkStats.notOpenPct}%` }}
                    />
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* 6. Opportunity Preference (Interactive Pie Chart + Legend) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                  <Compass className="w-3.5 h-3.5" />
                </span>
                <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">Looking For (Internship / Job / Both)</h4>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/70 text-[11px] font-semibold text-slate-600">
                Total: {lookingForData.total}
              </span>
            </div>

            <InteractiveLookingForPieChart
              items={lookingForData.items}
              total={lookingForData.total}
              resetKey={`${requestKey}|lookingFor`}
            />
          </div>

          {/* 7. Degree Distribution (Interactive Polar Rose Chart) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-3.5 h-3.5" />
                </span>
                <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">Degree & Academic Stream</h4>
              </div>
              <span className="text-[11px] font-medium text-slate-400">Top candidate qualifications</span>
            </div>

            <InteractiveDegreeRoseChart
              degrees={degreeDistribution}
              resetKey={`${requestKey}|degree`}
            />
          </div>

          {/* 8. State-Wise Accounts (Proportional Bento Strip + Horizontal Lollipop Tracks) */}
          <div className="border border-slate-200/80 rounded-2xl p-5 bg-gradient-to-b from-white to-slate-50/50 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center shrink-0">
                  <MapPin className="w-3.5 h-3.5" />
                </span>
                <div>
                  <h4 className="text-xs sm:text-[13px] font-bold text-slate-800">State-Wise Accounts</h4>
                  <p className="text-[11px] text-slate-400">{activeStateConfig.subtitle}</p>
                </div>
              </div>

              <div
                className="inline-flex rounded-lg border border-slate-200/90 bg-slate-100/80 p-0.5 text-[11px]"
                role="tablist"
                aria-label="State breakdown type"
              >
                {STATE_VIEW_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeStateTab === tab.id}
                    onClick={() => setActiveStateTab(tab.id)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                      activeStateTab === tab.id
                        ? "bg-white text-teal-700 shadow-2xs ring-1 ring-slate-200/70"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <InteractiveHorizontalStateChart
              states={stateDistribution}
              stateTypeLabel={activeStateConfig.shortLabel.toLowerCase()}
              resetKey={`${requestKey}|${activeStateTab}`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
