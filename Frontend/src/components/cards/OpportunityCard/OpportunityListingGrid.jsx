import { memo } from "react";
import OpportunityCard from "./OpportunityCard";
import SkeletonCard from "../InternshipCard/SkeletonCard";

/**
 * Reusable listing grid for Public Opportunities (Internships, Jobs, Managed Hiring).
 * Provides responsive layout:
 * - Mobile (< sm): Vertical 1-column stack by default, or independent horizontal
 *   scrolling snap rows (6 items per row) when mobileLayout="horizontal"
 * - Desktop (>= sm): Responsive 2-to-4 column grid
 * - Handles loading, empty state, infinite scroll skeletons, and observer sentry.
 */
const OpportunityListingGrid = memo(function OpportunityListingGrid({
  items = [],
  type = "internship",
  isLoading = false,
  error = null,
  isLoadingMore = false,
  hasMore = false,
  sentryRef,
  emptyTitle = "No opportunities found",
  emptyMessage = "No opportunities available matching your selected filters. Try clearing the filters or check back later.",
  loadingText = "Loading opportunities...",
  itemsPerRow = 6,
  skeletonCount = 4,
  mobileLayout = "vertical",
  onCardClick,
}) {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-6">
        <p className="text-slate-500 text-sm">{loadingText}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center justify-center py-20 px-6 bg-white border border-red-100 rounded-2xl shadow-sm text-center">
        <h3 className="text-xl font-bold text-slate-800 mb-1">Unable to load opportunities</h3>
        <p className="text-slate-500 text-sm max-w-sm">{error}</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-6 bg-white border border-[#E9F2FF] rounded-2xl shadow-sm text-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#64748B"
          strokeWidth="1.5"
          className="w-16 h-16 mb-4 opacity-50"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="8" y1="12" x2="16" y2="12" />
        </svg>
        <h3 className="text-xl font-bold text-slate-800 mb-1">{emptyTitle}</h3>
        <p className="text-slate-500 text-sm max-w-sm">{emptyMessage}</p>
      </div>
    );
  }

  const resolveType = (item) => {
    if (typeof type === "function") return type(item);
    if (item.opportunityType) {
      return item.opportunityType.toLowerCase() === "job" ? "job" : "internship";
    }
    return type;
  };

  const isVerticalMobile = mobileLayout === "vertical";
  const rowCount = isVerticalMobile ? 0 : Math.ceil(items.length / itemsPerRow);

  return (
    <>
      {/* Mobile View: Dynamic independent horizontal scrolling rows (unless vertical on mobile) */}
      {!isVerticalMobile && (
        <div className="flex flex-col gap-4 sm:hidden w-full pt-1">
          {Array.from({ length: rowCount }, (_, i) => (
            <div
              key={i}
              className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar gap-3.5 pt-2 pb-2"
            >
              {items.slice(i * itemsPerRow, (i + 1) * itemsPerRow).map((item) => (
                <div key={item.id || item._id} className="snap-start shrink-0 w-[270px]">
                  <OpportunityCard
                    opportunity={item}
                    type={resolveType(item)}
                    onClick={onCardClick ? () => onCardClick(item) : undefined}
                  />
                </div>
              ))}
            </div>
          ))}
          {isLoadingMore && (
            <div className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar gap-3.5 pt-2 pb-2">
              {Array.from({ length: skeletonCount }).map((_, i) => (
                <div key={`skeleton-m-${i}`} className="snap-start shrink-0 w-[270px]">
                  <SkeletonCard />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Desktop View (and Mobile Vertical View when mobileLayout="vertical"): Grid */}
      <div
        className={
          isVerticalMobile
            ? "grid grid-cols-1 gap-4 pt-1 sm:pt-0 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 sm:gap-6 lg:gap-8 w-full"
            : "hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 gap-6 lg:gap-8 w-full"
        }
      >
        {items.map((item) => (
          <OpportunityCard
            key={item.id || item._id}
            opportunity={item}
            type={resolveType(item)}
            onClick={onCardClick ? () => onCardClick(item) : undefined}
          />
        ))}

        {isLoadingMore && (
          <>
            {Array.from({ length: skeletonCount }).map((_, i) => (
              <SkeletonCard key={`skeleton-d-${i}`} />
            ))}
          </>
        )}
      </div>

      {/* Scroll Sentry Element for Infinite Scrolling */}
      {hasMore && (
        <div
          ref={sentryRef}
          className="h-10 w-full mt-2 sm:mt-8 pointer-events-none"
        />
      )}
    </>
  );
});

export default OpportunityListingGrid;

