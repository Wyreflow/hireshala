import { useSEO } from "../../../hooks/useSEO";
import { useIntersectionObserver } from "../../../hooks/useIntersectionObserver";
import OpportunitySearch from "./OpportunitySearch";
import OpportunityListingGrid from "./OpportunityListingGrid";

/**
 * Shared layout shell for public opportunity listing pages (Internships, Jobs, Managed Hiring).
 */
export default function PublicOpportunityListPage({
  seo,
  hero,
  searchVal,
  onSearchChange,
  workMode,
  onWorkModeChange,
  searchType,
  tabs,
  items,
  gridType,
  isLoading,
  error,
  isLoadingMore,
  hasMore,
  loadMore,
  loadingText,
  emptyTitle,
  emptyDefaultMessage,
  mobileLayout = "vertical",
}) {
  useSEO({
    title: seo.title,
    description: seo.description,
    canonical: `${window.location.origin}${seo.canonicalPath}`,
    ogTitle: seo.ogTitle,
    ogDescription: seo.ogDescription,
    ogType: "website",
  });

  const sentryRef = useIntersectionObserver({ hasMore, loadMore });

  const trimmedSearch = searchVal?.trim();
  const emptyMessage = trimmedSearch
    ? `We couldn't find any opportunities matching "${trimmedSearch}". Try modifying your keywords or clearing the filters.`
    : emptyDefaultMessage;

  return (
    <div className="min-h-screen bg-[#F5F9FD] pb-4 sm:pb-24">
      {hero}

      <OpportunitySearch
        searchVal={searchVal}
        onSearchChange={onSearchChange}
        workMode={workMode}
        onWorkModeChange={onWorkModeChange}
        type={searchType}
        tabs={tabs}
      />

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 mt-6 sm:mt-0">
        <OpportunityListingGrid
          items={items}
          type={gridType}
          isLoading={isLoading}
          error={error}
          isLoadingMore={isLoadingMore}
          hasMore={hasMore}
          sentryRef={sentryRef}
          loadingText={loadingText}
          emptyTitle={emptyTitle}
          emptyMessage={emptyMessage}
          mobileLayout={mobileLayout}
        />
      </main>
    </div>
  );
}
