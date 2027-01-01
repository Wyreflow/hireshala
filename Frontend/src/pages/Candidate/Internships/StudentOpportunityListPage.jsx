
import { useOutletContext } from "react-router-dom";
import { useSEO } from "../../../hooks/useSEO";
import { useIntersectionObserver } from "../../../hooks/useIntersectionObserver";
import OpportunityGrid from "../../../components/cards/OpportunityCard/OpportunityGrid";
import OpportunitySearch from "../../../components/cards/OpportunityCard/OpportunitySearch";
import StudentHero from "../../../components/cards/OpportunityCard/StudentHero";
import { getOpportunityGridConfig } from "../../../components/cards/OpportunityCard/opportunityUtils";

/**
 * Shared shell for the student Internships and Job Openings list pages.
 * Everything that differs between the two comes in as props.
 * Prop names for the data/handlers match what useInternships / useJobs return,
 * so the pages can spread the hook result straight in.
 */
export default function StudentOpportunityListPage({
  seo,
  heroTitle,
  heroSubtitle,
  heroComponent,
  type,
  items,
  isLoading,
  error,
  isLoadingMore,
  hasMore,
  loadMore,
  searchVal,
  workMode,
  handleSearchChange,
  handleWorkModeChange,
  onCardClick,
  emptyTitle,
  tabs,
  showBanner = true,
}) {
  const context = useOutletContext();
  const isSidebarOpen = context?.isSidebarOpen ?? true;

  useSEO(seo);

  const sentryRef = useIntersectionObserver({ hasMore, loadMore });

  // Sidebar open → 3 cards per row, sidebar closed → 4 cards per row
  const { gridCols, gridGap, cardFix } = getOpportunityGridConfig(isSidebarOpen);

  return (
    <div className="flex items-start min-h-screen bg-[#F4F7FB] relative">
      {/* min-w-0 stops a wide grid from pushing the layout sideways */}
      <div className="flex flex-col grow min-w-0 self-stretch">
        <main className="grow px-3 py-3 sm:px-5 sm:py-4 lg:px-6 lg:py-6 2xl:px-6">
          {/* THE BOX — capped on very wide screens so it doesn't sprawl */}
          <div className="w-full 2xl:max-w-[1600px] 2xl:mx-auto bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-[0_4px_24px_-6px_rgba(15,23,42,0.06)]">

            {/* 1. Hero */}
            {heroComponent ? (
              heroComponent
            ) : (
              <StudentHero title={heroTitle} subtitle={heroSubtitle} />
            )}

            {/* 2. Search — overlapping bottom of the hero banner */}
            <div className="relative z-20 [&>section]:max-w-none [&>section]:px-3 [&>section]:-mt-5 sm:[&>section]:px-5 sm:[&>section]:-mt-8 md:[&>section]:-mt-10 lg:[&>section]:px-6 lg:[&>section]:-mt-12 [&>section]:mb-0 [&>section>div]:min-w-0 [&>section>div]:p-3 sm:[&>section>div]:p-4 lg:[&>section>div]:p-4.5">
              <OpportunitySearch
                searchVal={searchVal}
                onSearchChange={handleSearchChange}
                workMode={workMode}
                onWorkModeChange={handleWorkModeChange}
                type={type}
                tabs={tabs}
              />
            </div>

            {/* 3. Cards — pt-* is the breathing room under the search bar */}
            <div className="px-3 pt-6 pb-5 sm:px-5 sm:pt-8 sm:pb-6 lg:px-6 lg:pt-10 lg:pb-8">
              <OpportunityGrid
                items={items}
                type={type}
                isLoading={isLoading}
                error={error}
                isLoadingMore={isLoadingMore}
                gridCols={gridCols}
                gridGap={gridGap}
                cardFix={cardFix}
                onCardClick={onCardClick}
                emptyTitle={emptyTitle}
                searchVal={searchVal}
                showBanner={showBanner}
              />
              {hasMore && (
                <div ref={sentryRef} className="h-10 w-full mt-6 sm:mt-8 pointer-events-none"></div>
              )}
            </div>

          </div>
        </main>
      </div>
    </div>
  );
}