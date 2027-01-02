import { useState, useMemo, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import StatsCards from "./components/StatsCards";
import FilterTabs from "./components/FilterTabs";
import FiltersBar from "./components/FiltersBar";
import EnrollmentsTable from "./components/EnrollmentsTable";
import ViewEnrollmentModal from "./components/ViewEnrollmentModal";
import { getCareerSupportEnrollments } from "../../../services/admin/career-support-enrollments";
import {
  formatStudentIdValue,
  resolveStudentDisplayId,
} from "../StudentAccounts/utils/studentAccountUtils";

const EMPTY_STATS = { totalEnrollments: 0, today: 0, thisMonth: 0, thisYear: 0 };

const formatCount = (value) => Number(value || 0).toLocaleString("en-IN");

// The time of a stored date, or null when the enrollment has none.
const timeOfIso = (iso) => {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? null : time;
};

// The time of a date typed or picked in the filters ("2026-12-01"), start or end of that day.
const parseDateToTime = (dateStr, isEndOfDay = false) => {
  if (!dateStr) return null;
  if (typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return isEndOfDay
      ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime()
      : new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return isEndOfDay
    ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
    : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
};

// Is the enrollment's date inside the chosen range? With no range chosen, everything is.
const withinRange = (iso, startValue, endValue) => {
  if (!startValue && !endValue) return true;

  const time = timeOfIso(iso);
  if (time === null) return false;

  const start = parseDateToTime(startValue, false);
  const end = parseDateToTime(endValue, true);
  if (start !== null && time < start) return false;
  if (end !== null && time > end) return false;
  return true;
};

const TAB_PLANS = ["1 Month", "3 Months", "6 Months", "1 Year"];

const getEnrollmentYear = (item) => {
  const rawDate = item.enrolledAt || item.enrollmentDate;
  if (rawDate) {
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.getFullYear();
    }
  }
  return new Date().getFullYear();
};

/**
 * Generates sequential frontend Enrollment IDs (`SE-YYYY-NN`) per year
 * in chronological order when the backend omits `enrollmentId`.
 */
const buildEnrollmentIds = (items) => {
  const generatedIds = new Array(items.length);
  const missingEntries = items
    .map((item, index) => ({
      item,
      index,
      year: getEnrollmentYear(item),
      time: timeOfIso(item.enrolledAt) ?? timeOfIso(item.enrollmentDate) ?? 0,
    }))
    .filter(({ item }) => !String(item.enrollmentId || "").trim());

  missingEntries.sort((a, b) => a.time - b.time || a.index - b.index);

  const yearCounters = new Map();
  for (const entry of missingEntries) {
    const nextSeq = (yearCounters.get(entry.year) || 0) + 1;
    yearCounters.set(entry.year, nextSeq);
    generatedIds[entry.index] = `SE-${entry.year}-${String(nextSeq).padStart(2, "0")}`;
  }

  return generatedIds;
};

export default function CareerSupport() {
  const [enrollments, setEnrollments] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Filter states
  const [activeTab, setActiveTab] = useState("All");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [enrollmentStartDate, setEnrollmentStartDate] = useState("");
  const [enrollmentEndDate, setEnrollmentEndDate] = useState("");
  const [expiryStartDate, setExpiryStartDate] = useState("");
  const [expiryEndDate, setExpiryEndDate] = useState("");

  // Table state: Sorting & Pagination
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage , setRowsPerPage] = useState(5);

  // Modal state
  const [selectedEnrollment, setSelectedEnrollment] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId("career-support-enrollments");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Asks the server for the enrollments. Gives back the data, or the reason it failed.
  const fetchEnrollments = useCallback(async () => {
    const result = await getCareerSupportEnrollments();
    const data = result?.data?.data;

    if (result?.success && data) {
      const rawEnrollments = data.enrollments || [];
      const generatedEnrollmentIds = buildEnrollmentIds(rawEnrollments);
      const normalizedEnrollments = rawEnrollments.map((item, index) => ({
        ...item,
        enrollmentId: String(item.enrollmentId || "").trim() || generatedEnrollmentIds[index] || "",
        studentId: resolveStudentDisplayId(item) || formatStudentIdValue(item.uniqueId) || "",
      }));
      return { ok: true, enrollments: normalizedEnrollments, stats: data.stats || EMPTY_STATS };
    }
    return { ok: false, message: result?.message || "Could not load the enrollments." };
  }, []);

  const applyResult = useCallback((result) => {
    if (result.ok) {
      setEnrollments(result.enrollments);
      setStats(result.stats);
      setLoadError("");
    } else {
      setLoadError(result.message);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    const run = () => {
      void fetchEnrollments().then((result) => {
        if (active) applyResult(result);
      });
    };

    run();

    // A student who enrolls while this tab is in the background shows up when you come back.
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchEnrollments, applyResult]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    applyResult(await fetchEnrollments());
    setIsRefreshing(false);
  }, [fetchEnrollments, applyResult]);

  // The four cards at the top, from the server's totals.
  const statCards = useMemo(
    () => [
      { id: "total", label: "Total Enrollments", value: formatCount(stats.totalEnrollments) },
      { id: "today", label: "Enrolled Today", value: formatCount(stats.today) },
      { id: "month", label: "Enrolled This Month", value: formatCount(stats.thisMonth) },
      { id: "year", label: "Enrolled This Year", value: formatCount(stats.thisYear) },
    ],
    [stats]
  );

  // How many enrollments each tab holds, counted from every enrollment.
  const tabCounts = useMemo(() => {
    const counts = { All: enrollments.length, Active: 0, Expired: 0 };
    TAB_PLANS.forEach((plan) => {
      counts[plan] = 0;
    });

    enrollments.forEach((item) => {
      if (item.status === "Active") counts.Active += 1;
      if (item.status === "Expired") counts.Expired += 1;
      if (item.subscriptionPlan in counts) counts[item.subscriptionPlan] += 1;
    });

    return counts;
  }, [enrollments]);

  // Filtered dataset
  const filteredEnrollments = useMemo(() => {
    return enrollments.filter((item) => {
      // 1. Tab filter
      if (TAB_PLANS.includes(activeTab) && item.subscriptionPlan !== activeTab) return false;
      if (activeTab === "Active" && item.status !== "Active") return false;
      if (activeTab === "Expired" && item.status !== "Expired") return false;

      // 2. Status dropdown filter
      if (statusFilter !== "All Status" && item.status !== statusFilter) {
        return false;
      }

      // 3. Search query filter
      if (search.trim()) {
        const query = search.toLowerCase().trim();
        const matches = [
          item.name,
          item.enrollmentId,
          item.uniqueId,
          item.studentId,
          item.email,
          item.mobile,
          item.candidateType,
          item.qualification,
          item.preferredDomain,
          item.careerStatus,
          item.supportNeeded,
          item.preferredContactMethod,
        ].some((value) =>
          value?.toLowerCase().includes(query)
        );
        if (!matches) return false;
      }

      // 4. Enrollment Date Range, and 5. Expiry Date Range
      if (!withinRange(item.enrolledAt, enrollmentStartDate, enrollmentEndDate)) return false;
      if (!withinRange(item.expiresAt, expiryStartDate, expiryEndDate)) return false;

      return true;
    });
  }, [
    enrollments,
    activeTab,
    statusFilter,
    search,
    enrollmentStartDate,
    enrollmentEndDate,
    expiryStartDate,
    expiryEndDate,
  ]);

  // Sorted dataset
  const sortedEnrollments = useMemo(() => {
    if (!sortConfig.key) return filteredEnrollments;

    const direction = sortConfig.direction === "asc" ? 1 : -1;

    // S.No. is the order the list arrives in, so sorting by it just flips that order.
    if (sortConfig.key === "sNo") {
      return direction === 1 ? filteredEnrollments : [...filteredEnrollments].reverse();
    }

    const valueOf = (item) => {
      if (sortConfig.key === "enrollmentDate") return timeOfIso(item.enrolledAt) ?? 0;
      if (sortConfig.key === "expiryDate") return timeOfIso(item.expiresAt) ?? 0;
      if (sortConfig.key === "enrollmentId") {
        return String(item.enrollmentId || "").toLowerCase();
      }
      if (sortConfig.key === "studentId") {
        return String(item.studentId || item.uniqueId || "").toLowerCase();
      }
      return String(item[sortConfig.key] ?? "").toLowerCase();
    };

    return [...filteredEnrollments].sort((a, b) => {
      const aVal = valueOf(a);
      const bVal = valueOf(b);
      if (aVal < bVal) return -1 * direction;
      if (aVal > bVal) return 1 * direction;
      return 0;
    });
  }, [filteredEnrollments, sortConfig]);

  // Paginated records
  const paginatedEnrollments = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage;
    return sortedEnrollments.slice(startIndex, startIndex + rowsPerPage);
  }, [sortedEnrollments, currentPage, rowsPerPage]);

  const handleRowsPerPageChange = useCallback((newSize) => {
  setRowsPerPage(Number(newSize));
  setCurrentPage(1);
}, []);

  // Handle Sort Toggle
  const handleSort = useCallback((key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return {
          key,
          direction: prev.direction === "asc" ? "desc" : "asc",
        };
      }
      return { key, direction: "asc" };
    });
  }, []);

  // Handle Reset Filters
  const handleResetFilters = useCallback(() => {
    setRowsPerPage(5);
    setActiveTab("All");
    setSearch("");
    setStatusFilter("All Status");
    setEnrollmentStartDate("");
    setEnrollmentEndDate("");
    setExpiryStartDate("");
    setExpiryEndDate("");
    setCurrentPage(1);
    setSortConfig({ key: null, direction: "asc" });
  }, []);

  // Handle Tab Change
  const handleTabChange = useCallback((tabId) => {
    setActiveTab(tabId);
    setCurrentPage(1);
  }, []);

  // Handle Open View Modal
  const handleView = useCallback((enrollment) => {
    setSelectedEnrollment(enrollment);
    setIsModalOpen(true);
    openRouteId(enrollment?.id || enrollment?._id || enrollment?.enrollmentId);
  }, [openRouteId]);

  // Handle CSV Export
  const handleExport = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!sortedEnrollments.length) return;

    const headers = [
      "S.No.",
      "Enrollment ID",
      "Name",
      "Student ID",
      "Email ID",
      "Mobile No.",
      "Candidate Type",
      "Qualification",
      "Preferred Domain",
      "Career Status",
      "Support Needed",
      "Contact Method",
      "Career Goals",
      "Subscription Plan",
      "Enrollment Date",
      "Expiry Date",
      "Status",
    ];

    const rows = sortedEnrollments.map((item, idx) => [
      idx + 1,
      item.enrollmentId || "",
      item.name,
      item.studentId || item.uniqueId || "",
      item.email,
      item.mobile,
      item.candidateType || "—",
      item.qualification || "—",
      item.preferredDomain || "—",
      item.careerStatus || "—",
      item.supportNeeded || "—",
      item.preferredContactMethod || "—",
      item.goalsAndChallenges || "—",
      item.subscriptionPlan,
      item.enrollmentDate,
      item.expiryDate,
      item.status,
    ]);

    exportToCsv(
      `career-support-enrollments-${new Date().toISOString().split("T")[0]}.csv`,
      headers,
      rows
    );
  }, [sortedEnrollments]);

  if (isLoading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500 font-['Inter',sans-serif]">
        Loading career support enrollments...
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif]">
      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="self-start rounded-lg border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* ================= 4 STAT CARDS ================= */}
      <StatsCards stats={statCards} />

      {/* ================= FILTER TABS BAR ================= */}
      <FilterTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        counts={tabCounts}
      />

      {/* ================= MAIN TABLE CARD ================= */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-2xs">
        {/* CONTROLS BAR: SEARCH, DATES, STATUS, RESET, EXPORT */}
        <FiltersBar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setCurrentPage(1);
          }}
          statusFilter={statusFilter}
          onStatusChange={(val) => {
            setStatusFilter(val);
            setCurrentPage(1);
          }}
          enrollmentStartDate={enrollmentStartDate}
          enrollmentEndDate={enrollmentEndDate}
          onEnrollmentDateChange={(start, end) => {
            setEnrollmentStartDate(start);
            setEnrollmentEndDate(end);
            setCurrentPage(1);
          }}
          expiryStartDate={expiryStartDate}
          expiryEndDate={expiryEndDate}
          onExpiryDateChange={(start, end) => {
            setExpiryStartDate(start);
            setExpiryEndDate(end);
            setCurrentPage(1);
          }}
          onResetFilters={handleResetFilters}
          onExport={handleExport}
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />

        {/* ENROLLMENTS DATA TABLE */}
        <EnrollmentsTable
          enrollments={paginatedEnrollments}
          onView={handleView}
          sortConfig={sortConfig}
          onSort={handleSort}
          currentPage={currentPage}
          totalItems={sortedEnrollments.length}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={handleRowsPerPageChange}
          emptyMessage={
            enrollments.length === 0
              ? "No student has enrolled in a Career Support plan yet."
              : "No enrollments found matching your criteria."
          }
        />
      </div>

      {/* ================= VIEW ENROLLMENT DETAIL MODAL ================= */}
      <ViewEnrollmentModal
        isOpen={isModalOpen}
        enrollment={selectedEnrollment}
        onClose={() => {
          setIsModalOpen(false);
          closeRouteId();
        }}
      />
    </div>
  );
}
