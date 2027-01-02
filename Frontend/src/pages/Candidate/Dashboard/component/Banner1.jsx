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
 * Banner1 Component - Corporate Launchpad (Struggling to Land Your First Job?)
 */
const Banner1 = ({ isActive = true }) => {
  const { corporateLaunchpad } = useProgramPricing();
  const [disabledModalOpen, setDisabledModalOpen] = useState(false);
  const isAvailable = corporateLaunchpad
    ? corporateLaunchpad.isActive !== false
    : true;

  const rawDuration = String(
    corporateLaunchpad?.programDuration || "12 - Month"
  ).trim();
  const durationLabel = rawDuration
    ? rawDuration.toLowerCase().includes("month")
      ? rawDuration
      : `${rawDuration} - Month`
    : "12 - Month";

  const highlights = [
    {
      icon: calendarDotsIcon,
      title: `${durationLabel} Career Accelerator`,
      alt: "Career Accelerator",
    },
    {
      icon: buildingOfficeIcon,
      title: "Real Corporate Exposure",
      alt: "Real Corporate Exposure",
    },
    {
      icon: group201Icon,
      title: "Hands-on Work Experience",
      alt: "Hands-on Work Experience",
    },
    {
      icon: chartBarIcon,
      title: "Professional Skill Development",
      alt: "Professional Skill Development",
    },
  ];

  const handleCtaClick = () => {
    if (!isAvailable) {
      setDisabledModalOpen(true);
    }
  };

  return (
    <div
      className={`relative w-full min-h-[260px] md:h-[265px] rounded-[16px] overflow-hidden cursor-default shadow-xl font-inter shrink-0 select-none bg-[#010B26] flex flex-col justify-center ${
        isActive ? "promo-slide-active" : ""
      }`}
    >
      {/* Large Blue Gradient Shape (Rectangle 63) */}
      <picture className="absolute inset-y-0 -left-4 md:left-0 z-0 pointer-events-none select-none">
        <source media="(min-width: 768px)" srcSet={rectangle63} />
        <img
          src={rectangle63Mobile}
          alt="Corporate Launchpad Background Vector"
          className="w-[290px] sm:w-[340px] md:w-[680px] h-full object-cover object-left opacity-100"
          loading="lazy"
          decoding="async"
        />
      </picture>

      {/* Dark Blue Curved Shape (Rectangle 62) */}
      <picture className="absolute bottom-0 right-0 z-0 md:z-10 pointer-events-none select-none">
        <source media="(min-width: 768px)" srcSet={rectangle62} />
        <img
          src={rectangle62Mobile}
          alt="Dark Blue Background Accent"
          className="w-[105px] md:w-[281px] h-[134px] md:h-[225px] opacity-100"
          loading="lazy"
          decoding="async"
        />
      </picture>

      {/* Banner 1 Glowing Right Vector Graphic */}
      <img
        src={banner1Effect}
        alt=""
        aria-hidden="true"
        className="hidden md:block absolute inset-y-0 right-0 h-full w-auto pointer-events-none select-none z-20"
        loading="lazy"
        decoding="async"
      />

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
      <div className="relative z-10 w-full h-full flex flex-col justify-between md:flex-row md:items-center md:justify-between gap-1.5 md:gap-6 px-3 py-2 sm:px-5 sm:py-3 md:px-8 lg:px-10 md:py-4">
        {/* ================= LEFT SIDE: HEADING, SUBTITLE, DESCRIPTION & CTA ================= */}
        <div className="flex flex-col justify-center gap-1.5 md:gap-3 min-w-0 flex-1 max-w-full md:max-w-[490px] lg:max-w-[530px]">
          <div className="flex flex-col gap-1 md:gap-2 min-w-0">
            <h1 className="promo-enter-up font-inter font-black text-[15.5px] sm:text-[21px] md:text-[28px] lg:text-[34px] leading-[1.12] tracking-[-0.02em] uppercase text-white">
              STRUGGLING TO LAND YOUR FIRST JOB?
            </h1>

            <h2 className="promo-enter-up-delay font-inter font-bold text-[11.5px] sm:text-[14px] md:text-[17px] lg:text-[19px] leading-[1.25] md:leading-[1.3] text-white">
              Don&apos;t let lack of experience{" "}
              <span className="promo-highlight-reveal text-[#FE9A00]">
                hold you back.
              </span>
            </h2>

            <p className="promo-enter-up-delay max-w-[420px] font-inter font-normal text-[10px] sm:text-[12px] md:text-[13px] lg:text-[14px] leading-[1.35] md:leading-[1.45] text-[#DBEAFE]">
              Get real-world corporate exposure, practical experience and the
              skills to take your career forward.
            </p>
          </div>

          {/* CTA Button */}
          <div className="promo-enter-cta pt-0.5 md:pt-1">
            <BannerCTA
              to="/student/go-premium/corporate-launchpad"
              onClick={!isAvailable ? handleCtaClick : undefined}
              label={isAvailable ? "START YOUR JOURNEY" : "PROGRAM NOTICE"}
              className="inline-flex items-center justify-between w-[178px] sm:w-[195px] md:w-[215px] h-[28px] md:h-[36px] px-3.5 md:px-4 py-1 bg-white rounded-full gap-2 shadow-md md:shadow-[0px_0px_4px_4px_#EAB30840] hover:bg-slate-50 transition-all hover:scale-[1.02] active:scale-[0.98] group/btn shrink-0"
              textClassName="font-inter font-extrabold text-[10px] md:text-[12px] leading-none text-[#FF9900] uppercase text-center tracking-normal whitespace-nowrap"
              iconBgClassName="w-4.5 h-4.5 md:w-5.5 md:h-5.5 rounded-full bg-[#FF9900] flex items-center justify-center group-hover/btn:translate-x-0.5 transition-transform shrink-0"
              iconClassName="w-2.5 h-2.5 md:w-3 md:h-3 text-white stroke-[2.5]"
            />
          </div>
        </div>

        {/* ================= RIGHT SIDE: PROGRAM HIGHLIGHTS ================= */}
        <div className="promo-enter-right flex flex-col items-start select-none shrink-0 w-full md:w-[285px] lg:w-[330px] xl:w-[355px] md:mr-4 lg:mr-8 xl:mr-14">
          <p className="font-inter font-semibold text-[11.5px] sm:text-[13px] md:text-[15px] lg:text-[17px] leading-snug text-white">
            Program Highlights
          </p>

          <div
            className="mt-1 md:mt-2.5 grid grid-cols-2 md:flex md:flex-col justify-center rounded-[10px] md:rounded-[12px] backdrop-blur-md w-full p-2 md:p-3 gap-x-2 gap-y-1.5 md:gap-2.5"
            style={{
              background: "#FFFFFF1A",
              border: "0.5px solid rgba(255, 255, 255, 0.4)",
            }}
          >
            {highlights.map((item, idx) => (
              <div
                key={item.alt}
                style={{ "--stagger": idx }}
                className="promo-feature-item flex items-center gap-1.5 md:gap-2.5 min-w-0"
              >
                <div className="promo-feature-icon w-4.5 h-4.5 md:w-[28px] md:h-[28px] lg:w-[30px] lg:h-[30px] rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                  <img
                    src={item.icon}
                    alt={item.alt}
                    className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 lg:w-4 lg:h-4 object-contain"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <span className="font-inter font-medium text-[9.5px] sm:text-[11px] md:text-[12px] lg:text-[13px] leading-[1.2] md:leading-[1.35] text-white">
                  {item.title}
                </span>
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
