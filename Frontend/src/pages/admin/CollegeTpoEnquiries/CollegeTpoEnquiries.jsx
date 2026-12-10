import { useState, useEffect, useMemo, useCallback } from "react";
import { exportToCsv } from "../../../components/admin/common";
// import {
//   INITIAL_COLLEGE_STATS,
//   INITIAL_COLLEGE_ENQUIRIES,
// } from "./data/mockCollegeEnquiries";
import CollegeStatsCards from "./components/CollegeStatsCards";
import CollegeEnquiriesTable from "./components/CollegeEnquiriesTable";
import CollegeDetailModal from "./components/CollegeDetailModal";
import CollegeEnquiryModal from "../../../services/admin/CollegeEnquiryModal";
import {
  getAllCollegeEnquiries,
  updateCollegeEnquiry,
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

const normalizeCollegeEnquiry = (item) => ({
  ...item,
  id: item.id ?? item._id,
  status: normalizeEnquiryStatus(item.status),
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
});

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
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  const [statesList] = useState([
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  // Union Territories
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
]);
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
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Filtered enquiries
  const filteredEnquiries = useMemo(() => {
    return enquiries.filter((item) => {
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
  }, [enquiries, search, statusFilter, requirementFilter, stateFilter]);

  // Handlers
  const handleOpenDetailModal = useCallback((enquiry) => {
    setSelectedEnquiry(enquiry);
    setIsDetailModalOpen(true);
  }, []);

  const handleCloseDetailModal = useCallback(() => {
    setIsDetailModalOpen(false);
    setSelectedEnquiry(null);
  }, []);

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
      prev.map((item) =>
        item.id === id
          ? {
            ...item,
            status: normalizeEnquiryStatus(updatedEnquiry.status),
            notes: updatedEnquiry.internalNotes ?? item.notes,
          }
          : item
      )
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

const handleRowsPerPageChange = useCallback((newSize) => {
  setRowsPerPage(Number(newSize));
  setCurrentPage(1);
}, []);

  // CSV Export
  const handleExportCSV = useCallback(() => {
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
        states={statesList}
        requirements={requirementsList}
        onViewDetails={handleOpenDetailModal}
        onExportCSV={handleExportCSV}
      />

      {/* DETAIL MODAL */}
      <CollegeDetailModal
        isOpen={isDetailModalOpen}
        onClose={handleCloseDetailModal}
        enquiry={selectedEnquiry}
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
    </div>
  );
}
