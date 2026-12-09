import { useNavigate } from "react-router-dom";
import { useManagedHiringData } from "../../../hooks/useManagedHiringData";
import { isJobOpportunity } from "../../../utils/helper/opportunityFormatter";
import StudentOpportunityListPage from "../Internships/StudentOpportunityListPage";
import ManagedHiringBanner from "./ManagedHiringBanner";

const MANAGED_HIRING_SEO = {
  title: "Premium Opportunities | Hireshala Student Portal",
  description: "Discover internship and job opportunities managed by Hireshala tailored to your career goals.",
  keywords: "Premium Opportunities, student portal, internships, jobs, opportunities, Hireshala",
};

export default function ManagedHiring() {
  const navigate = useNavigate();
  const {
    searchVal,
    activeTab,
    handleSearchChange,
    handleWorkModeChange,
    visibleOpportunities,
    hasMore,
    loadMore,
    isLoading,
    error,
    MANAGED_TABS,
  } = useManagedHiringData();

  return (
    <StudentOpportunityListPage
      seo={MANAGED_HIRING_SEO}
      heroComponent={
        <div className="">
          <ManagedHiringBanner />
        </div>
      }
      type="internship"
      items={visibleOpportunities}
      isLoading={isLoading}
      error={error}
      searchVal={searchVal}
      workMode={activeTab}
      handleSearchChange={handleSearchChange}
      handleWorkModeChange={handleWorkModeChange}
      hasMore={hasMore}
      loadMore={loadMore}
      tabs={MANAGED_TABS}
      emptyTitle="No managed opportunities found"
      showBanner={false}
      onCardClick={(opportunity) => {
        const oppId = opportunity?._id || opportunity?.id || opportunity?.slug;
        const oppType = isJobOpportunity(opportunity) ? "job" : "internship";

        navigate(
          oppId
            ? `/student/premium-opportunities/${oppType}/${oppId}`
            : `/student/premium-opportunities`,
          {
            state: { selectedSlug: oppId, opportunity },
          }
        );
      }}
    />
  );
}
