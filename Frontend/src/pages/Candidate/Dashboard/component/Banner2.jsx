import { useState } from "react";
import BannerCTA from "./BannerCTA";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import ProgramDisabledModal from "../../../../components/ProgramDisabledModal";

// Banner 2 Assets
import groupIcon from "../../../../assets/icons/Group.svg";
import vectorIcon from "../../../../assets/icons/Vector.svg";
import decorativeElements from "../../../../assets/icons/Decorative Elements.svg";
import mobileBannerIcon from "../../../../assets/icons/mobile_banner_icon.svg";
import bannerMobileIcon2 from "../../../../assets/icons/banner_mobile_icon2.svg";

const PROGRAM_PILLS = ["Learn", "Intern", "Grow"];

/**
 * Banner2 Component - Internship Program
 */
const Banner2 = () => {
  const { internshipProgram } = useProgramPricing();
  const [disabledModalOpen, setDisabledModalOpen] = useState(false);
  const isAvailable = internshipProgram
    ? internshipProgram.isActive !== false
    : true;

  const timelineDays = Math.max(
    Number(internshipProgram?.selectionTimeline) || 0,
    100
  );
  const rawDuration = String(
    internshipProgram?.programDuration || "3 - Month"
  );
  const durationTitle = rawDuration.toLowerCase().includes("month")
    ? `Minimum ${rawDuration} Internship`
    : `Minimum ${rawDuration} - Month Internship`;

  const highlightSections = [
    {
      title: "Industry Exposure",
      items: ["Real Project Experience", "Professional Work Culture"],
    },
    {
      title: durationTitle,
      items: ["Meaningful Learning Duration", "Practical Skill Development"],
    },
  ];

  const handleCtaClick = () => {
    if (!isAvailable) {
      setDisabledModalOpen(true);
    }
  };

  return (
    <div
      className="relative w-full min-h-[269px] md:h-[315px] rounded-[16px] overflow-hidden cursor-default shadow-xl font-inter shrink-0 select-none"
      style={{
        background:
          "conic-gradient(from 134.74deg at -0.98% 39.88%, #010B26 -7.17deg, #04298C 4.01deg, #010B26 352.83deg, #04298C 364.01deg)",
      }}
    >
      {/* Top Right Corner Decorative Vector Graphic (Mobile only) */}
      <img
        src={decorativeElements}
        alt=""
        className="absolute top-0 right-0 w-[140px] md:hidden h-auto pointer-events-none select-none z-0 opacity-80" loading="lazy" decoding="async" />

      {/* Localized Bottom-Left Blue Glow (Matching Figma) */}
      <div className="absolute -bottom-10 -left-10 w-[260px] md:w-[450px] h-[220px] md:h-[300px] pointer-events-none select-none z-0 rounded-full bg-[#004AE7]/35 blur-[45px]" />

      {/* Main Responsive Layout Container */}
      <div className="relative z-10 w-full h-full flex flex-col md:flex-row md:items-center md:justify-between gap-4 md:gap-5 px-4 py-4 sm:px-6 md:px-7 lg:px-9 md:py-6">
        {/* ================= LEFT SIDE: HEADING, HIGHLIGHTS & CTA ================= */}
        <div className="flex flex-col justify-between gap-2.5 md:gap-0 md:h-[250px] min-w-0 flex-1">
          {/* Title & Subtitle */}
          <div className="min-w-0">
            <h1 className="font-inter font-black text-[20px] sm:text-[24px] md:text-[26px] lg:text-[34px] xl:text-[40px] leading-none text-white uppercase tracking-tight md:whitespace-nowrap">
              INTERNSHIP <span className="text-[#004AE7]">PROGRAM</span>
            </h1>

            <p className="font-inter font-normal md:font-medium text-[11px] sm:text-[12.5px] lg:text-[14px] leading-[16px] lg:leading-[20px] text-white/80 max-w-[380px] mt-2">
              Kickstart your career with verified internships and gain real world
              industry experience.
            </p>
          </div>

          {/* Feature Highlights Row */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 lg:gap-6 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 md:w-[32px] md:h-[30px] rounded-xl md:rounded-none bg-[#0F2B7A] md:bg-transparent border border-[#1D4ED8]/40 md:border-0 flex items-center justify-center shrink-0">
                <img
                  src={mobileBannerIcon}
                  alt=""
                  className="w-4 h-4 md:hidden object-contain" loading="lazy" decoding="async" width="16" height="16" />
                <img
                  src={groupIcon}
                  alt=""
                  className="hidden md:block w-full h-full object-contain" loading="lazy" decoding="async" />
              </div>
              <div className="min-w-0">
                <p className="font-inter font-bold md:font-medium text-[11px] md:text-[12px] lg:text-[13.5px] leading-[15px] lg:leading-[18px] text-white whitespace-nowrap">
                  Internship within {timelineDays} Days
                  <span className="hidden xl:inline"> or</span>
                </p>
                <p className="font-inter font-normal md:font-medium text-[9.5px] md:text-[11.5px] lg:text-[13.5px] leading-[13px] lg:leading-[18px] text-[#94A3B8] md:text-white">
                  100% Refund Assurance *
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 md:w-[26px] md:h-[26px] rounded-xl md:rounded-none bg-[#0F2B7A] md:bg-transparent border border-[#1D4ED8]/40 md:border-0 flex items-center justify-center shrink-0">
                <img
                  src={bannerMobileIcon2}
                  alt=""
                  className="w-4 h-4 md:hidden object-contain" loading="lazy" decoding="async" width="16" height="16" />
                <img
                  src={vectorIcon}
                  alt=""
                  className="hidden md:block w-full h-full object-contain" loading="lazy" decoding="async" />
              </div>
              <div className="min-w-0">
                <p className="font-inter font-bold md:font-medium text-[11px] md:text-[12px] lg:text-[13.5px] leading-[15px] lg:leading-[18px] text-white whitespace-nowrap">
                  Verified opportunities
                </p>
                <p className="font-inter font-normal md:font-medium text-[9.5px] md:text-[11.5px] lg:text-[13.5px] leading-[13px] lg:leading-[18px] text-[#94A3B8] md:text-white">
                  from Trusted Companies
                </p>
              </div>
            </div>
          </div>

          {/* CTA Button & Program Pills */}
          <div className="flex flex-wrap items-center gap-2.5 lg:gap-4">
            <BannerCTA
              to="/student/go-premium/internship-program"
              onClick={!isAvailable ? handleCtaClick : undefined}
              label={isAvailable ? "Explore Program" : "Program Notice"}
              className="inline-flex items-center justify-between min-w-[162px] lg:w-[190px] h-[34px] md:h-[38px] lg:h-[42px] bg-white rounded-full md:rounded-[27px] px-3.5 md:px-3 md:pl-4 lg:pl-5 gap-2 transition-transform hover:scale-[1.03] active:scale-[0.98] group shrink-0 shadow-lg"
              textClassName="font-inter font-bold text-[12px] md:text-[12.5px] lg:text-[13.5px] leading-none text-[#1E3A8A] whitespace-nowrap"
              iconBgClassName="w-5.5 h-5.5 md:w-6 md:h-6 lg:w-7 lg:h-7 rounded-full bg-[#1E3A8A] flex items-center justify-center group-hover:translate-x-0.5 transition-transform shrink-0"
              iconClassName="w-3 h-3 md:w-3.5 md:h-3.5 text-white"
            />

            <div className="flex items-center gap-1.5 lg:gap-2.5 flex-wrap">
              {PROGRAM_PILLS.map((text) => (
                <span
                  key={text}
                  className="inline-flex items-center justify-center font-inter text-white select-none shrink-0 px-3 md:px-3.5 lg:px-4 h-[28px] md:h-[30px] lg:h-[32px] rounded-full border border-white/40 md:border-2 md:border-white bg-transparent md:bg-[#FFFFFF1A] text-[11px] md:text-[12px] lg:text-[14px] font-normal"
                >
                  {text}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ================= RIGHT SIDE: GLASS HIGHLIGHTS CARD ================= */}
        <div className="flex flex-col justify-center rounded-[22px] md:rounded-[28px] overflow-hidden select-none px-4 py-4 md:px-5 md:py-4 lg:px-6 lg:py-5 w-full md:w-[255px] lg:w-[295px] xl:w-[325px] md:h-[250px] shrink-0 bg-white/[0.08] border-2 border-[#1A0C9C]/60 backdrop-blur-md shadow-[0_0_40px_10px_#1A0C9C66] gap-3">
          {highlightSections.map((section) => (
            <div key={section.title} className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center gap-2 text-white font-semibold min-w-0">
                <div className="w-[17px] h-[17px] lg:w-[19px] lg:h-[19px] rounded border border-white flex items-center justify-center text-[10px] shrink-0">
                  ✓
                </div>
                <span className="font-inter font-semibold text-[13.5px] md:text-[14px] lg:text-[16px] leading-[19px] lg:leading-[22px] text-white">
                  {section.title}
                </span>
              </div>

              <ul className="flex flex-col gap-1 text-[#FFFFFFE5] font-inter pl-6">
                {section.items.map((item) => (
                  <li
                    key={item}
                    className="list-disc font-inter font-medium md:font-semibold text-[11px] md:text-[11.5px] lg:text-[12.5px] leading-[16px] lg:leading-[19px] text-[#FFFFFFE5]"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <ProgramDisabledModal
        isOpen={disabledModalOpen}
        onClose={() => setDisabledModalOpen(false)}
        programName={internshipProgram?.name || "Internship Program"}
        message={
          internshipProgram?.disabledDescription ||
          "Internship program applications are currently closed. New batches will open soon."
        }
      />
    </div>
  );
};

export default Banner2;
