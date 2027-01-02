import { useState, useEffect, useMemo, useCallback } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { INDIAN_STATES as statesList } from "../../../constants/indianStates";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
// import {
//   INITIAL_COLLEGE_STATS,
//   INITIAL_COLLEGE_ENQUIRIES,
// } from "./data/mockCollegeEnquiries";
import CollegeStatsCards from "./components/CollegeStatsCards";
import CollegeEnquiriesTable from "./components/CollegeEnquiriesTable";
import CollegeDetailModal from "./components/CollegeDetailModal";
import CollegeEnquiryModal from "./components/CollegeEnquiryModal";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import {
  applyEnquiryStatusChange,
  calculatePendingDays,
  COLLEGE_TPO_TERMINAL_STATUSES,
  formatPendingDays,
  PENDING_DAYS_SORT_VALUES,
  sortByPendingDays,
} from "../../../utils/helper/enquiryPendingDays";
import {
  getAllCollegeEnquiries,
  updateCollegeEnquiry,
  deleteCollegeEnquiry,
} from "../../../services/college/collegeEnquiry";

const ENQUIRY_STATUS_LABELS = {
  NEW: "New",
  IN_PROGRESS: "In Progress",
  CONTACTED: "Contacted",
  COMPLETED: "Completed",
  CLOSED: "Closed",
};

const ENQUIRY_STATUS_VALUES = {
  New: "NEW",
  "In Progress": "IN_PROGRESS",
  Contacted: "CONTACTED",
};

