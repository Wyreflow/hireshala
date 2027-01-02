import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import EnrollFilterTabs from "./Components/EnrollFilterTabs";
import EnrollTableToolbar from "./Components/EnrollTableToolbar";
import EnrollInternshipTable from "./Components/EnrollInternshipTable";
import CandidateDetailModal from "./Components/CandidateDetailModal";
import { resolveEnrolledPaymentInfo } from "./utils/enrollmentDateUtils";
import {
  getInternshipEnrollments,
  getInternshipEnrollmentStats,
  getInternshipEnrollmentProfile,
  updateInternshipEnrollmentStatus,
} from "../../../services/admin/internship-program-enrollments";

const CLOSED_STATUSES = new Set(["SELECTED", "REJECTED", "REFUND", "COMPLETED"]);

const isClosedStatus = (status) =>
  CLOSED_STATUSES.has(String(status || "").toUpperCase());

// Helper date parser (normalizes both YYYY-MM-DD and DD Mon YYYY strings to local timestamps)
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

const resolveStudentsList = (payload) => {
  if (Array.isArray(payload?.students)) return payload.students;
  if (Array.isArray(payload)) return payload;
  return [];
};

const getTimeCycleSortValue = (candidate) => {
  if (isClosedStatus(candidate?.status)) return Number.MAX_SAFE_INTEGER;
  const rawRemaining = candidate?.remainingDays;
  if (
    rawRemaining !== null &&
    rawRemaining !== undefined &&
    rawRemaining !== "" &&
    typeof rawRemaining !== "boolean" &&
    Number.isFinite(Number(rawRemaining))
  ) {
    return Number(rawRemaining);
  }
  const num = Number.parseInt(candidate?.timeCycle, 10);
  if (Number.isNaN(num)) return Number.MAX_SAFE_INTEGER - 1;
  return num;
};

const resolveSortValue = (candidate, key) => {
  if (key === "enrollmentDate") {
    return (
      parseDateToTime(
        candidate.paymentDate ||
          candidate.createdAt ||
          candidate.paymentCompletedDate ||
          candidate[key]
      ) || 0
    );
  }
  if (key === "joiningDate") {
    return (
      parseDateToTime(candidate.startedAt || candidate.joiningDate) || 0
    );
  }
  if (key === "internshipStartDate") {
    return parseDateToTime(candidate.internshipStartDate) || 0;
  }
  if (key === "internshipEndDate") {
    return (
      parseDateToTime(candidate.internshipEndDate || candidate.endDate) || 0
    );
  }
  if (key === "timeCycle") {
    return getTimeCycleSortValue(candidate);
  }
  if (key === "sNo" || key === "id") {
    return Number(candidate[key]) || 0;
  }
  if (key === "studentId") {
    return String(candidate.studentId || candidate.uniqueId || "").toLowerCase();
  }
  if (key === "enrollmentId") {
    return String(candidate.enrollmentId || "").toLowerCase();
  }
  if (key === "amountPaid" || key === "discountAmount") {
    const rawVal = candidate[key];
    if (
      rawVal === null ||
      rawVal === undefined ||
      rawVal === "" ||
      typeof rawVal === "boolean" ||
      !Number.isFinite(Number(rawVal))
    ) {
      return -1;
    }
    return Number(rawVal);
  }
  if (key === "couponCode") {
    return String(candidate.couponCode || "").toLowerCase();
  }
  const raw = candidate[key] ?? "";
  if (typeof raw === "string") {
    return raw.toLowerCase();
  }
  return raw;
};

const compareByColumn = (a, b, sortConfig) => {
  const aVal = resolveSortValue(a, sortConfig.key);
  const bVal = resolveSortValue(b, sortConfig.key);
  if (aVal === bVal) return 0;
  const order = aVal < bVal ? -1 : 1;
  return sortConfig.direction === "asc" ? order : -order;
};

const compareByTimeCycleOldest = (a, b) => {
  const isClosedA = isClosedStatus(a.status);
  const isClosedB = isClosedStatus(b.status);

  if (isClosedA !== isClosedB) {
    return isClosedA ? 1 : -1;
  }

  if (!isClosedA && !isClosedB) {
    const daysA = getTimeCycleSortValue(a);
    const daysB = getTimeCycleSortValue(b);
    if (daysA !== daysB) {
      return daysA - daysB;
    }
  }

  const timeA = parseDateToTime(a.enrollmentDate) || 0;
  const timeB = parseDateToTime(b.enrollmentDate) || 0;
  return timeA - timeB;
};

