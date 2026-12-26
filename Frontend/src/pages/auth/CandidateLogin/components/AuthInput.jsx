/**
 * Label + (optional icon) input used by every text field across the
 * candidate auth forms. Focus styling is handled purely with Tailwind's
 * `focus-within:` variant, so no manual focus state/JS is needed.
 */
export default function AuthInput({
  id,
  label,
  icon: Icon,
  type = "text",
  value,
  onChange,
  onBlur,
  placeholder,
  rightElement,
  autoComplete,
  inputMode,
  error,
  maxLength,
  roundedClassName = "rounded-2xl",
  containerClassName = "h-[46px] sm:h-12",
}) {
  return (
    <div>
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block text-[11px] font-bold tracking-wider uppercase text-[#334155] font-inter"
        >
          {label}
        </label>
      )}
      <div
        className={`flex ${containerClassName} items-center gap-3 border bg-[#F8FAFC] px-3.5 transition-all duration-150 focus-within:border-[#004AC6] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(0,74,198,0.06)] ${roundedClassName} ${error ? "border-red-400" : "border-[#E2E8F0]"
          }`}
      >
        {Icon && <Icon size={18} className="shrink-0 text-[#94A3B8]" />}
        <input
          id={id}
          name={id}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          maxLength={maxLength}
          className="w-full flex-1 border-none bg-transparent text-[15px] sm:text-[16px] font-normal text-[#191C1E] outline-none placeholder:text-[#94A3B8] font-inter"
        />
        {rightElement}
      </div>
      {error && <p className="mt-1 text-[11px] font-medium text-red-500 font-inter">{error}</p>}
    </div>
  );
}