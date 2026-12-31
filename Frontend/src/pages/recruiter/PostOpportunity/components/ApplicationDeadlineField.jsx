import { useEffect } from "react";
import { isDeadlineWithinFreeLimit } from "../postingHelpers";

/**
 * Shared Application Deadline / Closing Date field for Job & Internship forms.
 * Enforces the dynamic free-plan max deadline when `isFreeDeadlineLimited` is true.
 */
const ApplicationDeadlineField = ({
  label = "Application Deadline",
  value,
  onChange,
  onClear,
  minDeadlineDate,
  maxDeadlineDate,
  isFreeDeadlineLimited,
  freeActiveDays,
}) => {
  useEffect(() => {
    if (
      isFreeDeadlineLimited &&
      maxDeadlineDate &&
      value &&
      !isDeadlineWithinFreeLimit(value, freeActiveDays)
    ) {
      onClear?.();
    }
  }, [isFreeDeadlineLimited, maxDeadlineDate, value, freeActiveDays, onClear]);

  return (
    <div>
      <label
        htmlFor="deadline"
        className="block text-xs font-semibold text-slate-700 mb-1 select-none"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id="deadline"
          type="date"
          min={minDeadlineDate}
          max={maxDeadlineDate}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => e.currentTarget.showPicker?.()}
          className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 outline-none transition-all duration-200 cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-80 hover:[&::-webkit-calendar-picker-indicator]:opacity-100"
        />
      </div>
      {isFreeDeadlineLimited && (
        <p className="text-[11px] text-slate-500 mt-1">
          Free plan allows a maximum deadline of {freeActiveDays} days from today.
        </p>
      )}
    </div>
  );
};

export default ApplicationDeadlineField;
