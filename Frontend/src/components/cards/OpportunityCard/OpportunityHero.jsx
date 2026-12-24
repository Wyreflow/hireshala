import discoverMobileBg from "../../../assets/icons/discover2.svg";
import mobileBanner from "../../../assets/icons/mobile_banner.svg";

export default function OpportunityHero({ type = "internship", title, subtitle }) {
  const isJob = type === "job";

  const defaultSubText = isJob
    ? "Discover job opportunities that help you apply your knowledge in real-world environments."
    : "Discover internship opportunities that help you apply your knowledge in real-world environments.";
  const subText = subtitle || defaultSubText;

  return (
    <section className="w-full flex justify-center bg-[#012C95]">
      {isJob ? (
        <>
          {/* Desktop HTML Banner for Jobs */}
          <div className="hidden sm:flex relative w-full min-h-[260px] lg:min-h-[300px] xl:min-h-[320px] bg-gradient-to-b from-[#0046BD] to-[#012C7A] overflow-hidden items-center">
            <div className="relative z-10 w-full max-w-[1440px] mx-auto px-8 lg:px-20 pt-10 pb-16 lg:pt-12 lg:pb-20 flex items-center justify-between gap-8">
              <div className="max-w-3xl">
                <h1 className="font-inter text-[28px] md:text-[38px] lg:text-[46px] xl:text-[48px] font-bold leading-[1.15] tracking-[-0.02em] text-white">
                  {title || (
                    <>
                      Discover Opportunities That<br />Match Your Goals!
                    </>
                  )}
                </h1>
                <p className="font-inter mt-3 lg:mt-4 text-[14px] md:text-[15px] lg:text-[16px] text-white/90 font-normal leading-relaxed max-w-2xl">
                  {subText}
                </p>
              </div>

              {/* Decorative Glassmorphism Graphic */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none relative hidden md:flex shrink-0 items-center justify-center lg:mr-6"
              >
                <div className="relative w-[200px] h-[150px] lg:w-[256px] lg:h-[192px]">
                  <div className="absolute inset-0 rounded-[16px] bg-[#60A5FA]/30 overflow-hidden">
                    <div className="absolute top-[40px] left-[40px] w-[96px] h-[96px] rounded-full bg-white/10 blur-[22px]" />
                  </div>
                  <div className="absolute -right-5 -top-10 w-[132px] h-[104px] lg:w-[160px] lg:h-[128px] rounded-[12px] bg-[#93C5FD]/40 shadow-lg" />
                  <div className="absolute -bottom-4 -left-5 w-[40px] h-[40px] lg:w-[48px] lg:h-[48px] rounded-full bg-[#BFDBFE]/50" />
                </div>
              </div>
            </div>
          </div>

          {/* Mobile HTML Banner for Jobs */}
          <div className="sm:hidden relative w-full h-[150px] px-5 flex flex-col justify-center text-white overflow-hidden pb-8">
            <img
              src={discoverMobileBg}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover object-right z-0 pointer-events-none select-none"
              loading="lazy"
              decoding="async"
            />
            <div className="relative z-10">
              <h1 className="font-inter text-[17px] font-bold leading-tight mb-1.5 tracking-wide pr-4">
                {title || (
                  <>
                    Discover Opportunities That<br />Match Your Goals!
                  </>
                )}
              </h1>
              <p className="font-inter text-[12px] text-white/90 leading-snug max-w-[95%]">
                {subText}
              </p>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Desktop HTML Banner for Internships */}
          <div className="hidden sm:flex relative w-full min-h-[260px] lg:min-h-[300px] xl:min-h-[320px] bg-gradient-to-b from-[#0046BD] to-[#012C7A] overflow-hidden items-center">
            <div className="relative z-10 w-full max-w-[1440px] mx-auto px-8 lg:px-20 pt-10 pb-16 lg:pt-12 lg:pb-20 flex items-center justify-between gap-8">
              <div className="max-w-3xl">
                <h1 className="font-inter text-[28px] md:text-[38px] lg:text-[46px] xl:text-[48px] font-bold leading-[1.15] tracking-[-0.02em] text-white">
                  {title || (
                    <>
                      Explore Opportunities Tailored<br />to you
                    </>
                  )}
                </h1>
                <p className="font-inter mt-3 lg:mt-4 text-[14px] md:text-[15px] lg:text-[16px] text-white/90 font-normal leading-relaxed max-w-2xl">
                  {subText}
                </p>
              </div>

              {/* Decorative Glassmorphism Graphic */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none relative hidden md:flex shrink-0 items-center justify-center lg:mr-6"
              >
                <div className="relative w-[200px] h-[150px] lg:w-[256px] lg:h-[192px]">
                  <div className="absolute inset-0 rounded-[16px] bg-[#60A5FA]/30 overflow-hidden">
                    <div className="absolute top-[40px] left-[40px] w-[96px] h-[96px] rounded-full bg-white/10 blur-[22px]" />
                  </div>
                  <div className="absolute -right-5 -top-10 w-[132px] h-[104px] lg:w-[160px] lg:h-[128px] rounded-[12px] bg-[#93C5FD]/40 shadow-lg" />
                  <div className="absolute -bottom-4 -left-5 w-[40px] h-[40px] lg:w-[48px] lg:h-[48px] rounded-full bg-[#BFDBFE]/50" />
                </div>
              </div>
            </div>
          </div>

          {/* Mobile HTML Banner for Internships */}
          <div className="sm:hidden relative w-full min-h-[160px] px-5 pt-5 pb-8 flex flex-col justify-center text-white overflow-hidden bg-[#0047C0]">
            <img
              src={mobileBanner}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover object-right z-0 pointer-events-none select-none"
              loading="lazy"
              decoding="async"
            />
            <div className="relative z-10 max-w-[280px]">
              <h1 className="font-inter text-[18px] font-bold leading-tight mb-2 tracking-normal text-white">
                {title || (
                  <>
                    Explore Opportunities Tailored<br />to you
                  </>
                )}
              </h1>
              <p className="font-inter text-[11px] text-white/80 leading-normal">
                {subText}
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
