import { useState, useMemo, useCallback, useEffect } from "react";
import { useLocation, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Eye, CheckCircle, XCircle } from "lucide-react";
import {
  getShortlistedCandidates,
  updateRecruiterApplicationStatus,
} from "../../../services/recruiter/recruiter-candidate&interview";
import {
  RecruiterPageHeader,
  RecruiterStatsCards,
  RecruiterFilters,
  CandidateTable,
  StatusConfirmModal,
  mapRecruiterApplication,
  matchesCandidateOpportunityId,
} from "../common";
import CandidateProfilePanel from "../Applications/CandidateProfilePanel";

const Shortlisted = () => {
  const { id: paramJobId } = useParams();
  const location = useLocation();
  const activeJobId = String(paramJobId || location.state?.jobId || "").trim();

  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [opportunityType, setOpportunityType] = useState("All");
  const [positionFilter, setPositionFilter] = useState("All");
  const [statusToConfirm, setStatusToConfirm] = useState(null);

  // Live fetch shortlisted candidates from the backend; on failure show an honest error/empty state
  useEffect(() => {
    let isMounted = true;

    const fetchShortlisted = async () => {
      setLoading(true);
      setLoadError(null);

      try {
        const res = await getShortlistedCandidates({ limit: 100 });
        if (!isMounted) return;

        const payload = res?.data?.data || res?.data;
        const apps =
          payload?.shortlistedCandidates ||
          payload?.applications ||
          payload?.candidates ||
          (Array.isArray(payload) ? payload : []);

        if (res?.success && Array.isArray(apps)) {
          const mapped = apps.map((item, idx) =>
            mapRecruiterApplication(item, idx, "SHORTLISTED")
          );
          setCandidates(mapped);
        } else {
          setCandidates([]);
          setLoadError(res?.message || "Failed to load shortlisted candidates");
          toast.error(res?.message || "Failed to load shortlisted candidates");
        }
      } catch (err) {
        if (!isMounted) return;
        console.error("Failed to load shortlisted candidates:", err);
        setCandidates([]);
        setLoadError("Failed to load shortlisted candidates");
        toast.error("Failed to load shortlisted candidates");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void fetchShortlisted();

    return () => {
      isMounted = false;
    };
  }, [refreshTrigger]);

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
      { id: "All", label: "Total Shortlisted", value: total },
      { id: "Jobs", label: "Jobs", value: jobs },
      { id: "Internships", label: "Internships", value: internships },
    ];
  }, [candidates]);

  // Selected candidate drawer / modal state
  const [selectedCandidateForDrawer, setSelectedCandidateForDrawer] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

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

      // 4. Filter by Job / Internship ID when opened via /shortlisted/:id
      if (!matchesCandidateOpportunityId(item, activeJobId)) return false;

      return true;
    });
  }, [candidates, searchTerm, opportunityType, positionFilter, positionOptions, activeJobId]);

  // Handlers
  const handleViewProfile = useCallback((candidate) => {
    setSelectedCandidateForDrawer(candidate);
    setIsDrawerOpen(true);
  }, []);

  const handleSelectCandidate = useCallback(async (candidate) => {
    if (!candidate.applicationId) {
      toast.error("Application ID is missing — cannot update status");
      return;
    }
    try {
      const res = await updateRecruiterApplicationStatus(candidate.applicationId, "SELECTED");
      if (!res?.success) {
        toast.error(res?.message || "Failed to select candidate");
        return;
      }
      setCandidates((prev) =>
        prev.filter(
          (c) =>
            c.id !== candidate.id &&
            c.applicationId !== candidate.applicationId
        )
      );
      toast.success(`${candidate.name} has been selected!`);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error("Failed to select candidate:", err);
      toast.error("Error updating candidate status");
    }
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
          (c) =>
            c.id !== candidate.id &&
            c.applicationId !== candidate.applicationId
        )
      );
      toast.error(`${candidate.name} has been rejected.`);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error("Failed to reject candidate:", err);
      toast.error("Error updating candidate status");
    }
  }, []);

  const handleConfirmStatusChange = () => {
    if (!statusToConfirm) return;
    if (statusToConfirm.statusCode === "SELECTED" || statusToConfirm.statusCode === "ACCEPTED") {
      void handleSelectCandidate(statusToConfirm.candidate);
    } else if (statusToConfirm.statusCode === "REJECTED") {
      void handleRejectCandidate(statusToConfirm.candidate);
    }
    setStatusToConfirm(null);
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Page Title & Subtitle */}
      <RecruiterPageHeader
        title="Shortlisted Candidates"
        subtitle="Manage candidates shortlisted for your jobs and internships."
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
        title="Shortlisted Candidates"
        candidates={filteredCandidates}
        loading={loading}
        emptyMessage="No shortlisted candidates found"
        emptySubtext="Try adjusting your filters or search query"
        dateLabel="SHORTLISTED ON"
        dateKey="shortlistedOn"
        showStatus={false}
        onViewProfile={handleViewProfile}
        renderActions={(candidate) => (
          <div className="inline-flex items-center gap-1.5">
           
            <button
              type="button"
              onClick={() => setStatusToConfirm({ candidate, statusCode: "SELECTED", statusLabel: "Selected" })}
              className="h-7 px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 bg-emerald-50 rounded-md transition-all border border-emerald-200/70 inline-flex items-center gap-1 cursor-pointer"
              title="Select Candidate"
            >
              <CheckCircle size={12} />
              <span>Select</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusToConfirm({ candidate, statusCode: "REJECTED", statusLabel: "Rejected" })}
              className="h-7 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100 bg-rose-50 rounded-md transition-all border border-rose-200/70 inline-flex items-center gap-1 cursor-pointer"
              title="Reject Candidate"
            >
              <XCircle size={12} />
              <span>Reject</span>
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
        onSelectCandidate={handleSelectCandidate}
        onRejectCandidate={handleRejectCandidate}
      />

      {/* Confirmation Modal Before Changing Status */}
      <StatusConfirmModal
        isOpen={Boolean(statusToConfirm)}
        candidate={statusToConfirm?.candidate}
        statusCode={statusToConfirm?.statusCode}
        statusLabel={statusToConfirm?.statusLabel}
        onClose={() => setStatusToConfirm(null)}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
};

export default Shortlisted;
