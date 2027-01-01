import { useState, useMemo, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import {
  applyEnquiryStatusChange,
  calculatePendingDays,
  extractServerEnquiryRecord,
  formatPendingDays,
  PENDING_DAYS_SORT_VALUES,
  sortByPendingDays,
} from "../../../utils/helper/enquiryPendingDays";
import RecruiterEnquiriesStats from "./components/RecruiterEnquiriesStats";
import RecruiterEnquiriesFilter from "./components/RecruiterEnquiriesFilter";
import RecruiterEnquiriesTable from "./components/RecruiterEnquiriesTable";
import RecruiterEnquiryModal from "./components/RecruiterEnquiryModal";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import {
  fetchRecruiterEnquiryTickets,
  updateTicketStatus,
  deleteRecruiterTicket,
} from "../../../services/admin/recruiterTicketService";

const CATEGORY_MAP = {
  JOB_POSTING: "Job Posting Issue",
  CANDIDATE_APPLICATIONS: "Candidate Applications",
  CANDIDATE_SCREENING: "Candidate Screening Issue",
  PROFILE_VERIFICATION: "Profile Verification Issue",
  ACCOUNT_LOGIN: "Account & Profile",
  PAYMENT_BILLING: "Payment",
  OTHER: "Other",
};

const formatRecruiterTicket = (t, index) => {
  const isResolved =
    t.status === "RESOLVED" ||
    t.status === "resolved" ||
    t.status === "CLOSED" ||
    t.status === "closed";

  const fullName = [t.recruiterId?.firstName, t.recruiterId?.lastName]
    .filter(Boolean)
    .join(" ");

  const recruiterObj =
    t.recruiterId && typeof t.recruiterId === "object" ? t.recruiterId : null;
  const rawRecruiterId =
    recruiterObj?._id ||
    (typeof t.recruiterId === "string" ? t.recruiterId : "");
  const resolvedRecruiterId =
    recruiterObj?.uniqueId ||
    recruiterObj?.recruiterUniqueId ||
    (rawRecruiterId ? `HSR${String(rawRecruiterId).slice(-6).toUpperCase()}` : "—");
  const resolvedTicketId =
    t.ticketNumber ||
    t.ticketId ||
    (t._id ? `TKT-${String(t._id).slice(-6).toUpperCase()}` : `HSR-TKT${index + 1}`);

  return {
    id: t._id,
    sNo: index + 1,
    ticketId: resolvedTicketId,
    recruiterId: resolvedRecruiterId,
    uniqueId: resolvedRecruiterId,
    recruiterName:
      fullName || t.recruiterId?.name || t.recruiterId?.fullName || "Recruiter",
    companyName: t.recruiterId?.companyName || "—",
    email:
      t.recruiterId?.userId?.email ||
      t.recruiterId?.personalEmail ||
      t.recruiterId?.email ||
      "—",
    mobile: t.recruiterId?.contactNumber || t.recruiterId?.phone || "—",
    designation: t.recruiterId?.designation || "Recruiter",
    enquiryDate: t.createdAt
      ? new Date(t.createdAt).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Recently",
    rawDate: t.createdAt ? t.createdAt.split("T")[0] : "",
    createdAt: t.createdAt || "",
    updatedAt: t.updatedAt || "",
    resolvedAt: t.resolvedAt || null,
    pendingDays: calculatePendingDays(t),
    category: CATEGORY_MAP[t.category] || t.category?.replaceAll("_", " ") || "General",
    customCategory: t.customCategory?.trim() || "",
    subject: t.subject || "Support Ticket",
    status: isResolved ? "Resolved" : "Pending",
    message: t.description || t.message || "No description provided.",
    _raw: t,
  };
};

export default function RecruiterEnquiries() {
  const [enquiries, setEnquiries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [recruiterName, setRecruiterName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [pendingDaysSort, setPendingDaysSort] = useState(
    PENDING_DAYS_SORT_VALUES.DEFAULT
  );

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const { routeId, openRouteId, closeRouteId } = useRouteModalId("recruiter-enquiries");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Fetch live tickets from the backend support management endpoint
  const loadLiveEnquiries = useCallback(async (showLoading = false) => {
    try {
      if (showLoading) setIsLoading(true);
      const res = await fetchRecruiterEnquiryTickets({ limit: 100 });

      if (res?.success) {
        const rawList =
          res.data?.data?.tickets ||
          res.data?.tickets ||
          (Array.isArray(res.data) ? res.data : []);

        if (Array.isArray(rawList) && rawList.length > 0) {
          setEnquiries(rawList.map((t, index) => formatRecruiterTicket(t, index)));
          return;
        }
      }

      setEnquiries([]);
    } catch (err) {
      console.warn("Failed to fetch live recruiter enquiries:", err);
      setEnquiries([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        return loadLiveEnquiries(false);
      }
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [loadLiveEnquiries]);

  // Live Stats
  const [pendingDeleteEnquiry, setPendingDeleteEnquiry] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const stats = useMemo(() => {
    const total = enquiries.length;
    const pending = enquiries.filter((e) => e.status === "Pending").length;
    const resolved = enquiries.filter((e) => e.status === "Resolved").length;
    return { total, pending, resolved };
  }, [enquiries]);

  // Filtering & Sorting Logic
  const filteredEnquiries = useMemo(() => {
    const filtered = enquiries.filter((item) => {
      // Recruiter Name Filter
      if (
        recruiterName.trim() &&
        !item.recruiterName.toLowerCase().includes(recruiterName.toLowerCase().trim())
      ) {
        return false;
      }

      // Company Name Filter
      if (
        companyName.trim() &&
        !item.companyName.toLowerCase().includes(companyName.toLowerCase().trim())
      ) {
        return false;
      }

      // General Search Filter
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase().trim();
        const matchesTicketId = item.ticketId?.toLowerCase().includes(term);
        const matchesRecruiterId = (item.recruiterId || item.uniqueId)?.toLowerCase().includes(term);
        const matchesName = item.recruiterName?.toLowerCase().includes(term);
        const matchesCompany = item.companyName?.toLowerCase().includes(term);
        const matchesEmail = item.email?.toLowerCase().includes(term);
        const matchesMobile = item.mobile?.toLowerCase().includes(term);
        const matchesSubject = item.subject?.toLowerCase().includes(term);
        const matchesCategory = item.category?.toLowerCase().includes(term);

        if (
          !matchesTicketId &&
          !matchesRecruiterId &&
          !matchesName &&
          !matchesCompany &&
          !matchesEmail &&
          !matchesMobile &&
          !matchesSubject &&
          !matchesCategory
        ) {
          return false;
        }
      }

      // From Date Filter
      if (fromDate && item.rawDate && item.rawDate < fromDate) {
        return false;
      }

      // To Date Filter
      if (toDate && item.rawDate && item.rawDate > toDate) {
        return false;
      }

      return true;
    });

    return sortByPendingDays(filtered, pendingDaysSort);
  }, [enquiries, recruiterName, companyName, searchTerm, fromDate, toDate, pendingDaysSort]);

  // Paginated Sliced Data
  const paginatedEnquiries = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredEnquiries.slice(start, start + rowsPerPage);
  }, [filteredEnquiries, currentPage, rowsPerPage]);

  const handlePageChange = useCallback((page) => {
    setCurrentPage(page);
  }, []);

  const handleRowsPerPageChange = useCallback((newRows) => {
    setRowsPerPage(newRows);
    setCurrentPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFromDate("");
    setToDate("");
    setRecruiterName("");
    setCompanyName("");
    setSearchTerm("");
    setPendingDaysSort(PENDING_DAYS_SORT_VALUES.DEFAULT);
    setCurrentPage(1);
  }, []);

  const handleViewDetails = useCallback((enquiry) => {
    setSelectedEnquiry(enquiry);
    setIsModalOpen(true);
    openRouteId(enquiry?.id || enquiry?.ticketId);
  }, [openRouteId]);

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setSelectedEnquiry(null);
    closeRouteId();
  }, [closeRouteId]);

  const routeMatchedEnquiry = useMemo(
    () =>
      routeId
        ? enquiries.find(
            (e) => String(e.id) === String(routeId) || String(e.ticketId) === String(routeId)
          ) || null
        : null,
    [routeId, enquiries]
  );
  const activeEnquiry = selectedEnquiry || routeMatchedEnquiry;
  const effectiveModalOpen = isModalOpen || Boolean(routeMatchedEnquiry);

  const [pendingToggleEnquiry, setPendingToggleEnquiry] = useState(null);

  const executeToggleStatus = useCallback(
    async (id) => {
      const currentItem = enquiries.find((e) => e.id === id);
      if (!currentItem) return;

      const nextStatus = currentItem.status === "Pending" ? "Resolved" : "Pending";
      const backendStatus = nextStatus === "Resolved" ? "RESOLVED" : "OPEN";

      // Optimistic state update
      const updateTicket = (item) => applyEnquiryStatusChange(item, nextStatus);
      setEnquiries((prev) =>
        prev.map((item) => (item.id === id ? updateTicket(item) : item))
      );

      setSelectedEnquiry((prev) =>
        prev && prev.id === id ? updateTicket(prev) : prev
      );

      try {
        const res = await updateTicketStatus(id, backendStatus);
        if (res?.success) {
          const serverRecord = extractServerEnquiryRecord(res);
          if (serverRecord) {
            const syncTicket = (item) =>
              applyEnquiryStatusChange(item, nextStatus, serverRecord);
            setEnquiries((prev) =>
              prev.map((item) => (item.id === id ? syncTicket(item) : item))
            );
            setSelectedEnquiry((prev) =>
              prev && prev.id === id ? syncTicket(prev) : prev
            );
          }
          toast.success(
            `Enquiry ${currentItem.ticketId || currentItem.recruiterId || currentItem.uniqueId} marked as ${nextStatus}`
          );
        } else {
          toast.error(res?.message || "Failed to update status on server");
          void loadLiveEnquiries();
        }
      } catch {
        toast.error("Failed to update status on server");
        void loadLiveEnquiries();
      }
    },
    [enquiries, loadLiveEnquiries]
  );

  const handleToggleStatus = useCallback(
    (id) => {
      const currentItem = enquiries.find((e) => e.id === id);
      if (!currentItem) return;
      setPendingToggleEnquiry(currentItem);
    },
    [enquiries]
  );

  const handleConfirmToggleStatus = useCallback(async () => {
    if (!pendingToggleEnquiry) return;
    await executeToggleStatus(pendingToggleEnquiry.id);
    setPendingToggleEnquiry(null);
  }, [pendingToggleEnquiry, executeToggleStatus]);

  const handleExportCsv = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!filteredEnquiries.length) {
      toast.error("No recruiter enquiries to export");
      return;
    }
    const headers = [
      "S.No",
      "Ticket ID",
      "Recruiter Name",
      "Recruiter ID",
      "Company Name",
      "Email",
      "Mobile",
      "Designation",
      "Enquiry Date",
      "Category",
      "Subject",
      "Pending Days",
      "Status",
    ];
    const rows = filteredEnquiries.map((e, idx) => [
      idx + 1,
      e.ticketId || "",
      e.recruiterName || "",
      e.recruiterId || e.uniqueId || "",
      e.companyName || "",
      e.email || "",
      e.mobile || "",
      e.designation || "",
      e.enquiryDate || "",
      e.category || "",
      e.subject || "",
      formatPendingDays(calculatePendingDays(e)),
      e.status || "",
    ]);
    exportToCsv("recruiter-enquiries", headers, rows);
    toast.success("Recruiter enquiries exported successfully");
  }, [filteredEnquiries]);

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif]">


      {/* 1. Stat Cards */}
      <RecruiterEnquiriesStats stats={stats} />

      {/* 2. Filter Form */}
      <RecruiterEnquiriesFilter
        fromDate={fromDate}
        setFromDate={setFromDate}
        toDate={toDate}
        setToDate={setToDate}
        recruiterName={recruiterName}
        setRecruiterName={setRecruiterName}
        companyName={companyName}
        setCompanyName={setCompanyName}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        onSearch={() => setCurrentPage(1)}
        onReset={handleResetFilters}
      />

      {/* 3. All Enquiries Table with Pagination */}
      <RecruiterEnquiriesTable
        enquiries={paginatedEnquiries}
        totalItems={filteredEnquiries.length}
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        isLoading={isLoading}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleRowsPerPageChange}
        pendingDaysSort={pendingDaysSort}
        onPendingDaysSortChange={(val) => {
          setPendingDaysSort(val);
          setCurrentPage(1);
        }}
        onViewDetails={handleViewDetails}
        onDeleteEnquiry={(item) => setPendingDeleteEnquiry(item)}
        onExport={handleExportCsv}
      />

      {/* 4. View Details Modal */}
      <RecruiterEnquiryModal
        isOpen={effectiveModalOpen}
        onClose={handleCloseModal}
        enquiry={activeEnquiry}
        onToggleStatus={handleToggleStatus}
      />

      <ConfirmModal
        isOpen={Boolean(pendingToggleEnquiry)}
        onClose={() => setPendingToggleEnquiry(null)}
        onConfirm={handleConfirmToggleStatus}
        variant={pendingToggleEnquiry?.status === "Pending" ? "success" : "warning"}
        title={
          pendingToggleEnquiry?.status === "Pending"
            ? "Mark Enquiry as Resolved"
            : "Reopen Enquiry"
        }
        message={
          pendingToggleEnquiry
            ? `Are you sure you want to mark enquiry ${
                pendingToggleEnquiry.ticketId ||
                pendingToggleEnquiry.recruiterId ||
                pendingToggleEnquiry.uniqueId
              } as ${pendingToggleEnquiry.status === "Pending" ? "Resolved" : "Pending"}?`
            : ""
        }
        confirmLabel={
          pendingToggleEnquiry?.status === "Pending" ? "Mark as Resolved" : "Reopen Enquiry"
        }
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteEnquiry)}
        onClose={() => !isDeleting && setPendingDeleteEnquiry(null)}
        onConfirm={async () => {
          if (!pendingDeleteEnquiry) return;
          setIsDeleting(true);
          try {
            const res = await deleteRecruiterTicket(pendingDeleteEnquiry.id);
            if (!res?.success) {
              toast.error(
                res?.error?.response?.data?.message || "Failed to delete enquiry."
              );
              return;
            }
            setEnquiries((prev) =>
              prev.filter((item) => item.id !== pendingDeleteEnquiry.id)
            );
            if (selectedEnquiry?.id === pendingDeleteEnquiry.id) {
              handleCloseModal();
            }
            toast.success("Enquiry deleted permanently.");
            setPendingDeleteEnquiry(null);
          } finally {
            setIsDeleting(false);
          }
        }}
        isLoading={isDeleting}
        variant="danger"
        title="Delete Resolved Enquiry"
        message={
          pendingDeleteEnquiry
            ? `Are you sure you want to permanently delete enquiry ${
                pendingDeleteEnquiry.ticketId ||
                pendingDeleteEnquiry.recruiterId ||
                pendingDeleteEnquiry.uniqueId
              }? This action cannot be undone.`
            : ""
        }
        confirmLabel={isDeleting ? "Deleting..." : "Delete Permanently"}
      />
    </div>
  );
}
