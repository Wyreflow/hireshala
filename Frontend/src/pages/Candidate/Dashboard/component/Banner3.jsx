import { ShieldCheck, Bell, UserCheck, CalendarCheck } from "lucide-react";
import BannerCTA from "./BannerCTA";

const PREMIUM_OPPORTUNITY_FEATURES = [
  {
    icon: ShieldCheck,
    label: "100% Interview Guarantee",
  },
  {
    icon: Bell,
    label: "Timely Selection & Rejection Updates",
  },
  {
    icon: UserCheck,
    label: "Dedicated Interview Support",
  },
  {
    icon: CalendarCheck,
    label: "Faster Interview Scheduling",
  },
];

/**
 * Banner3 Component - Premium Opportunities
 */
const Banner3 = ({ isActive = true }) => {
  return (
    <div
      className={`relative w-full min-h-[260px] md:h-[265px] rounded-[16px] overflow-hidden cursor-default shadow-xl font-inter shrink-0 select-none flex flex-col justify-center ${
        isActive ? "promo-slide-active" : ""
      }`}
      style={{
        background:
          "linear-gradient(125deg, #020B2B 0%, #051E68 50%, #0A34A3 100%)",
      }}
    >
      {/* Layered Geometric Background & Subtle Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -top-24 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-[38%] w-[300px] h-[300px] md:w-[360px] md:h-[360px] rounded-full opacity-25 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(253,184,19,0.32) 0%, rgba(10,52,163,0) 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="promo-bg-drift pointer-events-none select-none absolute inset-y-0 right-12 md:right-20 w-[34px] md:w-[56px] bg-white/[0.04] -skew-x-[24deg]"
      />
      <div
        aria-hidden="true"
        className="promo-bg-drift pointer-events-none select-none absolute inset-y-0 right-28 md:right-44 w-[18px] md:w-[26px] bg-white/[0.025] -skew-x-[24deg]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -bottom-20 right-4 w-[240px] h-[240px] border-[16px] border-white/[0.035] rotate-[28deg] rounded-[28px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -top-16 -left-12 w-[180px] h-[180px] border-[14px] border-white/[0.03] -rotate-[18deg] rounded-[24px]"
      />

      {/* Main Content Layout Container */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto] md:grid-rows-[1fr_auto] md:items-center gap-1.5 sm:gap-2 md:gap-x-6 lg:gap-x-8 md:gap-y-3 px-3 py-2 sm:px-5 sm:py-3 md:px-7 lg:px-10 md:py-4">
        {/* ================= LEFT TOP: HEADING & DESCRIPTION ================= */}
        <div className="flex flex-col justify-center gap-0.5 md:gap-2 min-w-0 md:col-start-1 md:row-start-1 md:self-end md:max-w-[420px] lg:max-w-[460px]">
          <h2 className="promo-enter-up font-inter font-black text-[14.5px] sm:text-[18.5px] md:text-[24px] lg:text-[30px] leading-[1.1] tracking-[-0.02em] uppercase text-white flex flex-col">
            <span>EXCLUSIVE OPPORTUNITIES.</span>
            <span className="promo-highlight-reveal text-[#FDB813]">
              BETTER CAREER PROSPECTS.
            </span>
          </h2>

          <p className="promo-enter-up-delay max-w-[410px] font-inter font-normal text-[9.5px] sm:text-[11px] md:text-[13px] lg:text-[14px] leading-[1.28] md:leading-[1.5] text-[#DBEAFE]">
            Get access to premium job openings and discover opportunities
            worth applying for.
          </p>
        </div>

        {/* ================= MIDDLE / RIGHT: GOLD ARCH & GLASS BENEFITS PANEL ================= */}
        <div className="grid grid-cols-[72px_1fr] sm:grid-cols-[110px_1fr] md:flex md:items-center gap-2 sm:gap-3 md:gap-5 lg:gap-6 items-stretch shrink-0 md:col-start-2 md:row-start-1 md:row-span-2">
          {/* Signature Gold Arch Focal Card (100% Interview Guarantee) */}
          <div
            aria-hidden="true"
            className="promo-enter-up-delay flex flex-col items-center justify-center text-center rounded-t-[999px] rounded-b-[10px] md:rounded-b-[16px] px-1 py-1.5 md:px-4 md:py-4 w-full md:w-[150px] lg:w-[170px] md:h-[195px] lg:h-[210px] shrink-0 shadow-[0_12px_30px_rgba(253,184,19,0.28)] border border-[#FFE89E]/60"
            style={{
              background:
                "linear-gradient(180deg, #FFE47A 0%, #FDB813 55%, #DF9A00 100%)",
            }}
          >
            <div className="w-4.5 h-4.5 sm:w-7 sm:h-7 md:w-9 md:h-9 rounded-full bg-[#04184E]/10 flex items-center justify-center mb-0.5 md:mb-2">
              <ShieldCheck className="w-2.5 h-2.5 sm:w-4 sm:h-4 md:w-5 md:h-5 text-[#04184E] stroke-[2.2]" />
            </div>
            <span className="font-inter font-black text-[15px] sm:text-[22px] md:text-[34px] lg:text-[40px] leading-none tracking-[-0.03em] text-[#04184E]">
              100%
            </span>
            <span className="font-inter font-bold text-[8px] sm:text-[10px] md:text-[12.5px] lg:text-[13.5px] leading-[1.12] md:leading-[1.2] text-[#04184E] mt-0.5 md:mt-1.5">
              Interview
              <br />
              Guarantee
            </span>
          </div>

          {/* Translucent Glass Feature Panel */}
          <div className="promo-enter-right flex flex-col justify-center items-start min-w-0 w-full md:w-[250px] lg:w-[295px]">
            <p className="font-inter font-semibold text-[10px] sm:text-[11.5px] md:text-[13.5px] lg:text-[14.5px] leading-snug text-white mb-0.5 md:mb-2">
              Premium benefits
            </p>

            <div
              className="w-full rounded-[10px] md:rounded-[14px] px-2 py-1 sm:px-3 sm:py-2 md:p-3.5 flex flex-col divide-y divide-white/10 backdrop-blur-md"
              style={{
                background: "rgba(255, 255, 255, 0.06)",
                border: "1px solid rgba(255, 255, 255, 0.22)",
              }}
            >
              {PREMIUM_OPPORTUNITY_FEATURES.map(({ icon: Icon, label }, idx) => (
                <div
                  key={label}
                  style={{ "--stagger": idx }}
                  className="promo-feature-item flex items-center gap-1.5 md:gap-2.5 py-[2.5px] sm:py-1 md:py-2 first:pt-0 last:pb-0 min-w-0"
                >
                  <div className="promo-feature-icon w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 lg:w-7 lg:h-7 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                    <Icon
                      className="w-2.5 h-2.5 sm:w-3 sm:h-3 md:w-3.5 md:h-3.5 text-[#D98200]"
                      aria-hidden="true"
                    />
                  </div>
                  <span className="font-inter font-medium text-[9px] sm:text-[11px] md:text-[12px] lg:text-[13px] leading-[1.15] md:leading-[1.35] text-white/95">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ================= CTA BUTTON (Bottom on mobile, Left-bottom on desktop) ================= */}
        <div className="promo-enter-cta md:col-start-1 md:row-start-2 md:self-start md:pb-2">
          <BannerCTA
            to="/student/premium-opportunities"
            label="Explore Premium Opportunities"
            className="inline-flex items-center justify-between w-full sm:w-auto sm:min-w-[245px] lg:min-w-[260px] h-[28px] sm:h-[36px] md:h-[40px] lg:h-[42px] pl-3.5 md:pl-5 pr-1 md:pr-1.5 bg-[#FDB813] rounded-full gap-2 md:gap-3 shadow-md hover:bg-[#FFC633] transition-all duration-200 hover:scale-[1.02] hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#051E68] group/btn shrink-0"
            textClassName="font-inter font-bold text-[10px] sm:text-[12px] lg:text-[13.5px] leading-none text-[#04184E] whitespace-nowrap"
            iconBgClassName="w-5 h-5 sm:w-7 sm:h-7 lg:w-8 lg:h-8 rounded-full bg-[#06236A] flex items-center justify-center transition-transform duration-200 group-hover/btn:translate-x-0.5 shrink-0"
            iconClassName="w-3 h-3 lg:w-4 lg:h-4 text-white stroke-[2.25]"
          />
        </div>
      </div>
    </div>
  );
};

export default Banner3;