const normalizeEnquiryStatus = (status) => {
  const statusKey = String(status ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return ENQUIRY_STATUS_LABELS[statusKey] ?? status;
};

const normalizeCollegeEnquiry = (item) => {
  const status = normalizeEnquiryStatus(item.status);
  return {
    ...item,
    id: item.id ?? item._id,
    status,
    resolvedAt: item.resolvedAt || null,
    pendingDays: calculatePendingDays(
      { ...item, status },
      { terminalStatuses: COLLEGE_TPO_TERMINAL_STATUSES }
    ),
    notes: item.internalNotes ?? item.notes ?? "",

    // Contact numbers
    collegeContact:
      item.collegeContactNumber ?? item.collegeContact ?? "",

    tpoContact:
      item.tpoContactNumber ?? item.tpoContact ?? "",

    coordinatorContact:
      item.coordinatorContactNumber ?? item.coordinatorContact ?? "",

    // Student counts
    placementStrength:
      item.studentsReadyForPlacement ?? item.placementStrength ?? "",

    internshipStrength:
      item.studentsReadyForInternship ?? item.internshipStrength ?? "",

    // Ensure requirements are always an array
    requirements: Array.isArray(item.requirements)
      ? item.requirements
      : [],
  };
};

const extractEnquiriesPayload = (data) => {
  const result = data?.data?.enquiries || data?.enquiries || data?.data || [];
  const list = Array.isArray(result) ? result : [];
  return {
    items: list.map(normalizeCollegeEnquiry),
    total: data?.data?.total ?? data?.total ?? list.length,
  };
};

export default function CollegeEnquiries() {
  const [totalCount, setTotalCount] = useState(0);
  const [enquiries, setEnquiries] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingDeleteEnquiry, setPendingDeleteEnquiry] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

    const fetchEnquiries = useCallback(async () => {
      try {
        const data = await getAllCollegeEnquiries();
        const { items, total } = extractEnquiriesPayload(data);
        setEnquiries(items);
        setTotalCount(total);
      } catch (error) {
        console.error("Failed to load enquiries",error);
      // } finally {
      //   setLoading(false);
      }
    }, []);

    useEffect(() => {
      let isMounted = true;
      const load = async () => {
        try {
          const data = await getAllCollegeEnquiries();
          if (!isMounted) return;
          const { items, total } = extractEnquiriesPayload(data);
          setEnquiries(items);
          setTotalCount(total);
        } catch (error) {
          if (isMounted) console.error("Failed to load enquiries", error);
        }
      };
      void load();
      return () => {
        isMounted = false;
      };
    }, []);


    const stats = useMemo(() => {
    const now = new Date();
    let today = 0, month = 0, year = 0;
    enquiries.forEach((item) => {
      const d = new Date(item.createdAt);
      if (Number.isNaN(d.getTime())) return;
      if (d.toDateString() === now.toDateString()) today++;
      if (d.getFullYear() === now.getFullYear()) {
        year++;
        if (d.getMonth() === now.getMonth()) month++;
      }
    });
    return [
      { id: "total_enquiries", label: "Total TPO Enquiries", value: totalCount, subtitle: "All submitted college enquiries" },
      { id: "received_today", label: "Received Today", value: today, subtitle: "Enquiries submitted today" },
      { id: "received_month", label: "Received This Month", value: month, subtitle: "Enquiries submitted this month" },
      { id: "received_year", label: "Received This Year", value: year, subtitle: "Enquiries submitted this year" },
    ];
  }, [enquiries, totalCount]);

  // Filters state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [requirementFilter, setRequirementFilter] = useState("All");
  const [stateFilter, setStateFilter] = useState("All");
  const [pendingDaysSort, setPendingDaysSort] = useState(
    PENDING_DAYS_SORT_VALUES.DEFAULT
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const requirementsList = useMemo(
    () =>
      [
        ...new Set(
          enquiries
            .flatMap((item) => item.requirements)
            .map((requirement) => String(requirement ?? "").trim())
            .filter(Boolean)
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [enquiries]
  );

  // Modals state
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const { routeId, openRouteId, closeRouteId } = useRouteModalId("college-tpo-enquiries");
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Filtered enquiries
  const filteredEnquiries = useMemo(() => {
    const filtered = enquiries.filter((item) => {
      if (search.trim()) {
        const query = search.trim().toLowerCase();
        const searchableValues = [
          item.collegeName,
          item.tpoName,
          item.collegeEmail,
          item.tpoEmail,
          item.coordinatorEmail,
          item.collegeContact,
          item.tpoContact,
          item.coordinatorContact,
          item.city,
          item.state,
          item.id,
        ];
        const matchesSearch = searchableValues.some((value) =>
          String(value ?? "").toLowerCase().includes(query)
        );

        if (!matchesSearch) {
          return false;
        }
      }

      // 2. Status filter
      if (statusFilter !== "All" && item.status !== statusFilter) {
        return false;
      }

      // 3. Requirement filter
      if (
        requirementFilter !== "All" &&
        !item.requirements.some((r) =>
          r.toLowerCase().includes(requirementFilter.toLowerCase())
        )
      ) {
        return false;
      }

      // 4. State filter
      if (stateFilter !== "All" && item.state !== stateFilter) {
        return false;
      }

      return true;
    });

    return sortByPendingDays(filtered, pendingDaysSort, {
      terminalStatuses: COLLEGE_TPO_TERMINAL_STATUSES,
    });
  }, [enquiries, search, statusFilter, requirementFilter, stateFilter, pendingDaysSort]);

  // Handlers
  const handleOpenDetailModal = useCallback((enquiry) => {
    setSelectedEnquiry(enquiry);
    setIsDetailModalOpen(true);
    openRouteId(enquiry?.id);
  }, [openRouteId]);

  const handleCloseDetailModal = useCallback(() => {
    setIsDetailModalOpen(false);
    setSelectedEnquiry(null);
    closeRouteId();
  }, [closeRouteId]);

  const routeMatchedEnquiry = useMemo(
    () =>
      routeId
        ? enquiries.find((e) => String(e.id) === String(routeId)) || null
        : null,
    [routeId, enquiries]
  );
  const activeEnquiry = selectedEnquiry || routeMatchedEnquiry;
  const effectiveDetailOpen = isDetailModalOpen || Boolean(routeMatchedEnquiry);

  const handleUpdateStatus = useCallback(async (id, newStatus, newNotes) => {
    const status = ENQUIRY_STATUS_VALUES[newStatus];
    if (!status) {
      throw new Error(`Unsupported enquiry status: ${newStatus}`);
    }

    const payload = { status };
    if (newNotes !== undefined) {
      payload.internalNotes = newNotes;
    }

    const response = await updateCollegeEnquiry(id, payload);
    const updatedEnquiry = response?.data?.enquiry;
    if (!updatedEnquiry?.status) {
      throw new Error("The server did not return the updated enquiry.");
    }

    setEnquiries((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextStatus = normalizeEnquiryStatus(updatedEnquiry.status);
        return {
          ...applyEnquiryStatusChange(item, nextStatus, updatedEnquiry, {
            terminalStatuses: COLLEGE_TPO_TERMINAL_STATUSES,
          }),
          notes: updatedEnquiry.internalNotes ?? item.notes,
        };
      })
    );
  }, []);

  // Handlers to reset page when filters or page size change:
const handleSearchChange = useCallback((value) => {
  setSearch(value);
  setCurrentPage(1);
}, []);

const handleStatusFilterChange = useCallback((value) => {
  setStatusFilter(value);
  setCurrentPage(1);
}, []);

const handleRequirementFilterChange = useCallback((value) => {
  setRequirementFilter(value);
  setCurrentPage(1);
}, []);

const handleStateFilterChange = useCallback((value) => {
  setStateFilter(value);
  setCurrentPage(1);
}, []);

const handlePendingDaysSortChange = useCallback((value) => {
  setPendingDaysSort(value);
  setCurrentPage(1);
}, []);

const handleRowsPerPageChange = useCallback((newSize) => {
  setRowsPerPage(Number(newSize));
  setCurrentPage(1);
}, []);

  // CSV Export
  const handleExportCSV = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!filteredEnquiries.length) return;

    const headers = [
      "S.No.",
      "College / Institution Name",
      "State",
      "College Email",
      "College Contact",
      "TPO Name",
      "TPO Email",
      "TPO Contact",
      "City",
      "Placement Strength",
      "Internship Strength",
      "Requirements",
      "Submitted Date",
      "Pending Days",
      "Status",
      "Notes",
    ];

    const rows = filteredEnquiries.map((e, idx) => [
      idx + 1,
      e.collegeName,
      e.state,
      e.collegeEmail,
      e.collegeContact,
      e.tpoName,
      e.tpoEmail,
      e.tpoContact,
      e.city,
      e.placementStrength,
      e.internshipStrength,
      e.requirements.join(", "),
      e.submittedDate,
      formatPendingDays(
        calculatePendingDays(e, {
          terminalStatuses: COLLEGE_TPO_TERMINAL_STATUSES,
        })
      ),
      e.status,
      e.notes || "",
    ]);

    exportToCsv(
      `college-enquiries-${new Date().toISOString().split("T")[0]}.csv`,
      headers,
      rows
    );
  }, [filteredEnquiries]);

