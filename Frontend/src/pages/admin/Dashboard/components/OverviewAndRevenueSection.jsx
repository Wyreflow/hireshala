import { memo, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  KpiCard,
  DashboardCard,
  SimpleKpiGrid,
} from "./DashboardPrimitives";
import {
  buildModelMonthOptions,
  createEmptyModelWiseCards,
  createEmptyOverviewCards,
  createEmptyRevenueAnalysis,
} from "../data/masterDashboardData";

function MiniModelChart({ chart }) {
  if (!chart) return null;

  if (chart.type === "donut") {
    const r = 18;
    const c = 2 * Math.PI * r;
    const activeDash = ((chart.percent ?? 0) / 100) * c;

    return (
      <div className="mt-auto pt-3">
        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
          <div className="flex items-start justify-between gap-2 mb-2">
            <span className="text-[10.5px] font-semibold text-slate-700 leading-snug">
              {chart.title}
            </span>
            {chart.rightText && (
              <span className="text-[10.5px] font-bold text-amber-600 text-right leading-snug shrink-0">
                {chart.rightText}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 44 44" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="22" cy="22" r={r} fill="none" stroke="#E2E8F0" strokeWidth="5" />
                {activeDash > 0 && (
                  <circle
                    cx="22"
                    cy="22"
                    r={r}
                    fill="none"
                    stroke="#1D63ED"
                    strokeWidth="5"
                    strokeDasharray={`${activeDash} ${c - activeDash}`}
                  />
                )}
              </svg>
              <span className="absolute text-[10px] font-bold text-slate-800">
                {chart.percent ?? 0}%
              </span>
            </div>

            <div className="flex-1 space-y-1.5 text-[10px]">
              {(chart.items || []).map((item) => (
                <div key={item.label} className="space-y-0.5">
                  <div className="flex justify-between font-medium text-slate-700">
                    <span>{item.label}</span>
                    <span className="tabular-nums">{item.valueText}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${item.percent ?? 0}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (chart.type === "columns" || chart.type === "funnel") {
    const items = chart.items || [];
    const numericValues = items.map((item) => {
      const candidate = item.value ?? item.percent ?? 0;
      const num = Number(candidate);
      return Number.isFinite(num) && num > 0 ? num : 0;
    });
    const maxStepVal = Math.max(...numericValues, 0);

    return (
      <div className="mt-auto pt-3">
        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3">
          <div className="flex items-start justify-between gap-2 mb-2">
            <span className="text-[10.5px] font-semibold text-slate-700 leading-snug">
              {chart.title}
            </span>
            {chart.badge && (
              <span className="text-[10.5px] font-bold text-[#1D4ED8] text-right leading-snug shrink-0">
                {chart.badge}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 items-end h-24 pt-2">
            {items.map((step, idx) => {
              const rawVal = numericValues[idx];
              const heightPct =
                maxStepVal > 0 && rawVal > 0
                  ? Number(((rawVal / maxStepVal) * 100).toFixed(2))
                  : 0;
              const fallbackColors = ["#1D4ED8", "#2563EB", "#0D9488"];
              const barColor = step.color || fallbackColors[idx % fallbackColors.length];

              return (
                <div
                  key={step.label}
                  className="flex flex-col items-center justify-end h-full min-w-0"
                >
                  <div className="w-full max-w-[36px] h-16 flex flex-col items-center justify-end">
                    <span className="text-[10px] font-bold text-slate-800 mb-1 tabular-nums leading-none">
                      {step.valueText}
                    </span>
                    <div className="w-full flex-1 min-h-0 flex items-end">
                      <div
                        className="w-full rounded-t-md transition-all duration-300"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: rawVal > 0 ? barColor : "#E2E8F0",
                        }}
                      />
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 mt-1.5 truncate max-w-full">
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const items = chart.items || [];
  const maxVal = Math.max(...items.map((i) => Number(i.value) || 0), 1);

  return (
    <div className="mt-auto pt-3 border-t border-slate-100">
      <div className="flex items-center justify-between text-[10.5px] mb-2">
        <span className="font-semibold text-slate-700">{chart.title}</span>
        <span className="font-semibold text-blue-600">{chart.badge}</span>
      </div>
      <div className="flex items-end justify-between gap-2 h-20 pt-3 px-1">
        {items.map((bar, idx) => {
          const val = Number(bar.value) || 0;
          const heightPct = val > 0 ? Math.max(12, Math.round((val / maxVal) * 100)) : 8;
          return (
            <div key={`${bar.label}-${idx}`} className="flex-1 flex flex-col items-center justify-end h-full">
              <span className="text-[10px] font-semibold text-slate-700 mb-1 tabular-nums">
                {bar.label}
              </span>
              <div
                className="w-5 rounded-t-sm transition-all duration-300"
                style={{
                  height: `${heightPct * 0.45}px`,
                  backgroundColor: val > 0 ? bar.color : "#E2E8F0",
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

const BusinessModelCard = memo(function BusinessModelCard({ card }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:border-slate-300/80 transition-colors flex flex-col">
      <div className="flex items-start gap-2.5 mb-4">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold text-slate-800 leading-snug">
            {card.title}
          </h3>
          <p className="text-[11px] font-normal text-slate-400 mt-0.5 leading-snug">
            {card.subtitle}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 mb-3.5">
        {(card.metrics || []).map((metric) => (
          <div key={metric.label} className="min-w-0">
            <div className="text-[11px] font-normal text-slate-500 leading-snug">
              {metric.label}
            </div>
            <div className="text-[16px] sm:text-[17px] font-semibold text-slate-800 tracking-tight mt-0.5 tabular-nums">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {card.rulesBox && (
        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 px-3.5 py-2.5 mb-3.5">
          <div className="text-[11px] font-semibold text-slate-700 mb-1">
            {card.rulesBox.title}
          </div>
          <ul className="space-y-0.5 text-[10.5px] font-normal text-slate-500 leading-relaxed">
            {(card.rulesBox.items || []).map((rule) => (
              <li key={rule} className="flex items-start gap-1.5">
                <span className="text-slate-400 select-none">•</span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {card.revenue && (
        <div className="mb-3.5 pt-0.5">
          <div className="text-[11px] font-normal text-slate-500">
            {card.revenue.label}
          </div>
          <div className="text-[16px] sm:text-[17px] font-semibold text-slate-800 tracking-tight mt-0.5 tabular-nums">
            {card.revenue.value}
          </div>
        </div>
      )}

      {card.chart && <MiniModelChart chart={card.chart} />}

      {(card.footer || card.footerSegments) && (
        <p className="mt-auto pt-3 border-t border-slate-100 text-[10.5px] font-normal text-slate-400 leading-relaxed">
          {card.footerSegments
            ? card.footerSegments.map((seg) => (
                <span key={seg.label}>
                  <span className="font-medium text-slate-600">{seg.label}</span>
                  {seg.text}
                </span>
              ))
            : card.footer}
        </p>
      )}
    </div>
  );
});

function OverviewAndRevenueSection({
  overview,
  enquirySection = null,
  modelWiseBusiness,
  revenueAnalysis,
  availableMonths = [],
  modelMonth: controlledMonth,
  modelDate: controlledDate,
  onModelMonthChange,
  onModelDateChange,
  onResetModelFilters,
}) {
  const [localMonth, setLocalMonth] = useState("ALL_MONTHS");
  const [localDate, setLocalDate] = useState("");
  const [growthWindowIdx, setGrowthWindowIdx] = useState(0);

  const modelMonth = controlledMonth ?? localMonth;
  const modelDate = controlledDate ?? localDate;
  const isFiltered = modelMonth !== "ALL_MONTHS" || modelDate !== "";

  const monthOptions = useMemo(
    () => buildModelMonthOptions(availableMonths),
    [availableMonths]
  );

  const periodLabel = useMemo(() => {
    if (modelDate) return `Date: ${modelDate}`;
    const found = monthOptions.find((m) => m.value === modelMonth);
    return found?.label ?? "All Months";
  }, [modelMonth, modelDate, monthOptions]);

  const handleModelMonthChange = (value) => {
    if (onModelMonthChange) {
      onModelMonthChange(value);
      return;
    }
    setLocalMonth(value);
    setLocalDate("");
  };

  const handleModelDateChange = (value) => {
    if (onModelDateChange) {
      onModelDateChange(value);
      return;
    }
    setLocalDate(value);
    if (value) setLocalMonth("ALL_MONTHS");
  };

  const resetModelOverviewFilter = () => {
    if (onResetModelFilters) {
      onResetModelFilters();
      return;
    }
    setLocalMonth("ALL_MONTHS");
    setLocalDate("");
  };

  const overviewCards = overview?.length ? overview : createEmptyOverviewCards();
  const modelCards = modelWiseBusiness?.length
    ? modelWiseBusiness
    : createEmptyModelWiseCards();
  const rev = revenueAnalysis || createEmptyRevenueAnalysis();
  const revenueKpis = rev.kpis?.length ? rev.kpis : createEmptyRevenueAnalysis().kpis;

  const growthWindows = useMemo(() => {
    if (Array.isArray(rev.monthlyGrowthWindows) && rev.monthlyGrowthWindows.length > 0) {
      return rev.monthlyGrowthWindows;
    }
    const fallbackBars = Array.isArray(rev.monthlyGrowth) ? rev.monthlyGrowth : [];
    if (fallbackBars.length === 0) return [];
    const first = fallbackBars[0];
    const last = fallbackBars[fallbackBars.length - 1];
    const firstYear = first.fullMonth?.split(" ")[1] || "";
    const lastYear = last.fullMonth?.split(" ")[1] || "";
    const startText =
      firstYear && firstYear === lastYear ? first.month : first.fullMonth || first.month;
    const endText = last.fullMonth || last.month;
    const label = fallbackBars.length >= 2 ? `${startText} – ${endText}` : endText;
    return [{ id: "default", label, bars: fallbackBars }];
  }, [rev.monthlyGrowthWindows, rev.monthlyGrowth]);

  const activeWindowIdx =
    growthWindows.length > 0 ? Math.min(growthWindowIdx, growthWindows.length - 1) : 0;
  const activeWindow = growthWindows[activeWindowIdx];
  const growthBars = useMemo(() => activeWindow?.bars || [], [activeWindow]);
  const serviceItems = rev.serviceBreakdown?.length
    ? rev.serviceBreakdown
    : createEmptyRevenueAnalysis().serviceBreakdown;

  const maxAmountLakhs = Math.max(...growthBars.map((b) => Number(b.amountLakhs) || 0), 1);
  const growthSubtitle = activeWindow?.label
    ? `Collected revenue trajectory (${activeWindow.label})`
    : "Collected revenue trajectory (Last 6 months)";
  const spansMultipleYears = useMemo(() => {
    const years = new Set(
      growthBars.map((b) => String(b.fullMonth || "").split(" ")[1]).filter(Boolean)
    );
    return years.size > 1;
  }, [growthBars]);

  const handlePrevGrowthWindow = () => {
    setGrowthWindowIdx((idx) => Math.min(Math.max(0, growthWindows.length - 1), idx + 1));
  };

  const handleNextGrowthWindow = () => {
    setGrowthWindowIdx((idx) => Math.max(0, idx - 1));
  };

  const r = 50;
  const stroke = 16;
  const circ = 2 * Math.PI * r;
  const { segments } = serviceItems.reduce(
    (acc, item) => {
      const pct = Number(item.percent) || 0;
      const dash = (pct / 100) * circ;
      const rotateDeg = -90 + (acc.cumulativePercent / 100) * 360;
      acc.segments.push({ ...item, dash, gap: circ - dash, rotateDeg });
      return { segments: acc.segments, cumulativePercent: acc.cumulativePercent + pct };
    },
    { segments: [], cumulativePercent: 0 }
  );
  const hasAnyServiceRevenue = segments.some((s) => (Number(s.percent) || 0) > 0);

  return (
    <>
      {/* 01. Platform Overview */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              01. Platform Overview
            </h2>
            <p className="text-xs font-normal text-slate-500 mt-0.5">
              Overall HireShala platform statistics across students, recruiters, active listings, and internal teams
            </p>
          </div>
          <span className="text-[11px] font-normal text-slate-500 shrink-0">
            All platform modules
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {overviewCards.map((card) => (
            <KpiCard key={card.id} {...card} value={card.formattedValue ?? card.value} />
          ))}
        </div>
      </section>

      {enquirySection}

      {/* 03. Model-wise Business Overview */}
      <section id="sec-models" className="space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                03. Model-wise Business Overview
              </h2>
              <span
                id="modelPeriodBadge"
                className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-blue-200 text-[#1D4ED8] text-[11px] font-bold"
              >
                {periodLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Usage, customer activity and collected revenue across six business models
            </p>
          </div>

          <div className="flex flex-col xl:items-end gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                id="modelMonthSelect"
                value={modelMonth}
                onChange={(e) => handleModelMonthChange(e.target.value)}
                aria-label="Filter Model-wise Overview by Month"
                className="ui-select px-3.5 py-1.5 pr-8 text-xs font-semibold bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
              >
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <input
                type="date"
                id="modelDateInput"
                value={modelDate}
                onChange={(e) => handleModelDateChange(e.target.value)}
                aria-label="Filter Model-wise Overview by Specific Date"
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
              />

              {isFiltered && (
                <button
                  type="button"
                  id="resetModelBtn"
                  onClick={resetModelOverviewFilter}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <span className="text-[11px] text-slate-500">
              Revenue includes successful / collected payments
            </span>
          </div>
        </div>

        <div
          id="modelCardsGrid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-stretch"
        >
          {modelCards.map((card) => (
            <BusinessModelCard key={card.id} card={card} />
          ))}
        </div>
      </section>

      {/* 04. Revenue & Payment Analysis */}
      <section id="sec-revenue" className="space-y-4 min-w-0">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            04. Revenue &amp; Payment Analysis
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Successful payments, monthly revenue growth bar graph, and service-wise revenue breakdown
          </p>
        </div>

        <SimpleKpiGrid
          items={revenueKpis}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 min-w-0"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
          <div className="lg:col-span-7 min-w-0">
            <DashboardCard
              title="Monthly Revenue Growth"
              subtitle={growthSubtitle}
              action={
                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  {growthWindows.length > 1 && (
                    <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={handlePrevGrowthWindow}
                        disabled={activeWindowIdx >= growthWindows.length - 1}
                        aria-label="Previous 6 months"
                        title="Previous 6 months"
                        className="p-1 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <select
                        value={activeWindowIdx}
                        onChange={(e) => setGrowthWindowIdx(Number(e.target.value))}
                        aria-label="Select 6-month revenue period"
                        className="text-[11px] font-semibold text-slate-700 bg-transparent px-1 py-0.5 focus:outline-none cursor-pointer"
                      >
                        {growthWindows.map((win, idx) => (
                          <option key={win.id || win.label || idx} value={idx}>
                            {win.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleNextGrowthWindow}
                        disabled={activeWindowIdx <= 0}
                        aria-label="Next 6 months"
                        title="Next 6 months"
                        className="p-1 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1D4ED8] text-[10.5px] font-bold shrink-0">
                    INR (Lakhs)
                  </span>
                </div>
              }
              className="flex flex-col justify-between h-full min-w-0"
            >
              <div className="bg-slate-50/70 border border-slate-200/70 rounded-xl p-4 sm:p-5 min-w-0">
                <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-52 border-b border-slate-200/80 pb-2">
                  {growthBars.map((bar) => {
                    const val = Number(bar.amountLakhs) || 0;
                    const heightPct =
                      val > 0 ? Math.max(10, Math.round((val / maxAmountLakhs) * 100)) : 6;
                    return (
                      <div
                        key={bar.fullMonth || bar.month}
                        className="flex flex-col items-center justify-end h-full min-w-0"
                      >
                        <span
                          className={`text-[10px] font-bold mb-1.5 tabular-nums truncate max-w-full ${
                            bar.valueClassName || "text-[#1D4ED8]"
                          }`}
                        >
                          {bar.label}
                        </span>
                        <div className="w-full max-w-[38px] h-36 flex items-end justify-center">
                          <div
                            className="w-full rounded-t-md transition-all duration-300"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: val > 0 ? bar.color : "#E2E8F0",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-6 gap-2 sm:gap-3 pt-2 text-center">
                  {growthBars.map((bar) => {
                    const yearSuffix = String(bar.fullMonth || "").split(" ")[1];
                    const axisLabel =
                      spansMultipleYears && yearSuffix
                        ? `${bar.month} '${yearSuffix.slice(-2)}`
                        : bar.month;
                    return (
                      <span
                        key={bar.fullMonth || bar.month}
                        title={bar.fullMonth || bar.month}
                        className="text-[11px] font-medium text-slate-500"
                      >
                        {axisLabel}
                      </span>
                    );
                  })}
                </div>
              </div>
            </DashboardCard>
          </div>

          <div className="lg:col-span-5 min-w-0">
            <DashboardCard
              title="Service Revenue Breakdown"
              subtitle="Revenue contribution by each service model"
              className="flex flex-col justify-between h-full min-w-0"
            >
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 my-auto py-1 min-w-0">
                <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                  <svg
                    viewBox="0 0 140 140"
                    className="w-full h-full"
                    role="img"
                    aria-label="Service revenue breakdown chart"
                  >
                    {!hasAnyServiceRevenue && (
                      <circle
                        cx="70"
                        cy="70"
                        r={r}
                        fill="none"
                        stroke="#E2E8F0"
                        strokeWidth={stroke}
                      />
                    )}
                    {segments.map((seg) =>
                      seg.dash > 0 ? (
                        <circle
                          key={seg.label}
                          cx="70"
                          cy="70"
                          r={r}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={stroke}
                          strokeDasharray={`${seg.dash} ${seg.gap}`}
                          transform={`rotate(${seg.rotateDeg} 70 70)`}
                        />
                      ) : null
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-1">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      SERVICES
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 mt-0.5">
                      {segments.length} Models
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full min-w-0 space-y-2 text-[9px]">
                  {segments.map((seg) => (
                    <div
                      key={seg.label}
                      className="flex items-center justify-between gap-2 min-w-0"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-700 min-w-0 flex-1">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="font-medium break-words">{seg.label}</span>
                      </span>
                      <span
                        className={`font-bold tabular-nums shrink-0 whitespace-nowrap ${
                          seg.amountClassName || "text-slate-900"
                        }`}
                      >
                        {seg.amount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </DashboardCard>
          </div>
        </div>
      </section>
    </>
  );
}

export default memo(OverviewAndRevenueSection);
