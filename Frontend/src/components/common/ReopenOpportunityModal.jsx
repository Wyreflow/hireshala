import { useState } from "react";
import { Calendar, Clock, RotateCcw, X } from "lucide-react";

const toLocalIsoDate = (val = new Date()) => {
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatReadableDate = (val) => {
  if (!val) return "N/A";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

/**
 * Shared modal to reopen a closed or expired Paid opportunity with a new deadline
 * constrained to the remaining paid visibility window.
 */
export default function ReopenOpportunityModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Opportunity",
  isPaid = false,
  isManaged = false,
  remainingPaidDays = null,
  paidExpiresAt = null,
  isSubmitting = false,
}) {
  const [{ todayDate, tomorrowDate }] = useState(() => {
    const now = new Date();
    return {
      todayDate: toLocalIsoDate(now),
      tomorrowDate: toLocalIsoDate(new Date(now.getTime() + 24 * 60 * 60 * 1000)),
    };
  });
  const maxDate =
    isPaid && !isManaged && paidExpiresAt ? toLocalIsoDate(paidExpiresAt) : undefined;
  const hasPaidLimit = isPaid && !isManaged && remainingPaidDays !== null;
  const noDaysLeft = hasPaidLimit && remainingPaidDays <= 0;
  // Allow today when the paid visibility window ends later today (e.g. 1-day visibility or <24h remaining).
  const minDate =
    hasPaidLimit && !noDaysLeft && maxDate && maxDate <= todayDate
      ? todayDate
      : tomorrowDate;

  const [deadline, setDeadline] = useState("");
  const [error, setError] = useState("");
  const [prevResetKey, setPrevResetKey] = useState("");

  const resetKey = isOpen ? `${maxDate}|${minDate}|${noDaysLeft}` : "closed";
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (isOpen) {
      setError("");
      if (maxDate && maxDate >= minDate) {
        setDeadline(maxDate);
      } else if (!noDaysLeft) {
        setDeadline(minDate);
      } else {
        setDeadline("");
      }
    }
  }

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (noDaysLeft) return;
    if (!deadline) {
      setError("Please select a new application deadline.");
      return;
    }
    if (deadline < minDate) {
      setError("Deadline must be a future date.");
      return;
    }
    if (maxDate && deadline > maxDate) {
      setError(`Deadline cannot exceed ${formatReadableDate(paidExpiresAt)} (${remainingPaidDays} days remaining).`);
      return;
    }
    setError("");
    onConfirm?.(deadline);
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs font-['Inter',sans-serif] animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#1D61E7] flex items-center justify-center">
              <RotateCcw size={16} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Reopen Opportunity</h3>
              <p className="text-[11px] text-slate-500 truncate max-w-[260px]">{title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-7 h-7 rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-white flex items-center justify-center cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {hasPaidLimit && (
            <div
              className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                noDaysLeft
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-blue-50/70 border-blue-200 text-slate-700"
              }`}
            >
              <Clock
                size={15}
                className={`shrink-0 mt-0.5 ${noDaysLeft ? "text-rose-600" : "text-[#1D61E7]"}`}
              />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {noDaysLeft
                    ? "Paid visibility window has ended (0 days remaining)."
                    : `${remainingPaidDays} ${remainingPaidDays === 1 ? "day" : "days"} remaining in your Paid visibility window`}
                </p>
                {paidExpiresAt && (
                  <p className="text-[11px] opacity-85">
                    Valid till: <span className="font-semibold">{formatReadableDate(paidExpiresAt)}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          {!noDaysLeft && (
            <div>
              <label
                htmlFor="reopen-deadline-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                New Application Deadline <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Calendar
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  id="reopen-deadline-input"
                  type="date"
                  min={minDate}
                  max={maxDate}
                  value={deadline}
                  onChange={(e) => {
                    setDeadline(e.target.value);
                    setError("");
                  }}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  className="w-full h-10 pl-9 pr-3 bg-white border border-slate-300 focus:border-[#1D61E7] focus:ring-2 focus:ring-blue-500/20 rounded-xl text-xs text-slate-800 outline-none cursor-pointer"
                />
              </div>
              {error && <p className="text-[11px] text-rose-600 font-medium mt-1">{error}</p>}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || noDaysLeft}
              className="px-4 py-2 rounded-xl bg-[#1D61E7] hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Reopening..." : "Reopen & Publish"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
