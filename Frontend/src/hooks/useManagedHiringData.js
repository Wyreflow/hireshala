import { useState, useMemo, useCallback } from "react";
import { useJobs } from "../features/jobs/hooks/useJobs";
import { useInternships } from "../features/internships/hooks/useInternships";
import { isDeadlineExpired, isManagedOpportunity } from "../utils/helper/opportunityFormatter";

export const MANAGED_TABS = ["All", "All Internships", "All Jobs", "Remote", "Hybrid", "Onsite"];

export function useManagedHiringData() {
  const { allJobs, isLoading: jobsLoading, error: jobsError } = useJobs({
    excludeManaged: false,
    isManaged: true,
  });
  const { allInternships, isLoading: intLoading, error: internshipsError } = useInternships({
    excludeManaged: false,
    isManaged: true,
  });

  const [searchVal, setSearchVal] = useState("");
  const [workMode, setWorkMode] = useState("All");
  const [visibleCount, setVisibleCount] = useState(8);

  const activeManagedData = useMemo(() => {
    const jobsList = Array.isArray(allJobs) ? allJobs : [];
    const internshipsList = Array.isArray(allInternships) ? allInternships : [];

    const managedInt = internshipsList
      .map((item) => ({
        ...item,
        opportunityType: "INTERNSHIP",
      }))
      .filter(isManagedOpportunity)
      .filter((item) => !isDeadlineExpired(item));

    const managedJbs = jobsList
      .map((item) => ({
        ...item,
        opportunityType: "JOB",
      }))
      .filter(isManagedOpportunity)
      .filter((item) => !isDeadlineExpired(item));

    return [...managedInt, ...managedJbs];
  }, [allJobs, allInternships]);

  const filteredOpportunities = useMemo(() => {
    return activeManagedData.filter((item) => {
      // 1. Tab filter
      const tabLower = workMode.toLowerCase();
      if (tabLower === "all internships") {
        if (item.opportunityType !== "INTERNSHIP") return false;
      } else if (tabLower === "all jobs") {
        if (item.opportunityType !== "JOB") return false;
      } else if (tabLower === "remote") {
        if ((item.workMode || "").toLowerCase() !== "remote") return false;
      } else if (tabLower === "hybrid") {
        if ((item.workMode || "").toLowerCase() !== "hybrid") return false;
      } else if (tabLower === "onsite") {
        const mode = (item.workMode || "").toLowerCase();
        if (mode !== "onsite" && mode !== "on-site" && mode !== "work from office") return false;
      }

      // 2. Search query filter
      if (searchVal.trim()) {
        const q = searchVal.toLowerCase().trim();
        const title = (item.title || "").toLowerCase();
        const company = (item.company || "").toLowerCase();
        const location = (item.location || "").toLowerCase();
        if (!title.includes(q) && !company.includes(q) && !location.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [searchVal, workMode, activeManagedData]);

  const visibleOpportunities = useMemo(() => {
    return filteredOpportunities.slice(0, visibleCount);
  }, [filteredOpportunities, visibleCount]);

  const hasMore = visibleCount < filteredOpportunities.length;
  const isLoadingMore = false;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => prev + 8);
  }, []);

  const handleSearchChange = useCallback((e) => {
    setSearchVal(e.target.value);
    setVisibleCount(8);
  }, []);

  const handleWorkModeChange = useCallback((tab) => {
    setWorkMode(tab);
    setVisibleCount(8);
  }, []);

  return {
    searchVal,
    workMode,
    activeTab: workMode,
    handleSearchChange,
    handleWorkModeChange,
    visibleOpportunities,
    filteredOpportunities,
    hasMore,
    loadMore,
    isLoadingMore,
    isLoading: jobsLoading || intLoading,
    error: jobsError || internshipsError || null,
    MANAGED_TABS,
  };
}

export default useManagedHiringData;
