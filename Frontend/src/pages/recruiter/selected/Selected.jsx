import { useState, useMemo, useCallback, useEffect, lazy, Suspense } from "react";
import { useLocation, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Eye, UserCheck } from "lucide-react";
import {
  getSelectedCandidates,
  getRecruiterApplications,
  updateRecruiterApplicationStatus,
} from "../../../services/recruiter/recruiter-candidate&interview";
import { isManagedHiringPortalPath } from "../../../utils/helper/recruiterBasePath";
import {
  RecruiterPageHeader,
  RecruiterStatsCards,
  RecruiterFilters,
  CandidateTable,
  mapRecruiterApplication,
  matchesCandidateOpportunityId,
  normalizeStatus,
  toBackendStatus,
} from "../common";
import CandidateProfilePanel from "../Applications/CandidateProfilePanel";

const JoiningModal = lazy(() => import("./JoiningModal"));

const SELECTED_STATUS_OPTIONS = [
  { value: "JOINING_PENDING", label: "Joining Pending" },
  { value: "OFFER_ACCEPTED", label: "Offer Accepted" },
  { value: "JOINED", label: "Joined" },
  { value: "NOT_JOINED", label: "Not Joined" },
  { value: "OFFER_DECLINED", label: "Offer Declined" },
];

const EXTRA_SELECTED_STATUSES = ["NOT_JOINED", "OFFER_DECLINED"];

