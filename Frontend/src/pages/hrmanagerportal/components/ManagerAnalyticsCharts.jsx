import { useState, useMemo } from 'react';
import {
  TrendingUp,
  BarChart3,
  Calendar as CalendarIcon,
  CheckCircle2,
  AlertCircle,
  Filter,
} from 'lucide-react';

/**
 * Executive Analytics & Comparative Graphs Component
 * Clean, lightweight SVG-based visualization with customizable date range picker.
 */

const getStatusBadgeClass = (isCompleted, isAttention) => {
  if (isCompleted) {
    return 'bg-emerald-50 text-emerald-700 border border-emerald-200/60';
  }
  if (isAttention) {
    return 'bg-amber-50 text-amber-700 border border-amber-200/60';
  }
  return 'bg-blue-50 text-blue-700 border border-blue-200/60';
};

const getProgressBarClass = (isCompleted, isAttention) => {
  if (isCompleted) {
    return 'bg-gradient-to-r from-emerald-500 to-teal-500';
  }
  if (isAttention) {
    return 'bg-gradient-to-r from-amber-500 to-orange-500';
  }
  return 'bg-gradient-to-r from-blue-600 to-indigo-600';
};

const getTargetProgress = (applications, target) => {
  const apps = Number(applications);
  const tgt = Number(target);
  const safeApps = Number.isFinite(apps) ? Math.max(0, apps) : 0;
  const safeTarget = Number.isFinite(tgt) ? Math.max(0, tgt) : 0;

  if (safeTarget <= 0) {
    return { completionPct: 0, progressWidthPct: 0 };
  }

  const rawPct = (safeApps / safeTarget) * 100;
  const completionPct = Math.min(100, Math.max(0, Math.round(rawPct)));

  return {
    completionPct,
    progressWidthPct: completionPct,
  };
};

