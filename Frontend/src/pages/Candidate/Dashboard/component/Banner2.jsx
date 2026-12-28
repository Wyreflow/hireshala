import { useState } from "react";
import BannerCTA from "./BannerCTA";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import { resolveSelectionTimelineDays } from "../../Premium/PremiumInternshipProgram/utils/selectionTimeline";
import ProgramDisabledModal from "../../../../components/ProgramDisabledModal";
import handshakeIcon from "../../../../assets/icons/handshake.svg";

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

  const timelineDays = resolveSelectionTimelineDays(internshipProgram);

  const highlightSections = [
    {
      title: `${timelineDays}-Day Internship Assurance`,
      mobileIcon: mobileBannerIcon,
      desktopIcon: groupIcon,
    },
    {
      title: "Verified Internship Opportunities",
      mobileIcon: bannerMobileIcon2,
      desktopIcon: vectorIcon,
    },
    {
      title: "Guidance & Selection Support",
      mobileIcon: handshakeIcon,
      desktopIcon: handshakeIcon,
    },
  ];

  const handleCtaClick = () => {
    if (!isAvailable) {
      setDisabledModalOpen(true);
    }
  };

  return (
    <div
      className="relative w-full min-h-[280px] sm:min-h-[210px] rounded-[16px] overflow-hidden cursor-default shadow-xl font-inter shrink-0 select-none"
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
      <div className="relative z-10 w-full h-full flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-5 px-4 py-3 sm:px-6 md:px-7 lg:px-9 md:py-3">
        {/* ================= LEFT SIDE: HEADING, HIGHLIGHTS & CTA ================= */}
        <div className="flex flex-col justify-between gap-2 md:gap-0 md:h-[180px] min-w-0 flex-1 md:translate-x-4 lg:translate-x-6">
          {/* Title & Subtitle */}
          <div className="min-w-0">
            <h1 className="font-inter font-black text-[18px] sm:text-[22px] md:text-[24px] lg:text-[32px] xl:text-[36px] leading-none text-white uppercase tracking-tight">
              Struggling to Find an{" "}
              <span className="block text-[#004AE7]">Internship?</span>
            </h1>

            <p className="font-inter font-normal md:font-medium text-[11px] sm:text-[12.5px] lg:text-[14px] leading-[16px] lg:leading-[20px] text-white/80 max-w-[380px] mt-2">
              <span className="block font-semibold text-white">
                Let Us Help You Get Started.
              </span>{" "}
              <span className="mt-1 block text-[10px] leading-[15px] sm:text-[11.5px] lg:text-[13px] lg:leading-[18px]">
                Don&apos;t let the lack of opportunities stop your career. Get
                dedicated support to find and secure an internship.
              </span>
            </p>
          </div>

          {/* CTA Button & Program Pills */}
          <div className="flex translate-y-1 flex-wrap items-center gap-2.5 lg:gap-4">
            <BannerCTA
              to="/student/go-premium/internship-program"
              onClick={!isAvailable ? handleCtaClick : undefined}
              label={isAvailable ? "Get Started Today" : "Program Notice"}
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
        <div className="flex flex-col justify-center rounded-[22px] md:rounded-[28px] overflow-hidden select-none px-4 py-3 md:px-5 md:py-3 lg:px-6 lg:py-4 w-full md:w-[255px] lg:w-[295px] xl:w-[325px] md:h-[180px] shrink-0 md:-translate-x-8 lg:-translate-x-10 bg-white/[0.08] border-2 border-[#1A0C9C]/60 backdrop-blur-md shadow-[0_0_40px_10px_#1A0C9C66] gap-2">
          {highlightSections.map((section) => (
            <div
              key={section.title}
              className="flex items-center gap-2.5 text-white font-semibold min-w-0"
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center">
                <img
                  src={section.mobileIcon}
                  alt=""
                  className="h-4 w-4 object-contain md:hidden"
                />
                <img
                  src={section.desktopIcon}
                  alt=""
                  className="hidden h-5 w-5 object-contain md:block"
                />
              </div>
              <span className="font-inter font-semibold text-[12px] md:text-[13px] lg:text-[14px] leading-[17px] lg:leading-[19px] text-white min-w-0">
                {section.title}
              </span>
            </div>
          ))}
        </div>
      </div>

      <ProgramDisabledModal
        isOpen={disabledModalOpen}
        onClose={() => setDisabledModalOpen(false)}
        programName={internshipProgram?.name || "Struggling to Find an Internship?"}
        message={
          internshipProgram?.disabledDescription ||
          "Internship program applications are currently closed. New batches will open soon."
        }
      />
    </div>
  );
};

export default Banner2;
