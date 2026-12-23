import { useState, useRef, useEffect } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const pad = (n) => String(n).padStart(2, "0");

const toIso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

const formatDisplayDate = (isoStr) => {
  if (!isoStr) return "";
  const parts = isoStr.split("-");
  if (parts.length < 3) return "";
  const [y, m, d] = parts;
  return `${pad(Number(d))}/${pad(Number(m))}/${y}`;
};

export default function DateRangePicker({
  startDate = "",
  endDate = "",
  onDateChange,
  label = "Enrollment Date",
  popoverTitle = "Filter by Enrollment Date",
  align = "right",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Parse initial dates or fallback to April 2025 (where mock data lives) or current date
  const parseYearMonth = (dateStr) => {
    if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [y, m] = dateStr.split("-").map(Number);
      return { year: y, month: m - 1 };
    }
    // Default to April 2025 to match current enrollment data
    return { year: 2025, month: 3 };
  };

  const initialYM = parseYearMonth(startDate || endDate);
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);

  // Temporary selected range inside the popover
  const [tempStart, setTempStart] = useState(startDate);
  const [tempEnd, setTempEnd] = useState(endDate);
  const [hoverDate, setHoverDate] = useState(null);
  const syncKey = `${isOpen}|${startDate}|${endDate}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);

  // Sync temp dates when popover opens or props change
  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (isOpen) {
      setTempStart(startDate);
      setTempEnd(endDate);
      const ym = parseYearMonth(startDate || endDate);
      setViewYear(ym.year);
      setViewMonth(ym.month);
    }
  }

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Format trigger button label
  const formatTriggerLabel = (s, e) => {
    if (s && e) return `${formatDisplayDate(s)}  -  ${formatDisplayDate(e)}`;
    if (s) return `From ${formatDisplayDate(s)}`;
    if (e) return `To ${formatDisplayDate(e)}`;
    return "DD/MM/YYYY  -  DD/MM/YYYY";
  };

  // Month navigation
  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Quick Presets
  const applyPreset = (type) => {
    const now = new Date();
    const toIsoDate = (d) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (type === "today") {
      const todayStr = toIsoDate(now);
      setTempStart(todayStr);
      setTempEnd(todayStr);
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
    } else if (type === "last7") {
      const past = new Date(now);
      past.setDate(now.getDate() - 6);
      setTempStart(toIsoDate(past));
      setTempEnd(toIsoDate(now));
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
    } else if (type === "thisMonth") {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setTempStart(toIsoDate(first));
      setTempEnd(toIsoDate(last));
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
    } else if (type === "april2025") {
      setTempStart("2025-04-01");
      setTempEnd("2025-04-30");
      setViewYear(2025);
      setViewMonth(3);
    }
  };

  // Day click logic
  const handleDayClick = (dateKey) => {
    if (!tempStart || (tempStart && tempEnd)) {
      // First click: sets start date, clears end date
      setTempStart(dateKey);
      setTempEnd("");
    } else if (tempStart && !tempEnd) {
      // Second click:
      if (dateKey < tempStart) {
        // If clicked date is before start date, make it the new start date
        setTempStart(dateKey);
      } else {
        // Set end date
        setTempEnd(dateKey);
      }
    }
  };

  // Actions
  const handleApply = () => {
    onDateChange(tempStart, tempEnd);
    setIsOpen(false);
  };

  const handleClear = () => {
    setTempStart("");
    setTempEnd("");
    onDateChange("", "");
    setIsOpen(false);
  };

  // Calendar calculations
  const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sun
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  // Trailing days from previous month
  const prevMonthDays = [];
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    prevMonthDays.push(daysInPrevMonth - i);
  }

  // Days in current month
  const currentMonthDays = [];
  for (let d = 1; d <= daysInCurrentMonth; d++) {
    currentMonthDays.push(d);
  }

  // Leading days from next month to complete the grid
  const totalCells = prevMonthDays.length + currentMonthDays.length;
  const nextMonthDaysCount = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
  const nextMonthDays = [];
  for (let d = 1; d <= nextMonthDaysCount; d++) {
    nextMonthDays.push(d);
  }

  // Helper to determine day cell styling
  const getDayProps = (day) => {
    const dateKey = toIso(viewYear, viewMonth + 1, day);
    const isStart = tempStart === dateKey;
    const isEnd = tempEnd === dateKey;

    let inRange = false;
    if (tempStart && tempEnd) {
      inRange = dateKey > tempStart && dateKey < tempEnd;
    } else if (tempStart && !tempEnd && hoverDate && hoverDate >= tempStart) {
      inRange = dateKey > tempStart && dateKey <= hoverDate;
    }

    const isHoverEnd = !tempEnd && hoverDate === dateKey && hoverDate > tempStart;

    return {
      dateKey,
      isStart,
      isEnd,
      inRange,
      isHoverEnd,
    };
  };

  return (
    <div className="relative" ref={containerRef}>
      {label && (
        <label className="block text-[11px] font-medium text-[#475569] mb-1">
          {label}
        </label>
      )}

      {/* TRIGGER BUTTON (matches exact screenshot design) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`h-10 px-3.5 min-w-[210px] sm:min-w-[230px] rounded-xl border bg-white text-xs text-[#334155] font-medium flex items-center justify-between gap-2 shadow-2xs transition-all cursor-pointer ${
          isOpen ? "border-[#165DF5] ring-2 ring-[#165DF5]/15" : "border-[#DCE3EC] hover:border-[#94A3B8]"
        }`}
      >
        <Calendar size={14} className="text-[#64748B] shrink-0" />
        <span className="truncate text-center flex-1 font-medium text-[#1E293B]">
          {formatTriggerLabel(startDate, endDate)}
        </span>
        <Calendar size={14} className="text-[#64748B] shrink-0" />
      </button>

      {/* POPOVER CALENDAR */}
      {isOpen && (
        <div
          className={`absolute ${
            align === "left" ? "left-0" : "right-0 lg:right-0"
          } top-full mt-2 z-50 bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl p-4 w-[310px] sm:w-[330px] select-none animate-in fade-in zoom-in-95 duration-100`}
        >
          {/* TITLE & CLOSE */}
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold text-[#0F172A] tracking-tight">
              {popoverTitle}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          {/* QUICK PRESET PILLS */}
          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            <button
              type="button"
              onClick={() => applyPreset("april2025")}
              className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-blue-50 text-[#165DF5] hover:bg-blue-100 transition-colors cursor-pointer"
            >
              April 2025
            </button>
            <button
              type="button"
              onClick={() => applyPreset("today")}
              className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyPreset("last7")}
              className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => applyPreset("thisMonth")}
              className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              This Month
            </button>
          </div>

          {/* START & END DATE INPUT BOXES (Matches user screenshot) */}
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className="rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] p-2">
              <span className="text-[10px] font-medium text-[#64748B] block mb-0.5">
                Start Date
              </span>
              <div className="text-xs font-semibold text-[#0F172A]">
                {tempStart ? (
                  formatDisplayDate(tempStart)
                ) : (
                  <span className="text-slate-400 font-normal">dd-mm-yyyy</span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] p-2">
              <span className="text-[10px] font-medium text-[#64748B] block mb-0.5">
                End Date
              </span>
              <div className="text-xs font-semibold text-[#0F172A]">
                {tempEnd ? (
                  formatDisplayDate(tempEnd)
                ) : (
                  <span className="text-slate-400 font-normal">dd-mm-yyyy</span>
                )}
              </div>
            </div>
          </div>

          {/* CALENDAR MONTH/YEAR NAV */}
          <div className="flex items-center justify-between px-1 mb-2">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              aria-label="Previous Month"
            >
              <ChevronLeft size={16} />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="text-xs font-bold text-[#0F172A] bg-transparent border-none outline-none cursor-pointer hover:text-[#165DF5]"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="text-xs font-bold text-[#0F172A] bg-transparent border-none outline-none cursor-pointer hover:text-[#165DF5]"
              >
                {[2023, 2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              aria-label="Next Month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* CALENDAR WEEKDAYS HEADER */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="text-[11px] font-semibold text-slate-400 py-1"
              >
                {day}
              </span>
            ))}
          </div>

          {/* CALENDAR DAYS GRID */}
          <div
            className="grid grid-cols-7 gap-y-1 text-center"
            onMouseLeave={() => setHoverDate(null)}
          >
            {/* Previous month leading days */}
            {prevMonthDays.map((d) => (
              <div
                key={`prev-${d}`}
                className="h-8 flex items-center justify-center text-xs text-slate-300 font-normal pointer-events-none"
              >
                {d}
              </div>
            ))}

            {/* Current month days */}
            {currentMonthDays.map((d) => {
              const { dateKey, isStart, isEnd, inRange, isHoverEnd } =
                getDayProps(d);

              let cellStyle = "text-slate-700 hover:bg-blue-50 hover:text-[#165DF5] rounded-lg";

              if (isStart && isEnd) {
                cellStyle = "bg-[#165DF5] text-white font-bold rounded-lg shadow-xs";
              } else if (isStart) {
                cellStyle =
                  tempEnd || hoverDate
                    ? "bg-[#165DF5] text-white font-bold rounded-l-lg rounded-r-none shadow-xs"
                    : "bg-[#165DF5] text-white font-bold rounded-lg shadow-xs";
              } else if (isEnd || isHoverEnd) {
                cellStyle = "bg-[#165DF5] text-white font-bold rounded-r-lg rounded-l-none shadow-xs";
              } else if (inRange) {
                cellStyle = "bg-[#EEF4FF] text-[#165DF5] font-semibold rounded-none";
              }

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDayClick(dateKey)}
                  onMouseEnter={() => {
                    if (tempStart && !tempEnd) {
                      setHoverDate(dateKey);
                    }
                  }}
                  className={`h-8 w-full flex items-center justify-center text-xs transition-colors cursor-pointer ${cellStyle}`}
                >
                  {d}
                </button>
              );
            })}

            {/* Next month trailing days */}
            {nextMonthDays.map((d) => (
              <div
                key={`next-${d}`}
                className="h-8 flex items-center justify-center text-xs text-slate-300 font-normal pointer-events-none"
              >
                {d}
              </div>
            ))}
          </div>

          {/* FOOTER ACTIONS (Matches user screenshot: Clear in red, Apply in blue) */}
          <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClear}
              className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
            >
              Clear
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#165DF5] hover:bg-[#1249C7] rounded-lg shadow-xs transition-all cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