const Selected = () => {
  const { id: paramJobId } = useParams();
  const location = useLocation();
  const activeJobId = String(paramJobId || location.state?.jobId || "").trim();
  const isNormalRecruiterPortal = !isManagedHiringPortalPath(location.pathname);

  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [opportunityType, setOpportunityType] = useState("All");
  const [positionFilter, setPositionFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  // Profile Drawer state
  const [selectedCandidateForDrawer, setSelectedCandidateForDrawer] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Joining Modal state
  const [joiningCandidate, setJoiningCandidate] = useState(null);
  const [isJoiningModalOpen, setIsJoiningModalOpen] = useState(false);

  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Fetch live candidates from the backend; on failure show an honest error/empty state
  useEffect(() => {
    let isMounted = true;

    const fetchSelected = async () => {
      setLoading(true);
      setLoadError(null);

      try {
        const extractApps = (response) => {
          const payload = response?.data?.data || response?.data;
          return (
            payload?.selectedCandidates ||
            payload?.applications ||
            payload?.candidates ||
            (Array.isArray(payload) ? payload : [])
          );
        };

        const res = await getSelectedCandidates({ limit: 100 });
        if (!isMounted) return;

        let apps = extractApps(res);

        if (res?.success && Array.isArray(apps)) {
          if (isNormalRecruiterPortal) {
            const extraResponses = await Promise.all(
              EXTRA_SELECTED_STATUSES.map((statusCode) =>
                getRecruiterApplications({ limit: 100, status: statusCode })
              )
            );
            if (!isMounted) return;

            const seenIds = new Set(
              apps.map((item) => String(item?._id || item?.id || ""))
            );
            for (const extraRes of extraResponses) {
              if (!extraRes?.success) continue;
              const extraApps = extractApps(extraRes);
              if (!Array.isArray(extraApps)) continue;
              for (const item of extraApps) {
                const key = String(item?._id || item?.id || "");
                if (key && seenIds.has(key)) continue;
                if (key) seenIds.add(key);
                apps.push(item);
              }
            }
          }

          const mapped = apps.map((item, idx) => ({
            ...mapRecruiterApplication(item, idx, "ACCEPTED"),
            joiningDate: item.joiningDate || item.expectedJoiningDate || "",
            status: normalizeStatus(
              item.joiningStatus ||
                (item.status && item.status !== "ACCEPTED"
                  ? item.status
                  : "JOINING_PENDING")
            ),
            joiningStatus: normalizeStatus(
              item.joiningStatus ||
                (item.status && item.status !== "ACCEPTED"
                  ? item.status
                  : "JOINING_PENDING")
            ),
          }));
          setCandidates(mapped);
        } else {
          setCandidates([]);
          setLoadError(res?.message || "Failed to load selected candidates");
          toast.error(res?.message || "Failed to load selected candidates");
        }
      } catch (err) {
        if (!isMounted) return;
        console.error("Failed to load selected candidates:", err);
        setCandidates([]);
        setLoadError("Failed to load selected candidates");
        toast.error("Failed to load selected candidates");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void fetchSelected();

    return () => {
      isMounted = false;
    };
  }, [refreshTrigger, isNormalRecruiterPortal]);

  // Summary stats cards
  const statsCards = useMemo(() => {
    const total = candidates.length;
    const jobs = candidates.filter((c) => {
      const t = (c.type || "").toLowerCase();
      return t === "full time" || t === "job";
    }).length;
    const internships = candidates.filter(
      (c) => (c.type || "").toLowerCase() === "internship"
    ).length;

    return [
      { id: "All", label: "Total Selected", value: total },
      { id: "Jobs", label: "Jobs", value: jobs },
      { id: "Internships", label: "Internships", value: internships },
    ];
  }, [candidates]);

  // Dynamic position options list filtered by selected opportunity type
  const positionOptions = useMemo(() => {
    let pool = candidates;
    if (opportunityType !== "All") {
      pool = candidates.filter((c) => {
        const t = (c.type || "").toLowerCase();
        return opportunityType === "Jobs" ? (t === "full time" || t === "job") : t === "internship";
      });
    }
    const roles = pool.map((c) => c.role).filter(Boolean);
    return Array.from(new Set(roles));
  }, [candidates, opportunityType]);

  const handleOpportunityChange = useCallback((newType) => {
    setOpportunityType(newType);
    setPositionFilter("All");
  }, []);

  // Filter candidates by Search, Opportunity (Jobs/Internships) and Position
  const filteredCandidates = useMemo(() => {
    const activePosition = positionOptions.includes(positionFilter) ? positionFilter : "All";
    return candidates.filter((item) => {
      // 1. Search Query
      if (searchTerm && searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matches =
          (item.name || "").toLowerCase().includes(q) ||
          (item.role || "").toLowerCase().includes(q) ||
          (item.email || "").toLowerCase().includes(q) ||
          (item.skills || "").toLowerCase().includes(q) ||
          (item.department || "").toLowerCase().includes(q);
        if (!matches) return false;
      }

      // 2. Filter by Opportunity Type
      if (opportunityType !== "All") {
        const itemType = (item.type || "").toLowerCase();
        const matchesJob = opportunityType === "Jobs" && (itemType === "full time" || itemType === "job");
        const matchesIntern = opportunityType === "Internships" && itemType === "internship";
        if (!matchesJob && !matchesIntern) return false;
      }

      // 3. Filter by Position
      if (activePosition !== "All") {
        if (item.role !== activePosition) return false;
      }

      // 4. Filter by Job / Internship ID when opened via /selected/:id
      if (!matchesCandidateOpportunityId(item, activeJobId)) return false;

      // 5. Filter by Status (Normal Recruiter Portal only)
      if (isNormalRecruiterPortal && statusFilter !== "All") {
        const itemStatusCode = toBackendStatus(item.joiningStatus || item.status);
        if (itemStatusCode !== statusFilter) return false;
      }

      return true;
    });
  }, [
    candidates,
    searchTerm,
    opportunityType,
    positionFilter,
    positionOptions,
    activeJobId,
    statusFilter,
    isNormalRecruiterPortal,
  ]);

  // Handlers
  const handleViewProfile = useCallback((candidate) => {
    setSelectedCandidateForDrawer(candidate);
    setIsDrawerOpen(true);
  }, []);

  const handleJoiningClick = useCallback((candidate) => {
    setJoiningCandidate(candidate);
    setIsJoiningModalOpen(true);
  }, []);

  const handleRejectCandidate = useCallback(async (candidate) => {
    if (!candidate.applicationId) {
      toast.error("Application ID is missing — cannot update status");
      return;
    }
    try {
      const res = await updateRecruiterApplicationStatus(candidate.applicationId, "REJECTED");
      if (!res?.success) {
        toast.error(res?.message || "Failed to reject candidate");
        return;
      }
      setCandidates((prev) =>
        prev.filter(
          (item) => item.id !== candidate.id && item.applicationId !== candidate.applicationId
        )
      );
      toast.success(`${candidate.name} has been rejected`);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error("Failed to reject candidate:", err);
      toast.error("Error updating candidate status");
    }
  }, []);

  const handleShortlistCandidate = useCallback(async (candidate) => {
    if (!candidate.applicationId) {
      toast.error("Application ID is missing — cannot update status");
      return;
    }
    try {
      const res = await updateRecruiterApplicationStatus(candidate.applicationId, "SHORTLISTED");
      if (!res?.success) {
        toast.error(res?.message || "Failed to move candidate back to shortlisted");
        return;
      }
      setCandidates((prev) =>
        prev.filter(
          (item) => item.id !== candidate.id && item.applicationId !== candidate.applicationId
        )
      );
      toast.success(`${candidate.name} moved back to Shortlisted`);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error("Failed to shortlist candidate:", err);
      toast.error("Error updating candidate status");
    }
  }, []);

  const handleConfirmJoining = useCallback(async (candidate, details) => {
    const targetId = candidate.applicationId || candidate.id || candidate._id;
    if (!targetId) {
      toast.error("Application ID is missing — cannot update status");
      return;
    }
    try {
      const res = await updateRecruiterApplicationStatus(
        targetId,
        details.joiningStatus,
        details.notes || undefined
      );
      if (!res?.success) {
        toast.error(res?.message || "Failed to update joining status");
        return;
      }
      toast.success(`Status updated for ${candidate.name}!`);
      setIsJoiningModalOpen(false);
      setJoiningCandidate(null);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error("Failed to update joining status:", err);
      toast.error("Error updating joining status");
    }
  }, []);

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Page Title & Subtitle */}
      <RecruiterPageHeader
        title="Selected Candidates"
        subtitle="Manage candidates selected for your jobs and internships."
      />

      {/* Top 3 Stat Cards */}
      <RecruiterStatsCards
        cards={statsCards}
        loading={loading}
        activeId={opportunityType}
        onSelect={handleOpportunityChange}
        gridColsClass="grid-cols-1 sm:grid-cols-3"
      />

      {/* Opportunity & Position Filters */}
      <RecruiterFilters
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        opportunityType={opportunityType}
        onOpportunityChange={handleOpportunityChange}
        position={positionFilter}
        onPositionChange={setPositionFilter}
        positionOptions={positionOptions}
        {...(isNormalRecruiterPortal
          ? {
              status: statusFilter,
              onStatusChange: setStatusFilter,
              statusOptions: SELECTED_STATUS_OPTIONS,
              allStatusLabel: "All Statuses",
            }
          : {})}
      />

      {loadError && (
        <div className="w-full rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{loadError}. Showing no candidates.</span>
          <button
            type="button"
            onClick={() => setRefreshTrigger((prev) => prev + 1)}
            className="shrink-0 font-semibold text-rose-800 hover:text-rose-900 underline underline-offset-2 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Reusable Candidate Table */}
      <CandidateTable
        title="Selected Candidates"
        candidates={filteredCandidates}
        loading={loading}
        emptyMessage="No selected candidates found"
        emptySubtext="Try adjusting your filters or search query"
        dateLabel="SELECTED ON"
        dateKey="selectedOn"
        showStatus={true}
        onViewProfile={handleViewProfile}
        renderActions={(candidate) => (
          <div className="inline-flex items-center gap-1.5">
            
            <button
              type="button"
              onClick={() => handleJoiningClick(candidate)}
              className="h-7 px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-100 bg-blue-50 rounded-md transition-all border border-blue-200/70 inline-flex items-center gap-1 cursor-pointer"
              title="Candidate Joining"
            >
              <UserCheck size={12} />
              <span>Update</span>
            </button>
            <button
              type="button"
              onClick={() => handleViewProfile(candidate)}
              className="h-7 px-2 text-xs font-medium text-slate-700 hover:text-blue-600 bg-white hover:bg-slate-50 rounded-md transition-colors border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
              title="View Profile"
            >
              <Eye size={12} />
              <span>View</span>
            </button>
          </div>
        )}
      />

      {/* Profile Drawer */}
      <CandidateProfilePanel
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedCandidateForDrawer(null);
        }}
        candidate={selectedCandidateForDrawer}
        onRejectCandidate={handleRejectCandidate}
        onShortlistCandidate={handleShortlistCandidate}
      />

      {/* Candidate Joining Details Modal */}
      {isJoiningModalOpen && (
        <Suspense fallback={null}>
          <JoiningModal
            isOpen={isJoiningModalOpen}
            onClose={() => {
              setIsJoiningModalOpen(false);
              setJoiningCandidate(null);
            }}
            candidate={joiningCandidate}
            onConfirmJoining={handleConfirmJoining}
          />
        </Suspense>
      )}
    </div>
  );
};

export default Selected;