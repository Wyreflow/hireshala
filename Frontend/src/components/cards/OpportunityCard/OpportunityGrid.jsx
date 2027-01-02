import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import OpportunityCard from "./OpportunityCard";
import SkeletonCard from "../InternshipCard/SkeletonCard";
import PremiumOpportunityBanner from "./PremiumOpportunityBanner";
import InternshipCard from "../../../pages/Candidate/Internships/ExploreInternship/components/InternshipCard";

const SKELETON_KEYS = ["skel-1", "skel-2", "skel-3", "skel-4"];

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
  const navigate = useNavigate();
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

  const handleMobileCardClick = (item) => {
    if (onCardClick) {
      onCardClick(item);
      return;
    }
    const oppId = item?._id || item?.id || item?.slug;
    const itemType = resolveItemType(item);
    const basePath = isPremiumPage
      ? `/premium-opportunities/${itemType}`
      : itemType === "job"
        ? "/jobs"
        : "/internships";
    navigate(oppId ? `${basePath}/${oppId}` : basePath, {
      state: { selectedSlug: item?.slug || oppId, opportunity: item },
    });
  };

  return (
    <>
      {/* Mobile View: Compact vertical listing format */}
      <div className="flex flex-col gap-3 sm:hidden w-full">
        <div className="flex items-center justify-between px-1 text-xs font-bold text-slate-500 uppercase tracking-wider">
          <span>Opportunities ({items.length})</span>
        </div>

        {items.map((item, index) => {
          const showBanner =
            allowBanner &&
            ((items.length >= 8 && (index + 1) % 8 === 0) ||
              (items.length < 8 && index === items.length - 1));

          return (
            <React.Fragment key={item.id || item._id || index}>
              <InternshipCard
                item={item}
                onClick={() => handleMobileCardClick(item)}
              />

              {showBanner && (
                <div className="w-full my-2">
                  <PremiumOpportunityBanner />
                </div>
              )}
            </React.Fragment>
          );
        })}

        {isLoadingMore &&
          SKELETON_KEYS.map((skelKey) => (
            <SkeletonCard key={`mobile-${skelKey}`} />
          ))}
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
