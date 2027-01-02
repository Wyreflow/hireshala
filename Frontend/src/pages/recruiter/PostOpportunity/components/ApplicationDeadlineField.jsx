import { isDeadlineWithinFreeLimit } from "../postingHelpers";

/**
 * Shared Application Deadline / Closing Date field for Job & Internship forms.
 * Allows any future date so Paid/Starter recruiters are never blocked on the form,
 * while clearly informing recruiters of the dynamic Free plan limit.
 */
const ApplicationDeadlineField = ({
  label = "Application Deadline",
  value,
  onChange,
  minDeadlineDate,
  isManagedHiring = false,
  freeActiveDays = 30,
}) => {
  const exceedsFreeLimit =
    !isManagedHiring &&
    Boolean(value) &&
    !isDeadlineWithinFreeLimit(value, freeActiveDays);

  return (
    <div>
      <label
        htmlFor="deadline"
        className="block text-xs font-semibold text-slate-700 mb-1 select-none"
      >
        {label}
        {isManagedHiring && (
          <span className="ml-1 font-normal text-slate-400">(Optional)</span>
        )}
      </label>
      <div className="relative">
        <input
          id="deadline"
          type="date"
          min={minDeadlineDate}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => e.currentTarget.showPicker?.()}
          className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 outline-none transition-all duration-200 cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-80 hover:[&::-webkit-calendar-picker-indicator]:opacity-100"
        />
      </div>
      {!isManagedHiring && (
        <p className={`text-[11px] mt-1 ${exceedsFreeLimit ? "text-amber-600 font-medium" : "text-slate-500"}`}>
          {exceedsFreeLimit
            ? `Selected date exceeds the ${freeActiveDays}-day Free plan limit — you can publish this with a Paid plan.`
            : `Free plan supports deadlines up to ${freeActiveDays} days from today. Longer deadlines require a Paid plan.`}
        </p>
      )}
    </div>
  );
};

export default ApplicationDeadlineField;
