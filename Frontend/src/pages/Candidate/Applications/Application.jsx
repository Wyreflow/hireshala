import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import TrackerHeader from "./components/TrackerHeader";
import NoteBanner from "./components/NoteBanner";
import ApplicationTabs from "./components/ApplicationTabs";
import HireshalaServices from "./components/HireShalaServices";
import { getCandidateApplications } from "../../../services/candidate/applicationServices";
import { getPublicJobs } from "../../../services/jobs/publicJobService";
import { getPublicInternships } from "../../../services/internship/publicInternshipService";
import {
  applyOpportunityStatusToRecord,
  getApplicationOpportunityId,
  isApplicationOpportunityDeleted,
  mergeCachedApplicationMeta,
  subscribeApplicationLiveSync,
} from "./utils/applicationStatus";
import {
  formatPackageStr,
  extractLogoUrl,
  extractCompanyName,
  formatLocationStr,
} from "../../../utils/helper/detailsDataHelper";
import { isManagedOpportunity } from "../../../utils/helper/opportunityFormatter";

const formatAppliedDate = (item) => {
  const rawDate = item?.createdAt || item?.appliedAt;
  return rawDate ? new Date(rawDate).toLocaleDateString() : "Recently";
};

// ================================
// Utility Function:
// Converts raw application data into
// UI-friendly application objects.
// ================================
const formatAppRecord = (item, idx, oppMap = new Map()) => {
  const isJob =
    item?.applicationType === "JOB" ||
    Boolean(item?.jobId);

  // Get the related opportunity reference
  const oppRef =
    item?.jobId ||
    item?.internshipId ||
    {};

  const oppObj =
    typeof oppRef === "object" && oppRef !== null ? oppRef : {};

  // Extract Opportunity ID
  const oppId =
    typeof oppRef === "string"
      ? oppRef
      : oppRef?._id;

  // Find full opportunity details
  // from jobs/internships map
  const fullOpp =
    (oppId && oppMap.get(String(oppId))) ||
    oppObj;

  // Merge opportunity references
  // with full opportunity details
  const targetOpp = {
    ...oppObj,
    ...fullOpp,
  };

  const isManaged = Boolean(
    item?.isManaged === true ||
      item?.applicationType === "MANAGED_HIRING" ||
      isManagedOpportunity(targetOpp) ||
      isManagedOpportunity(oppObj) ||
      isManagedOpportunity(item)
  );

  // Extract display data for UI
  const logo = extractLogoUrl(targetOpp, item);
  const compName = extractCompanyName(targetOpp, item);
  const sal = formatPackageStr(
    targetOpp?.package,
    targetOpp?.stipend,
    targetOpp?.internshipType
  );
  const loc =
    formatLocationStr(targetOpp?.location) ||
    "India";

  const appKey = item?._id ? String(item._id) : "";
  const deletedOpportunity = isApplicationOpportunityDeleted(item);
  const resolved = mergeCachedApplicationMeta(appKey, {
    title: targetOpp?.title || item?.jobTitle || item?.opportunityTitle || "",
    companyName: compName,
    logo,
    location: loc,
    hasLocation: Boolean(targetOpp?.location),
    salary: sal,
    hasSalary: Boolean(targetOpp?.package || targetOpp?.stipend),
    employmentType:
      targetOpp?.employmentType ||
      targetOpp?.internshipType ||
      (isJob ? "Full-Time" : "Internship"),
    opportunityId: oppId ? String(oppId) : "",
  });

  // Return formatted object
  // which ApplicationTabs can display
  return {
    id: item?._id || idx + 1,
    _id: item?._id,
    logo: resolved.logo,
    companyName: resolved.companyName,
    jobTitle: resolved.title || undefined,
    location: resolved.location,
    salary: resolved.salary,
    employmentType: resolved.employmentType || (isJob ? "Full-Time" : "Internship"),
    appliedDate: formatAppliedDate(item),
    status: item?.status?.toLowerCase() || "pending",
    opportunityId: resolved.opportunityId,
    opportunityStatus: targetOpp?.status || (deletedOpportunity ? "DELETED" : ""),
    type: isJob ? "job" : "internship",
    isManaged,
    applicationType: item?.applicationType,
    rawApplication: item,
    companyId: targetOpp?.companyId || item?.companyId,
  };
};

const extractApplicationsList = (res) =>
  res?.data?.data?.applications ||
  res?.data?.applications ||
  (Array.isArray(res?.data?.data) ? res.data.data : []);

