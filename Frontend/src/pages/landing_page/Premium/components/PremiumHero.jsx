

const PremiumHero = ({
  badgeText = "TRUSTED BY STUDENTS PREFERRED BY COMPANIES.",
  titleText = "Real Outcome comes from Real Work",
  highlightText = (
    <>
      <em className="italic font-bold not-italic-none">Premium</em> Corporate Launchpad.
    </>
  ),
  description = (
    <>
      Gain Premium access to Corporate Launchpad Program, guided learning, and Real work opportunities
      <br className="hidden sm:inline" /> that create real career impact
    </>
  ),
}) => {
  // Pure 4-Corner Radial Ambient Background Gradient Stack from Figma
  const heroBackgroundStyle = {
    background: `
      radial-gradient(141.42% 141.42% at 0% 100%, #004AC6 0%, rgba(0, 74, 198, 0) 50%),
      radial-gradient(141.42% 141.42% at 100% 100%, #1D4ED8 0%, rgba(29, 78, 216, 0) 50%),
      radial-gradient(141.42% 141.42% at 100% 0%, #3B82F6 0%, rgba(59, 130, 246, 0) 50%),
      radial-gradient(141.42% 141.42% at 0% 0%, #1E3A8A 0%, rgba(30, 58, 138, 0) 50%),
      #00174B
    `,
  };

  return (
    <section className="relative px-3 sm:px-6 lg:px-8 py-4 sm:py-6 md:py-10 max-w-7xl mx-auto font-hanken select-none">
      {/* 1. Hero Container Wrapper */}
      <div
        style={heroBackgroundStyle}
        className="group relative rounded-[24px] sm:rounded-[36px] md:rounded-[40px] max-w-[1200px] w-full min-h-[300px] xs:min-h-[340px] sm:min-h-[440px] md:min-h-[580px] flex flex-col justify-center items-center border border-blue-400/20 shadow-[0_12px_35px_rgba(0,0,0,0.22)] hover:shadow-[0_30px_70px_rgba(0,74,198,0.4)] transition-all duration-500 ease-out overflow-hidden cursor-pointer"
      >

        {/* 2. Content Layer */}
        <div className="relative z-10 px-4 py-8 xs:py-10 sm:py-14 md:py-18 lg:py-20 text-center text-white flex flex-col items-center justify-center max-w-[1050px] mx-auto">
          
          {/* Trusted Badge */}
          <div className="inline-flex items-center gap-2 sm:gap-2.5 bg-white/10 backdrop-blur-md border border-[#FFC100] rounded-full px-4 py-1.5 sm:px-7 sm:py-2.5 mb-4 sm:mb-6 shadow-inner max-w-full">
            <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
              <svg className="w-2.5 h-2.5 text-[#012C95]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="4">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <span className="font-hanken font-semibold text-[10.5px] xs:text-[12px] sm:text-[13px] md:text-[14px] text-white tracking-wider sm:tracking-widest uppercase whitespace-nowrap">
              {badgeText}
            </span>
          </div>

          {/* Main Heading H1 */}
          <h1 className="font-hanken font-bold text-[20px] xs:text-[24px] sm:text-[32px] md:text-[40px] lg:text-[46px] text-white tracking-tight leading-[1.25] max-w-5xl mx-auto mb-3 sm:mb-5 text-center">
            <span className="block">{titleText}</span>
            <span className="block mt-1">
              exposure with{" "}
              <span
                style={{
                  backgroundImage: "radial-gradient(50% 50% at 50% 50%, #FFFFFF 0%, #FFC100 100%)",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
                className="inline font-hanken font-bold italic bg-clip-text text-transparent"
              >
                {highlightText}
              </span>
            </span>
          </h1>

          {/* Subtitle */}
          <p className="font-hanken font-normal text-[12.5px] xs:text-[14.5px] sm:text-[16.5px] md:text-[18px] text-white/90 max-w-4xl mx-auto leading-relaxed px-2 sm:px-4 text-center">
            {description}
          </p>
        </div>

      </div>
    </section>
  );
};

export default PremiumHero;