//   const handleUpdateStatus = async (id, payload) => {
//   try {
//     await updateCollegeEnquiry(id, payload);
//     await fetchEnquiries();
//   } catch (err) {
//     console.error(err);
//   }
// };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteEnquiry) return;
    setIsDeleting(true);
    try {
      await deleteCollegeEnquiry(pendingDeleteEnquiry.id);
      setEnquiries((prev) => prev.filter((item) => item.id !== pendingDeleteEnquiry.id));
      setTotalCount((prev) => Math.max(0, prev - 1));
      if (selectedEnquiry?.id === pendingDeleteEnquiry.id) {
        handleCloseDetailModal();
      }
      toast.success("Enquiry deleted permanently.");
      setPendingDeleteEnquiry(null);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete enquiry.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="w-full space-y-6 max-w-7xl mx-auto pb-10">
      {/* <div style={{display: 'flex', justifyContent: 'flex-end', marginBottom: '10px'}}>
        <button
          onClick={() => setIsModalOpen(true)}
          style={{backgroundColor: '#2563eb', color: '#fff', padding:'10px 16px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontWeight: '500'}}
        >
          +Add College Enquiry
        </button>
      </div> */}



      {/* 4 STATS CARDS */}
      <CollegeStatsCards stats={stats} />

      {/* MAIN TABLE WITH TOOLBAR */}
      <CollegeEnquiriesTable
        enquiries={filteredEnquiries}
        totalItems={filteredEnquiries.length}
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        onPageChange={setCurrentPage}
        onRowsPerPageChange={handleRowsPerPageChange}
        search={search}
        onSearchChange={handleSearchChange}
        statusFilter={statusFilter}
        onStatusFilterChange={handleStatusFilterChange}
        requirementFilter={requirementFilter}
        onRequirementFilterChange={handleRequirementFilterChange}
        stateFilter={stateFilter}
        onStateFilterChange={handleStateFilterChange}
        pendingDaysSort={pendingDaysSort}
        onPendingDaysSortChange={handlePendingDaysSortChange}
        states={statesList}
        requirements={requirementsList}
        onViewDetails={handleOpenDetailModal}
        onDeleteEnquiry={(row) => setPendingDeleteEnquiry(row)}
        onExportCSV={handleExportCSV}
      />

      {/* DETAIL MODAL */}
      <CollegeDetailModal
        isOpen={effectiveDetailOpen}
        onClose={handleCloseDetailModal}
        enquiry={activeEnquiry}
        onUpdateStatus={handleUpdateStatus}
      />
      <CollegeEnquiryModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          setIsModalOpen(false);
          void fetchEnquiries();
        }}
        />
      <ConfirmModal
        isOpen={Boolean(pendingDeleteEnquiry)}
        onClose={() => !isDeleting && setPendingDeleteEnquiry(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
        variant="danger"
        title="Delete Resolved Enquiry"
        message={
          pendingDeleteEnquiry
            ? `Are you sure you want to permanently delete "${pendingDeleteEnquiry.collegeName || "this enquiry"}"? This action cannot be undone.`
            : ""
        }
        confirmLabel={isDeleting ? "Deleting..." : "Delete Permanently"}
      />
    </div>
  );
}
