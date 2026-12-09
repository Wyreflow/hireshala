import { useOpportunities } from "../../../hooks/useOpportunities";
import { getPublicInternships } from "../../../services/internship/publicInternshipService";

export function useInternships(options = {}) {
  const { excludeManaged = true, ...rest } = options;
  const result = useOpportunities({
    mockData: [],
    fetchFn: getPublicInternships,
    excludeManaged,
    opportunityType: "INTERNSHIP",
    ...rest,
  });

  return {
    ...result,
    visibleInternships: result.visibleOpportunities,
    allInternships: result.allOpportunities,
  };
}
