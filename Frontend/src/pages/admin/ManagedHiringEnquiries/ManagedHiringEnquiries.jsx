import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import { isRequestCanceled } from "../../../utils/error/errorHandler";
import { useMountedRef } from "../../../hooks/useMountedRef";
import {
  applyEnquiryStatusChange,
  calculatePendingDays,
  formatPendingDays,
  PENDING_DAYS_SORT_VALUES,
  sortByPendingDays,
} from "../../../utils/helper/enquiryPendingDays";
import {
  getAllManagedHiringEnquiries,
  getManagedHiringEnquiryById,
  updateManagedHiringEnquiryStatus,
  deleteManagedHiringEnquiry,
} from "../../../services/admin/managed-hiring";
import {
  CANDIDATE_TYPE_LABELS,
  EXPERIENCE_LABELS,
  HIRING_MODEL_LABELS,
  HIRING_TYPE_LABELS,
  STATUS_LABELS,
  TIMELINE_LABELS,
  WORK_LOCATION_LABELS,
} from "./constants";
import CompanyStatsCards from "./components/CompanyStatsCards";
import CompanyEnquiriesFilter from "./components/CompanyEnquiriesFilter";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import CompanyEnquiriesTable from "./components/CompanyEnquiriesTable";
import CompanyDetailModal from "./components/CompanyDetailModal";

// const [rowsPerPage, setRowsPerPage] = useState(5);
const ENQUIRY_POLL_INTERVAL_MS = 10000;

const INITIAL_FILTERS = {
  search: "",
  hiringType: "All types",
  country: "All countries",
  jobLocation: "All locations",
  experience: "All experience",
  timeline: "Any timeline",
  status: "All statuses",
  enquiryDate: "",
  minOpenings: "Any number",
  pendingDaysSort: PENDING_DAYS_SORT_VALUES.DEFAULT,
};

const STATS_CONFIG = [
  {
    id: "total",
    label: "TOTAL ENQUIRIES",
    subtext: "All company enquiries",
    iconBg: "bg-[#EFF6FF]",
    iconColor: "text-[#2563EB]",
    type: "grid",
  },
  {
    id: "today",
    label: "TODAY'S ENQUIRIES",
    subtext: "Received today",
    iconBg: "bg-[#F3E8FF]",
    iconColor: "text-[#9333EA]",
    type: "clock",
  },
  {
    id: "month",
    label: "THIS MONTH",
    subtext: "Received this month",
    iconBg: "bg-[#ECFDF5]",
    iconColor: "text-[#059669]",
    type: "grid",
  },
  {
    id: "year",
    label: "THIS YEAR",
    subtext: "Received this year",
    iconBg: "bg-[#FFF7ED]",
    iconColor: "text-[#EA580C]",
    type: "clock",
  },
];

const pad2 = (value) => String(value).padStart(2, "0");

const toArray = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  return value ? [value] : [];
};

const labelFor = (value, labels, fallback = "—", formatUnknown = true) => {
  if (!value) return fallback;
  if (labels && labels[value]) return labels[value];
  return formatUnknown ? String(value).replaceAll("_", " ") : String(value);
};

const toDateParts = (value) => {
  if (!value) return { isoDate: "", enquiryDate: "—" };

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { isoDate: "", enquiryDate: "—" };

  return {
    isoDate: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    enquiryDate: `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()}`,
  };
};

