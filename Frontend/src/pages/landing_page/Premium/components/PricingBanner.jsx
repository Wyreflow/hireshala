
import FeatureColumn from "./FeatureColumn";

const PricingBanner = ({
  sectionTitle = "UNLOCK YOUR FUTURE",
  priceLabel = "PREMIUM ACCESS",
  priceValue = "₹10,000",
  originalPriceValue = null,
  discountBadge = null,
  offerLabel = null,
  features = [
    "Select the domains as per your interest",
    "100% refund if not placed within 100 days",
    "Industry relevant work",
    "Verified Partnered companies"
  ],
  ctaText = "Explore More",
  ctaOnClick,
}) => {
  return (
    <section className="px-4 sm:px-6 lg:px-8 py-12 md:py-16 max-w-7xl mx-auto select-none">
      {/* 1. Section Title above the banner card */}
      {sectionTitle && (
        <h2 className="text-center font-hanken font-extrabold text-[20px] sm:text-[24px] tracking-[0.06em] text-[#2563EB] uppercase -mt-6 sm:-mt-8 md:-mt-10 mb-8 sm:mb-10 md:mb-12 w-full mx-auto">
          {sectionTitle}
        </h2>
      )}

      {/* 2. Banner Container: Matches uploaded image exactly */}
      <div className="relative rounded-3xl bg-[#001a3d] text-white px-8 py-10 md:p-12 shadow-xl border-2 border-[#D4A42F]">
        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 sm:gap-6 w-full">

          {/* Price Section (Left) */}
          <div className="flex flex-col items-start text-left shrink-0">
            <span className="font-hanken font-bold text-[13px] sm:text-[14px] uppercase tracking-[0.1em] text-[#FFFFFF99] mb-1">
              {priceLabel}
            </span>
            <div className="flex flex-wrap items-baseline gap-3">
              <div className="font-hanken font-extrabold text-[44px] sm:text-[52px] lg:text-[58px] text-white tracking-tight whitespace-nowrap">
                {priceValue}
              </div>
              {originalPriceValue && (
                <div className="font-hanken font-semibold text-xl sm:text-2xl text-white/50 line-through whitespace-nowrap">
                  {originalPriceValue}
                </div>
              )}
              {discountBadge && (
                <span className="rounded-md bg-emerald-400/20 border border-emerald-300/40 px-2.5 py-0.5 text-xs font-bold text-emerald-200 whitespace-nowrap">
                  {discountBadge}
                </span>
              )}
            </div>
            {offerLabel && (
              <span className="mt-1.5 inline-flex items-center rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-xs font-semibold text-amber-200">
                {offerLabel}
              </span>
            )}
          </div>

          {/* Checklist Grid Section (Center) - Split into 2 flex columns with balanced space from price section */}
          <div className="grow min-w-0 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 lg:gap-5 xl:gap-6 justify-start sm:ml-6 lg:ml-8 xl:ml-10">
            <FeatureColumn items={features.slice(0, 2)} textColor="text-white/90" fontClass="font-hanken font-normal" />
            <FeatureColumn items={features.slice(2)} textColor="text-white/90" fontClass="font-hanken font-normal" />
          </div>

          {/* Action Button Section (Right) */}
          <div className="flex items-center justify-start shrink-0">
            <button
              onClick={ctaOnClick}
              className="group inline-flex items-center justify-center gap-2 bg-[#fbbf24] hover:bg-[#f0c33a] hover:scale-105 hover:-translate-y-1 hover:shadow-[0_10px_20px_rgba(251,191,36,0.3)] active:scale-[0.98] text-[#001A3D] font-hanken font-extrabold text-[18px] sm:text-[20px] px-6 py-3.5 rounded-xl shadow-md transition-all duration-300 cursor-pointer focus:outline-none whitespace-nowrap"
            >
              <span className="font-hanken font-extrabold text-[18px] sm:text-[20px] text-[#001A3D] tracking-tight">
                {ctaText}
              </span>
              <svg
                className="w-5 h-5 stroke-[3] text-[#001A3D] flex-shrink-0 transition-transform duration-300 group-hover:translate-x-1.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </div>

        </div>
      </div>
    </section>
  );
};

export default PricingBanner;
