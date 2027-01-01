import { Crown, Check, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function PremiumOpportunityBanner({ className = "", variant = "default" }) {
  const navigate = useNavigate();

  const handleExplore = () => {
    navigate("/student/premium-opportunities");
  };

  if (variant === "mini") {
    return (
      <div
        className={`w-full rounded-xl bg-gradient-to-r from-[#021845] via-[#042466] to-[#021845] border border-[#163B7C] p-4 sm:py-5 sm:px-5 shadow-sm relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 ${className}`}
      >
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#092257] border border-[#1C3E84] flex items-center justify-center shrink-0 shadow-inner">
            <Crown size={18} className="text-[#FACC15] fill-[#FACC15]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] sm:text-[11px] font-bold text-[#FACC15] uppercase tracking-wider">
                HireShala Premium
              </span>
              <span className="text-white/30 text-[10px] hidden sm:inline">•</span>
              <span className="text-xs sm:text-[13px] font-semibold text-white">
                More Opportunities. <span className="text-[#3B82F6]">More Support.</span>
              </span>
            </div>
            <p className="text-[10.5px] sm:text-xs text-blue-200/80 font-light mt-1 line-clamp-1">
              Interview Guarantee • Selection Updates • Onboarding Support
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExplore}
          className="w-full sm:w-auto shrink-0 px-4 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:from-[#FEF08A] hover:to-[#FACC15] text-[#0F172A] font-semibold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all hover:scale-[1.01] active:scale-[0.98] cursor-pointer whitespace-nowrap"
        >
          <span>Explore Premium</span>
          <ArrowRight size={13} strokeWidth={2.2} />
        </button>
      </div>
    );
  }

  const benefits = [
    "Interview Guarantee",
    "Selection & Rejection Updates",
    "Onboarding Support",
    "Access to Premium Opportunities",
  ];

  return (
    <div
      className={`w-full rounded-2xl bg-gradient-to-r from-[#021845] via-[#042466] to-[#021845] border border-[#163B7C] p-3.5 sm:p-4 lg:py-3.5 lg:px-5 xl:px-6 shadow-md relative overflow-hidden ${className}`}
    >
      {/* Subtle background glow effect */}
      <div className="absolute -right-20 -top-20 w-48 h-48 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute -left-20 -bottom-20 w-48 h-48 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 sm:gap-4 lg:gap-4 xl:gap-6">
        {/* Left Side: Crown Icon + Title + Description */}
        <div className="flex items-start sm:items-center gap-3 sm:gap-3.5 flex-1 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 rounded-xl bg-[#092257] border border-[#1C3E84] flex items-center justify-center shrink-0 shadow-inner mt-0.5 sm:mt-0">
            <Crown size={18} className="text-[#FACC15] fill-[#FACC15]" />
          </div>

          <div className="min-w-0 flex-1">
            <span className="block text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#FACC15] uppercase">
              HireShala - Premium Opportunities
            </span>
            <h3 className="text-xs sm:text-sm lg:text-[15px] xl:text-[16px] font-semibold text-white tracking-normal mt-0.5">
              More Opportunities.{" "}
              <span className="text-[#3B82F6] font-medium">More Support.</span>
            </h3>
            <p className="text-[10px] sm:text-[11px] text-blue-200/80 font-light mt-0.5 leading-relaxed line-clamp-2 sm:line-clamp-none max-w-xl">
              Get access to premium job and internship opportunities with interview guarantee,
              selection/rejection updates and onboarding support.
            </p>
          </div>
        </div>

        {/* Middle: Divider (visible on laptop & desktop) */}
        <div className="hidden lg:block h-10 xl:h-12 w-px bg-blue-400/20 shrink-0" />

        {/* Middle/Benefits: 4 Checklist items */}
        {/* On mobile: 1 col (<420px) or 2 col; on laptop lg: 2x2 grid so it fits without squishing; on xl: 1 column vertical list */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-2 xl:grid-cols-1 gap-1.5 sm:gap-2 shrink-0 py-2.5 lg:py-0 border-y lg:border-y-0 border-blue-400/15">
          {benefits.map((benefit) => (
            <div key={benefit} className="flex items-center gap-1.5 sm:gap-2">
              <span className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-[#FACC15] text-[#021845] flex items-center justify-center shrink-0 shadow-2xs">
                <Check size={9} strokeWidth={2.8} />
              </span>
              <span className="text-[10px] sm:text-[11px] font-normal text-slate-100 min-[420px]:whitespace-nowrap">
                {benefit}
              </span>
            </div>
          ))}
        </div>

        {/* Right Side: CTA Button */}
        <div className="shrink-0 flex items-center justify-center sm:justify-end">
          <button
            type="button"
            onClick={handleExplore}
            className="w-full sm:w-auto px-4 xl:px-5 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:from-[#FEF08A] hover:to-[#FACC15] text-[#0F172A] font-medium text-[11px] sm:text-xs flex items-center justify-center gap-1.5 shadow-sm hover:shadow-amber-500/15 transition-all duration-200 hover:scale-[1.01] active:scale-[0.99] cursor-pointer whitespace-nowrap"
          >
            <span>Explore Premium Opportunities</span>
            <ArrowRight size={13} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
}
