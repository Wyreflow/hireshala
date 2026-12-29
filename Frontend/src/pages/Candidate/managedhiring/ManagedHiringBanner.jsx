
import {
  Users,
  BadgeCheck,
  FileCheck2,
  UserRound,
} from "lucide-react";
import usePremiumOpportunityPrice from "../../../hooks/usePremiumOpportunityPrice";

const ManagedHiring = () => {
  // The application fee the admin has set, kept up to date while the page is open.
  const { formatted: applicationFee } = usePremiumOpportunityPrice();

  const supportFeatures = [
    {
      text: "100% Interview Guarantee",
      icon: BadgeCheck,
    },
    {
      text: "Selection / Rejection Updates",
      icon: FileCheck2,
    },
    {
      text: "Joining Assistance",
      icon: UserRound,
    },
  ];

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#0046BD] to-[#00358F] px-6 py-7 font-sans sm:px-10 sm:py-10 lg:px-14 lg:py-12">
      {/* Background Glow */}
      <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-300/10 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-40 left-[35%] h-96 w-96 rounded-full bg-cyan-300/10 blur-3xl" />

      <div className="relative mx-auto flex max-w-7xl items-center justify-between gap-8">
        <div className="max-w-3xl">

          {/* =========================
            TOP BADGE
        ========================= */}
          <div className="mb-5 flex items-center gap-3 sm:mb-6 sm:gap-4">

            {/* Premium Opportunities */}
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 shadow-md backdrop-blur-md sm:px-4 sm:py-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
                <Users className="h-4 w-4 text-blue-100" />
              </span>

              <span className="text-[11px] font-semibold tracking-tight text-white sm:text-[14px]">
                Premium Opportunities • Managed by Hireshala
              </span>
            </div>

            {/* Price (hidden until the real fee is known, or while it is switched off) */}
            {applicationFee && (
              <div className="inline-flex h-9 items-center rounded-full bg-[#FACC15] px-4 shadow-md sm:h-10 sm:px-5">
                <span className="text-[12px] font-extrabold tracking-tight text-[#173B86] sm:text-[14px]">
                  {applicationFee}
                </span>
              </div>
            )}
          </div>

          {/* =========================
            HEADING
        ========================= */}
          <h1 className="max-w-4xl text-[26px] font-bold leading-[1.15] tracking-[-0.025em] text-white sm:text-[40px] lg:text-[50px]">
            Exclusive Jobs.
            <br />
            <span className="text-[#38BDF8] sm:text-[#22D3EE]">
              End-to-End Hiring Management
            </span>
          </h1>

          {/* =========================
            DESCRIPTION
        ========================= */}
          <p className="mt-3 max-w-2xl text-[13px] font-medium leading-6 text-blue-50 sm:mt-4 sm:text-[16px]">
            Hireshala Manages the complete recruitment process for partner companies - from application to selection and joining
          </p>

          {/* =========================
            SUPPORT FEATURES
        ========================= */}
          <div className="mt-5 flex flex-wrap gap-2.5 sm:mt-7 sm:gap-3 mb-6">
            {supportFeatures.map((feature) => {
              const Icon = feature.icon;

              return (
                <div
                  key={feature.text}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 shadow-sm backdrop-blur-md transition-all duration-200 hover:bg-white/15 sm:px-4 sm:py-2.5"
                >
                  <Icon className="h-4 w-4 shrink-0 text-white sm:h-[17px] sm:w-[17px]" />

                  <span className="text-[10px] font-semibold text-white sm:text-[12px]">
                    {feature.text}
                  </span>
                </div>
              );
            })}
          </div>

        </div>

        {/* Right Glassmorphism Graphic (Visible Corner Lines & Translucent Overlay) */}
        <div className="pointer-events-none relative hidden shrink-0 items-center justify-center md:flex lg:mr-6">
          <div className="relative h-44 w-44 lg:h-[192px] lg:w-[250px]">
            {/* Main Base Translucent Square (Bigger) */}
            <div className="absolute inset-0 z-0 rounded-2xl bg-[#60A5FA4D] shadow-lg overflow-hidden">
              {/* Inner Center Circle Glow */}
              <div className="absolute top-[40px] left-[40px] w-[96px] h-[96px] rounded-full bg-[#FFFFFF1A] blur-[22px] pointer-events-none" />
            </div>

            {/* Top-Right Overlapping Translucent Square (Smaller - Layered ON TOP) */}
            <div className="absolute -right-5 -top-10 z-10 w-28 h-28 rounded-2xl bg-[#93C5FD66] shadow-xl backdrop-blur-[1px] lg:h-[128px] lg:w-[160px] " />

            {/* Bottom-Left Overlapping Translucent Circle */}
            <div className="absolute -bottom-4 -left-4 z-20 h-12 w-12 rounded-full bg-[#BFDBFE80] shadow-md lg:h-12 lg:w-12" />
          </div>
        </div>
      </div>
    </section>
  );
};

export default ManagedHiring;
