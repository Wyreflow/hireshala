import {
  ArrowRight,
  Users,
  Check,
  CircleDot,
  Building2,
  User,
} from "lucide-react";
import { resolveSelectionTimelineDays } from "../utils/selectionTimeline";
import { getInternshipPricingView } from "../../../../../utils/internshipPricing";
import {
  DiscountPercentBadge,
  OfferCountdownBadge,
} from "../../../../../components/InternshipDiscountBadges";

export default function HeroBanner({ onEnroll, onHowItWorks, programData }) {
  const {
    formattedPrice,
    formattedActualPrice,
    discountPctLabel,
    offerDaysLabel,
  } = getInternshipPricingView(programData, "₹10,000");

  const programName = programData?.name || "Internship Program";
  const selectionTimeline = resolveSelectionTimelineDays(programData);
  const isAvailable = programData ? programData.isActive !== false : true;
  const defaultHeroFeatures = [
    `${selectionTimeline}-Day Selection Guarantee`,
    "Direct Internship Opportunities",
    "Personalized Support",
    "One-on-One Mentorship",
  ];
  const descriptionLines = String(programData?.description || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const heroFeatures =
    descriptionLines.length > 0 ? descriptionLines : defaultHeroFeatures;
  return (
    <div className="w-full">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold mb-3.5 sm:mb-4 text-slate-500">
        <span>Go Premium</span>
        <span>/</span>
        <span className="text-[#0052CC] font-bold">{programName}</span>
      </div>

      {/* Main Royal Blue Hero Card */}
      <div className="relative rounded-[24px] sm:rounded-[32px] bg-[#00143D] sm:bg-[#001744] bg-[radial-gradient(circle_at_90%_10%,#3B82F6_0%,#1D4ED8_28%,#001F5C_62%,#000E2E_100%)] p-6 sm:p-9 lg:p-11 xl:p-12 text-white shadow-[0_20px_50px_rgba(0,14,46,0.32)] overflow-hidden">
        {/* Subtle Ambient Radial Highlights */}
        <div className="absolute -top-20 -right-20 w-[600px] h-[600px] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.4)_0%,rgba(59,130,246,0)_70%)] pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-[450px] h-[450px] rounded-full bg-[radial-gradient(circle,rgba(29,78,216,0.25)_0%,rgba(29,78,216,0)_70%)] pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8 lg:gap-10 xl:gap-12">
          {/* Left Column: Heading & Copy */}
          <div className="flex-1 w-full max-w-2xl text-left">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 bg-white/15 border border-white/25 backdrop-blur-md rounded-full px-3.5 py-1 text-[11px] sm:text-xs font-bold text-white tracking-wider uppercase mb-4 sm:mb-5">
              <span className={`w-2 h-2 rounded-full ${isAvailable ? "bg-emerald-400" : "bg-amber-400"} animate-pulse`} />
              <span>PREMIUM {programName.toUpperCase()}</span>
            </div>

            {/* Main Headline */}
            <h1 className="font-bold text-2xl sm:text-4xl lg:text-[46px] xl:text-[52px] leading-[1.14] tracking-tight text-white">
              Build Experience.{" "}
              <br className="hidden sm:inline" />
              <span className="text-white/95">Start Your Career.</span>
            </h1>

            {/* Program Details Individual Capsules (first point full-width, remaining 2 equal columns per row) */}
            <ul
              aria-label="Program key highlights"
              className="mt-4 sm:mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl"
            >
              {heroFeatures.map((label, idx) => (
                <li
                  key={`${idx}-${label}`}
                  className={`flex w-full h-full items-center gap-2.5 rounded-full border border-white/25 bg-white/12 px-4 py-2 text-xs sm:text-[13px] font-medium text-blue-50 backdrop-blur-md transition-colors hover:bg-white/18 ${
                    idx === 0 ? "sm:col-span-2" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-sky-400/25 border border-sky-300/60 text-sky-200"
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span className="leading-snug">{label}</span>
                </li>
              ))}
            </ul>

            {/* Action Buttons */}
            <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={onEnroll}
                className="h-11 sm:h-12 inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-[#0052CC] font-bold text-sm sm:text-base px-6 sm:px-7 rounded-full shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer active:scale-98"
              >
                <span>Enroll Now</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>

              <button
                type="button"
                onClick={onHowItWorks}
                className="h-11 sm:h-12 inline-flex items-center justify-center gap-2 border border-white/40 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm sm:text-base px-6 sm:px-7 rounded-full backdrop-blur-xs transition-all duration-200 cursor-pointer active:scale-98"
              >
                <span>How It Works</span>
              </button>
            </div>
          </div>

          {/* Right Column: Floating White Pricing Card */}
          <div className="w-full lg:w-[350px] xl:w-[370px] shrink-0 bg-white rounded-3xl p-5 sm:p-7 shadow-[0_20px_50px_rgba(0,18,60,0.22)] text-slate-900 border border-slate-100">
            {/* Top Row: Service Charge & Enrollment Status */}
            <div className="flex items-center justify-between gap-2">
              <span className=" text-[7px] md:text-[10px] font-bold tracking-wider uppercase text-slate-400">
                PROGRAM SERVICE CHARGE
              </span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full ${isAvailable ? "bg-emerald-50 border-emerald-200/80 text-emerald-700" : "bg-amber-50 border-amber-200 text-amber-700"} border font-bold`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isAvailable ? "bg-emerald-500" : "bg-amber-500"} animate-pulse`} />
                <span className="text-[7px] md:text-[10px]">{isAvailable ? "ENROLLMENT OPEN" : "BATCH FULL"}</span>
              </span>
            </div>

            {/* Price */}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-2xl sm:text-3xl lg:text-[32px] text-slate-950 tracking-tight whitespace-nowrap">
                {formattedPrice}
              </span>
              {formattedActualPrice && (
                <span className="text-base sm:text-lg font-medium text-slate-400 line-through whitespace-nowrap">
                  {formattedActualPrice}
                </span>
              )}
              <DiscountPercentBadge label={discountPctLabel} compact />
            </div>
            <OfferCountdownBadge label={offerDaysLabel} />
            <p className="mt-0.5 text-xs text-slate-400 font-medium">
              One-time program service charge
            </p>

            {/* Enrolled Candidates Info Box */}
            <div className="rounded-2xl border border-blue-100 bg-[#F4F8FF] p-4 mt-4 sm:mt-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-100 text-[#0052CC] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <span className="font-bold text-xs sm:text-sm text-slate-800">
                    Enrolled Candidates
                  </span>
                </div>
                <span className="font-extrabold text-sm sm:text-base text-[#0052CC]">
                  1,000+
                </span>
              </div>

              <p className="mt-2 text-[11px] text-slate-500 leading-normal">
                Candidates who complete payment are added to the enrolled list for the upcoming internship intake.
              </p>

              {/* Progress Bar */}
              <div className="w-full h-1.5 bg-blue-200/50 rounded-full overflow-hidden mt-3">
                <div className="h-full bg-[#0052CC] rounded-full w-[78%]" />
              </div>
            </div>

            {/* Selection Guarantee Box */}
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3 mt-3.5 flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-xs text-emerald-950 leading-tight">
                  {selectionTimeline}-Day Selection Guarantee
                </p>
                <p className="text-[11px] text-emerald-700 leading-tight mt-0.5">
                  100% refund if not selected within {selectionTimeline} days*
                </p>
              </div>
            </div>

            {/* Complete Enrollment Button */}
            <button
              type="button"
              onClick={onEnroll}
              className="mt-4 sm:mt-5 w-full h-11 sm:h-12 inline-flex items-center justify-center gap-2 bg-[#0052CC] hover:bg-[#0041a8] active:scale-[0.99] text-white font-bold text-sm sm:text-base px-6 rounded-2xl shadow-[0_8px_20px_rgba(0,82,204,0.25)] hover:shadow-[0_10px_25px_rgba(0,82,204,0.35)] transition-all cursor-pointer"
            >
              <span>{isAvailable ? "Complete Enrollment" : "View Enrollment Notice"}</span>
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </div>

      {/* 4 Bottom Trust Pills Under Hero */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4">
        {/* Pill 1 */}
        <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-2xs flex items-center gap-3.5 hover:border-blue-200 transition-colors">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-[#0052CC] flex items-center justify-center shrink-0">
            <CircleDot className="w-5 h-5 stroke-[2]" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-xs sm:text-sm text-slate-900 leading-tight">
              Real Projects
            </p>
            <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
              Practical experience
            </p>
          </div>
        </div>

        {/* Pill 2 */}
        <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-2xs flex items-center gap-3.5 hover:border-blue-200 transition-colors">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-[#0052CC] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 stroke-[2]" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-xs sm:text-sm text-slate-900 leading-tight">
              Partner Companies
            </p>
            <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
              Industry exposure
            </p>
          </div>
        </div>

        {/* Pill 3 */}
        <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-2xs flex items-center gap-3.5 hover:border-blue-200 transition-colors">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-[#0052CC] flex items-center justify-center shrink-0">
            <User className="w-5 h-5 stroke-[2]" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-xs sm:text-sm text-slate-900 leading-tight">
              Expert Guidance
            </p>
            <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
              Personal support
            </p>
          </div>
        </div>

        {/* Pill 4 */}
        <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-2xs flex items-center gap-3.5 hover:border-blue-200 transition-colors">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-[#0052CC] flex items-center justify-center shrink-0">
            <Check className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-xs sm:text-sm text-slate-900 leading-tight">
              {selectionTimeline}-Day Guarantee
            </p>
            <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
              Selection or refund*
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