const mapEnquiry = (raw = {}) => {
  const company = raw.company || {};
  const hiring = raw.hiring || {};
  const hiringTypeEnums = toArray(hiring.hiringType);
  const jobLocationEnums = toArray(hiring.jobLocation);
  const candidateTypeEnums = toArray(hiring.candidateType);
  const { isoDate, enquiryDate } = toDateParts(raw.createdAt);
  const status = raw.status || "NEW";
  const formattedLocations = jobLocationEnums.map((location) =>
    labelFor(location, WORK_LOCATION_LABELS, "—", false)
  );

  return {
    id: raw._id || raw.id,
    companyName: company.name || "—",
    contactPerson: company.contactPersonName || "—",
    designation: company.designation || "",
    workEmail: company.workEmail || "—",
    mobileNo: company.phone || "—",
    companyWebsite: company.website || "",
    companyAddress: company.address || "—",
    country: company.country || "—",
    enquiryDate,
    isoDate,
    hiringTypeEnums,
    hiringTypes: hiringTypeEnums.map((type) =>
      labelFor(type, HIRING_TYPE_LABELS)
    ),
    hiringType:
      hiringTypeEnums
        .map((type) => labelFor(type, HIRING_TYPE_LABELS))
        .join(", ") || "—",
    hiringModelEnum: hiring.hiringModel || "",
    hiringModel: labelFor(hiring.hiringModel, HIRING_MODEL_LABELS),
    jobRole: hiring.jobRole || "—",
    openings: hiring.numberOfOpenings ?? "—",
    jobLocationEnums,
    jobLocations: formattedLocations,
    jobLocation: formattedLocations.join(", ") || "—",
    experienceRequired: labelFor(
      hiring.experienceRequired,
      EXPERIENCE_LABELS,
      "—",
      false
    ),
    salaryRange: hiring.salaryRange || "—",
    timeline: labelFor(
      hiring.expectedTimeline ?? hiring.expectedHiringTimeline,
      TIMELINE_LABELS
    ),
    notes: hiring.jobDetails ?? hiring.hiringRequirement ?? "",
    candidateType:
      candidateTypeEnums
        .map((type) => labelFor(type, CANDIDATE_TYPE_LABELS))
        .join(", ") || "—",
    status,
    statusLabel: labelFor(status, STATUS_LABELS),
    createdAt: raw.createdAt || "",
    updatedAt: raw.updatedAt || "",
    resolvedAt: raw.resolvedAt || null,
    pendingDays: calculatePendingDays(raw),
  };
};

const dateKey = (date = new Date()) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const buildStats = (total, enquiries) => {
  const now = new Date();
  const today = dateKey(now);
  const month = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  const year = String(now.getFullYear());

  return STATS_CONFIG.map((card) => {
    let value = total;

    if (card.id === "today") {
      value = enquiries.filter((item) => item.isoDate === today).length;
    } else if (card.id === "month") {
      value = enquiries.filter((item) => item.isoDate.startsWith(month)).length;
    } else if (card.id === "year") {
      value = enquiries.filter((item) => item.isoDate.startsWith(year)).length;
    }

    return { ...card, value };
  });
};

const hasActiveClientFilters = (filters) =>
  filters.hiringType !== "All types" ||
  filters.country !== "All countries" ||
  filters.jobLocation !== "All locations" ||
  filters.experience !== "All experience" ||
  filters.timeline !== "Any timeline" ||
  Boolean(filters.enquiryDate) ||
  filters.minOpenings !== "Any number";

const matchesHiringType = (item, filters) =>
  filters.hiringType === "All types" ||
  item.hiringTypeEnums.includes(filters.hiringType);

const matchesCountry = (item, filters) =>
  filters.country === "All countries" || item.country === filters.country;

const matchesJobLocation = (item, filters) =>
  filters.jobLocation === "All locations" ||
  item.jobLocationEnums.includes(filters.jobLocation);

const matchesMappedValue = (selected, allValue, labels, actual) =>
  selected === allValue || actual === labels[selected];

const matchesDateFilter = (item, enquiryDate) => {
  if (!enquiryDate) return true;

  const value = enquiryDate.trim();
  if (item.isoDate === value || item.enquiryDate === value) return true;

  const parts = value.split("-");
  if (parts.length !== 3 || parts[0].length !== 4) return false;

  return item.enquiryDate === `${parts[2]}-${parts[1]}-${parts[0]}`;
};

const matchesMinimumOpenings = (item, minOpenings) => {
  if (minOpenings === "Any number") return true;

  const threshold = Number.parseInt(minOpenings, 10);
  if (Number.isNaN(threshold)) return true;

  const openings = Number(item.openings);
  return Number.isFinite(openings) && openings >= threshold;
};

