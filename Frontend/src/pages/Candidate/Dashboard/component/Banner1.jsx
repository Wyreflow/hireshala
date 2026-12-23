import { useState } from "react";
import BannerCTA from "./BannerCTA";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import ProgramDisabledModal from "../../../../components/ProgramDisabledModal";

import banner1Effect from "../../../../assets/webp/banner_1_effect.webp";
import rectangle62 from "../../../../assets/icons/Rectangle 62.svg";
import rectangle62Mobile from "../../../../assets/icons/Rectangle 62 (1).svg";
import rectangle63 from "../../../../assets/icons/Rectangle 63.svg";
import rectangle63Mobile from "../../../../assets/icons/Rectangle 63 (1).svg";
import buildingOfficeIcon from "../../../../assets/icons/buildingOffice.svg";
import group201Icon from "../../../../assets/icons/Group 201.svg";
import calendarDotsIcon from "../../../../assets/icons/CalendarDots.svg";
import chartBarIcon from "../../../../assets/icons/ChartBar.svg";

/**
 * Banner1 Component - Corporate Launchpad
 */
const Banner1 = () => {
  const { corporateLaunchpad } = useProgramPricing();
  const [disabledModalOpen, setDisabledModalOpen] = useState(false);
  const isAvailable = corporateLaunchpad
    ? corporateLaunchpad.isActive !== false
    : true;

  const rawDuration = String(
    corporateLaunchpad?.programDuration || "12-month"
  );
  const durationText = rawDuration.toLowerCase().includes("month")
    ? rawDuration
    : `${rawDuration}-month`;
  const durationTitle = rawDuration.toLowerCase().includes("month")
    ? rawDuration
    : `${rawDuration} - Month`;

  const highlights = [
    {
      icon: calendarDotsIcon,
      title: durationTitle,
      subtitle: "Career Accelerator",
      alt: durationTitle,
    },
    {
      icon: buildingOfficeIcon,
      title: "Corporate Environment",
      subtitle: "Exposure",
      alt: "Corporate Environment",
    },
    {
      icon: group201Icon,
      title: "Practical Workspace",
      subtitle: "Experience",
      alt: "Practical Workspace",
    },
    {
      icon: chartBarIcon,
      title: "Career Growth &",
      subtitle: "Professional Development",
      alt: "Career Growth",
    },
  ];

  const handleCtaClick = () => {
    if (!isAvailable) {
      setDisabledModalOpen(true);
    }
  };

  return (
    <div className="relative w-full min-h-[269px] md:min-h-[315px] rounded-[16px] overflow-hidden cursor-default shadow-xl font-inter shrink-0 select-none bg-[#010B26]">
      {/* Large Blue Gradient Shape (Rectangle 63) */}
      <picture className="absolute inset-y-0 -left-6 md:left-0 z-0 pointer-events-none select-none">
        <source media="(min-width: 768px)" srcSet={rectangle63} />
        <img
          src={rectangle63Mobile}
          alt="Corporate Launchpad Background Vector"
          className="w-[300px] sm:w-[340px] md:w-[640px] h-full object-cover object-left opacity-100" loading="lazy" decoding="async" />
      </picture>

      {/* Dark Blue Curved Shape (Rectangle 62) */}
      <picture className="absolute bottom-0 right-0 z-0 md:z-10 pointer-events-none select-none">
        <source media="(min-width: 768px)" srcSet={rectangle62} />
        <img
          src={rectangle62Mobile}
          alt="Dark Blue Background Accent"
          className="w-[105px] md:w-[281px] h-[134px] md:h-[225px] opacity-100" loading="lazy" decoding="async" />
      </picture>

      {/* Banner 1 Glowing Right Vector Graphic */}
      <img
        src={banner1Effect}
        alt=""
        aria-hidden="true"
        className="hidden md:block absolute inset-y-0 right-0 h-full w-auto pointer-events-none select-none z-20" loading="lazy" decoding="async" />

      {/* Decorative Dot Grid Pattern */}
      <div className="hidden sm:grid absolute top-3 right-3 pointer-events-none z-30 grid-cols-6 lg:grid-cols-7 gap-x-2 lg:gap-x-3 gap-y-1.5 lg:gap-y-2.5">
        {Array.from({ length: 42 }).map((_, i) => (
          <span
            key={`banner1-dot-${i}`}
            className="w-[3px] lg:w-[4px] h-[3px] lg:h-[4px] rounded-full bg-white/80"
          />
        ))}
      </div>

      {/* Main Content Layout Container */}
      <div className="relative z-10 w-full h-full flex flex-col md:flex-row md:items-center md:justify-between gap-4 md:gap-6 px-4 pt-5 pb-8 sm:px-6 md:px-8 lg:px-10 md:py-6">
        {/* ================= LEFT SIDE: HEADINGS, DESCRIPTION & CTA ================= */}
        <div className="flex flex-col justify-between gap-2.5 md:gap-4 min-w-0 flex-1 max-w-full md:max-w-[500px] lg:max-w-[540px]">
          <div className="flex flex-col gap-1.5 md:gap-2 min-w-0">
            <h1 className="text-[22px] sm:text-[28px] md:text-[30px] lg:text-[40px] font-black font-inter tracking-[-0.5px] leading-[28px] sm:leading-[34px] md:leading-[36px] lg:leading-[47px] flex flex-wrap items-baseline gap-x-2 uppercase">
              <span className="text-white">CORPORATE</span>
              <span className="text-[#FE9A00]">LAUNCHPAD</span>
            </h1>

            <h2 className="text-[17px] sm:text-[20px] md:text-[21px] lg:text-[24px] font-bold md:font-semibold font-inter leading-[24px] sm:leading-[28px] lg:leading-[34px] flex flex-col">
              <span className="text-white">Launch Your Career.</span>
              <span className="text-[#FE9A00]">Make Real Impact.</span>
            </h2>

            <p className="max-w-[360px] text-[11px] sm:text-[12.5px] md:text-[13px] lg:text-[14px] font-normal md:font-medium leading-[16px] md:leading-[18px] text-[#DBEAFE] md:text-white font-inter">
              A {durationText} career acceleration journey that gives you
              real-world experience, industry exposure, and the skills employers
              value.
            </p>
          </div>

          {/* CTA Button */}
          <div className="pt-1">
            <BannerCTA
              to="/student/go-premium/corporate-launchpad"
              onClick={!isAvailable ? handleCtaClick : undefined}
              label={isAvailable ? "START YOUR JOURNEY" : "PROGRAM NOTICE"}
              className="inline-flex items-center justify-between w-[176px] md:w-[205px] h-[32px] md:h-[32px] px-4 md:px-3 py-1 bg-white rounded-full md:rounded-[25px] gap-2 shadow-md md:shadow-[0px_0px_4px_4px_#EAB30840] hover:bg-slate-50 transition-all hover:scale-[1.02] active:scale-[0.98] group/btn shrink-0"
              textClassName="font-inter font-bold md:font-extrabold text-[10px] md:text-[12.5px] leading-none text-[#1E3A8A] md:text-[#FF9900] uppercase text-center tracking-normal whitespace-nowrap"
              iconBgClassName="w-4 h-4 md:w-5 md:h-5 rounded-full bg-transparent md:bg-[#FF9900] flex items-center justify-center group-hover/btn:translate-x-0.5 transition-transform shrink-0"
              iconClassName="w-3.5 h-3.5 md:w-3 md:h-3 text-[#1E3A8A] md:text-white stroke-[2.5]"
            />
          </div>
        </div>

        {/* ================= RIGHT SIDE: PROGRAM HIGHLIGHTS ================= */}
        <div className="flex flex-col items-start select-none shrink-0 w-full md:w-[245px] lg:w-[275px] xl:w-[295px] md:mr-4 lg:mr-8 xl:mr-14">
          <div>
            <h3 className="text-[19px] sm:text-[20px] lg:text-[24px] font-semibold leading-tight font-inter flex flex-wrap items-center gap-x-2">
              <span className="text-white">Real Work</span>
              <span className="text-[#FF9900]">Real Impact.</span>
            </h3>
            <p className="text-[15px] lg:text-[17px] font-medium leading-snug text-white font-inter mt-1">
              Program Highlights
            </p>
          </div>

          <div
            className="mt-2.5 flex flex-col justify-center rounded-[12px] backdrop-blur-md w-full md:w-[235px] lg:w-[250px] p-2.5 gap-2"
            style={{
              background: "#FFFFFF1A",
              border: "0.5px solid rgba(255, 255, 255, 0.4)",
            }}
          >
            {highlights.map((item) => (
              <div key={item.title} className="flex items-center gap-2.5 min-w-0">
                <div className="w-[28px] h-[28px] lg:w-[30px] lg:h-[30px] rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                  <img
                    src={item.icon}
                    alt={item.alt}
                    className="w-3.5 h-3.5 lg:w-4 lg:h-4 object-contain" loading="lazy" decoding="async" />
                </div>
                <div className="flex flex-col justify-center text-white font-inter min-w-0">
                  <span className="font-medium text-[11px] lg:text-[12px] leading-[14px] lg:leading-[15px] text-white">
                    {item.title}
                  </span>
                  <span className="font-normal text-[9.5px] lg:text-[10px] leading-[13px] lg:leading-[14px] text-white/90">
                    {item.subtitle}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ProgramDisabledModal
        isOpen={disabledModalOpen}
        onClose={() => setDisabledModalOpen(false)}
        programName={corporateLaunchpad?.name || "Corporate Launchpad"}
        message={
          corporateLaunchpad?.disabledDescription ||
          "Corporate Launchpad registrations are currently paused for this cohort."
        }
      />
    </div>
  );
};

export default Banner1;