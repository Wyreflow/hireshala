import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import { Users, BarChart3 } from "lucide-react";
import { openSafeExternalUrl } from "../../../utils/security/safeExternalUrl";
import { isRequestCanceled } from "../../../utils/error/errorHandler";
import { useMountedRef } from "../../../hooks/useMountedRef";
import UserManagementStats from "./components/UserManagementStats";
import UserManagementFilters from "./components/UserManagementFilters";
import UserManagementTable from "./components/UserManagementTable";

const StudentAccountsAnalytics = lazy(() => import("./components/StudentAccountsAnalytics"));
const AddUserModal = lazy(() => import("./components/AddUserModal"));
const DeleteUserModal = lazy(() => import("./components/DeleteUserModal"));
const BlockUserModal = lazy(() => import("./components/BlockUserModal"));
import {
  getCandidateAccountStats,
  getCandidatesList,
  exportCandidatesData,
  toggleStudentStatus as apiToggleStudentStatus,
  deleteStudent as apiDeleteStudent,
  createStudent as apiCreateStudent,
} from "../../../services/admin/candidate-management";
import {
  normalizeCandidateRecord,
  downloadCsvFile,
  downloadExcelFile,
  matchesRecentLogin,
  matchesStudentStateFilters,
  RECENT_LOGIN_API_VALUE_MAP,
} from "./utils/studentAccountUtils";
import toast from "react-hot-toast";

const INITIAL_FILTERS = {
  gender: "",
  passingYear: "",
  currentState: "",
  birthplaceState: "",
  collegeState: "",
  tenthPercentage: "",
  twelfthPercentage: "",
  degree: "",
  internshipExp: "",
  fullTimeExp: "",
  totalExp: "",
  opportunities: "",
  openToWork: "",
  status: "",
};

const INITIAL_STATS = {
  totalAccountsCreated: 0,
  accountsCreatedToday: 0,
  accountsCreatedThisMonth: 0,
  accountsCreatedThisYear: 0,
  incompleteProfile: 0,
  completedProfile: 0,
};


const resolvePeriod = (activeMetricFilter) => {
  if (activeMetricFilter === "today") return "today";
  if (activeMetricFilter === "month") return "this_month";
  if (activeMetricFilter === "year") return "this_year";
  return "all";
};

const resolveProfileStatus = (activeMetricFilter, statusFilter) => {
  if (activeMetricFilter === "completed" || statusFilter === "Complete Profile") {
    return "complete";
  }
  if (activeMetricFilter === "incomplete" || statusFilter === "Incomplete Profile") {
    return "incomplete";
  }
  return undefined;
};

const sanitizeFilterVal = (val, allLabel) => (val && val !== allLabel ? val : undefined);

const buildCandidateQueryParams = ({
  currentPage,
  pageSize,
  debouncedSearch,
  recentLogin,
  filters,
  activeMetricFilter,
  fromDate,
  toDate,
}) => ({
  page: currentPage,
  limit: pageSize,
  search: debouncedSearch.trim() || undefined,
  recentLogin: RECENT_LOGIN_API_VALUE_MAP.get(recentLogin) || undefined,
  gender: sanitizeFilterVal(filters.gender, "All Genders"),
  passingYear: sanitizeFilterVal(filters.passingYear, "All Years"),
  currentState: sanitizeFilterVal(filters.currentState, "All States"),
  birthplaceState: sanitizeFilterVal(filters.birthplaceState, "All States"),
  collegeState: sanitizeFilterVal(filters.collegeState, "All States"),
  tenthPercentage: sanitizeFilterVal(filters.tenthPercentage, "All Ranges"),
  twelfthPercentage: sanitizeFilterVal(filters.twelfthPercentage, "All Ranges"),
  degree: sanitizeFilterVal(filters.degree, "All Degrees"),
  internshipExp: sanitizeFilterVal(filters.internshipExp, "All Options"),
  fullTimeExp: sanitizeFilterVal(filters.fullTimeExp, "All Options"),
  totalExp: sanitizeFilterVal(filters.totalExp, "All Ranges"),
  lookingFor: sanitizeFilterVal(filters.opportunities, "All Opportunities"),
  openToWork: sanitizeFilterVal(filters.openToWork, "All Options"),
  period: resolvePeriod(activeMetricFilter),
  startDate: fromDate || undefined,
  endDate: toDate || undefined,
  profileStatus: resolveProfileStatus(activeMetricFilter, filters.status),
});

