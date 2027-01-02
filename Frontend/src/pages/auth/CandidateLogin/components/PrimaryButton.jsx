export default function PrimaryButton({
  children,
  type = "submit",
  onClick,
  disabled = false,
  loading = false,
  gradientClassName = "bg-[#004AC6] hover:bg-[#003AA3]",
  heightClassName = "h-[48px] sm:h-[52px]",
  shadowClassName = "shadow-[0_8px_20px_rgba(0,74,198,0.25)]",
  className = "",
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`${heightClassName} w-full rounded-xl text-[16px] font-bold text-white font-inter ${shadowClassName} transition-all duration-150 hover:-translate-y-px active:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2 cursor-pointer ${gradientClassName} ${className}`}
    >
      {loading ? (
        <span className="flex items-center justify-center gap-2 font-inter text-[16px] font-bold">
          <svg className="h-5 w-5 animate-spin text-white" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Processing...
        </span>
      ) : (
        children
      )}
    </button>
  );
}