const matchesExperienceFilter = (item, selected) => {
  if (selected === "All experience") return true;

  const raw = String(item.experienceRequired || "").trim();
  if (!raw || raw === "—") return false;

  const mappedLabel = EXPERIENCE_LABELS[selected];
  if (mappedLabel && raw === mappedLabel) return true;

  const normalized = raw.toLowerCase().replaceAll("–", "-");
  if (mappedLabel && normalized === mappedLabel.toLowerCase().replaceAll("–", "-")) {
    return true;
  }

  const nums = (normalized.match(/\d+(?:\.\d+)?/g) || [])
    .map(Number)
    .filter(Number.isFinite);
  const hasRange = nums.length > 0;
  const minExp = hasRange ? Math.min(...nums) : null;
  const maxExp = hasRange ? Math.max(...nums) : null;

  if (selected === "FRESHER") {
    return normalized.includes("fresher") || (hasRange && minExp === 0);
  }
  if (!hasRange) return false;
  if (selected === "1-2_YEARS") {
    return minExp <= 2 && maxExp >= 1;
  }
  if (selected === "2-5_YEARS") {
    return minExp <= 5 && maxExp >= 2;
  }
  if (selected === "5_PLUS_YEARS") {
    return maxExp >= 5;
  }
  return false;
};

const matchesClientFilters = (item, filters) =>
  matchesHiringType(item, filters) &&
  matchesCountry(item, filters) &&
  matchesJobLocation(item, filters) &&
  matchesExperienceFilter(item, filters.experience) &&
  matchesMappedValue(
    filters.timeline,
    "Any timeline",
    TIMELINE_LABELS,
    item.timeline
  ) &&
  matchesDateFilter(item, filters.enquiryDate) &&
  matchesMinimumOpenings(item, filters.minOpenings);

