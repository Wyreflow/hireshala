export function EnrollmentDetailGrid({ items = [] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4">
      {items.map(({ label, value, valueClass = "" }) => (
        <div
          key={label}
          className="pb-3 border-b border-slate-100 min-w-0"
        >
          <span className="block text-[11px] font-medium text-slate-400">
            {label}
          </span>
          <span
            className={`mt-1 block text-xs sm:text-[13px] font-semibold text-slate-900 break-words [overflow-wrap:anywhere] ${valueClass}`}
          >
            {value || "—"}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ActivityHistorySection({ cards = [] }) {
  if (cards.length === 0) return null;

  return (
    <div className="space-y-3 pt-2 border-t border-slate-100">
      <div>
        <h4 className="text-sm font-bold text-slate-900">
          Important dates &amp; activity history
        </h4>
        <p className="text-[11px] text-slate-500 mt-0.5">
          Activity history records the date and time of each admin action.
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {cards.map(({ label, date, time }) => (
          <div
            key={label}
            className="min-w-[130px] rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5"
          >
            <span className="block text-[10px] font-medium text-slate-400">
              {label}
            </span>
            <span className="mt-0.5 block text-xs font-semibold text-slate-900">
              {date || "—"}
            </span>
            <span className="mt-0.5 block text-[10px] text-slate-500">
              {time || "Time not recorded"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TimelineList({ rows = [] }) {
  return (
    <div className="space-y-2">
      {rows.map(({ label, timestamp }) => (
        <div
          key={label}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs"
        >
          <span className="font-semibold text-slate-800">{label}</span>
          <span className="text-slate-500">{timestamp || "—"}</span>
        </div>
      ))}
    </div>
  );
}
