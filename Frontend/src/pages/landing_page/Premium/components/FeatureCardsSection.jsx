
import { ArrowRight } from "lucide-react";
import goldenHandshake from "../../../../assets/icons/golden-handshake.svg";

const FeatureCardsSection = ({
  theme = "dark",
  badgeText = "12 Month Program",
  headingPrefix = "ARE YOU A",
  headingHighlight = "FRESHER ?",
  description = "Struggling to land your first job? No Problem. Enroll in the Corporate Launchpad Program and work with our trusted industry partners.",
  ctaText = "Explore More",
  ctaOnClick,
  cards = [],
}) => {
  const isDark = theme === "dark";
  const darkBackgroundStyle = {
    background: "linear-gradient(0deg, #13224C 0%, #08226B 100%)",
  };

  const ctaGradientStyle = {
    background: "linear-gradient(90deg, #D4A42F 0%, #F2C331 100%)",
  };

  return (
    /* ── Full 100% Width Section ── */
    <section
      style={isDark ? darkBackgroundStyle : undefined}
      className={`w-full py-8 sm:py-14 md:py-20 select-none ${isDark
        ? "text-white shadow-[0_20px_50px_rgba(8,34,107,0.35)]"
        : "bg-[#F5F9FD]"
        }`}
    >
      {/* Centered Content Container */}
      <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-10 lg:px-16">
        <div className="flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-10 xl:gap-16 w-full">
          <div className="flex flex-col items-start space-y-6 sm:space-y-8 w-full max-w-[500px] xl:max-w-[550px]">

            {/* 1. Badge */}
            {badgeText && isDark && (
              <div className="inline-flex items-center gap-2 sm:gap-2.5 bg-[#C69214] text-white border border-[#F2C331] rounded-full px-5 py-1 sm:px-9 font-manrope font-bold text-[11px] sm:text-[13px] uppercase tracking-wider shadow-sm select-none">
                <img src={goldenHandshake} alt="Golden Handshake" className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain" loading="lazy" decoding="async" />
                <span>{badgeText}</span>
              </div>
            )}

            {/* 2. Heading */}
            <h2 className="tracking-tight leading-[1.15]">
              <span className={`block ${isDark ? "font-hanken font-semibold text-[28px] xs:text-[34px] sm:text-[48px] lg:text-[60px] text-white" : "font-inter font-semibold text-[24px] xs:text-[28px] sm:text-[40px] text-[#0049C5]"}`}>
                {headingPrefix}
              </span>
              {isDark ? (
                <span
                  style={{
                    backgroundImage: "radial-gradient(50% 50% at 50% 50%, #FECF40 0%, #CA9D14 100%)",
                    WebkitBackgroundClip: "text",
                    backgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                  }}
                  className="inline-block font-hanken font-bold text-[28px] xs:text-[34px] sm:text-[48px] lg:text-[60px] bg-clip-text text-transparent"
                >
                  {headingHighlight}
                </span>
              ) : (
                <span className="block font-inter font-semibold text-[24px] xs:text-[28px] sm:text-[40px] text-[#0049C5]">
                  {headingHighlight}
                </span>
              )}
            </h2>

            {/* 3. Description */}
            <p className={`leading-relaxed text-left md:text-justify w-full max-w-[410px] ${isDark ? "font-manrope font-normal text-[14px] sm:text-[18px] text-white/95" : "font-inter font-normal text-[14px] xs:text-[15px] sm:text-[17px] text-[#223248] lg:max-w-[500px]"}`}>
              {description}
            </p>

            {/* 4. CTA Button / Pill */}
            <div className="pt-1 sm:pt-2 w-full max-w-[410px]">
              {isDark ? (
                <button
                  type="button"
                  onClick={ctaOnClick}
                  style={ctaGradientStyle}
                  className="inline-flex items-center justify-center gap-[12px] sm:gap-4 px-[24px] sm:px-0 py-[12px] sm:py-4.5 sm:w-full text-[#001A3D] font-hanken font-extrabold text-[18px] sm:text-[20px] rounded-[16px] sm:rounded-[20px] shadow-[0_10px_30px_rgba(212,164,47,0.45)] hover:shadow-[0_14px_40px_rgba(242,195,49,0.65)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer focus:outline-none"
                >
                  <span>{ctaText}</span>
                  <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6 text-[#001A3D] stroke-[3.5]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={ctaOnClick}
                  className="inline-flex items-center justify-center gap-2 sm:gap-2.5 text-white font-inter font-bold text-[12px] sm:text-[14px] uppercase tracking-wider px-5 sm:px-6 py-2.5 rounded-full border border-[#FACC15] bg-gradient-to-r from-[#FFD166] to-[#B8860B] shadow-[0px_1px_3px_rgba(0,0,0,0.12)] hover:shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer focus:outline-none"
                >
                  <img src={goldenHandshake} alt="Golden Handshake" className="w-4 h-4 sm:w-5 sm:h-5 object-contain" loading="lazy" decoding="async" />
                  <span className="text-white font-inter font-bold tracking-wider text-[12px] sm:text-[14px] uppercase">{ctaText}</span>
                </button>
              )}
            </div>

          </div>

          <div className="flex justify-center w-full lg:w-auto shrink-0">

            {/* 2x2 Grid Container */}
            <div className={`grid grid-cols-2 w-full items-center justify-center ${isDark ? "gap-4 sm:gap-6 lg:gap-8 max-w-[473px] min-h-0 sm:min-h-[292px]" : "gap-3 xs:gap-4 sm:gap-6 lg:gap-8 max-w-[680px] min-h-0 sm:min-h-[420px]"
              }`}>
              {cards.map((card, idx) => {
                const CardIcon = card.icon;
                const isStringIcon = typeof card.icon === "string";

                let iconContent = null;
                if (isDark) {
                  if (isStringIcon) {
                    iconContent = (
                      <img
                        src={card.icon}
                        alt={card.title}
                        className="w-10 h-10 sm:w-14 sm:h-14 object-contain" loading="lazy" decoding="async" />
                    );
                  } else if (CardIcon) {
                    iconContent = (
                      <CardIcon className="w-8 h-8 sm:w-10 sm:h-10 text-[#CA9D14] stroke-[2.5]" />
                    );
                  }
                } else {
                  const innerIcon = isStringIcon ? (
                    <img
                      src={card.icon}
                      alt={card.title}
                      className="w-4 h-4 xs:w-5 xs:h-5 sm:w-6 sm:h-6 object-contain [filter:brightness(0)]" loading="lazy" decoding="async" />
                  ) : (
                    CardIcon && <CardIcon className="w-4 h-4 xs:w-5 xs:h-5 sm:w-6 sm:h-6 text-black stroke-[2]" />
                  );

                  iconContent = (
                    <div className="w-9 h-9 xs:w-11 xs:h-11 sm:w-13 sm:h-13 rounded-full bg-[#EBF3FE] flex items-center justify-center">
                      {innerIcon}
                    </div>
                  );
                }

                return (

                  /* Individual Card Box */
                  <div
                    key={card.id || card.title || idx}
                    className={`bg-white flex flex-col items-center justify-center text-center transition-all duration-300 select-none group cursor-pointer ${isDark
                      ? "w-full max-w-[228px] h-[130px] sm:h-[137.5px] rounded-[14px] sm:rounded-[18px] px-2.5 py-2.5 sm:px-4 sm:py-3 gap-2.5 sm:gap-3.5 border-2 border-slate-100/80 hover:border-[#F2C331] shadow-[0px_10px_30px_-5px_rgba(0,0,0,0.05)] hover:shadow-[0_14px_35px_rgba(242,195,49,0.5)]"
                      : "w-full max-w-[300px] h-[160px] xs:h-[180px] sm:h-[210px] md:h-[220px] rounded-[14px] sm:rounded-[16px] p-3 xs:p-4 sm:p-6 gap-1.5 xs:gap-2.5 sm:gap-3 border-2 border-[#D4A42F] shadow-[0px_4px_4px_0px_rgba(0,0,0,0.18),inset_0px_4px_4px_0px_rgba(0,0,0,0.18)] hover:shadow-[0px_8px_20px_rgba(212,164,47,0.35)]"
                      }`}
                  >
                    {/* Card Icon Wrapper */}
                    <div className="shrink-0 group-hover:scale-105 transition-transform duration-200">
                      {iconContent}
                    </div>

                    {/* Card Title */}
                    <h3 className={`leading-tight line-clamp-2 ${isDark ? "font-manrope font-semibold text-[13px] xs:text-[14px] sm:text-[16px] text-[#000B28]" : "font-inter font-semibold text-[12.5px] xs:text-[14.5px] sm:text-[17px] md:text-[18px] text-[#000B28]"
                      }`}>
                      {card.title}
                    </h3>

                    {card.subtitle && (
                      <p className="font-inter font-normal text-[10.5px] xs:text-[12px] sm:text-[14px] text-[#000B28] leading-snug line-clamp-2 opacity-80">
                        {card.subtitle}
                      </p>
                    )}
                  </div>

                );
              })}
            </div>

          </div>

        </div>
      </div>

    </section>
  );
};

export default FeatureCardsSection;