export default function CompanyEnquiries() {
  const [stats, setStats] = useState(() =>
    STATS_CONFIG.map((card) => ({ ...card, value: 0 }))
  );
  const [enquiries, setEnquiries] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState("");
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const pollInFlightRef = useRef(false);

  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId("managed-hiring-enquiries");
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [pendingDeleteEnquiry, setPendingDeleteEnquiry] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const usingClientFilters = useMemo(
    () => hasActiveClientFilters(filters),
    [filters]
  );

  const jobLocationOptions = useMemo(() => {
    const baseOptions = Object.entries(WORK_LOCATION_LABELS);
    const seen = new Set(Object.keys(WORK_LOCATION_LABELS));
    const customOptions = [];

    for (const item of enquiries) {
      for (const location of item.jobLocationEnums || []) {
        if (location && !seen.has(location)) {
          seen.add(location);
          customOptions.push([location, location]);
        }
      }
    }

    return [...baseOptions, ...customOptions];
  }, [enquiries]);

  const clientFilteredEnquiries = useMemo(() => {
    const filtered = usingClientFilters
      ? enquiries.filter((item) => matchesClientFilters(item, filters))
      : enquiries;
    return sortByPendingDays(filtered, filters.pendingDaysSort);
  }, [enquiries, filters, usingClientFilters]);

  const displayedTotal = clientFilteredEnquiries.length;

  const displayedTotalPages = Math.max(
    1,
    Math.ceil(displayedTotal / rowsPerPage)
  );

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    filters.status !== "All statuses" ||
    usingClientFilters;

  const activePage = Math.min(
    Math.max(currentPage, 1),
    displayedTotalPages || 1
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search.trim());
      setCurrentPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [filters.search]);

  const mountedRef = useMountedRef();
  const enquiriesRequestIdRef = useRef(0);
  const statsRequestIdRef = useRef(0);

  const fetchEnquiries = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++enquiriesRequestIdRef.current;

    if (!silent) {
      setIsLoading(true);
      setError("");
    }

    try {
      const params = {};

      if (debouncedSearch) params.search = debouncedSearch;
      if (filters.status !== "All statuses") params.status = filters.status;

      const result = await getAllManagedHiringEnquiries(params);
      if (!mountedRef.current || requestId !== enquiriesRequestIdRef.current) {
        return;
      }

      if (!result.success) {
        if (!silent) {
          setEnquiries([]);
          setError(
            result.message || "Unable to load managed hiring enquiries."
          );
        }
        return;
      }

      const payload = result.data?.data ?? result.data ?? {};
      const records = Array.isArray(payload.enquiries) ? payload.enquiries : [];

      setEnquiries(records.map(mapEnquiry));
      setError("");
    } catch (err) {
      if (isRequestCanceled(err) || !mountedRef.current || requestId !== enquiriesRequestIdRef.current) {
        return;
      }
      if (!silent) {
        setEnquiries([]);
        setError(err?.message || "Unable to load managed hiring enquiries.");
      }
    } finally {
      if (!silent && mountedRef.current && requestId === enquiriesRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [debouncedSearch, filters.status, mountedRef]);

  const fetchStats = useCallback(async () => {
    const requestId = ++statsRequestIdRef.current;

    try {
      const result = await getAllManagedHiringEnquiries();
      if (!mountedRef.current || requestId !== statsRequestIdRef.current) {
        return;
      }

      if (!result.success) {
        setStatsError(
          result.message || "Unable to load managed hiring enquiry summary."
        );
        return;
      }

      const payload = result.data?.data ?? result.data ?? {};
      const records = Array.isArray(payload.enquiries) ? payload.enquiries : [];

      setStats(buildStats(records.length, records.map(mapEnquiry)));
      setStatsError("");
    } catch (err) {
      if (isRequestCanceled(err) || !mountedRef.current || requestId !== statsRequestIdRef.current) {
        return;
      }
      setStatsError(
        err?.message || "Unable to load managed hiring enquiry summary."
      );
    }
  }, [mountedRef]);

  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) return fetchEnquiries();
        return undefined;
      })
      .catch((err) => {
        if (active) {
          console.error("Failed to load managed hiring enquiries:", err);
        }
      });
    return () => {
      active = false;
    };
  }, [fetchEnquiries]);

  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) return fetchStats();
        return undefined;
      })
      .catch((err) => {
        if (active) {
          console.error("Failed to load managed hiring enquiry stats:", err);
        }
      });
    return () => {
      active = false;
    };
  }, [fetchStats]);

  useEffect(() => {
    const refreshSilently = () => {
      if (
        document.visibilityState !== "visible" ||
        updatingStatusId ||
        pollInFlightRef.current
      ) {
        return;
      }

      pollInFlightRef.current = true;
      void Promise.allSettled([
        fetchEnquiries({ silent: true }),
        fetchStats(),
      ]).finally(() => {
        pollInFlightRef.current = false;
      });
    };

    const intervalId = window.setInterval(
      refreshSilently,
      ENQUIRY_POLL_INTERVAL_MS
    );

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshSilently();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchEnquiries, fetchStats, updatingStatusId]);

  const paginatedEnquiries = useMemo(() => {
    const start = (activePage - 1) * rowsPerPage;
    return clientFilteredEnquiries
      .slice(start, start + rowsPerPage)
      .map((item, index) => ({ ...item, sNo: start + index + 1 }));
  }, [activePage, clientFilteredEnquiries, rowsPerPage]);

  const handleFilterChange = useCallback((field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setCurrentPage(1);
  }, []);

  const handleRowsPerPageChange = useCallback((newSize) => {
    setRowsPerPage(Number(newSize));
    setCurrentPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
    setDebouncedSearch("");
    setRowsPerPage(5);
    setCurrentPage(1);
  }, []);

  const handleViewDetails = useCallback(async (enquiry) => {
    setSelectedEnquiry(enquiry);
    setIsDetailModalOpen(true);
    openRouteId(enquiry?.id);
    setDetailError("");

    if (!enquiry?.id) {
      setIsDetailLoading(false);
      return;
    }

    setIsDetailLoading(true);

    try {
      const result = await getManagedHiringEnquiryById(enquiry.id);

      if (result.success) {
        const payload = result.data?.data ?? result.data;
        if (payload) setSelectedEnquiry(mapEnquiry(payload));
      } else {
        setDetailError(
          result.message || "Unable to load managed hiring enquiry details."
        );
      }
    } catch (err) {
      setDetailError(
        err?.message || "Unable to load managed hiring enquiry details."
      );
    } finally {
      setIsDetailLoading(false);
    }
  }, [openRouteId]);

  const handleRetryDetails = useCallback(() => {
    if (selectedEnquiry) handleViewDetails(selectedEnquiry);
  }, [handleViewDetails, selectedEnquiry]);

  const [pendingStatusChange, setPendingStatusChange] = useState(null);

  const executeStatusChange = useCallback(
    async (id, nextStatus) => {
      if (!id || !nextStatus) return;

      const currentEnquiry = enquiries.find(
        (item) => String(item.id) === String(id)
      );

      if (!currentEnquiry || currentEnquiry.status === nextStatus) return;

      const optimisticEnquiry = {
        ...applyEnquiryStatusChange(currentEnquiry, nextStatus),
        statusLabel: labelFor(nextStatus, STATUS_LABELS),
      };

      setUpdatingStatusId(id);
      setEnquiries((prev) =>
        prev.map((item) =>
          String(item.id) === String(id) ? optimisticEnquiry : item
        )
      );
      setSelectedEnquiry((prev) =>
        prev && String(prev.id) === String(id) ? optimisticEnquiry : prev
      );

      const result = await updateManagedHiringEnquiryStatus(id, nextStatus);

      if (result.success) {
        const payload = result.data?.data ?? result.data;
        const updatedEnquiry = payload ? mapEnquiry(payload) : null;

        if (updatedEnquiry) {
          setEnquiries((prev) =>
            prev.map((item) =>
              String(item.id) === String(id) ? updatedEnquiry : item
            )
          );
          setSelectedEnquiry((prev) =>
            prev && String(prev.id) === String(id) ? updatedEnquiry : prev
          );
        }

        toast.success("Enquiry status updated successfully");

        if (filters.status !== "All statuses") {
          setCurrentPage(1);
          void fetchEnquiries();
        }
      } else {
        toast.error(
          result.message || "Unable to update managed hiring enquiry status."
        );
        setEnquiries((prev) =>
          prev.map((item) =>
            String(item.id) === String(id) ? currentEnquiry : item
          )
        );
        setSelectedEnquiry((prev) =>
          prev && String(prev.id) === String(id) ? currentEnquiry : prev
        );
      }

      setUpdatingStatusId(null);
    },
    [enquiries, fetchEnquiries, filters.status]
  );

  const handleStatusChange = useCallback(
    (id, nextStatus) => {
      if (!id || !nextStatus) return;
      const currentEnquiry = enquiries.find(
        (item) => String(item.id) === String(id)
      );
      if (!currentEnquiry || currentEnquiry.status === nextStatus) return;
      setPendingStatusChange({ id, nextStatus, currentEnquiry });
    },
    [enquiries]
  );

  const handleConfirmStatusChange = useCallback(async () => {
    if (!pendingStatusChange) return;
    await executeStatusChange(pendingStatusChange.id, pendingStatusChange.nextStatus);
    setPendingStatusChange(null);
  }, [pendingStatusChange, executeStatusChange]);

  const handleExportCSV = useCallback(async () => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    setIsExporting(true);

    try {
      const params = {};

      if (debouncedSearch) params.search = debouncedSearch;
      if (filters.status !== "All statuses") params.status = filters.status;

      const result = await getAllManagedHiringEnquiries(params);

      if (!result.success) {
        toast.error(
          result.message || "Unable to load managed hiring enquiries for export."
        );
        return;
      }

      const payload = result.data?.data ?? result.data ?? {};
      const records = Array.isArray(payload.enquiries) ? payload.enquiries : [];
      const exportEnquiries = sortByPendingDays(
        records
          .map(mapEnquiry)
          .filter((item) => matchesClientFilters(item, filters)),
        filters.pendingDaysSort
      );

      if (!exportEnquiries.length) {
        toast.error("No enquiries available to export.");
        return;
      }

      const headers = [
        "S. No.",
        "Company Name",
        "Contact Person",
        "Person Designation",
        "Work Email",
        "Phone Number / WhatsApp",
        "Company Website",
        "Company Address",
        "Country",
        "Enquiry Date",
        "Hiring Type",
        "Hiring Model",
        "Candidate Type",
        "Job Role",
        "No. of Openings",
        "Job Location",
        "Experience Required",
        "Salary / Stipend Range",
        "Expected Hiring Timeline",
        "Pending Days",
        "Status",
        "Hiring Requirement / Job Details",
      ];

      const rows = exportEnquiries.map((enquiry, index) => [
        index + 1,
        enquiry.companyName,
        enquiry.contactPerson,
        enquiry.designation,
        enquiry.workEmail,
        enquiry.mobileNo,
        enquiry.companyWebsite,
        enquiry.companyAddress,
        enquiry.country,
        enquiry.enquiryDate,
        enquiry.hiringType,
        enquiry.hiringModel || "—",
        enquiry.candidateType,
        enquiry.jobRole,
        enquiry.openings,
        enquiry.jobLocation,
        enquiry.experienceRequired,
        enquiry.salaryRange,
        enquiry.timeline,
        formatPendingDays(calculatePendingDays(enquiry)),
        STATUS_LABELS[enquiry.status] || enquiry.status,
        enquiry.notes || "",
      ]);

      exportToCsv(
        `managed-hiring-enquiries-${new Date().toISOString().split("T")[0]}.csv`,
        headers,
        rows
      );

      toast.success("Managed hiring enquiries exported successfully");
    } catch (err) {
      toast.error(
        err?.message || "Unable to export managed hiring enquiries."
      );
    } finally {
      setIsExporting(false);
    }
  }, [debouncedSearch, filters]);

  return (
    <div className="w-full space-y-6 max-w-7xl mx-auto pb-10">
      {/* 4 STATS CARDS */}
      <CompanyStatsCards stats={stats} />

      {statsError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          {statsError}
        </div>
      )}

      {/* FILTER BAR CARD */}
      <CompanyEnquiriesFilter
        filters={filters}
        onChangeFilter={handleFilterChange}
        onResetFilters={handleResetFilters}
        jobLocationOptions={jobLocationOptions}
      />

      {/* TABLE SECTION */}
      <CompanyEnquiriesTable
        enquiries={paginatedEnquiries}
        totalCount={displayedTotal}
        onViewDetails={handleViewDetails}
        onStatusChange={handleStatusChange}
        onDeleteEnquiry={(row) => setPendingDeleteEnquiry(row)}
        updatingStatusId={updatingStatusId}
        onExportCSV={() => void handleExportCSV()}
        isExporting={isExporting}
        isLoading={isLoading}
        error={error}
        onRetry={() => void fetchEnquiries()}
        currentPage={activePage}
        totalPages={displayedTotalPages}
        rowsPerPage={rowsPerPage}
        onPageChange={setCurrentPage}
        onRowsPerPageChange={handleRowsPerPageChange}
        pendingDaysSort={filters.pendingDaysSort}
        onPendingDaysSortChange={(val) => handleFilterChange("pendingDaysSort", val)}
        emptyMessage={
          hasActiveFilters
            ? "No managed hiring enquiries match your current filters."
            : "No managed hiring enquiries have been submitted yet."
        }
      />

      {/* DETAIL MODAL */}
      <CompanyDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          closeRouteId();
        }}
        enquiry={selectedEnquiry}
        isLoading={isDetailLoading}
        error={detailError}
        onRetry={handleRetryDetails}
      />
      <ConfirmModal
        isOpen={Boolean(pendingStatusChange)}
        onClose={() => setPendingStatusChange(null)}
        onConfirm={handleConfirmStatusChange}
        isLoading={Boolean(updatingStatusId)}
        variant="primary"
        title="Confirm Status Change"
        message={
          pendingStatusChange
            ? `Are you sure you want to change the enquiry status to "${labelFor(
                pendingStatusChange.nextStatus,
                STATUS_LABELS
              )}"?`
            : ""
        }
        confirmLabel="Update Status"
      />
      <ConfirmModal
        isOpen={Boolean(pendingDeleteEnquiry)}
        onClose={() => !isDeleting && setPendingDeleteEnquiry(null)}
        onConfirm={async () => {
          if (!pendingDeleteEnquiry) return;
          setIsDeleting(true);
          try {
            const res = await deleteManagedHiringEnquiry(pendingDeleteEnquiry.id);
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
              setIsDetailModalOpen(false);
              closeRouteId();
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
            ? `Are you sure you want to permanently delete "${pendingDeleteEnquiry.companyName || "this enquiry"}"? This action cannot be undone.`
            : ""
        }
        confirmLabel={isDeleting ? "Deleting..." : "Delete Permanently"}
      />
    </div>
  );
}