const compareByDateDesc = (a, b) => {
  const timeA = parseDateToTime(a.enrollmentDate) || 0;
  const timeB = parseDateToTime(b.enrollmentDate) || 0;
  return timeB - timeA;
};

const sortCandidatesList = (candidates, sortConfig, timeCycle) => {
  const result = [...candidates];
  if (sortConfig.key) {
    return result.sort((a, b) => compareByColumn(a, b, sortConfig));
  }
  if (timeCycle === "Oldest") {
    return result.sort(compareByTimeCycleOldest);
  }
  return result.sort(compareByDateDesc);
};

const mergeCandidateProfile = (prev, profileData) => {
  const formatted = profileData.formatted || {};
  let resolvedFeePaid = prev?.feePaid ?? null;
  if (formatted.feePaid !== undefined) {
    resolvedFeePaid = formatted.feePaid;
  }

  let resolvedStatus = prev?.status;
  if (formatted.status) {
    resolvedStatus = formatted.status;
  } else if (profileData.status) {
    resolvedStatus = profileData.status;
  }

  return {
    ...prev,
    ...profileData,
    ...formatted,
    id: profileData._id || prev?.id,
    status: resolvedStatus,
    feePaid: resolvedFeePaid,
  };
};

const applyCandidateStatusUpdate = (list, id, status, rawStatus, extraData = {}) =>
  list.map((c) => {
    const isMatch = c.id === id || c._id === id || c.uniqueId === id;
    if (!isMatch) return c;
    return { ...c, status, rawStatus, ...extraData };
  });

const formatExportRow = (candidate, index, currentPage, rowsPerPage) => {
  const cycleValue = isClosedStatus(candidate.status)
    ? "Close"
    : candidate.timeCycle || "—";
  const enrolledPayment = resolveEnrolledPaymentInfo(candidate).timestamp;
  const formatCsvInr = (val) =>
    val !== null &&
    val !== undefined &&
    val !== "" &&
    typeof val !== "boolean" &&
    Number.isFinite(Number(val))
      ? `₹${Number(val).toLocaleString("en-IN")}`
      : "—";

  return [
    (currentPage - 1) * rowsPerPage + index + 1,
    candidate.enrollmentId || "",
    candidate.name || "",
    candidate.studentId || candidate.uniqueId || "",
    candidate.email || "",
    candidate.mobile || candidate.phone || "",
    enrolledPayment === "—" ? "" : enrolledPayment,
    formatCsvInr(candidate.amountPaid),
    candidate.couponCode ? String(candidate.couponCode).trim() : "—",
    formatCsvInr(candidate.discountAmount),
    cycleValue,
    candidate.selectedProfile || "",
    candidate.qualification || candidate.course || "",
    candidate.joiningAvailability || candidate.joining || "",
    candidate.status || "",
  ];
};

