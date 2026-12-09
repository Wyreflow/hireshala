import React from "react";
import { useLocation } from "react-router-dom";
import OpportunityCard from "./OpportunityCard";
import SkeletonCard from "../InternshipCard/SkeletonCard";
import PremiumOpportunityBanner from "./PremiumOpportunityBanner";

const SKELETON_KEYS = ["skel-1", "skel-2", "skel-3", "skel-4"];
const TOTAL_ROWS = 5;

function HorizontalScrollRow({ children, label = "Scrollable opportunity list" }) {
  const scrollRef = React.useRef(null);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let isDragging = false;
    let startX = 0;
    let scrollLeftState = 0;

    const handleMouseDown = (e) => {
      isDragging = true;
      startX = e.pageX - el.offsetLeft;
      scrollLeftState = el.scrollLeft;
    };

    const handleMouseLeaveOrUp = () => {
      isDragging = false;
    };

    const handleMouseMove = (e) => {
      if (!isDragging) return;
      e.preventDefault();
      const x = e.pageX - el.offsetLeft;
      const walk = (x - startX) * 1.5;
      el.scrollLeft = scrollLeftState - walk;
    };

    const handleKeyDown = (e) => {
      const scrollAmount = 200;
      if (e.key === "ArrowRight") {
        el.scrollBy({ left: scrollAmount, behavior: "smooth" });
      } else if (e.key === "ArrowLeft") {
        el.scrollBy({ left: -scrollAmount, behavior: "smooth" });
      }
    };

    el.addEventListener("mousedown", handleMouseDown);
    el.addEventListener("mouseleave", handleMouseLeaveOrUp);
    el.addEventListener("mouseup", handleMouseLeaveOrUp);
    el.addEventListener("mousemove", handleMouseMove);
    el.addEventListener("keydown", handleKeyDown);

    return () => {
      el.removeEventListener("mousedown", handleMouseDown);
      el.removeEventListener("mouseleave", handleMouseLeaveOrUp);
      el.removeEventListener("mouseup", handleMouseLeaveOrUp);
      el.removeEventListener("mousemove", handleMouseMove);
      el.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

   return (
  <section
    ref={scrollRef}
    aria-label={label}
    className="flex w-full overflow-x-auto scroll-auto touch-pan-x scrollbar-hide gap-4 pb-2 px-3 justify-start items-center cursor-grab active:cursor-grabbing select-none rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
  >
    {children}
  </section>
  );
}

export default function OpportunityGrid({
  items = [],
  type = "internship",
  isLoading = false,
  error = null,
  isLoadingMore = false,
  gridCols = "",
  gridGap = "",
  cardFix = "",
  onCardClick,
  emptyTitle = "No opportunities found",
  searchVal = "",
  showBanner: showBannerProp = true,
}) {
  const location = useLocation();
  const isPremiumPage =
    location?.pathname?.includes("premium-opportunities") ||
    location?.pathname?.includes("managed");

  const allowBanner = showBannerProp && !isPremiumPage;
  if (isLoading) {
    return (
      <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Loading opportunities">
        {SKELETON_KEYS.map((key) => (
          <SkeletonCard key={key} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center justify-center py-12 px-4 sm:py-16 sm:px-6 lg:py-20 bg-white border border-red-100 rounded-2xl text-center">
        <h3 className="text-base sm:text-lg lg:text-xl font-bold text-slate-800 mb-1">Unable to load opportunities</h3>
        <p className="text-slate-500 text-[13px] sm:text-sm max-w-sm">{error}</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 sm:py-16 sm:px-6 lg:py-20 bg-white border border-[#E9F2FF] rounded-2xl text-center">
        <svg viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="1.5" className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16 mb-4 opacity-50">
          <circle cx="12" cy="12" r="10" />
          <line x1="8" y1="12" x2="16" y2="12" />
        </svg>
        <h3 className="text-base sm:text-lg lg:text-xl font-bold text-slate-800 mb-1">{emptyTitle}</h3>
        <p className="text-slate-500 text-[13px] sm:text-sm max-w-sm">
          {searchVal && searchVal.trim()
            ? `We couldn't find any opportunities matching "${searchVal.trim()}". Try modifying your keywords or clearing the filters.`
            : "No opportunities found matching your criteria. Try modifying or clearing the filters."}
        </p>
      </div>
    );
  }

  const resolveItemType = (item) => {
    if (item?.opportunityType) {
      return String(item.opportunityType).toUpperCase() === "JOB" ? "job" : "internship";
    }
    return type;
  };

  const itemsPerRow = Math.max(1, Math.ceil(items.length / TOTAL_ROWS));
  const rows = Array.from(
    { length: Math.min(TOTAL_ROWS, items.length) },
    (_, i) => items.slice(i * itemsPerRow, (i + 1) * itemsPerRow)
  );

  return (
    <>
      {/* Mobile View: 5 Horizontal sliding rows of cards, center-aligned */}
      <div className="flex flex-col gap-6 sm:hidden w-full items-center justify-center">
        {rows.map((rowCards, idx) => {
          const rowKey = rowCards[0]?.id ? `${type}-row-${rowCards[0].id}` : `${type}-row-empty`;
          return (
            <React.Fragment key={rowKey}>
              <HorizontalScrollRow label={`Opportunity row ${idx + 1}`}>
                {rowCards.map((item, cardIdx) => (
                  <div
                    key={item.id || item._id || cardIdx}
                    className={`min-w-[85vw] max-w-[320px] shrink-0 flex justify-center items-center mx-auto [&>a]:transition-none! [&>a]:transform-none! ${cardFix}`}
                  >
                    <OpportunityCard
                      opportunity={item}
                      type={resolveItemType(item)}
                      onClick={onCardClick}
                    />
                  </div>
                ))}
              </HorizontalScrollRow>
              {allowBanner && ((items.length >= 8 && idx === 1) || (items.length < 8 && idx === rows.length - 1)) && (
                <div className="w-full px-1 my-2">
                  <PremiumOpportunityBanner />
                </div>
              )}
            </React.Fragment>
          );
        })}

        {isLoadingMore && (
          <HorizontalScrollRow>
            {SKELETON_KEYS.map((skelKey) => (
              <div key={`mobile-${skelKey}`} className="min-w-[85vw] max-w-[320px] shrink-0 flex justify-center items-center">
                <SkeletonCard />
              </div>
            ))}
          </HorizontalScrollRow>
        )}
      </div>

      {/* Desktop View: Grid layout with banner after 8 items (or after all items if < 8) */}
      <div className={`hidden sm:grid ${gridCols} justify-items-center ${gridGap} ${cardFix}`}>
        {items.map((item, index) => {
          const showBanner =
            allowBanner &&
            ((items.length >= 8 && (index + 1) % 8 === 0) ||
              (items.length < 8 && index === items.length - 1));

          return (
            <React.Fragment key={item.id || item._id || index}>
              <OpportunityCard
                opportunity={item}
                type={resolveItemType(item)}
                onClick={onCardClick}
              />

              {showBanner && (
                <div className="col-span-full w-full justify-self-stretch py-4 my-2">
                  <PremiumOpportunityBanner />
                </div>
              )}
            </React.Fragment>
          );
        })}

        {isLoadingMore && (
          <>
            {SKELETON_KEYS.map((skelKey) => (
              <SkeletonCard key={`desktop-${skelKey}`} />
            ))}
          </>
        )}
      </div>
    </>
  );
}
