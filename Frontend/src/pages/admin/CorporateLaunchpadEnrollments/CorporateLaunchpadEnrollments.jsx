import { useState, useMemo, useCallback, useEffect, lazy, Suspense } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import LaunchpadToolbar, { LaunchpadStatusTabs } from "./components/LaunchpadToolbar";
import LaunchpadEnrollmentTable from "./components/LaunchpadEnrollmentTable";

const ViewProfileModal = lazy(() => import("./components/ViewProfileModal"));
import { JOB_ROLES } from "./data/launchpadEnrollmentsData";
import { mapBackendToStudent, formatDisplayDate } from "./data/launchpadHelpers";
import {
  getCorporateLaunchpadEnrollments,
  getCorporateLaunchpadEnrollmentProfile,
} from "../../../services/admin/corporate-launchpad-enrollments";

export default function EnrollLaunchpadProgram() {
  const [allStudents, setAllStudents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeStatus, setActiveStatus] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState("All Roles");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortConfig, setSortConfig] = useState({ key: "sNo", direction: "asc" });

  // Detail Modal state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { openRouteId, closeRouteId } = useRouteModalId("corporate-launchpad-enrollments");

  const fetchEnrollments = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoading(true);
    try {
      const enrollmentRes = await getCorporateLaunchpadEnrollments({
        page: 1,
        limit: 100,
      });

      let liveStudents = [];
      if (
        enrollmentRes?.success &&
        Array.isArray(enrollmentRes?.data?.data || enrollmentRes?.data)
      ) {
        const rawList = enrollmentRes?.data?.data || enrollmentRes?.data;
        if (rawList.length > 0) {
          liveStudents = rawList.map((item, idx) => mapBackendToStudent(item, idx));
        }
      }

      setAllStudents(liveStudents);
    } catch {
      if (!silent) setAllStudents([]);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchEnrollments();
  }, [fetchEnrollments]);

  // Dynamic counts for status pills and stats cards
  const stats = useMemo(() => {
    const counts = {
      all: allStudents.length,
      registrationCompleted: 0,
      paymentPending: 0,
      onboardingPending: 0,
      onboarded: 0,
      closed: 0,
      rejected: 0,
      refunded: 0,
    };

    allStudents.forEach((s) => {
      if (s.currentStatus === "Refunded") counts.refunded += 1;
      else if (s.currentStatus === "Closed") counts.closed += 1;
      else if (
        s.currentStatus === "Rejected / Refund Pending" ||
        s.currentStatus === "Rejected"
      )
        counts.rejected += 1;
      else if (
        s.currentStatus === "Registration Completed" ||
        s.currentStatus === "Not Approved" ||
        s.currentStatus === "Approved"
      )
        counts.registrationCompleted += 1;
      else if (
        s.currentStatus === "Approved / Payment Pending" ||
        s.currentStatus === "Approved/Payment Due" ||
        s.currentStatus === "Payment Due"
      )
        counts.paymentPending += 1;
      else if (
        s.currentStatus === "Payment Completed / Onboarding Pending" ||
        s.currentStatus === "Payment Completed"
      )
        counts.onboardingPending += 1;
      else if (s.currentStatus === "Onboarded") counts.onboarded += 1;
    });

    return counts;
  }, [allStudents]);

  // Handle Tab or Stat Card Selection
  const handleSelectStatus = useCallback((statusId) => {
    setActiveStatus(statusId);
    setCurrentPage(1);
  }, []);

  // Handle Search Input
  const handleSearchChange = useCallback((query) => {
    setSearchQuery(query);
    setCurrentPage(1);
  }, []);

  // Handle Role Selection
  const handleRoleChange = useCallback((role) => {
    setSelectedRole(role);
    setCurrentPage(1);
  }, []);

  // Handle From Date Selection
  const handleFromDateChange = useCallback((date) => {
    setFromDate(date);
    setCurrentPage(1);
  }, []);

  // Handle To Date Selection
  const handleToDateChange = useCallback((date) => {
    setToDate(date);
    setCurrentPage(1);
  }, []);

  // Clear all applied filters
  const handleClearFilters = useCallback(() => {
    setActiveStatus("All");
    setSearchQuery("");
    setSelectedRole("All Roles");
    setFromDate("");
    setToDate("");
    setCurrentPage(1);
  }, []);

  // Column Sorting
  const handleSort = useCallback((key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === "asc" ? "desc" : "asc" };
      }
      return { key, direction: "asc" };
    });
  }, []);

  // Filtered and Sorted Students
  const filteredStudents = useMemo(() => {
    let list = [...allStudents];

    // Status filter
    if (activeStatus !== "All") {
      list = list.filter((s) => {
        if (activeStatus === "Registration Completed" || activeStatus === "Not Approved") {
          return (
            s.currentStatus === "Registration Completed" ||
            s.currentStatus === "Not Approved" ||
            s.currentStatus === "Approved"
          );
        }
        if (
          activeStatus === "Approved / Payment Pending" ||
          activeStatus === "Approved/Payment Due"
        ) {
          return (
            s.currentStatus === "Approved / Payment Pending" ||
            s.currentStatus === "Approved/Payment Due" ||
            s.currentStatus === "Payment Due"
          );
        }
        if (
          activeStatus === "Payment Completed / Onboarding Pending" ||
          activeStatus === "Payment Completed"
        ) {
          return (
            s.currentStatus === "Payment Completed / Onboarding Pending" ||
            s.currentStatus === "Payment Completed"
          );
        }
        if (activeStatus === "Rejected / Refund Pending" || activeStatus === "Rejected") {
          return (
            s.currentStatus === "Rejected / Refund Pending" ||
            s.currentStatus === "Rejected"
          );
        }
        return s.currentStatus === activeStatus;
      });
    }

    // Role filter
    if (selectedRole !== "All Roles") {
      list = list.filter((s) => s.jobRole === selectedRole);
    }

    // Search query filter across all visible table fields
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((s) =>
        [
          s.uniqueId,
          s.enrollmentId,
          s.name,
          s.studentId,
          s.email,
          s.phone,
          s.jobRole,
          s.candidateType,
          s.qualification,
          s.joiningAvailability,
          s.registrationDate,
          s.approvedDate,
          s.paymentCompleteDate,
          s.paidAmount,
          s.totalAmount,
          s.latestPaymentMode,
          s.couponCode,
          s.currentStatus,
          s.lastOfflinePayment?.reference,
          s.lastOfflinePayment?.amount,
        ]
          .filter((val) => val !== undefined && val !== null && val !== "")
          .some((val) => String(val).toLowerCase().includes(q))
      );
    }

    // Bulletproof ISO YYYY-MM-DD converter
    const toIsoString = (dStr) => {
      if (!dStr || dStr === "—") return "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return dStr;
      const d = new Date(dStr);
      if (Number.isNaN(d.getTime())) return "";
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
    };

    // Date filter: From Date
    if (fromDate) {
      list = list.filter((s) => {
        const studentIso = s.registrationDateIso || toIsoString(s.registrationDate);
        return studentIso ? studentIso >= fromDate : false;
      });
    }

    // Date filter: To Date
    if (toDate) {
      list = list.filter((s) => {
        const studentIso = s.registrationDateIso || toIsoString(s.registrationDate);
        return studentIso ? studentIso <= toDate : false;
      });
    }

    // Sorting
    if (sortConfig.key) {
      list.sort((a, b) => {
        let valA = a[sortConfig.key];
        let valB = b[sortConfig.key];

        if (sortConfig.key === "paidAmount" || sortConfig.key === "totalPaid") {
          valA =
            typeof a.totalPaid === "number"
              ? a.totalPaid
              : Number.parseInt(String(valA).replace(/[^0-9]/g, ""), 10) || 0;
          valB =
            typeof b.totalPaid === "number"
              ? b.totalPaid
              : Number.parseInt(String(valB).replace(/[^0-9]/g, ""), 10) || 0;
        }

        if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
        if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    return list;
  }, [
    allStudents,
    activeStatus,
    selectedRole,
    searchQuery,
    fromDate,
    toDate,
    sortConfig,
  ]);

  // Paginated chunk
  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, currentPage, pageSize]);

  const availableRoles = useMemo(() => {
    const roleSet = new Set(JOB_ROLES);
    allStudents.forEach((s) => {
      if (s.jobRole && s.jobRole !== "—") roleSet.add(s.jobRole);
    });
    return Array.from(roleSet);
  }, [allStudents]);

  // Open Details View with live profile lookup if available
  const handleViewStudent = async (student) => {
    setSelectedStudent(student);
    setIsModalOpen(true);
    openRouteId(student?.enrollmentId || student?.id);
    if (student.enrollmentId && !String(student.enrollmentId).startsWith("HLCP")) {
      try {
        const res = await getCorporateLaunchpadEnrollmentProfile(student.enrollmentId);
        if (res.success && res.data) {
          const profileData = res.data?.data || res.data;
          setSelectedStudent((prev) => {
            const mapped = mapBackendToStudent(
              profileData,
              (prev?.sNo || 1) - 1
            );
            return {
              ...prev,
              ...mapped,
              id: prev?.id || mapped.id,
            };
          });
        }
      } catch {
        // Fallback to local student object
      }
    }
  };

  const handleExportCsv = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!filteredStudents.length) {
      toast.error("No launchpad enrollments to export");
      return;
    }
    const headers = [
      "S.No",
      "Enrollment ID",
      "Name",
      "Student ID",
      "Email",
      "Phone",
      "Job Role",
      "Candidate Type",
      "Qualification / Course",
      "Joining Availability",
      "Registration Date",
      "Approved Date",
      "Total Paid",
      "Total Fee",
      "Remaining Due",
      "Last Offline Payment",
      "Last Payment Date",
      "Last Payment Transaction ID",
      "Payment Mode",
      "Coupon Code",
      "Discount Amount",
      "Payment Complete Date",
      "Current Status",
      "Rejection Reason",
      "Refunded Date",
    ];
    const rows = filteredStudents.map((s, idx) => [
      idx + 1,
      s.uniqueId || s.enrollmentId || "",
      s.fullName || s.name || "",
      s.studentId || "",
      s.email || "",
      s.phone || "",
      s.jobRole || "",
      s.candidateType || "—",
      s.qualification && s.qualification !== "—" ? s.qualification : s.branchQualification || "—",
      s.joiningAvailability || "—",
      s.registrationDate || "—",
      s.approvedDate || "—",
      s.totalPaid ?? 1000,
      s.totalFee ?? 120000,
      s.remainingDue ?? 119000,
      s.lastOfflinePayment ? s.lastOfflinePayment.amount : "—",
      s.lastOfflinePayment ? formatDisplayDate(s.lastOfflinePayment.date) : "—",
      s.lastOfflinePayment?.reference || "—",
      s.latestPaymentMode || "Portal Online",
      s.couponCode || "—",
      s.discountAmount || 0,
      s.paymentCompleteDate || "—",
      s.currentStatus || "",
      s.rejectionReason || "—",
      s.refundedDate || "—",
    ]);
    exportToCsv("corporate-launchpad-enrollments", headers, rows);
    toast.success("Launchpad enrollments exported successfully");
  }, [filteredStudents]);

  if (isLoading) {
    return (
      <div className="flex min-h-90 items-center justify-center text-sm text-slate-500">
        Loading Corporate Launchpad enrollments...
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-12 animate-in fade-in duration-300">
      <div className={isModalOpen ? "hidden" : "space-y-6"}>
        {/* Quick Status Pill Tabs Row (sitting on page background above table card) */}
        <LaunchpadStatusTabs
          activeStatus={activeStatus}
          onSelectStatus={handleSelectStatus}
          stats={stats}
        />

        {/* 4. Main Table Card Container */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-visible flex flex-col">
          {/* Search & Filter Bar */}
          <div className="p-4 sm:p-5 border-b border-slate-100">
            <LaunchpadToolbar
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              activeStatus={activeStatus}
              onSelectStatus={handleSelectStatus}
              selectedRole={selectedRole}
              onRoleChange={handleRoleChange}
              roles={availableRoles}
              fromDate={fromDate}
              onFromDateChange={handleFromDateChange}
              toDate={toDate}
              onToDateChange={handleToDateChange}
              onClearFilters={handleClearFilters}
              onExport={handleExportCsv}
            />
          </div>

          {/* Student Enrollment Table */}
          <LaunchpadEnrollmentTable
            students={paginatedStudents}
            totalCount={filteredStudents.length}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            onViewStudent={handleViewStudent}
            sortConfig={sortConfig}
            onSort={handleSort}
          />
        </div>
      </div>

      {/* 5. View Candidate Profile & Offline Payment Entry Page */}
      {isModalOpen && (
        <Suspense fallback={null}>
          <ViewProfileModal
            key={`${selectedStudent?.enrollmentId || selectedStudent?.id || "none"}-${isModalOpen}`}
            isOpen={isModalOpen}
            onClose={() => {
              setIsModalOpen(false);
              setSelectedStudent(null);
              closeRouteId();
            }}
            student={selectedStudent}
            onUpdateStudent={(updatedStudent) => {
              setAllStudents((prev) =>
                prev.map((s) =>
                  s.id === updatedStudent.id || s.enrollmentId === updatedStudent.enrollmentId
                    ? updatedStudent
                    : s
                )
              );
              setSelectedStudent(updatedStudent);
            }}
            onRefresh={() => { void fetchEnrollments({ silent: true }); }}
          />
        </Suspense>
      )}
    </div>
  );
}