export default function ManagerAnalyticsCharts({
  hrList = [],
  dailyTrend = [],
  reportPeriod = 'This month',
}) {
  const [activeTab, setActiveTab] = useState('timeline'); // 'comparison' | 'timeline'
  const [hoveredPoint, setHoveredPoint] = useState(null);

  // Date range state for timeline graph (defaults: start of month to today, or last 14 days)
  const defaultDates = useMemo(() => {
    const today = new Date();
    const toStr = today.toISOString().slice(0, 10);
    // 14 days ago by default
    const fromDate = new Date(today);
    fromDate.setDate(today.getDate() - 13);
    const fromStr = fromDate.toISOString().slice(0, 10);
    return { fromStr, toStr };
  }, []);

  const [dateFrom, setDateFrom] = useState(defaultDates.fromStr);
  const [dateTo, setDateTo] = useState(defaultDates.toStr);
  const [quickPreset, setQuickPreset] = useState('14days'); // '7days' | '14days' | 'month' | '30days' | 'custom'

  const teamList = Array.isArray(hrList) ? hrList : [];

  // Quick preset handler
  const handleQuickPreset = (preset) => {
    setQuickPreset(preset);
    const today = new Date();
    const toStr = today.toISOString().slice(0, 10);

    if (preset === '7days') {
      const from = new Date(today);
      from.setDate(today.getDate() - 6);
      setDateFrom(from.toISOString().slice(0, 10));
      setDateTo(toStr);
    } else if (preset === '14days') {
      const from = new Date(today);
      from.setDate(today.getDate() - 13);
      setDateFrom(from.toISOString().slice(0, 10));
      setDateTo(toStr);
    } else if (preset === 'month') {
      const from = new Date(today.getFullYear(), today.getMonth(), 1);
      setDateFrom(from.toISOString().slice(0, 10));
      setDateTo(toStr);
    } else if (preset === '30days') {
      const from = new Date(today);
      from.setDate(today.getDate() - 29);
      setDateFrom(from.toISOString().slice(0, 10));
      setDateTo(toStr);
    }
  };

  // Generate continuous timeline dataset for selected date range
  // Generate continuous timeline dataset for selected date range
  const filteredTimelineData = useMemo(() => {
    const startDate = new Date(dateFrom);
    const endDate = new Date(dateTo);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate > endDate) {
      return [];
    }

    // Map existing backend dailyTrend by normalized date
    const trendMap = new Map();
    if (Array.isArray(dailyTrend)) {
      dailyTrend.forEach((d) => {
        if (d?.date) {
          trendMap.set(d.date.toLowerCase().trim(), d);
        }
      });
    }

    const days = [];
    const maxDays = 60; // limit to 60 days max for SVG readability
    const dayDiff = Math.min(
      maxDays,
      Math.max(1, Math.floor((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1)
    );

    for (let offset = 0; offset < dayDiff; offset += 1) {
      const cur = new Date(startDate);
      cur.setDate(startDate.getDate() + offset);

      const dayLabel = cur.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
      const fullDateStr = cur.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      // Match against backend trend if present
      const match = trendMap.get(dayLabel.toLowerCase().trim());
      const apps = match ? match.applications || 0 : 0;
      const interviews = match ? match.interviews || 0 : 0;

      days.push({
        date: dayLabel,
        fullDate: fullDateStr,
        applications: apps,
        interviews,
      });
    }

    return days;
  }, [dateFrom, dateTo, dailyTrend]);

  const maxTrendVal = Math.max(
    1,
    ...filteredTimelineData.map((d) => Math.max(d.applications || 0, d.interviews || 0))
  );

  // High-level team stats
  const totalTarget = teamList.reduce((acc, h) => acc + (h.target || 0), 0);
  const totalDelivered = teamList.reduce((acc, h) => acc + (h.applications || 0), 0);
  const overallAchievedPct = totalTarget > 0 ? Math.round((totalDelivered / totalTarget) * 100) : 0;
  const targetMetCount = teamList.filter((h) => h.target > 0 && h.applications >= h.target).length;

  const totalRangeApps = filteredTimelineData.reduce((acc, d) => acc + (d.applications || 0), 0);
  const totalRangeInterviews = filteredTimelineData.reduce((acc, d) => acc + (d.interviews || 0), 0);

  // SVG dimensions for timeline chart
  const svgWidth = 640;
  const svgHeight = 180;
  const paddingX = 42;
  const paddingY = 25;
  const plotWidth = svgWidth - paddingX * 2;
  const plotHeight = svgHeight - paddingY * 2;

  const getCoords = (index, value) => {
    const x = paddingX + (index / Math.max(1, filteredTimelineData.length - 1)) * plotWidth;
    const y = svgHeight - paddingY - (value / maxTrendVal) * plotHeight;
    return { x, y };
  };

  const appPoints = filteredTimelineData.map((d, i) => getCoords(i, d.applications || 0));
  const interviewPoints = filteredTimelineData.map((d, i) => getCoords(i, d.interviews || 0));

  const appPath = appPoints.reduce(
    (acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`),
    ''
  );
  const appAreaPath = appPoints.length > 0
    ? `${appPath} L ${appPoints.at(-1)?.x || 0} ${svgHeight - paddingY} L ${appPoints[0].x} ${svgHeight - paddingY} Z`
    : '';

  const interviewPath = interviewPoints.reduce(
    (acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`),
    ''
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden font-['Inter',sans-serif]">
      {/* Header with Switcher Tabs */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
            Performance Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Target achievement comparison and customizable date range application inflow trends ({reportPeriod.toLowerCase()})
          </p>
        </div>

        {/* View Switcher Controls */}
        <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl self-start sm:self-auto border border-slate-200/60">
          <button
            type="button"
            onClick={() => setActiveTab('comparison')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'comparison'
                ? 'bg-white text-[#002A6A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 size={13} />
            <span>Target vs Actual</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'timeline'
                ? 'bg-white text-[#002A6A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp size={13} />
            <span>Timeline Graph</span>
          </button>
        </div>
      </div>

      {/* Top Quick Metrics Strip */}
      <div className="px-5 py-3 bg-slate-50/50 border-b border-slate-100/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div>
          <span className="text-slate-500 font-medium">Team Target Rate</span>
          <p className="text-sm font-bold text-slate-900 mt-0.5">{overallAchievedPct}%</p>
        </div>
        <div>
          <span className="text-slate-500 font-medium">Targets Met</span>
          <p className="text-sm font-bold text-slate-900 mt-0.5">
            {targetMetCount} <span className="text-xs font-normal text-slate-400">/ {teamList.length} HRs</span>
          </p>
        </div>
        <div>
          <span className="text-slate-500 font-medium">Total Delivered</span>
          <p className="text-sm font-bold text-slate-900 mt-0.5">
            {totalDelivered} <span className="text-xs font-normal text-slate-400">/ {totalTarget} target</span>
          </p>
        </div>
        <div>
          <span className="text-slate-500 font-medium">Timeline Inflow</span>
          <p className="text-sm font-bold text-slate-900 mt-0.5">{totalRangeApps} applications</p>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-5">
        {activeTab === 'comparison' ? (
          /* TAB 1: Target vs Actual Comparative Bar List */
          <div className="space-y-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 uppercase tracking-wider pb-1">
              <span>HR Recruiter & Code</span>
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" /> Applications
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 inline-block" /> Assigned Target
                </span>
              </div>
            </div>

            {teamList.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No HR accounts assigned yet. Assign recruiters to view target comparison.
              </div>
            ) : (
              <div className="space-y-3.5">
                {teamList.map((hr) => {
                  const apps = Number(hr.applications ?? 0) || 0;
                  const target = Number(hr.target ?? 0) || 0;
                  const { completionPct, progressWidthPct } = getTargetProgress(apps, target);
                  const targetMarkerPct = target > 0 ? 100 : 0;

                  const isCompleted = completionPct >= 100;
                  const isAttention = completionPct < 80;

                  return (
                    <div
                      key={hr.id || hr._id}
                      className="p-3.5 rounded-xl border border-slate-100 hover:border-slate-200 bg-white hover:bg-slate-50/40 transition-all"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                            {(hr.name || 'HR').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="text-xs font-semibold text-slate-900 block leading-tight">
                              {hr.name || 'Managed Hiring Recruiter'}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono">
                              {hr.managedHiringHrId || hr.hrId || 'HS-HR'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 text-xs">
                          <span className="font-semibold text-slate-800">
                            {apps} <span className="font-normal text-slate-400">/ {target} target</span>
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${getStatusBadgeClass(
                              isCompleted,
                              isAttention
                            )}`}
                          >
                            {isCompleted ? (
                              <CheckCircle2 size={11} />
                            ) : (
                              <AlertCircle size={11} />
                            )}
                            {completionPct}%
                          </span>
                        </div>
                      </div>

                      {/* Progress Bar Container with Target Marker */}
                      <div className="relative w-full h-2.5 bg-slate-100 rounded-full overflow-visible">
                        {/* Applications Bar */}
                        <div
                          data-testid="target-progress-bar"
                          className={`h-full rounded-full transition-all duration-500 ${getProgressBarClass(
                            isCompleted,
                            isAttention
                          )}`}
                          style={{ width: `${progressWidthPct}%` }}
                        />

                        {/* Target Marker Indicator */}
                        {targetMarkerPct > 0 && (
                          <div
                            className="absolute top-[-2px] bottom-[-2px] w-1 bg-slate-400/80 rounded-full"
                            style={{ left: `${targetMarkerPct}%` }}
                            title={`Target: ${target}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* TAB 2: Dynamic Calendar Date Range Timeline Graph */
          <div className="space-y-4">
            {/* Calendar Controls & Presets Bar */}
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              {/* Quick Presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mr-1">
                  <Filter size={12} /> Range:
                </span>
                {[
                  { key: '7days', label: 'Last 7 Days' },
                  { key: '14days', label: 'Last 14 Days' },
                  { key: 'month', label: 'This Month' },
                  { key: '30days', label: 'Last 30 Days' },
                ].map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => handleQuickPreset(p.key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                      quickPreset === p.key
                        ? 'bg-[#002A6A] text-white shadow-2xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100/80'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Date Input Pickers */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200">
                  <CalendarIcon size={12} className="text-slate-400" />
                  <span className="text-[11px] text-slate-500 font-medium">From:</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setQuickPreset('custom');
                    }}
                    className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                  />
                </div>

                <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200">
                  <CalendarIcon size={12} className="text-slate-400" />
                  <span className="text-[11px] text-slate-500 font-medium">To:</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setQuickPreset('custom');
                    }}
                    className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Legend & Stats */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
              <span className="font-medium text-slate-700">
                Daily Application Inflow & Interview Volume ({filteredTimelineData.length} Days)
              </span>
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Applications ({totalRangeApps})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Interviews ({totalRangeInterviews})
                </span>
              </div>
            </div>

            {/* SVG Graph Container */}
            {filteredTimelineData.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Invalid date range selected. Please ensure the 'From' date is before or equal to the 'To' date.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <div className="relative min-w-[560px]">
                  <svg
                    role="img"
                    aria-label="Applications and interviews timeline trend chart"
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    className="w-full h-44 overflow-visible"
                  >
                    <defs>
                      <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563EB" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                      const y = svgHeight - paddingY - ratio * plotHeight;
                      return (
                        <g key={ratio}>
                          <line
                            x1={paddingX}
                            y1={y}
                            x2={svgWidth - paddingX}
                            y2={y}
                            stroke="#F1F5F9"
                            strokeDasharray="4 4"
                            strokeWidth="1"
                          />
                          <text
                            x={paddingX - 8}
                            y={y + 3}
                            fontSize="9"
                            fill="#94A3B8"
                            textAnchor="end"
                            className="font-mono"
                          >
                            {Math.round(ratio * maxTrendVal)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Area fill for Applications */}
                    {appAreaPath && (
                      <path d={appAreaPath} fill="url(#areaGradient)" />
                    )}

                    {/* Applications Line */}
                    {appPath && (
                      <path
                        d={appPath}
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Interviews Line */}
                    {interviewPath && (
                      <path
                        d={interviewPath}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="1.8"
                        strokeDasharray="4 3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Interactive Points on Applications Line */}
                    {appPoints.map((pt, i) => {
                      const isHovered = hoveredPoint === i;
                      const day = filteredTimelineData[i];
                      const step = Math.max(1, Math.floor(filteredTimelineData.length / 8));
                      const showLabel = i % step === 0 || i === filteredTimelineData.length - 1;

                      return (
                        <g
                          key={day.fullDate || i}
                          onMouseEnter={() => setHoveredPoint(i)}
                          onMouseLeave={() => setHoveredPoint(null)}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isHovered ? 5 : 3.5}
                            fill={isHovered ? '#1D4ED8' : '#2563EB'}
                            stroke="#FFFFFF"
                            strokeWidth="2"
                            className="transition-all"
                          />

                          {/* Date label at bottom */}
                          {showLabel && (
                            <text
                              x={pt.x}
                              y={svgHeight - 6}
                              fontSize="9"
                              fill="#94A3B8"
                              textAnchor="middle"
                              className="font-medium"
                            >
                              {day.date}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>

                  {/* Hover Tooltip */}
                  {hoveredPoint !== null && filteredTimelineData[hoveredPoint] && (
                    <div
                      className="absolute z-10 pointer-events-none -translate-x-1/2 -translate-y-full mb-2 bg-slate-900 text-white rounded-lg px-2.5 py-1.5 shadow-lg text-[11px] whitespace-nowrap"
                      style={{
                        left: `${(appPoints[hoveredPoint]?.x / svgWidth) * 100}%`,
                        top: `${(appPoints[hoveredPoint]?.y / svgHeight) * 100}%`,
                      }}
                    >
                      <p className="font-bold">{filteredTimelineData[hoveredPoint].fullDate}</p>
                      <p className="text-blue-200">
                        Applications: {filteredTimelineData[hoveredPoint].applications}
                      </p>
                      <p className="text-emerald-200">
                        Interviews: {filteredTimelineData[hoveredPoint].interviews}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}