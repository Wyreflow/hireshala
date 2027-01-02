
export default function AuthDivider({ text = "OR", className = "" }) {
  return (
    <div className={`my-4 sm:my-[20px] flex items-center gap-4 ${className}`}>
      <div className="h-px flex-1 bg-[#E2E8F0]" />
      <span className="text-[12px] font-bold text-[#94A3B8] font-inter uppercase tracking-wider">{text}</span>
      <div className="h-px flex-1 bg-[#E2E8F0]" />
    </div>
  );
}