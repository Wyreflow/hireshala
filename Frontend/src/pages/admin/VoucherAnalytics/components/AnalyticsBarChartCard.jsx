/**
 * Pure Tailwind vertical bar chart card matching Admin analytics styling.
 */
export default function AnalyticsBarChartCard({
  title,
  subtitle,
  items = [],
  formatValue = (val) => Number(val || 0).toLocaleString("en-IN"),
  isLoading = false,
}) {
  const maxVal = Math.max(1, ...items.map((item) => Number(item.value || 0)));

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col font-['Inter',sans-serif]">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        {subtitle && (
          <span className="text-[11px] font-medium text-slate-400">
            {subtitle}
          </span>
        )}
      </div>

      <div className="relative h-56 rounded-xl border border-slate-100 bg-[#FAFBFD] px-4 pt-6 pb-3 flex flex-col justify-end">
        <div
          className="grid gap-3 sm:gap-5 items-end h-full"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
        >
          {items.map((item) => {
            const numericVal = Number(item.value || 0);
            const heightPct =
              numericVal > 0
                ? Math.max(6, Math.round((numericVal / maxVal) * 100))
                : 0;

            return (
              <div
                key={item.key || item.label}
                className="flex flex-col items-center justify-end h-full min-w-0 group"
              >
                <span className="text-[11px] font-semibold text-slate-700 mb-1.5 tabular-nums truncate max-w-full">
                  {isLoading ? "..." : formatValue(numericVal)}
                </span>
                <div className="w-full max-w-[58px] flex-1 flex items-end justify-center">
                  <div
                    className="w-full rounded-t-lg transition-all duration-300 group-hover:opacity-90"
                    style={{
                      height: `${heightPct}%`,
                      minHeight: numericVal > 0 ? "6px" : "2px",
                      backgroundColor: numericVal > 0 ? item.color : "#E2E8F0",
                    }}
                    title={`${item.fullLabel || item.label}: ${formatValue(numericVal)}`}
                  />
                </div>
                <span className="mt-2 text-[11px] font-medium text-slate-500 text-center truncate w-full">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3.5 text-[11px] text-slate-500">
        {items.map((item) => (
          <span key={item.key || item.label} className="inline-flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: item.color }}
            />
            <span>{item.fullLabel || item.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
