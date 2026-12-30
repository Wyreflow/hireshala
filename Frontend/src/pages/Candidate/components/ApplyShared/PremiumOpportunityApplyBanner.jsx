import { Check } from "lucide-react";
import usePremiumOpportunityPrice from "../../../../hooks/usePremiumOpportunityPrice";

const BANNER_HIGHLIGHTS = [
  "100% Interview Guarantee",
  "Complete Hiring Management",
  "Selection / Rejection Updates",
  "Dedicated Candidate Support",
  "Joining Assistance",
];

/**
 * Compact Premium Opportunities banner shown immediately above Quick Apply with Resume
 * on Premium Opportunity application detail pages.
 */
export default function PremiumOpportunityApplyBanner() {
  const { formatted: applicationFee } = usePremiumOpportunityPrice();

  return (
    <section
      aria-label="Premium Opportunities Banner"
      style={{
        background:
          "linear-gradient(115deg, #F8FBFF 0%, #EEF5FF 58%, #D9E9FE 100%)",
      }}
      className="mt-5 sm:mt-6 rounded-2xl border border-[#A5C4F3] px-4 py-4 sm:px-6 sm:py-4 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 sm:gap-5">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-start sm:items-center gap-1.5 text-[10.5px] sm:text-[11px] font-bold tracking-[0.06em] leading-snug uppercase text-[#B47B12]">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 mt-0.5 sm:mt-0 shrink-0 fill-[#F59E0B]"
            >
              <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z" />
            </svg>
            <span>Premium Opportunities · Managed by HireShala</span>
          </div>

          <h3 className="mt-1.5 sm:mt-1 text-[16px] sm:text-[19px] font-bold leading-snug text-[#0D1B3E]">
            Exclusive Jobs. End-to-End Hiring Management.
          </h3>

          <p className="mt-1.5 sm:mt-0.5 text-[12.5px] sm:text-[13px] leading-relaxed text-[#475569]">
            HireShala manages the complete recruitment process for partner companies — from application to selection and joining.
          </p>
        </div>

        {applicationFee && (
          <div className="w-full sm:w-auto shrink-0 self-start sm:self-center flex items-center pt-3 border-t border-[#D99B26]/35 sm:pt-1 sm:border-t-0 sm:pl-6 sm:border-l sm:border-[#D99B26]/75 sm:py-1">
            <div className="inline-flex items-baseline gap-1">
              <span className="text-[26px] sm:text-[34px] font-extrabold tracking-tight leading-none text-[#0D2152]">
                {applicationFee}
              </span>
              <span className="text-[12px] sm:text-[13px] font-semibold text-[#1E293B]">
                /application
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3.5 sm:mt-3 pt-3 sm:pt-2.5 border-t border-[#CBDDF8] grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center sm:justify-between gap-x-4 gap-y-2.5 sm:gap-y-2">
        {BANNER_HIGHLIGHTS.map((label) => (
          <div
            key={label}
            className="inline-flex items-center gap-2 sm:gap-1.5 text-[12px] font-semibold text-[#1E293B]"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FBBF24] text-white"
            >
              <Check className="h-2.5 w-2.5 stroke-[3]" />
            </span>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
