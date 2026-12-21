import discoverOpportunityBanner from "../../../assets/icons/discover_opportunity.svg";
import explorOpportunityBanner from "../../../assets/icons/explor_opportunity.svg";
import discoverMobileBg from "../../../assets/icons/discover2.svg";
import mobileBanner from "../../../assets/icons/mobile_banner.svg";

export default function OpportunityHero({ type = "internship", title, subtitle }) {
  const isJob = type === "job";

  const altText = isJob ? "Discover Job Opportunities" : "Explore Internship Opportunities";
  const defaultSubText = isJob 
    ? "Discover job opportunities that help you apply your knowledge in real-world environments."
    : "Discover internship opportunities that help you apply your knowledge in real-world environments.";
  const subText = subtitle || defaultSubText;

  return (
    <section className="w-full flex justify-center bg-[#012C95]">
      {isJob ? (
        <>
          {/* Desktop SVG Banner for Jobs */}
          <img 
            src={discoverOpportunityBanner} 
            alt={altText} 
            className="hidden sm:block w-full h-auto object-cover object-left" loading="lazy" decoding="async" />
          
          {/* Mobile HTML Banner for Jobs */}
          <div className="sm:hidden relative w-full h-[150px] px-5 flex flex-col justify-center text-white overflow-hidden pb-8">
            <img 
              src={discoverMobileBg} 
              alt="" 
              className="absolute inset-0 w-full h-full object-cover object-right z-0 pointer-events-none" loading="lazy" decoding="async" />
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
          {/* Desktop SVG Banner for Internships */}
          <img 
            src={explorOpportunityBanner} 
            alt={altText} 
            className="hidden sm:block w-full h-auto object-cover object-left" loading="lazy" decoding="async" />
          
          {/* Mobile HTML Banner for Internships */}
          <div className="sm:hidden relative w-full min-h-[160px] px-5 pt-5 pb-8 flex flex-col justify-center text-white overflow-hidden bg-[#0047C0]">
            <img 
              src={mobileBanner} 
              alt="" 
              className="absolute inset-0 w-full h-full object-cover object-right z-0 pointer-events-none" loading="lazy" decoding="async" />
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
