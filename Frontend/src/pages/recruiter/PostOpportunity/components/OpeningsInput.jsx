import {
  MAX_OPENINGS,
  MAX_OPENINGS_ERROR,
  MAX_OPENINGS_LENGTH,
  sanitizeOpeningsInput,
} from "../postingHelpers";

export default function OpeningsInput({ value, onChange }) {
  const exceedsMax = Boolean(value) && Number(value) > MAX_OPENINGS;

  return (
    <div>
      <label
        htmlFor="openings"
        className="block text-xs font-semibold text-slate-700 mb-1 select-none"
      >
        Number of Openings <span className="text-red-500">*</span>
      </label>
      <input
        id="openings"
        type="text"
        inputMode="numeric"
        maxLength={MAX_OPENINGS_LENGTH}
        placeholder="e.g. 5"
        value={value}
        aria-invalid={exceedsMax}
        onChange={(e) => onChange(sanitizeOpeningsInput(e.target.value))}
        className={`w-full h-10 bg-white border ${
          exceedsMax
            ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
            : "border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-[#2563EB]/20"
        } focus:ring-2 rounded-xl px-3.5 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200`}
        required
      />
      {exceedsMax && (
        <p role="alert" className="mt-1 text-xs text-red-500">
          {MAX_OPENINGS_ERROR}
        </p>
      )}
    </div>
  );
}