const extractRawStudents = (res, payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.students)) return payload.students;
  if (Array.isArray(res?.data?.students)) return res.data.students;
  if (Array.isArray(payload?.users)) return payload.users;
  return [];
};

const extractPaginationMeta = (res, payload, fallbackLength = 0, limit = 100) => {
  const pagination =
    res?.data?.pagination ??
    res?.data?.data?.pagination ??
    payload?.pagination ??
    {};
  const total = pagination.total ?? res?.data?.totalCount ?? fallbackLength;
  const effectiveLimit = pagination.limit || limit || 100;
  const totalPages =
    pagination.totalPages ?? Math.max(1, Math.ceil(total / effectiveLimit));
  return { total, totalPages };
};

const deduplicateStudents = (students) => {
  const seen = new Set();
  return students.filter((s, idx) => {
    const key = s?._id || s?.candidateId || s?.id || `row_${idx}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// Candidate record normalization is handled by normalizeCandidateRecord in ./utils/studentAccountUtils

const StudentAccountStatus = () => {
  const [activeTab, setActiveTab] = useState("table"); // 'table' | 'analytics'
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [stats, setStats] = useState(INITIAL_STATS);
  const [activeMetricFilter, setActiveMetricFilter] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [recentLogin, setRecentLogin] = useState("");
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [createdAtOrder, setCreatedAtOrder] = useState("desc");
  const [isLoading, setIsLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const [users, setUsers] = useState([]);

  // Debounce search query to prevent typing race conditions
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [userToActOn, setUserToActOn] = useState(null);

  const mountedRef = useMountedRef();
  const statsRequestIdRef = useRef(0);
  const usersRequestIdRef = useRef(0);

  // Load account stats from backend in real-time
  const fetchStats = useCallback(async (periodParam) => {
    const requestId = ++statsRequestIdRef.current;

    try {
      const res = await getCandidateAccountStats({
        period: periodParam || "all",
      });
      if (!mountedRef.current || requestId !== statsRequestIdRef.current) {
        return;
      }
      if (res?.success && res.data) {
        const statsData = res.data.data || res.data;
        if (statsData) {
          setStats({
            totalAccountsCreated: statsData.totalAccounts ?? 0,
            accountsCreatedToday: statsData.accountsCreatedToday ?? statsData.newCandidates ?? 0,
            accountsCreatedThisMonth: statsData.accountsCreatedThisMonth ?? 0,
            accountsCreatedThisYear: statsData.accountsCreatedThisYear ?? 0,
            incompleteProfile: statsData.incompleteProfile ?? 0,
            completedProfile: statsData.completedProfile ?? statsData.completeProfile ?? 0,
          });
        }
      }
    } catch (err) {
      if (isRequestCanceled(err) || !mountedRef.current) {
        return;
      }
      console.error("Failed to load real-time candidate stats:", err);
    }
  }, [mountedRef]);

  // Fetch candidate accounts from backend with modular query builders
  const fetchUsers = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++usersRequestIdRef.current;

    if (!silent) {
      setIsLoading(true);
      setListError("");
    }
    try {
      const hasRecentLoginFilter = Boolean(recentLogin);
      const hasStateFilter = Boolean(
        sanitizeFilterVal(filters.currentState, "All States") ||
        sanitizeFilterVal(filters.birthplaceState, "All States") ||
        sanitizeFilterVal(filters.collegeState, "All States")
      );
      const needsClientRefinement = hasRecentLoginFilter || hasStateFilter;
      const fetchLimit = needsClientRefinement ? 100 : pageSize;
      const params = buildCandidateQueryParams({
        currentPage: needsClientRefinement ? 1 : currentPage,
        pageSize: fetchLimit,
        debouncedSearch,
        recentLogin,
        filters,
        activeMetricFilter,
        fromDate,
        toDate,
      });

      params.createdAtOrder = createdAtOrder;
      const res = await getCandidatesList(params);
      if (!mountedRef.current || requestId !== usersRequestIdRef.current) {
        return;
      }
      if (res?.success === false) {
        setListError(res?.message || "Failed to load student accounts");
        setUsers([]);
        setTotalCount(0);
        return;
      }

      const payload = res?.data?.data ?? res?.data;
      let rawStudents = extractRawStudents(res, payload);
      const { total, totalPages } = extractPaginationMeta(
        res,
        payload,
        rawStudents.length,
        fetchLimit
      );

      if (needsClientRefinement) {
        const BATCH_SIZE = 5;
        for (let startPage = 2; startPage <= totalPages; startPage += BATCH_SIZE) {
          if (!mountedRef.current || requestId !== usersRequestIdRef.current) {
            return;
          }
          const endPage = Math.min(totalPages, startPage + BATCH_SIZE - 1);
          const pageNumbers = Array.from(
            { length: endPage - startPage + 1 },
            (_, i) => startPage + i
          );
          const batchResponses = await Promise.all(
            pageNumbers.map((pageNum) => getCandidatesList({ ...params, page: pageNum }))
          );
          if (!mountedRef.current || requestId !== usersRequestIdRef.current) {
            return;
          }
          for (const extraRes of batchResponses) {
            if (extraRes?.success === false) {
              setListError(extraRes?.message || "Failed to load student accounts");
              setUsers([]);
              setTotalCount(0);
              return;
            }
            const extraPayload = extraRes?.data?.data ?? extraRes?.data;
            rawStudents = rawStudents.concat(extractRawStudents(extraRes, extraPayload));
          }
        }

        const uniqueStudents = deduplicateStudents(rawStudents);
        const filteredNormalized = uniqueStudents
          .filter((s) => !hasRecentLoginFilter || matchesRecentLogin(s, recentLogin))
          .map((s, idx) => normalizeCandidateRecord(s, idx, 1, uniqueStudents.length))
          .filter((u) => !hasStateFilter || matchesStudentStateFilters(u, filters));
        const startIdx = (currentPage - 1) * pageSize;
        const pageSlice = filteredNormalized
          .slice(startIdx, startIdx + pageSize)
          .map((u, idx) => ({ ...u, sNo: startIdx + idx + 1 }));
        setUsers(pageSlice);
        setTotalCount(filteredNormalized.length);
      } else {
        const normalized = rawStudents.map((s, idx) =>
          normalizeCandidateRecord(s, idx, currentPage, pageSize)
        );
        setUsers(normalized);
        setTotalCount(total);
      }
      setListError("");
    } catch (err) {
      if (isRequestCanceled(err) || !mountedRef.current || requestId !== usersRequestIdRef.current) {
        return;
      }
      console.error("Failed to load real-time students list:", err);
      setListError(err?.message || "Failed to load student accounts");
      setUsers([]);
      setTotalCount(0);
    } finally {
      if (mountedRef.current && requestId === usersRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [currentPage, pageSize, createdAtOrder, debouncedSearch, recentLogin, filters, activeMetricFilter, fromDate, toDate, mountedRef]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await fetchStats();
    })();
    return () => {
      active = false;
    };
  }, [fetchStats]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await fetchUsers();
    })();
    return () => {
      active = false;
    };
  }, [fetchUsers]);

  // Keep portal synchronized with latest candidate activity without jarring spinner flicker
  const lastSyncRef = useRef(0);
  const isSyncingRef = useRef(false);
  const refreshSilently = useCallback(() => {
    const now = Date.now();
    if (isSyncingRef.current || now - lastSyncRef.current < 3000) return;
    lastSyncRef.current = now;
    isSyncingRef.current = true;
    void Promise.all([fetchStats(), fetchUsers({ silent: true })]).finally(() => {
      isSyncingRef.current = false;
    });
  }, [fetchStats, fetchUsers]);

  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        refreshSilently();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshSilently();
      }
    }, 30000);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      clearInterval(intervalId);
    };
  }, [refreshSilently]);

  // Filter handlers
  const handleSearchChange = useCallback((value) => {
    setSearchQuery(value);
    setCurrentPage(1);
  }, []);

  const handleRecentLoginChange = useCallback((value) => {
    setRecentLogin(value);
    setCurrentPage(1);
  }, []);

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  }, []);

  const handleCreatedAtSort = useCallback(() => {
    setCreatedAtOrder((order) => order === "desc" ? "asc" : "desc");
    setCurrentPage(1);
  }, []);

  const handleFromDateChange = useCallback((val) => {
    setFromDate(val);
    setCurrentPage(1);
  }, []);

  const handleToDateChange = useCallback((val) => {
    setToDate(val);
    setCurrentPage(1);
  }, []);

  const handleSelectMetric = useCallback((metricId) => {
    setActiveMetricFilter((prev) => (prev === metricId ? null : metricId));
    setCurrentPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setRecentLogin("");
    setFilters(INITIAL_FILTERS);
    setActiveMetricFilter(null);
    setCurrentPage(1);
  }, []);

  const handleResetAll = useCallback(() => {
    handleResetFilters();
    setActiveMetricFilter(null);
    setFromDate("");
    setToDate("");
    void fetchStats();
  }, [handleResetFilters, fetchStats]);

  const handlePageChange = useCallback((newPage) => {
    setCurrentPage(newPage);
  }, []);

  const handlePageSizeChange = useCallback((newSize) => {
    setPageSize(newSize);
    setCurrentPage(1);
  }, []);

  // Export data handler (server export or fallback to live rendered candidates)
  const handleExport = useCallback(
    async (format = "csv") => {
      try {
        const params = buildCandidateQueryParams({
          currentPage: 1,
          pageSize: 100,
          debouncedSearch,
          recentLogin,
          filters,
          activeMetricFilter,
          fromDate,
          toDate,
        });
        const res = await exportCandidatesData({ ...params, format });
        if (res?.success === false) {
          toast.error(res?.message || "Failed to export candidates");
          return;
        }
        if (res?.data?.downloadUrl) {
          if (!openSafeExternalUrl(res.data.downloadUrl)) {
            toast.error("Invalid or unsafe download URL");
          }
          return;
        }

        const payload = res?.data?.data ?? res?.data;
        const rawExport = extractRawStudents(res, payload);
        const filteredRawExport = recentLogin
          ? rawExport.filter((s) => matchesRecentLogin(s, recentLogin))
          : rawExport;
        const baseExportRows = recentLogin || rawExport.length
          ? filteredRawExport.map((s, idx) => normalizeCandidateRecord(s, idx, 1, filteredRawExport.length))
          : users;
        const exportRows = baseExportRows.filter((u) => matchesStudentStateFilters(u, filters));

        const headers = [
          "S.No", "Name", "Unique ID", "Email", "Mobile No", "Gender", "Passing Year",
          "Current State", "Current City", "Birthplace State", "College State",
          "10th %", "12th %", "College Name", "Degree", "Internship Exp",
          "Full Time Exp", "Total Exp", "Looking For Role", "Opportunities",
          "Open to Work", "Last Login", "Profile %", "Status",
        ];
        const rows = exportRows.map((u, idx) => [
          idx + 1, u.name, u.uniqueId, u.email, u.mobileNo, u.gender, u.passingYear,
          u.currentState, u.currentCity, u.birthplaceState, u.collegeState,
          u.tenthPercentage, u.twelfthPercentage, u.collegeName, u.degree,
          u.internshipExp, u.fullTimeExp, u.totalExp,
          u.whichRoleLookingFor || "N/A", u.opportunities || "N/A",
          String(u.openToWork || "").toLowerCase().includes("no") || u.openToWork === false ? "No" : "Yes",
          u.lastLogin || "Never", `${u.profilePercentage ?? 0}%`, u.status,
        ]);

        const dateSlug = new Date().toISOString().slice(0, 10);
        if (format === "excel") {
          downloadExcelFile(
            headers,
            rows,
            `hireshala_candidates_${dateSlug}.xlsx`
          );
        } else {
          downloadCsvFile(
            headers,
            rows,
            `hireshala_candidates_${dateSlug}.csv`
          );
        }
      } catch (err) {
        console.error("Export error:", err);
        toast.error("Failed to export candidates");
      }
    },
    [debouncedSearch, recentLogin, filters, activeMetricFilter, users, fromDate, toDate]
  );

  // Dedicated export handler for individual metric categories
  const handleExportByMetric = useCallback(
    async (metricId, label) => {
      try {
        const todayStr = new Date().toISOString().slice(0, 10);
        const res = await exportCandidatesData({
          period: resolvePeriod(metricId),
          profileStatus: resolveProfileStatus(metricId, ""),
          startDate: fromDate || undefined,
          endDate: toDate || undefined,
        });
        if (res?.success === false) {
          toast.error(res?.message || "Failed to export candidates");
          return;
        }
        const payload = res?.data?.data ?? res?.data;
        const rawExport = extractRawStudents(res, payload);
        const exportData = rawExport.length
          ? rawExport.map((s, idx) => normalizeCandidateRecord(s, idx, 1, rawExport.length))
          : users;

        const headers = [
          "S.No", "Name", "Unique ID", "Email", "Mobile No", "Gender",
          "Passing Year", "Current State", "Current City", "Degree",
          "Profile %", "Last Login", "Status", "Created Date",
        ];
        const rows = exportData.map((u, i) => [
          i + 1, u.name || "", u.uniqueId || "", u.email || "", u.mobileNo || "",
          u.gender || "", u.passingYear || "", u.currentState || "", u.currentCity || "",
          u.degree || "", `${u.profilePercentage ?? 0}%`, u.lastLogin || "Never",
          u.status, u.createdAt || "",
        ]);
        const safeSlug = (label || metricId).toLowerCase().replace(/[^a-z0-9]+/g, "_");
        downloadCsvFile(headers, rows, `hireshala_${safeSlug}_${todayStr}.csv`);
      } catch (err) {
        console.error("Metric export error:", err);
        toast.error("Failed to export metric data");
      }
    },
    [users, fromDate, toDate]
  );

  // Add new candidate account via API
  const handleAddUser = useCallback(
    async (newUser) => {
      try {
        const parts = (newUser.name || "").trim().split(" ");
        const firstName = parts[0] || "Candidate";
        const lastName = parts.slice(1).join(" ") || "User";
        await apiCreateStudent({
          email: newUser.email,
          firstName,
          lastName,
          contactNumber: newUser.mobileNo,
          gender: newUser.gender,
        });
        toast.success(`Candidate ${newUser.name} created successfully`);
        await fetchUsers();
        await fetchStats();
      } catch (err) {
        console.error("Error creating student:", err);
        toast.error(err?.response?.data?.message || "Failed to create candidate");
      }
    },
    [fetchUsers, fetchStats]
  );

  // Derive the latest candidate record from users so Block/Unblock confirmation never reads stale status
  const liveUserToActOn = useMemo(() => {
    if (!userToActOn) return null;
    const targetKeys = [
      userToActOn.candidateId,
      userToActOn._id,
      userToActOn.id,
      userToActOn.uniqueId,
    ]
      .filter(Boolean)
      .map(String);
    return (
      users.find((u) =>
        [u.candidateId, u._id, u.id, u.uniqueId]
          .filter(Boolean)
          .map(String)
          .some((key) => targetKeys.includes(key))
      ) || userToActOn
    );
  }, [users, userToActOn]);

  // Open Block / Unblock Modal
  const handleOpenBlock = useCallback((user) => {
    setUserToActOn(user);
    setIsBlockModalOpen(true);
  }, []);

  // Confirm Block / Unblock
  const handleConfirmBlock = useCallback(
    async (userId, shouldBlock, reason, fullUser) => {
      const targetId = userId || fullUser?.candidateId || fullUser?.id || fullUser?._id;
      try {
        if (targetId) {
          const res = await apiToggleStudentStatus(targetId, { isBlocked: shouldBlock, reason });
          if (res?.success === false) {
            toast.error(
              res?.error?.message || res?.message || "Failed to update candidate status"
            );
            return;
          }
        }
        setUsers((prev) =>
          prev.map((u) => {
            if (
              String(u.id) === String(targetId) ||
              String(u._id) === String(targetId) ||
              String(u.candidateId) === String(targetId) ||
              u.uniqueId === targetId
            ) {
              return {
                ...u,
                isBlocked: shouldBlock,
                status: shouldBlock
                  ? "Blocked"
                  : u.profileCompleted
                    ? "Complete Profile"
                    : "Incomplete Profile",
              };
            }
            return u;
          })
        );
        await fetchStats();
        toast.success(
          shouldBlock
            ? "Candidate account blocked successfully"
            : "Candidate account unblocked successfully"
        );
      } catch (err) {
        console.error("Failed to update student status:", err);
        toast.error("Failed to update candidate status");
      }
    },
    [fetchStats]
  );

  // Open Delete Modal
  const handleOpenDelete = useCallback((user) => {
    setUserToActOn(user);
    setIsDeleteModalOpen(true);
  }, []);

  // Confirm Delete
  const handleConfirmDelete = useCallback(
    async (userId, fullUser) => {
      const targetId = userId || fullUser?.candidateId || fullUser?.id || fullUser?._id;
      try {
        if (targetId) {
          await apiDeleteStudent(targetId);
        }
        setUsers((prev) =>
          prev.filter(
            (u) =>
              String(u.id) !== String(targetId) &&
              String(u._id) !== String(targetId) &&
              String(u.candidateId) !== String(targetId) &&
              u.uniqueId !== targetId
          )
        );
        setTotalCount((prev) => Math.max(0, prev - 1));
        await fetchStats();
        toast.success("Candidate account deleted successfully");
      } catch (err) {
        console.error("Failed to delete candidate:", err);
        toast.error("Failed to delete candidate account");
      }
    },
    [fetchStats]
  );

  // Update candidate profile changes
  const handleUpdateUser = useCallback((updatedUser) => {
    if (!updatedUser) return;
    const updatedKeys = [
      updatedUser.candidateId,
      updatedUser._id,
      updatedUser.id,
      updatedUser.uniqueId,
    ]
      .filter(Boolean)
      .map(String);

    setUsers((prev) =>
      prev.map((u) => {
        const rowKeys = [u.candidateId, u._id, u.id, u.uniqueId]
          .filter(Boolean)
          .map(String);
        const isMatch = updatedKeys.some((key) => rowKeys.includes(key));
        if (!isMatch) return u;
        return {
          ...u,
          ...updatedUser,
          id: u.id ?? updatedUser.id,
          profilePercentage:
            updatedUser.profileCompletionPercentage ??
            updatedUser.profilePercentage ??
            u.profilePercentage,
        };
      })
    );
  }, []);

  return (
    <div className="space-y-5 font-['Inter',sans-serif]">
      {/* 1. Header with View Toggle (Table View vs Interactive Analytics) */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Student Accounts
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage registered candidates, real-time profile completion status, and visual talent analytics.
          </p>
        </div>

        {/* View Switcher: Data Table vs Interactive Analytics */}
        <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-50/80 p-1 text-xs shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("table")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
              activeTab === "table"
                ? "bg-white text-[#0A58D0] shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Accounts Table</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
              activeTab === "analytics"
                ? "bg-white text-[#0A58D0] shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Interactive Analytics</span>
          </button>
        </div>
      </div>

      {/* 2. Top 6 Metric Cards with click-to-filter & 1-click export */}
      <UserManagementStats
        stats={stats}
        activeMetric={activeMetricFilter}
        onSelectMetric={handleSelectMetric}
        onExportMetric={handleExportByMetric}
      />

      {/* 3. Conditional Tab Content: Interactive Analytics vs Data Table */}
      {activeTab === "analytics" ? (
        <Suspense fallback={null}>
          <StudentAccountsAnalytics
            period="all"
            onRefreshStats={() => { void fetchStats(); }}
          />
        </Suspense>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs flex flex-col">
          <UserManagementFilters
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            recentLogin={recentLogin}
            onRecentLoginChange={handleRecentLoginChange}
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
            tableData={users}
            fromDate={fromDate}
            onFromDateChange={handleFromDateChange}
            toDate={toDate}
            onToDateChange={handleToDateChange}
            onResetAll={handleResetAll}
            onExport={handleExport}
            onExportByMetric={handleExportByMetric}
          />

          <UserManagementTable
            users={users}
            totalCount={totalCount}
            currentPage={currentPage}
            pageSize={pageSize}
            createdAtOrder={createdAtOrder}
            onCreatedAtSort={handleCreatedAtSort}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
            isLoading={isLoading}
            error={listError}
            onBlock={handleOpenBlock}
            onDelete={handleOpenDelete}
            onUpdateUser={handleUpdateUser}
          />
        </div>
      )}

      {/* Modals: Add User, Block User, Delete User */}
      {isAddModalOpen && (
        <Suspense fallback={null}>
          <AddUserModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            onAddUser={handleAddUser}
          />
        </Suspense>
      )}

      {isBlockModalOpen && (
        <Suspense fallback={null}>
          <BlockUserModal
            isOpen={isBlockModalOpen}
            user={liveUserToActOn}
            onClose={() => {
              setIsBlockModalOpen(false);
              setUserToActOn(null);
            }}
            onConfirm={handleConfirmBlock}
          />
        </Suspense>
      )}

      {isDeleteModalOpen && (
        <Suspense fallback={null}>
          <DeleteUserModal
            isOpen={isDeleteModalOpen}
            user={liveUserToActOn}
            onClose={() => {
              setIsDeleteModalOpen(false);
              setUserToActOn(null);
            }}
            onConfirm={handleConfirmDelete}
          />
        </Suspense>
      )}
    </div>
  );
};

export default StudentAccountStatus;
