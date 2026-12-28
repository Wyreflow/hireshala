import ApplyOpportunityPage from "../../components/ApplyShared/ApplyOpportunityPage";
import SharedJobInfoCard from "../../components/ApplyShared/JobInfoCard";
import useApplyOpportunity from "../../components/ApplyShared/useApplyOpportunity";
import Loader from "../../../../components/Common_ui/Loader/Loader";

export default function ApplyInternship() {
  const {
    opportunity,
    isLoading,
    metrics,
    isManaged,
    returnPath,
    NotFoundView,
  } = useApplyOpportunity({ type: "internship" });

  if (isLoading && !opportunity) {
    return (
      <div className="p-3 sm:p-6 lg:p-8 flex justify-center items-center w-full bg-[#F4F6FB] min-h-screen">
        <Loader />
      </div>
    );
  }

  if (!opportunity) {
    return <NotFoundView />;
  }

  return (
    <ApplyOpportunityPage
      headerTitle={isManaged ? "Premium Opportunities" : "Internships"}
      infoCard={<SharedJobInfoCard data={opportunity} metrics={metrics} />}
      data={opportunity}
      type="Internship"
      isManaged={isManaged}
      returnPath={returnPath}
      continuePath={isManaged ? "/student/premium-opportunities" : "/student/opportunities/internships"}
    />
  );
}
