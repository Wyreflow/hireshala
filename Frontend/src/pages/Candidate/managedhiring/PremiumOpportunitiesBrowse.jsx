import { useMemo } from "react";
import OpportunityBrowse from "../Internships/ExploreInternship/components/OpportunityBrowse";
import { useJobs } from "../../../features/jobs/hooks/useJobs";
import { useInternships } from "../../../features/internships/hooks/useInternships";
import { isDeadlineExpired, isManagedOpportunity } from "../../../utils/helper/opportunityFormatter";

const MANAGED_FILTERS = [
  { key: "all", label: "All" },
  { key: "internship", label: "All Internships" },
  { key: "job", label: "All Jobs" },
  { key: "REMOTE", label: "Remote" },
  { key: "HYBRID", label: "Hybrid" },
  { key: "ONSITE", label: "Onsite" },
];

export default function PremiumOpportunitiesBrowse() {
  const { allJobs, isLoading: jobsLoading, error: jobsError } = useJobs({
    excludeManaged: false,
    isManaged: true,
  });
  const { allInternships, isLoading: internshipsLoading, error: internshipsError } = useInternships({
    excludeManaged: false,
    isManaged: true,
  });

  const managedItems = useMemo(() => {
    const jobsList = Array.isArray(allJobs) ? allJobs : [];
    const internshipsList = Array.isArray(allInternships) ? allInternships : [];

    const managedInt = internshipsList
      .filter((item) => isManagedOpportunity(item) && !isDeadlineExpired(item))
      .map((item) => ({
        ...item,
        opportunityType: "INTERNSHIP",
        type: "Internship",
        isManaged: true,
        badge: "Managed by Hireshala",
      }));

    const managedJbs = jobsList
      .filter((item) => isManagedOpportunity(item) && !isDeadlineExpired(item))
      .map((item) => ({
        ...item,
        opportunityType: "JOB",
        type: "Job",
        isManaged: true,
        badge: "Managed by Hireshala",
      }));

    return [...managedInt, ...managedJbs];
  }, [allJobs, allInternships]);

  return (
    <OpportunityBrowse
      type="all"
      items={managedItems}
      isLoading={jobsLoading || internshipsLoading}
      error={jobsError || internshipsError || null}
      filters={MANAGED_FILTERS}
      navigatePath="/student/premium-opportunities"
      searchFields={[
        "title",
        "company",
        "location",
        "workMode",
        "experience",
        "compensation",
        "package",
        "stipend",
      ]}
    />
  );
}

