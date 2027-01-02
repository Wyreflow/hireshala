import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import useHorizontalScroll from '../../../../hooks/useHorizontalScroll';

/**
 * Shared horizontal opportunity carousel section used on the public Home page.
 */
const OpportunityCarouselSection = ({
  title,
  badge,
  subtitle,
  ctaLabel,
  ctaPath,
  ctaWidthClass = 'sm:w-[230px] sm:px-7',
  items = [],
  renderCard,
  emptyMessage,
  sectionClassName = '',
  sectionStyle,
  ariaLabelPrefix,
}) => {
  const { scrollContainerRef, hasScrolledLeft, scroll } = useHorizontalScroll();

  return (
    <section className={`w-full py-12 md:py-16 ${sectionClassName}`} style={sectionStyle}>
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="mb-6 sm:mb-8">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <div className="inline-block">
              <h2
                className={`font-inter text-[18px] min-[400px]:text-[20px] sm:text-[36px] font-bold text-[#0049C5] tracking-tight leading-none${
                  badge ? ' flex items-center gap-2.5' : ''
                }`}
              >
                <span>{title}</span>
                {badge && (
                  <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                    {badge}
                  </span>
                )}
              </h2>
              <div className="w-full h-[2.5px] sm:h-[3.5px] bg-[#005FF9] rounded-full mt-1.5 sm:mt-2.5"></div>
            </div>

            <Link
              to={ctaPath}
              className={`group inline-flex h-[36px] sm:h-[48px] w-auto ${ctaWidthClass} cursor-pointer items-center justify-center gap-1.5 sm:gap-2.5 rounded-lg sm:rounded-xl border border-white/20 sm:border-2 px-3.5 font-inter text-[12px] min-[400px]:text-[13px] sm:text-[16px] font-semibold text-white shadow-md transition-all duration-200 hover:border-white hover:bg-[#013895] hover:text-white hover:shadow-[0px_3px_6px_0px_#2664EB] hover:scale-[1.02] active:scale-[0.98] shrink-0`}
              style={{
                background: 'linear-gradient(270.23deg, #005FF9 0.01%, #003893 99.82%)',
              }}
            >
              <span className="whitespace-nowrap">{ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-[22px] sm:w-[22px] shrink-0 stroke-[2]" />
            </Link>
          </div>

          <p className="font-inter mt-3 text-[13px] min-[400px]:text-[14px] sm:text-[18px] text-[#6B7280] font-normal max-w-xl leading-relaxed sm:leading-normal">
            {subtitle}
          </p>
        </div>

        <div className="relative w-full">
          <button
            type="button"
            onClick={() => scroll('left')}
            aria-label={`Previous ${ariaLabelPrefix}`}
            className={`absolute -left-3 sm:-left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white hover:bg-slate-50 text-slate-700 shadow-md border border-slate-200 flex items-center justify-center transition-all duration-300 hover:scale-110 active:scale-95 cursor-pointer ${
              hasScrolledLeft ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
          </button>

          <div className="w-full overflow-hidden py-1 px-1">
            <div
              ref={scrollContainerRef}
              className="flex gap-4 sm:gap-5 lg:gap-6 overflow-x-auto scrollbar-hide py-5 px-0.5 scroll-smooth w-full snap-x snap-mandatory sm:snap-none"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {items.length > 0 ? (
                items.map((item) => (
                  <div
                    key={item.id || item._id}
                    className="w-full sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-3*1.5rem)/4)] flex-shrink-0 flex justify-center snap-center sm:snap-align-none"
                  >
                    <div className="w-[280px] sm:w-full max-w-full [&>*]:min-w-0 [&>*]:max-w-full [&>*]:w-full">
                      {renderCard(item)}
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex min-h-[260px] w-full items-center justify-center rounded-[16px] border border-dashed border-[#93C5FD] bg-white/80 p-8 text-center text-sm font-medium text-slate-600">
                  {emptyMessage}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => scroll('right')}
            aria-label={`Next ${ariaLabelPrefix}`}
            className="absolute -right-3 sm:-right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white hover:bg-slate-50 text-slate-700 shadow-md border border-slate-200 flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>
      </div>
    </section>
  );
};

export default memo(OpportunityCarouselSection);