const fetchAllCandidateApplications = async () => {
  const firstRes = await getCandidateApplications({ page: 1, limit: 100 });
  if (!firstRes?.success) return firstRes;

  const firstApps = extractApplicationsList(firstRes);
  const payload = firstRes?.data?.data || firstRes?.data || {};
  const totalPages = Number(payload?.pagination?.totalPages) || 1;
  if (totalPages <= 1) return firstRes;

  const remainingPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) =>
      getCandidateApplications({ page: i + 2, limit: 100 })
    )
  );

  const allApps = [...firstApps];
  for (const pageRes of remainingPages) {
    if (!pageRes?.success) return pageRes;
    allApps.push(...extractApplicationsList(pageRes));
  }

  return {
    ...firstRes,
    data: {
      ...firstRes.data,
      data: {
        ...(typeof payload === "object" && !Array.isArray(payload) ? payload : {}),
        applications: allApps,
      },
    },
  };
};

// ====================================
// Builds a lookup map of all Jobs and
// Internships using Opportunity ID.
// ====================================
const buildOppMap = (resJobs, resInternships) => {
  
  // Extract Jobs API data
  const rawJobs = resJobs?.data?.data?.jobs || resJobs?.data?.jobs || (Array.isArray(resJobs?.data?.data) ? resJobs.data.data : []);

  // Extract Internships API data

  const rawInternships = resInternships?.data?.data?.internships || resInternships?.data?.internships || (Array.isArray(resInternships?.data?.data) ? resInternships.data.data : []);
  // Store opportunities in Map

  const oppMap = new Map();
  [...rawJobs, ...rawInternships].forEach((opp) => {
    if (opp?._id) {
      oppMap.set(String(opp._id), opp);
    }
  });
  return oppMap;
};

const Application = () => {
  
  const [searchParams, setSearchParams] = useSearchParams();

  const searchValue = searchParams.get("search") || "";
  const [activeTab, setActiveTab] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [applicationsList, setApplicationsList] = useState([]);
  const requestIdRef = useRef(0);
  const trackedOppIdsRef = useRef(new Set());

  useEffect(() => {
    let isMounted = true;

    const loadApplications = async ({ silent = false } = {}) => {
      const requestId = ++requestIdRef.current;
      const isActiveRequest = () => isMounted && requestId === requestIdRef.current;
      if (!silent) {
        setIsLoading(true);
      }

      try {
        const [resApps, resJobs, resInternships] = await Promise.all([
          fetchAllCandidateApplications(),
          getPublicJobs({ limit: 50 }),
          getPublicInternships({ limit: 50 }),
        ]);
        if (!isActiveRequest()) return;

        const rawApps = extractApplicationsList(resApps);
        const oppMap = buildOppMap(resJobs, resInternships);

        if (!resApps?.success) {
          if (!silent) {
            setApplicationsList([]);
            setError(resApps?.message || "Unable to load applications.");
          }
          return;
        }

        setError(null);
        const formatted = Array.isArray(rawApps)
          ? rawApps.map((item, idx) => formatAppRecord(item, idx, oppMap))
          : [];
        trackedOppIdsRef.current = new Set(
          formatted.map((app) => getApplicationOpportunityId(app)).filter(Boolean)
        );
        setApplicationsList(formatted);
      } catch (err) {
        if (!isActiveRequest() || silent) return;
        setApplicationsList([]);
        setError(err?.message || "Unable to load applications.");
      } finally {
        if (isActiveRequest() && !silent) setIsLoading(false);
      }
    };

    void loadApplications();

    const unsubscribeSync = subscribeApplicationLiveSync({
      isActive: () => isMounted,
      matchesOpportunityId: (targetId) => trackedOppIdsRef.current.has(targetId),
      onPatchStatus: (targetId, nextStatus) => {
        setApplicationsList((prev) =>
          prev.map((app) => applyOpportunityStatusToRecord(app, targetId, nextStatus))
        );
      },
      onRefresh: () => void loadApplications({ silent: true }),
    });

    return () => {
      isMounted = false;
      unsubscribeSync();
    };
  }, []);

  const handleSearchChange = (event) => {
    const nextSearchParams = new URLSearchParams(searchParams);
    const value = event.target.value;
    if (value) {
      nextSearchParams.set("search", value);
    } else {
      nextSearchParams.delete("search");
    }
    setSearchParams(nextSearchParams, { replace: true });
  };

  return (
    <main className="box-border min-h-screen w-full min-w-0 overflow-x-hidden bg-[#FFFFFF]">
      <div className="box-border flex min-w-0 w-full flex-col gap-6 px-6 py-6">
        {/* Tracker Header */} <TrackerHeader activeTab={activeTab} setActiveTab={setActiveTab} />
        {/* Note Banner */} <NoteBanner />
        {/* Applications / Filters */} <ApplicationTabs applications={applicationsList} searchValue={searchValue} onSearchChange={handleSearchChange} activeTab={activeTab} setActiveTab={setActiveTab} isLoading={isLoading} error={error} />
        <HireshalaServices />
      </div>
    </main>
  );
};

export default Application;