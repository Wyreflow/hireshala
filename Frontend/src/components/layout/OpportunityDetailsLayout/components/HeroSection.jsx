import CompanyLogo from "../../../../features/internships/components/CompanyLogo";
import Badge from "../../../Common_ui/Badge/Badge";

export default function HeroSection({
  company,
  logo,
  item,
  title,
  isManaged,
  workMode,
  onShareClick,
}) {
  return (
    <div className="relative flex justify-between gap-4 pb-3 sm:pb-4 sm:border-b sm:border-[#C1DEFF]/60 min-w-0">
      {/* Left: Logo, Title, Badges */}
      <div className="flex items-start gap-3 sm:gap-6 min-w-0 flex-1">
        <CompanyLogo company={company} logo={logo} item={item} className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl flex-shrink-0" />
        <div className="flex flex-col min-w-0 flex-1">
          <h1 className="text-[16px] sm:text-[20px] md:text-2xl font-bold text-[#0D1B3E] tracking-tight leading-tight mb-1 pr-20 sm:pr-0 wrap-anywhere">
            {company}
          </h1>
          <p className="text-[13px] sm:text-[16px] font-semibold text-[#576985] mb-1.5 wrap-anywhere">
            {title}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge type="managed" isManaged={isManaged} />
            {isManaged && (item?.jobId || item?.internshipId || item?.rawJob?.jobId || item?.rawJob?.internshipId) && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                ID: {item?.jobId || item?.internshipId || item?.rawJob?.jobId || item?.rawJob?.internshipId}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Action Badges (Hybrid) */}
      <div className="absolute top-0 right-0 sm:relative flex items-center gap-2 sm:gap-3">
        <Badge
          type="workMode"
          label={workMode}
          className="inline-flex items-center justify-center h-[26px] sm:h-[38px] px-2 sm:px-5 rounded font-['Hanken_Grotesk'] font-bold text-[10px] sm:text-[12px] leading-none tracking-wide uppercase !text-[#0D6EFD] bg-[#E5F1FF] border border-[#BBD9FF]"
        />
        <button
          type="button"
          onClick={onShareClick}
          className="hidden sm:inline-flex items-center justify-center h-[38px] px-4 rounded font-['Hanken_Grotesk'] font-bold text-[12px] text-[#0D6EFD] bg-[#E5F1FF] border-0 cursor-pointer hover:bg-[#D5E8FF] transition-colors gap-1.5"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-3.5 h-3.5">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
          Share
        </button>
      </div>
    </div>
  );
}
