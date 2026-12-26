import { useEffect, useState, useMemo, useRef, lazy, Suspense } from "react";
import { useSearchParams, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { getRecruiterBasePath } from "../../../utils/helper/recruiterBasePath";

import {
  getRecruiterApplicationStats,
  getRecruiterApplications,
  getCandidateApplicationProfile,
  updateRecruiterApplicationStatus,
} from "../../../services/recruiter/recruiter-candidate&interview";
import ApplicationHeader from "./ApplicationHeader";
import ApplicationStats from "./ApplicationStats";
import ApplicationFilters from "./ApplicationFilters";
import ApplicationTable from "./ApplicationTable";
import CandidateProfilePanel from "./CandidateProfilePanel";
import { mapRecruiterApplication, normalizeStatus, toBackendStatus } from "../common";

const ScheduleInterviewCalendarModal = lazy(() => import("./ScheduleInterviewCalendarModal"));
const JoiningModal = lazy(() => import("../selected/JoiningModal"));


const pickNumberOr = (...values) => {
  for (const value of values) {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return null;
};

const normalizePhone = (value) => String(value || "").replace(/\D/g, "");

const isPhoneLikeSearch = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return false;
  const digits = normalizePhone(raw);
  const hasLetters = /[a-z]/i.test(raw);
  return !hasLetters && digits.length >= 3;
};

const phoneMatchesSearch = (candidatePhone, searchTerm) => {
  const searchDigits = normalizePhone(searchTerm);
  if (searchDigits.length < 3) return false;
  const phoneDigits = normalizePhone(candidatePhone);
  if (!phoneDigits) return false;
  if (phoneDigits.includes(searchDigits) || searchDigits.includes(phoneDigits)) return true;
  const trimLeadingCountry = (digits) => {
    if (digits.length > 10 && digits.startsWith("91")) return digits.slice(-10);
    if (digits.length > 10 && digits.startsWith("0")) return digits.slice(-10);
    return digits;
  };
  const a = trimLeadingCountry(phoneDigits);
  const b = trimLeadingCountry(searchDigits);
  return a.includes(b) || b.includes(a) || a.endsWith(b) || b.endsWith(a);
};

const matchesCandidateSearch = (candidate, searchTerm) => {
  const q = String(searchTerm || "").trim().toLowerCase();
  if (!q) return true;

  const fields = [
    candidate?.name,
    candidate?.role,
    candidate?.email,
    candidate?.skills,
    candidate?.phone,
    candidate?.mobile,
  ];

  const textMatch = fields.some((field) => String(field || "").toLowerCase().includes(q));
  if (textMatch) return true;

  return phoneMatchesSearch(candidate?.phone || candidate?.mobile, q);
};

const Applications = ({
  jobId: propJobId = "",
  postTitle: propPostTitle = "",
  onBack: propOnBack = null,
  backLabel: propBackLabel = "All Applications",
} = {}) => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  // jobId passed via prop, URL query (?jobId=...), or navigation state (e.g. from JobDetails)
  const jobIdFilter =
    propJobId || searchParams.get("jobId") || location.state?.jobId || "";
  const prevJobIdRef = useRef(jobIdFilter);

  // Filter state
  const [searchTerm, setSearchTerm] = useState(
    () => searchParams.get("search") || searchParams.get("job") || searchParams.get("role") || ""
  );
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchTerm.trim());
  const [status, setStatus] = useState(
    () => searchParams.get("status") || location.state?.filterStatus || "All"
  );
  const [filterType, setFilterType] = useState("All"); // "All" | "Internships" | "Jobs"
  const [position, setPosition] = useState("All");
  const [allCandidatesPool, setAllCandidatesPool] = useState([]);

  // Dynamic position options list (derived from the fetched page of applications)
  const positionOptions = useMemo(() => {
    let pool = allCandidatesPool;
    if (filterType !== "All") {
      pool = pool.filter((c) => {
        const t = (c.type || "").toLowerCase();
        return filterType === "Jobs"
          ? t === "full time" || t === "job" || c.applicationType?.toUpperCase() === "JOB"
          : t === "internship" || c.applicationType?.toUpperCase() === "INTERNSHIP";
      });
    }
    const roles = pool.map((c) => c.role).filter(Boolean);
    return Array.from(new Set(roles)).sort((a, b) => a.localeCompare(b));
  }, [allCandidatesPool, filterType]);

  // Pagination state
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  // Reset per-view filters when switching between posts or back to all applications
  useEffect(() => {
    if (prevJobIdRef.current === jobIdFilter) return;
    prevJobIdRef.current = jobIdFilter;
    const nextSearch = searchParams.get("search") || searchParams.get("job") || searchParams.get("role") || "";
    const nextStatus = searchParams.get("status") || location.state?.filterStatus || "All";
    queueMicrotask(() => {
      setPagination((prev) => ({ ...prev, page: 1 }));
      setFilterType("All");
      setPosition("All");
      setSearchTerm(nextSearch);
      setDebouncedSearch(nextSearch.trim());
      setStatus(nextStatus);
    });
  }, [jobIdFilter, searchParams, location.state?.filterStatus]);

  // Sync status & search state from URL query (e.g., ?status=Shortlisted or ?job=React)
  useEffect(() => {
    const statusParam = searchParams.get("status") || location.state?.filterStatus;
    const searchParam = searchParams.get("search") || searchParams.get("job") || searchParams.get("role");
    if (statusParam || searchParam) {
      queueMicrotask(() => {
        if (statusParam) setStatus(statusParam);
        if (searchParam) setSearchTerm(searchParam);
      });
    }
  }, [searchParams, location.state?.filterStatus]);

  // Data & Loading states
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [candidates, setCandidates] = useState([]);
  const [tableLoading, setTableLoading] = useState(true);

  // Drawer & Modal states
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [interviewCandidate, setInterviewCandidate] = useState(null);
  const [updatingCandidateId, setUpdatingCandidateId] = useState(null);
  const [joiningCandidate, setJoiningCandidate] = useState(null);
  const [isJoiningModalOpen, setIsJoiningModalOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Debounce search input before hitting the backend (also resets to page 1)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Fetch Application Stats (scoped to the selected post when jobIdFilter is set)
  useEffect(() => {
    let isMounted = true;
    queueMicrotask(() => {
      if (isMounted) setStatsLoading(true);
    });
    const statsRequest = jobIdFilter
      ? getRecruiterApplicationStats({ jobId: jobIdFilter })
      : getRecruiterApplicationStats();

    statsRequest
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.data) {
          setStats(res.data.data || res.data);
        } else {
          setStats(null);
          toast.error(res?.message || "Failed to load application stats");
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setStats(null);
        toast.error("Failed to load application stats");
      })
      .finally(() => {
        if (isMounted) setStatsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [jobIdFilter, refreshTrigger]);

  // Fetch Applications Data (server-side search, filter and pagination)
  useEffect(() => {
    let isMounted = true;
    queueMicrotask(() => {
      if (isMounted) setTableLoading(true);
    });
    const phoneSearch = isPhoneLikeSearch(debouncedSearch);
    const apiParams = {
      page: phoneSearch ? 1 : pagination.page,
      limit: phoneSearch ? 100 : pagination.limit,
      search: phoneSearch ? "" : debouncedSearch,
      status: toBackendStatus(status),
    };

    if (jobIdFilter) {
      apiParams.jobId = jobIdFilter;
    }

    if (filterType === "Internships") {
      apiParams.applicationType = "INTERNSHIP";
      apiParams.type = "INTERNSHIP";
    } else if (filterType === "Jobs") {
      apiParams.applicationType = "JOB";
      apiParams.type = "JOB";
    }

    getRecruiterApplications(apiParams)
      .then((res) => {
        if (!isMounted) return;
        if (!res?.success || !res?.data) {
          setCandidates([]);
          setAllCandidatesPool([]);
          setPagination((prev) => ({ ...prev, total: 0, totalPages: 1 }));
          toast.error(res?.message || "Failed to load applications");
          return;
        }

        const payload = res.data.data || res.data;
        const apps =
          payload.applications ||
          payload.candidates ||
          (Array.isArray(payload) ? payload : []);

        const normalized = (Array.isArray(apps) ? apps : []).map((item, index) =>
          mapRecruiterApplication(item, index, "New")
        );
        setAllCandidatesPool(normalized);

        const filtered = phoneSearch
          ? normalized.filter((candidate) => matchesCandidateSearch(candidate, debouncedSearch))
          : normalized;
        setCandidates(filtered);

        const serverPagination = payload.pagination || res.data?.pagination || null;
        if (phoneSearch) {
          const total = filtered.length;
          setPagination((prev) => ({
            ...prev,
            total,
            totalPages: Math.max(1, Math.ceil(total / prev.limit)),
          }));
        } else {
          // Totals come from the server pagination envelope when provided
          const total =
            pickNumberOr(serverPagination?.total, serverPagination?.totalItems, serverPagination?.count, apps.length);
          const totalPages =
            pickNumberOr(serverPagination?.totalPages, serverPagination?.pages, null) ??
            Math.max(1, Math.ceil(total / pagination.limit));

          setPagination((prev) => ({
            ...prev,
            total,
            totalPages,
          }));
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error("Error loading applications:", err);
        setAllCandidatesPool([]);
        setCandidates([]);
        setPagination((prev) => ({ ...prev, total: 0, totalPages: 1 }));
        toast.error("Failed to load applications");
      })
      .finally(() => {
        if (isMounted) setTableLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [pagination.page, pagination.limit, status, filterType, debouncedSearch, jobIdFilter, refreshTrigger]);

  // Position narrows the already-fetched page of results client-side
  const visibleCandidates = useMemo(
    () =>
      position && position !== "All"
        ? candidates.filter((app) => app.role === position)
        : candidates,
    [candidates, position]
  );

  const paginatedCandidates = useMemo(() => {
    if (!isPhoneLikeSearch(debouncedSearch)) return visibleCandidates;
    const start = (pagination.page - 1) * pagination.limit;
    return visibleCandidates.slice(start, start + pagination.limit);
  }, [visibleCandidates, debouncedSearch, pagination.page, pagination.limit]);

  const handleViewProfile = async (candidate) => {
    setSelectedCandidate(candidate);
    const targetId = candidate.applicationId || candidate.id || candidate._id || candidate.candidateId;
    if (!targetId) return;

    setProfileLoading(true);
    try {
      const res = await getCandidateApplicationProfile(targetId);
      if (res.success && res.data) {
        const fullProfile = res.data.data || res.data;
        const detailCandidate = fullProfile.candidate || {};
        const detailExperience = detailCandidate.experience || {};
        const experienceItems = [
          ...(Array.isArray(detailExperience.internshipExperiences)
            ? detailExperience.internshipExperiences.map((experience) => ({
                ...experience,
                experienceType: "Internship Experience",
              }))
            : []),
          ...(Array.isArray(detailExperience.fullTimeExperiences)
            ? detailExperience.fullTimeExperiences.map((experience) => ({
                ...experience,
                experienceType: "Full-Time Work Experience",
              }))
            : []),
        ];
        const detailWorkExperience =
          experienceItems.length > 0
            ? experienceItems
            : Array.isArray(detailCandidate.workExperience)
              ? detailCandidate.workExperience
              : [];
        const detailSkills =
          Array.isArray(detailCandidate.skills) && detailCandidate.skills.length > 0
            ? detailCandidate.skills.join(", ")
            : Array.isArray(detailCandidate.preferences?.skills) &&
                detailCandidate.preferences.skills.length > 0
              ? detailCandidate.preferences.skills.join(", ")
              : "";
        const detailPhone =
          detailCandidate.phone ||
          detailCandidate.personal?.contactNumber ||
          detailCandidate.personal?.whatsappNumber ||
          "";

        setSelectedCandidate((prev) => ({
          ...prev,
          ...fullProfile,
          status: fullProfile.status ? normalizeStatus(fullProfile.status) : prev?.status,
          phone: detailPhone || prev?.phone || prev?.mobile || "",
          mobile: detailPhone || prev?.mobile || prev?.phone || "",
          skills: detailSkills || prev?.skills || "",
          workExperience: detailWorkExperience.map((experience) => ({
            ...experience,
            title: experience.jobTitle || experience.title || "",
            company: experience.companyName || experience.company || "",
            experienceType:
              experience.experienceType || experience.typeLabel || "Work Experience",
          })),
          salary: prev?.salary || "",
          resume: fullProfile.resume || prev?.resume,
          resumeUrl: fullProfile.resume?.url || fullProfile.resume?.secureUrl || prev?.resumeUrl,
        }));
      }
    } catch (err) {
      console.warn("Could not fetch detailed profile:", err);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleCloseProfile = () => {
    setSelectedCandidate(null);
  };

  const handleScheduleInterview = (candidate) => {
    setSelectedCandidate(null);
    setInterviewCandidate(candidate);
  };

  const handleCloseInterviewModal = () => {
    setInterviewCandidate(null);
  };

  const handleInterviewScheduledSuccess = (candidate, dateStr) => {
    const updatedStatus = "Interview Scheduled";
    const targetId = candidate.applicationId || candidate.id || candidate._id;

    setCandidates((prev) =>
      prev.map((c) => {
        const currentId = c.applicationId || c.id || c._id;
        if (currentId === targetId) {
          return {
            ...c,
            status: updatedStatus,
            scheduledDate: dateStr,
          };
        }
        return c;
      })
    );
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleUpdateStatus = async (candidate, newStatusCode, newStatusLabel) => {
    const targetId = candidate.applicationId || candidate.id || candidate._id;
    if (!targetId) {
      toast.error("Application ID is missing");
      return;
    }

    setUpdatingCandidateId(targetId);
    try {
      const res = await updateRecruiterApplicationStatus(targetId, newStatusCode);
      if (res.success) {
        toast.success(`Application status updated to "${newStatusLabel}"`);
        setCandidates((prev) =>
          prev.map((c) => {
            const id = c.applicationId || c.id || c._id;
            if (id === targetId) {
              return {
                ...c,
                status: newStatusLabel,
              };
            }
            return c;
          })
        );
        setSelectedCandidate((prev) => {
          if (!prev) return prev;
          const id = prev.applicationId || prev.id || prev._id;
          return id === targetId ? { ...prev, status: newStatusLabel } : prev;
        });
        setRefreshTrigger((prev) => prev + 1);
      } else {
        toast.error(res.message || "Failed to update status");
      }
    } catch (err) {
      console.error("Status update error:", err);
      toast.error("Error updating application status");
    } finally {
      setUpdatingCandidateId(null);
    }
  };

  const handleOpenJoiningModal = (candidate) => {
    setJoiningCandidate(candidate);
    setIsJoiningModalOpen(true);
  };

  const handleConfirmJoining = async (candidate, details) => {
    const updatedStatus = toBackendStatus(details.joiningStatus);
    const targetId = candidate.applicationId || candidate.id || candidate._id;

    if (!targetId) {
      toast.error("Application ID is missing — cannot update status");
      return;
    }

    setUpdatingCandidateId(targetId);
    try {
      const res = await updateRecruiterApplicationStatus(
        targetId,
        updatedStatus || "JOINING_PENDING",
        details.notes || undefined
      );

      if (!res?.success) {
        toast.error(res?.message || "Failed to update joining status");
        return;
      }

      toast.success(`Status updated for ${candidate.name} to "${details.joiningStatus}"!`);
      setIsJoiningModalOpen(false);
      setJoiningCandidate(null);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error("Joining status update error:", err);
      toast.error("Error updating joining status");
    } finally {
      setUpdatingCandidateId(null);
    }
  };

  const postTitle =
    propPostTitle ||
    stats?.opportunityTitle ||
    location.state?.role ||
    (jobIdFilter ? allCandidatesPool[0]?.role : "") ||
    "";

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Header */}
      <ApplicationHeader
        isPostScoped={Boolean(jobIdFilter)}
        postTitle={postTitle}
        allApplicationsPath={`${basePath}/applications`}
        onBack={propOnBack}
        backLabel={propBackLabel}
      />

      {/* Stats Cards */}
      <div className="w-full min-w-0">
        <ApplicationStats
          stats={stats}
          loading={statsLoading}
          activeStatus={status}
          onStatusSelect={(s) => {
            setStatus(s);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
        />
      </div>

      {/* Filters Bar */}
      <div className="relative w-full min-w-0">
        <ApplicationFilters
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          status={status}
          setStatus={(newStatus) => {
            setStatus(newStatus);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
          filterType={filterType}
          setFilterType={(newFilter) => {
            setFilterType(newFilter);
            setPosition("All");
            setPagination((p) => ({ ...p, page: 1 }));
          }}
          position={position}
          setPosition={(newPos) => {
            setPosition(newPos);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
          positionOptions={positionOptions}
        />
      </div>

      {/* Applications Table */}
      <div className="w-full min-w-0">
        <ApplicationTable
          candidates={paginatedCandidates}
          loading={tableLoading}
          searchTerm={searchTerm}
          filterType={filterType}
          status={status}
          position={position}
          updatingCandidateId={updatingCandidateId}
          pagination={pagination}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          onLimitChange={(limit) =>
            setPagination((prev) => ({ ...prev, limit, page: 1 }))
          }
          onViewProfile={handleViewProfile}
          onScheduleInterview={handleScheduleInterview}
          onUpdateStatus={handleUpdateStatus}
          onUpdateJoining={handleOpenJoiningModal}
        />
      </div>

      {/* Profile Drawer */}
      <CandidateProfilePanel
        candidate={selectedCandidate}
        loading={profileLoading}
        onClose={handleCloseProfile}
        onScheduleInterview={handleScheduleInterview}
        onUpdateStatus={handleUpdateStatus}
      />

      {/* Schedule Interview Modal */}
      {interviewCandidate && (
        <Suspense fallback={null}>
          <ScheduleInterviewCalendarModal
            candidate={interviewCandidate}
            onClose={handleCloseInterviewModal}
            onSuccess={handleInterviewScheduledSuccess}
          />
        </Suspense>
      )}

      {/* Joining Status Modal */}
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

export default Applications;
