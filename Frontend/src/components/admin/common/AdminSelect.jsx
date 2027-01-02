import { memo } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Universal, accessible dropdown component for Admin Portal filters & tables.
 * Eliminates repeated <select> and <option> boilerplate across admin pages.
 */
const AdminSelect = memo(function AdminSelect({
  id,
  label,
  value,
  onChange,
  options = [],
  placeholder = "",
  placeholderValue = "All",
  className = "",
  selectClassName = "",
  disabled = false,
  ariaLabel,
}) {
  return (
    <div className={`relative ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-slate-700 mb-1 select-none"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={id}
          aria-label={ariaLabel || label || placeholder || undefined}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.value)}
          className={`w-full appearance-none h-9 sm:h-10 px-3 pr-8 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 rounded-xl text-slate-700 outline-none transition-all cursor-pointer shadow-2xs font-normal disabled:opacity-60 disabled:cursor-not-allowed ${selectClassName}`}
        >
          {placeholder && (
            <option value={placeholderValue}>
              {placeholder}
            </option>
          )}
          {options.map((opt) => {
            const optVal = typeof opt === "object" && opt !== null ? opt.value : opt;
            const optLabel = typeof opt === "object" && opt !== null ? opt.label : opt;
            return (
              <option key={String(optVal)} value={optVal}>
                {optLabel}
              </option>
            );
          })}
        </select>
        <ChevronDown
          size={14}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />
      </div>
    </div>
  );
});

export default AdminSelect;

