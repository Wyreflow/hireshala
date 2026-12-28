import { ArrowRight } from "lucide-react";
import { formatLaunchpadPricing, readLaunchpadPricing } from "../utils/launchpadPricing";
import {
  DiscountPercentBadge,
  OfferCountdownBadge,
} from "../../../../../components/InternshipDiscountBadges";

export default function CorporateHeroBanner({
  onQuestion,
  onApply,
  programData,
  isRegistered = false,
}) {
  const pricing = readLaunchpadPricing(programData);
  const { isConfigured, registrationCharge } = pricing;
  const programDuration = programData?.programDuration ?? 12;
  const candidateWaitlist = programData?.candidateWaitlist ?? 500;
  const programName = programData?.name || "Corporate Launchpad";
  const isAvailable = programData ? programData.isActive !== false : true;
  const canRegister = isAvailable && isConfigured;

  const {
    formattedTotal,
    formattedActualTotal,
    discountPctLabel,
    offerDaysLabel,
    formattedReg,
    formattedAmount,
    formattedRemaining,
  } = formatLaunchpadPricing(pricing);

  const checklistItems = [
    `Register first for ${formattedAmount}`,
    registrationCharge > 0 ? `${formattedReg} deducted from the total fee` : null,
    `Remaining program fee: ${formattedRemaining}`,
  ].filter(Boolean);

  return (
    <div className="w-full">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold mb-3.5 sm:mb-4 text-slate-500">
        <span className="hover:text-slate-700 transition-colors cursor-pointer">Go Premium</span>
        <span className="text-slate-300">/</span>
        <span className="text-[#0052CC] font-bold">{programName}</span>
      </div>

      {/* Main Royal Blue Hero Banner Card */}
      <div className="relative rounded-2xl sm:rounded-3xl bg-[#00143D] sm:bg-[#001744] bg-[radial-gradient(circle_at_90%_10%,#3B82F6_0%,#1D4ED8_28%,#001F5C_62%,#000E2E_100%)] p-6 sm:p-8 lg:p-10 text-white shadow-lg overflow-hidden">
        {/* Subtle Ambient Radial Highlights */}
        <div className="absolute -top-20 -right-20 w-[500px] h-[500px] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.35)_0%,rgba(59,130,246,0)_70%)] pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-[400px] h-[400px] rounded-full bg-[radial-gradient(circle,rgba(29,78,216,0.2)_0%,rgba(29,78,216,0)_70%)] pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-8">
          {/* Left Column: Heading, Subtitle & Action Buttons */}
          <div className="flex-1 w-full max-w-xl text-left">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 bg-white/15 border border-white/25 backdrop-blur-md rounded-full px-3.5 py-1 text-[11px] sm:text-xs font-bold text-white tracking-wider uppercase mb-4 sm:mb-5">
              <span className={`w-1.5 h-1.5 rounded-full ${isAvailable ? "bg-blue-400" : "bg-amber-400"} animate-pulse`} />
              <span>Hireshala · {programName.toUpperCase()}</span>
            </div>

            {/* Main Headline */}
            <h1 className="font-bold text-2xl sm:text-4xl lg:text-[46px] leading-[1.14] tracking-tight text-white">
              Move From Fresher To <br className="hidden lg:inline" />
              Work-Ready Professional.
            </h1>

            {/* Description */}
            <p className="mt-3.5 sm:mt-4 text-sm sm:text-base text-blue-50/90 leading-relaxed font-normal max-w-xl">
              {programData?.description ||
                `A structured ${programDuration}-month program for freshers who want practical skills, real project experience, professional guidance and deployment to a Hireshala partner company.`}
            </p>

            {/* Registration Waiting List Badge (from 2nd image) */}
            <button
              type="button"
              onClick={onApply}
              className="mt-4 sm:mt-5 w-full text-left bg-white rounded-2xl border border-blue-100/90 p-3 sm:p-3.5 shadow-sm flex items-center gap-3 sm:gap-4 max-w-xl hover:shadow-md transition-all duration-200 cursor-pointer"
            >
              {/* Overlapping Avatar Chips */}
              <div className="flex items-center shrink-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#E2EDFD] border-2 border-white flex items-center justify-center text-[11px] sm:text-xs font-bold text-[#0052CC] shadow-xs relative z-30">
                  HS
                </div>
                <div className="w-8 h-8 sm:w-9 sm:h-9 -ml-2.5 rounded-full bg-[#E2EDFD] border-2 border-white flex items-center justify-center text-[11px] sm:text-xs font-bold text-[#0052CC] shadow-xs relative z-20">
                  +
                </div>
                <div className="w-8 h-8 sm:w-9 sm:h-9 -ml-2.5 rounded-full bg-[#E2EDFD] border-2 border-white flex items-center justify-center text-[10px] sm:text-xs font-bold text-[#0052CC] shadow-xs relative z-10 px-0.5">
                  {candidateWaitlist}
                </div>
              </div>

              {/* Text Information */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${isAvailable ? "bg-emerald-500" : "bg-amber-500"} shrink-0`} />
                  <span className="font-bold text-xs sm:text-[14px] text-[#002B66] tracking-tight leading-snug">
                    {candidateWaitlist}+ Candidates on the Registration Waiting List
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 font-normal">
                  Register today to start your {programName} journey.
                </p>
              </div>
            </button>

            {/* Action Buttons */}
            <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-3 sm:gap-4">
              {!isRegistered && (
                <button
                  type="button"
                  onClick={onApply}
                  className="h-11 sm:h-12 inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-[#0052CC] font-bold text-sm sm:text-base px-6 sm:px-7 rounded-full shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer active:scale-98"
                >
                  <span>{canRegister ? "Register Now" : "View Notice"}</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </button>
              )}

              <button
                type="button"
                onClick={onQuestion}
                className="h-11 sm:h-12 inline-flex items-center justify-center gap-2 border border-white/40 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm sm:text-base px-6 sm:px-7 rounded-full backdrop-blur-xs transition-all duration-200 cursor-pointer active:scale-98"
              >
                <span>Help & Enquiry</span>
              </button>
            </div>
          </div>

          {/* Right Column: Floating White Pricing Card */}
          <div className="w-full lg:w-[350px] xl:w-[360px] shrink-0 bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-xl text-slate-900 border border-slate-100">
            {/* Top Row: Label */}
            <span className="text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-slate-400 block">
              TOTAL PROGRAM FEE
            </span>

            {/* Price */}
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-2xl sm:text-3xl lg:text-[32px] text-slate-950 tracking-tight leading-none whitespace-nowrap">
                {formattedTotal}
              </span>
              {formattedActualTotal && (
                <span className="text-base sm:text-lg font-medium text-slate-400 line-through whitespace-nowrap">
                  {formattedActualTotal}
                </span>
              )}
              <DiscountPercentBadge label={discountPctLabel} compact />
            </div>
            <OfferCountdownBadge label={offerDaysLabel} />

            {/* Subtitle */}
            <p className="mt-1.5 text-xs text-slate-400 font-medium">
              Complete {programDuration}-month program
            </p>

            {/* Divider */}
            <div className="border-t border-slate-100 my-4" />

            {isConfigured ? (
              <>
                {/* Checklist items */}
                <div className="space-y-2.5 text-xs sm:text-[13px] text-slate-600 font-normal">
                  {checklistItems.map((item) => (
                    <div key={item} className="flex items-center gap-2.5">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <svg className="w-3 h-3 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>

                {/* Start Your Registration Inner Card */}
                <div className="mt-4 rounded-xl bg-[#F8FAFC] border border-slate-200/60 p-3.5 sm:p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    START YOUR REGISTRATION
                  </span>
                  <div className="mt-1 font-bold text-xl sm:text-2xl text-slate-900 tracking-tight">
                    {formattedAmount}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 font-normal">
                    {registrationCharge > 0
                      ? `Registration charge: ${formattedReg} · Adjusted against the total program fee`
                      : "Full program fee payable at registration"}
                  </p>
                </div>
              </>
            ) : (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-800 leading-relaxed font-medium">
                Pricing is not available right now. Please check back later or contact the admissions team.
              </div>
            )}

            {/* Begin Registration Button (hidden once the candidate has registered) */}
            {!isRegistered && (
              <button
                type="button"
                onClick={onApply}
                className="mt-4 sm:mt-5 w-full h-11 sm:h-12 inline-flex items-center justify-center gap-2 bg-[#0052CC] hover:bg-[#0041a8] active:scale-[0.99] text-white font-bold text-sm sm:text-base px-6 rounded-2xl shadow-[0_8px_20px_rgba(0,82,204,0.25)] hover:shadow-[0_10px_25px_rgba(0,82,204,0.35)] transition-all cursor-pointer"
              >
                <span>{canRegister ? "Begin Registration" : "View Registration Notice"}</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
