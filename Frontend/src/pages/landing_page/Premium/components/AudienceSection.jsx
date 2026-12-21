

const AudienceSection = ({
  layout = "centered",
  heading = "Who This Is For?",
  description = "The Launchpad is designed for high potential individuals ready to make a significant impact in the tech industry.",
  cards = [],
}) => {
  const isCentered = layout === "centered";

  return (
    <section className="px-4 sm:px-6 lg:px-8 pt-12 pb-6 md:pt-16 md:pb-10 max-w-[1443px] mx-auto font-sans select-none">
      {isCentered ? (

        <div className="flex flex-col items-center gap-[53px]">

          <div className="text-center max-w-3xl mx-auto space-y-3">

            <h2 className="font-inter font-bold text-[30px] leading-[36px] text-[#1E40AF] tracking-[0px] text-center sm:font-semibold sm:text-[36px] md:text-[40px] sm:text-[#012C95] sm:tracking-tight sm:leading-tight">
              {heading}
            </h2>

            {/* Subtitle (#0D1736) */}
            <p className="font-inter font-medium text-[14px] leading-[22.75px] text-[#0D1736] tracking-[0px] text-center align-middle sm:text-[18px] sm:leading-relaxed">
              {description}
            </p>

          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 lg:gap-[14px] w-full max-w-[1220px] mx-auto justify-items-center">
            {cards.map((card, idx) => {
              const CardIcon = card.icon;
              return (

                <div
                  key={idx}
                  className="group flex flex-col items-start text-left w-full max-w-[340px] lg:max-w-[290px] h-auto min-h-[190px] pt-[18px] px-[20px] pb-[18px] gap-[14px] rounded-[18px] bg-white border-[1px] border-[#5D9BE257] shadow-[0_8px_20px_rgba(147,197,253,0.3)] hover:border-[#F2C331] hover:shadow-[0_14px_35px_rgba(242,195,49,0.5)] transition-all duration-300 ease-out cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#F2C331] flex items-center justify-center shrink-0 shadow-xs">
                    {CardIcon && (
                      <CardIcon className="w-5 h-5 text-[#00174B] shrink-0 stroke-[2.5]" />
                    )}
                  </div>

                  <h3 className="font-hanken font-semibold text-[14px] text-[#0D1736] uppercase tracking-wide leading-snug">
                    {card.title}
                  </h3>

                  {card.subtitle && (
                    <p className="font-hanken font-medium text-[14px] text-[#0D1736] leading-relaxed line-clamp-3">
                      {card.subtitle}
                    </p>
                  )}
                </div>

              );
            })}
          </div>

        </div>

      ) : (

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center max-w-[1240px] mx-auto">

          <div className="lg:col-span-6 grid grid-cols-2 gap-3.5 sm:gap-6 lg:gap-10 w-full max-w-[680px] mx-auto order-2 lg:order-1">
            {cards.map((card, idx) => {
              const CardIcon = card.icon;
              return (
                <div
                  key={idx}
                  className="w-full max-w-[300px] h-[170px] sm:h-[220px] bg-white rounded-[16px] border-2 border-[#D4A42F] px-3 sm:px-6 py-4 sm:py-[30px] flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3.5 shadow-[0px_4px_4px_0px_rgba(0,0,0,0.25),inset_0px_4px_4px_0px_rgba(0,0,0,0.25)] hover:border-[#F2C331] hover:shadow-[0px_8px_20px_rgba(212,164,47,0.35)] transition-all duration-300 ease-out cursor-pointer select-none group"
                >
                  <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[#EBF2FD] flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200">
                    {typeof card.icon === "string" ? (
                      <img src={card.icon} alt={card.title} className="w-6 h-6 sm:w-8 sm:h-8 object-contain" loading="lazy" decoding="async" />
                    ) : (
                      CardIcon && <CardIcon className="w-6 h-6 sm:w-8 sm:h-8 text-[#D4A42F] shrink-0 stroke-[2.5]" />
                    )}
                  </div>
                  <h3 className="font-inter font-semibold text-[13px] sm:text-[18px] text-[#000B28] leading-tight line-clamp-3">
                    {card.title}
                  </h3>
                </div>
              );
            })}
          </div>

          {/* Right Header Text */}
          <div className="lg:col-span-6 flex flex-col items-center text-center sm:items-start sm:text-left space-y-4 order-1 lg:order-2 px-0 lg:pl-30 lg:pr-6 w-full">
            <h2 className="font-inter font-bold text-[30px] leading-[36px] text-[#1E40AF] tracking-[0px] text-center sm:font-semibold sm:text-[38px] lg:text-[42px] sm:text-[#0049C5] sm:tracking-tight sm:leading-tight sm:text-left w-full">
              {heading}
            </h2>
            <div className="font-inter font-medium text-[14px] leading-[22.75px] text-[#0D1736] tracking-[0px] text-center align-middle sm:font-normal sm:text-[22px] lg:text-[24px] sm:text-[#334155] sm:leading-[1.35] sm:text-left w-full max-w-[440px] mx-auto sm:mx-0">
              {description}
            </div>
          </div>

        </div>

      )}
    </section>
  );
};

export default AudienceSection;
