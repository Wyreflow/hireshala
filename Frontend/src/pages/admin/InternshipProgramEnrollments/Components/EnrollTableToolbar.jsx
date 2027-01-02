import { useState, useRef, useEffect } from "react";
import { Search, ChevronDown, RotateCcw, X } from "lucide-react";
import DateRangePickerPopover from "../../../../components/admin/common/DateRangePickerPopover";
import ExportButton from "../../../../components/admin/common/ExportButton";

export default function EnrollTableToolbar({
  search = "",
  onSearchChange,
  startDate = "",
  endDate = "",
  onDateChange,
  timeCycle = "Newest",
  onTimeCycleChange,
  onExport,
  onReset,
}) {
  const [isTimeCycleOpen, setIsTimeCycleOpen] = useState(false);
  const timeCycleRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (timeCycleRef.current && !timeCycleRef.current.contains(e.target)) {
        setIsTimeCycleOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const timeCycleOptions = ["Newest", "Oldest"];

  return (
    <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 mb-5 font-['Inter',sans-serif]">
      {/* SEARCH INPUT */}
      <div className="flex-1 min-w-[240px]">
        <div className="relative flex items-center h-9 w-full bg-white border border-slate-200/90 rounded-xl shadow-2xs focus-within:ring-2 focus-within:ring-[#005DF6]/15 focus-within:border-[#005DF6] transition-all">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-3 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, enrollment ID, student ID, email or mobile"
            className="w-full h-full bg-transparent border-none outline-none pl-2.5 pr-8 text-xs text-slate-700 placeholder-slate-400 font-normal"
          />
          {search ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* RIGHT CONTROLS: ENROLLMENT DATE, TIME CYCLE, RESET, EXPORT */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
        {/* ENROLLMENT DATE CALENDAR PICKER */}
        <div className="w-[170px] sm:w-[195px]">
          <DateRangePickerPopover
            label="Enrollment Date"
            placeholder="Enrollment Date"
            startDate={startDate}
            endDate={endDate}
            onChange={({ startDate: s, endDate: e }) => onDateChange(s, e)}
            onClear={() => onDateChange("", "")}
            className="w-full"
          />
        </div>

        {/* TIME CYCLE DROPDOWN */}
        <div className="relative" ref={timeCycleRef}>
          <button
            type="button"
            onClick={() => setIsTimeCycleOpen((prev) => !prev)}
            className="h-9 px-3 min-w-[145px] rounded-xl border border-slate-200/90 bg-white text-xs text-slate-700 font-medium flex items-center justify-between gap-2 shadow-2xs hover:border-slate-300 transition-all cursor-pointer"
          >
            <span>{timeCycle === "Oldest" ? "Oldest enrollment" : "Newest enrollment"}</span>
            <ChevronDown
              size={13}
              className={`text-slate-400 transition-transform ${isTimeCycleOpen ? "rotate-180 text-[#005DF6]" : ""}`}
            />
          </button>

          {isTimeCycleOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-40 bg-white border border-slate-200/90 rounded-xl shadow-lg py-1 w-40 overflow-hidden">
              {timeCycleOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onTimeCycleChange(opt);
                    setIsTimeCycleOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-1.5 text-xs transition-colors ${
                    timeCycle === opt
                      ? "bg-blue-50 text-[#005DF6] font-medium"
                      : "text-slate-600 hover:bg-slate-50 font-normal"
                  }`}
                >
                  {opt === "Oldest" ? "Oldest enrollment" : "Newest enrollment"}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* RESET BUTTON */}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="h-9 px-3 rounded-xl border border-slate-200/90 hover:bg-slate-50 text-slate-600 text-xs font-medium flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            title="Reset Filters"
          >
            <RotateCcw size={13} className="text-slate-400" />
            <span>Reset</span>
          </button>
        )}

        {/* EXPORT BUTTON */}
        <ExportButton
          onClick={onExport}
          label="Export CSV"
          variant="primary"
        />
      </div>
    </div>
  );
}