export default function EnrollInternshipProgram() {
  const [candidates, setCandidates] = useState([]);
  const [statsData, setStatsData] = useState(null);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Filter states
  const [activeTab, setActiveTab] = useState("All");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timeCycle, setTimeCycle] = useState("Newest");

  // Table state
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  // Modal state
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId("internship-program-enrollments");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const fetchSeqRef = useRef(0);

  // Fetch Dashboard Statistics
  const fetchStats = useCallback(async () => {
    try {
      const res = await getInternshipEnrollmentStats();
      if (res?.success) {
        setStatsData(res.data?.data || res.data);
      }
    } catch {
      // Keep existing stats on failure
    }
  }, []);

  // Fetch Paginated Enrollments
  const fetchEnrollments = useCallback(async ({ silent = false } = {}) => {
    const requestSeq = ++fetchSeqRef.current;
    if (!silent) {
      setIsLoading(true);
    }
    try {
      const params = {
        page: currentPage,
        limit: rowsPerPage,
      };

      if (search.trim()) {
        params.search = search.trim();
      }

      if (activeTab !== "All") {
        params.status = activeTab.toUpperCase();
      }

      if (startDate) {
        params.startDate = startDate;
      }

      if (endDate) {
        params.endDate = endDate;
      }

      const res = await getInternshipEnrollments(params);
      if (requestSeq !== fetchSeqRef.current) return;
      if (res?.success) {
        const payload = res.data?.data || res.data || {};
        const studentsList = resolveStudentsList(payload);
        const serverTotal = payload.pagination?.totalRecords;
        setCandidates(studentsList);
        setTotalRecords(serverTotal === undefined ? studentsList.length : serverTotal);
      } else {
        setCandidates([]);
        setTotalRecords(0);
      }
    } catch (err) {
      if (requestSeq !== fetchSeqRef.current) return;
      setCandidates([]);
      setTotalRecords(0);
      toast.error(err?.message || "Failed to fetch enrollments");
    } finally {
      if (!silent && requestSeq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [currentPage, rowsPerPage, search, activeTab, startDate, endDate]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    if (!search.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void fetchEnrollments();
      return undefined;
    }
    const timer = setTimeout(() => {
      void fetchEnrollments();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchEnrollments, search]);

  // Tab counts for all 6 statuses + All
  const tabCounts = useMemo(() => {
    return {
      All: statsData?.totalCandidates ?? 0,
      Selected: statsData?.byStatus?.SELECTED ?? statsData?.selectedInternships ?? 0,
      Pending: statsData?.byStatus?.PENDING ?? statsData?.pendingInternships ?? 0,
      Ongoing: statsData?.byStatus?.ONGOING ?? 0,
      Running: statsData?.byStatus?.RUNNING ?? 0,
      Completed: statsData?.byStatus?.COMPLETED ?? statsData?.completedInternships ?? 0,
      Rejected: statsData?.byStatus?.REJECTED ?? statsData?.rejectedInternships ?? 0,
      Refund: statsData?.byStatus?.REFUND ?? statsData?.refundInternships ?? 0,
    };
  }, [statsData]);

  // Sorted dataset for current view (server handles date and status filtering)
  const sortedCandidates = useMemo(
    () => sortCandidatesList(candidates, sortConfig, timeCycle),
    [candidates, sortConfig, timeCycle]
  );

  // Handlers
  const handleSort = useCallback((key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  }, []);

  const handleTabChange = useCallback((tabId) => {
    setActiveTab(tabId);
    setCurrentPage(1);
  }, []);

  const handleView = useCallback(async (candidate) => {
    setSelectedCandidate(candidate);
    setIsModalOpen(true);

    const enrollmentId = candidate.id || candidate._id;
    openRouteId(enrollmentId);
    if (!enrollmentId) return;

    try {
      const res = await getInternshipEnrollmentProfile(enrollmentId);
      const profileData = res?.success ? res.data?.data || res.data : null;
      if (profileData) {
        setSelectedCandidate((prev) => mergeCandidateProfile(prev, profileData));
      }
    } catch {
      // Fallback gracefully to list candidate row data already set
    }
  }, [openRouteId]);

  const [pendingStatusUpdate, setPendingStatusUpdate] = useState(null);

  const executeUpdateStatus = useCallback(
    async (id, nextStatus, extraData = {}) => {
      if (!id) return;
      const previousCandidate = selectedCandidate;
      const upperStatus = String(nextStatus).toUpperCase();

      // Safe optimistic update
      setCandidates((prev) =>
        applyCandidateStatusUpdate(prev, id, nextStatus, upperStatus, extraData)
      );
      setSelectedCandidate((prev) =>
        prev ? { ...prev, status: nextStatus, rawStatus: upperStatus, ...extraData } : null
      );

      setIsUpdatingStatus(true);
      try {
        const hasExtraData =
          extraData && typeof extraData === "object" && Object.keys(extraData).length > 0;
        const res = hasExtraData
          ? await updateInternshipEnrollmentStatus(id, upperStatus, extraData)
          : await updateInternshipEnrollmentStatus(id, upperStatus);
        if (!res?.success) {
          throw new Error(res?.message || "Failed to update enrollment status");
        }
        const updatedDoc = res?.data?.data || res?.data || {};
        const serverTimestamps = {
          ...(updatedDoc.acceptedAt ? { acceptedAt: updatedDoc.acceptedAt } : {}),
          ...(updatedDoc.startedAt ? { startedAt: updatedDoc.startedAt } : {}),
          ...(updatedDoc.completedAt ? { completedAt: updatedDoc.completedAt } : {}),
          ...(updatedDoc.rejectedAt ? { rejectedAt: updatedDoc.rejectedAt } : {}),
          ...(updatedDoc.refundedAt ? { refundedAt: updatedDoc.refundedAt } : {}),
        };
        if (Object.keys(serverTimestamps).length > 0) {
          setCandidates((prev) =>
            applyCandidateStatusUpdate(prev, id, nextStatus, upperStatus, serverTimestamps)
          );
          setSelectedCandidate((prev) =>
            prev ? { ...prev, ...serverTimestamps } : null
          );
        }
        toast.success(`Enrollment status updated to ${nextStatus} successfully`);
        void fetchStats();
        void fetchEnrollments({ silent: true });
      } catch (err) {
        // Rollback on failure
        setCandidates((prev) =>
          applyCandidateStatusUpdate(
            prev,
            id,
            previousCandidate?.status,
            previousCandidate?.rawStatus
          )
        );
        setSelectedCandidate(previousCandidate);
        toast.error(err?.message || "Failed to update enrollment status");
      } finally {
        setIsUpdatingStatus(false);
      }
    },
    [selectedCandidate, fetchStats, fetchEnrollments]
  );

  const handleUpdateStatus = useCallback((id, nextStatus, extraData) => {
    if (!id) return;
    setPendingStatusUpdate({ id, nextStatus, extraData });
  }, []);

  const handleConfirmUpdateStatus = useCallback(async () => {
    if (!pendingStatusUpdate) return;
    await executeUpdateStatus(
      pendingStatusUpdate.id,
      pendingStatusUpdate.nextStatus,
      pendingStatusUpdate.extraData
    );
    setPendingStatusUpdate(null);
  }, [pendingStatusUpdate, executeUpdateStatus]);

  const handleResetFilters = useCallback(() => {
    setActiveTab("All");
    setSearch("");
    setStartDate("");
    setEndDate("");
    setTimeCycle("Newest");
    setRowsPerPage(5);
    setCurrentPage(1);
    setSortConfig({ key: null, direction: "asc" });
  }, []);

  const handleRowsPerPageChange = useCallback((newSize) => {
    setRowsPerPage(Number(newSize));
    setCurrentPage(1);
  }, []);

  const handleExport = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!sortedCandidates.length) {
      toast.error("No enrollments to export");
      return;
    }

    const headers = [
      "S.No.",
      "Enrollment ID",
      "Name",
      "Student ID",
      "Email ID",
      "Mobile No.",
      "Enrolled / Payment",
      "Amount Paid",
      "Coupon Code Used",
      "Discount Applied",
      "Time Cycle",
      "Role",
      "Qualification",
      "Joining",
      "Status",
    ];

    const rows = sortedCandidates.map((c, idx) =>
      formatExportRow(c, idx, currentPage, rowsPerPage)
    );

    exportToCsv(
      `enroll-internship-program-${new Date().toISOString().split("T")[0]}.csv`,
      headers,
      rows
    );
    toast.success("Enrollments exported successfully");
  }, [sortedCandidates, currentPage, rowsPerPage]);

  return (
    <div className="w-full space-y-5 pb-10">


      {/* ================= FILTER TABS BAR ================= */}
      <EnrollFilterTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        counts={tabCounts}
      />

      {/* ================= MAIN TABLE CARD ================= */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-2xs">
        {/* TOOLBAR */}
        <EnrollTableToolbar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setCurrentPage(1);
          }}
          startDate={startDate}
          endDate={endDate}
          onDateChange={(s, e) => {
            setStartDate(s);
            setEndDate(e);
            setCurrentPage(1);
          }}
          timeCycle={timeCycle}
          onTimeCycleChange={(val) => {
            setTimeCycle(val);
            setSortConfig({ key: null, direction: "asc" });
            setCurrentPage(1);
          }}
          onReset={handleResetFilters}
          onExport={handleExport}
        />

        {/* CANDIDATES DATA TABLE */}
        <EnrollInternshipTable
          candidates={sortedCandidates}
          onView={handleView}
          sortConfig={sortConfig}
          onSort={handleSort}
          currentPage={currentPage}
          totalItems={totalRecords}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={handleRowsPerPageChange}
          isLoading={isLoading}
        />
      </div>

      {/* ================= CANDIDATE DETAIL MODAL ================= */}
      <CandidateDetailModal
        candidate={selectedCandidate}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          closeRouteId();
        }}
        onUpdateStatus={handleUpdateStatus}
        isUpdating={isUpdatingStatus}
      />

      <ConfirmModal
        isOpen={Boolean(pendingStatusUpdate)}
        onClose={() => setPendingStatusUpdate(null)}
        onConfirm={handleConfirmUpdateStatus}
        isLoading={isUpdatingStatus}
        variant={
          ["REFUND", "REJECTED"].includes(
            String(pendingStatusUpdate?.nextStatus || "").toUpperCase()
          )
            ? "danger"
            : "primary"
        }
        title="Confirm Status Change"
        message={
          pendingStatusUpdate
            ? `Are you sure you want to update this enrollment status to "${pendingStatusUpdate.nextStatus}"?`
            : ""
        }
        confirmLabel="Update Status"
      />
    </div>
  );
}
