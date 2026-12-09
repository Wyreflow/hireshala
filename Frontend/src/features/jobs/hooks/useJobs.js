import { useOpportunities } from "../../../hooks/useOpportunities";

export function useJobs(options = {}) {
  const { excludeManaged = true, ...rest } = options;
  const result = useOpportunities({
    mockData: [],
    excludeManaged,
    opportunityType: "JOB",
    ...rest,
  });
  return {
    ...result,
    visibleJobs: result.visibleOpportunities,
    allJobs: result.allOpportunities,
  };
}
