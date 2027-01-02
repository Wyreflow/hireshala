import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import LoadErrorBanner from "../../../components/admin/common/LoadErrorBanner";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import SelectionTrackerKpiCards from "./components/SelectionTrackerKpiCards";
import SelectionTrackerTabs from "./components/SelectionTrackerTabs";
import SelectionTrackerFilters from "./components/SelectionTrackerFilters";
import SelectionTrackerTable from "./components/SelectionTrackerTable";
import SelectionDetailModal from "./components/SelectionDetailModal";
import {
  ALL_FILTERS,
  EMPTY_FILTER_OPTIONS,
  SELECTION_TABS,
  toApiFilterValue,
} from "./data/selectionConstants";
import { getSelectedStudents } from "../../../services/admin/selectedStudentsService";

const INITIAL_FILTER_STATE = {
  search: "",
  company: ALL_FILTERS.company,
  location: ALL_FILTERS.location,
  workMode: ALL_FILTERS.workMode,
  joiningStatus: ALL_FILTERS.joiningStatus,
  dateFrom: "",
  dateTo: "",
  recruiter: ALL_FILTERS.recruiter,
};

const EMPTY_STATS = {
  totalUnique: 0,
  todayUnique: 0,
  monthUnique: 0,
  yearUnique: 0,
  avgOfferedAmount: 0,
  avgOffersCount: 0,
  avgOfferedBasis: "ctc",
};

const EMPTY_PAGINATION = { page: 1, limit: 10, total: 0, totalPages: 1 };

const EXPORT_HEADERS = [
  "S. No.",
  "Student Name",
  "Student ID",
  "Mobile No.",
  "Email ID",
  "Selection Type",
  "Company Name",
  "Recruiter Name",
  "Role / Profile",
  "Selection Date",
  "Offered Compensation",
  "Compensation Type",
  "Location",
  "Work Mode",
  "Joining Status",
];

export default function SelectionTracker() {
  const [selections, setSelections] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [filterOptions, setFilterOptions] = useState(EMPTY_FILTER_OPTIONS);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [activeTab, setActiveTab] = useState("all");
  const [filters, setFilters] = useState(INITIAL_FILTER_STATE);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { routeId, openRouteId, closeRouteId } = useRouteModalId("selected-students");

  const searchDebounceRef = useRef(null);
  const requestIdRef = useRef(0);

  const currentTab = useMemo(
    () => SELECTION_TABS.find((tab) => tab.id === activeTab) || SELECTION_TABS[0],
    [activeTab]
  );

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
        searchDebounceRef.current = null;
      }
    };
  }, []);

  const apiParams = useMemo(
    () => ({
      type: activeTab,
      search: debouncedSearch,
      company: toApiFilterValue(filters.company, ALL_FILTERS.company),
      location: toApiFilterValue(filters.location, ALL_FILTERS.location),
      workMode: toApiFilterValue(filters.workMode, ALL_FILTERS.workMode),
      joiningStatus: toApiFilterValue(filters.joiningStatus, ALL_FILTERS.joiningStatus),
      recruiter: toApiFilterValue(filters.recruiter, ALL_FILTERS.recruiter),
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      page: currentPage,
      limit: rowsPerPage,
    }),
    [
      activeTab,
      debouncedSearch,
      filters.company,
      filters.location,
      filters.workMode,
      filters.joiningStatus,
      filters.recruiter,
      filters.dateFrom,
      filters.dateTo,
      currentPage,
      rowsPerPage,
    ]
  );

  useEffect(() => {
    let isActive = true;
    const requestId = ++requestIdRef.current;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await getSelectedStudents(apiParams);
        if (!isActive || requestId !== requestIdRef.current) return;
        if (!result?.success) {
          setError(result?.message || "Could not load selected students.");
          return;
        }
        const data = result?.data?.data || result?.data || {};
        setSelections(Array.isArray(data.selections) ? data.selections : []);
        setStats({ ...EMPTY_STATS, ...(data.stats || {}) });
        setFilterOptions({ ...EMPTY_FILTER_OPTIONS, ...(data.filters || {}) });
        setPagination(data.pagination || EMPTY_PAGINATION);
      } catch (err) {
        if (isActive && requestId === requestIdRef.current) {
          setError(err?.message || "Could not load selected students.");
        }
      } finally {
        if (isActive && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      isActive = false;
    };
  }, [apiParams, reloadKey]);

  // KPI values are supplied by the backend so they cover every selection,
  // not just the current page.
  const kpiStats = useMemo(() => {
    const amount = Number(stats.avgOfferedAmount) || 0;
    const basis = stats.avgOfferedBasis === "stipend"
      ? "Average monthly stipend"
      : stats.avgOfferedBasis === "annualized"
        ? "Average annualized offer"
        : "Average annual CTC";
    return {
      totalUnique: stats.totalUnique || 0,
      todayUnique: stats.todayUnique || 0,
      monthUnique: stats.monthUnique || 0,
      yearUnique: stats.yearUnique || 0,
      avgOfferedDisplay: amount ? `₹${amount.toLocaleString("en-IN")}` : "₹0",
      avgOfferedSubtitle: amount
        ? `${basis} · ${stats.avgOffersCount || 0} offers`
        : "No offers",
    };
  }, [stats]);

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));

    if (key === "search") {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
      searchDebounceRef.current = setTimeout(() => {
        searchDebounceRef.current = null;
        setDebouncedSearch(String(value || "").trim());
        setCurrentPage(1);
      }, 300);
      return;
    }

    setCurrentPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
    setFilters({ ...INITIAL_FILTER_STATE });
    setDebouncedSearch("");
    setCurrentPage(1);
    setReloadKey((key) => key + 1);
  }, []);

  const handleTabChange = useCallback((tabId) => {
    setActiveTab(tabId);
    setCurrentPage(1);
  }, []);

  const handleRetry = useCallback(() => setReloadKey((key) => key + 1), []);

  const downloadCsv = (dataList, filename) => {
    if (!dataList?.length) return;
    const rows = dataList.map((item, index) => [
      index + 1,
      item.studentName,
      item.studentId,
      item.mobileNo,
      item.email,
      item.selectionType,
      item.companyName,
      item.recruiterName,
      item.role,
      item.selectionDateDisplay || item.selectionDate,
      item.offeredCompensation,
      item.compensationType,
      item.location,
      item.workMode,
      item.joiningStatus,
    ]);
    exportToCsv(filename, EXPORT_HEADERS, rows);
  };

  const handleExportFiltered = useCallback(async () => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    try {
      const result = await getSelectedStudents({ ...apiParams, all: true });
      if (!result?.success) {
        toast.error(result?.message || "Could not export selected students.");
        return;
      }
      const data = result?.data?.data || result?.data || {};
      const rows = Array.isArray(data.selections) ? data.selections : [];
      if (!rows.length) {
        toast.error("No selection records match the current filters.");
        return;
      }
      downloadCsv(rows, `filtered_student_selections_${Date.now()}.csv`);
      toast.success("Selected students report exported successfully");
    } catch (err) {
      toast.error(err?.message || "Could not export selected students.");
    }
  }, [apiParams]);

  const handleOpenDetails = useCallback((record) => {
    setSelectedRecord(record);
    setIsModalOpen(true);
    openRouteId(record?.id || record?._id);
  }, [openRouteId]);

  const handleCloseDetails = useCallback(() => {
    setIsModalOpen(false);
    setSelectedRecord(null);
    closeRouteId();
  }, [closeRouteId]);

  const routeMatchedRecord = useMemo(
    () =>
      routeId
        ? selections.find((r) => String(r.id || r._id) === String(routeId)) || null
        : null,
    [routeId, selections]
  );
  const activeRecord = selectedRecord || routeMatchedRecord;
  const effectiveModalOpen = isModalOpen || Boolean(routeMatchedRecord);

  return (
    <div className="w-full space-y-6 max-w-7xl mx-auto pb-10">
      <SelectionTrackerKpiCards stats={kpiStats} loading={loading} />

      <LoadErrorBanner message={error} onRetry={handleRetry} />

      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
        <SelectionTrackerTabs activeTab={activeTab} onTabChange={handleTabChange} />

        <SelectionTrackerFilters
          activeTabTitle={currentTab.label}
          recordsCount={pagination.total}
          uniqueCount={pagination.uniqueStudents ?? stats.totalUnique}
          filters={filters}
          filterOptions={filterOptions}
          onFilterChange={handleFilterChange}
          onResetFilters={handleResetFilters}
          onExportFiltered={handleExportFiltered}
          loading={loading}
        />

        <SelectionTrackerTable
          selections={selections}
          loading={loading}
          onViewDetails={handleOpenDetails}
          currentPage={currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={(size) => {
            setRowsPerPage(size);
            setCurrentPage(1);
          }}
        />
      </div>

      <SelectionDetailModal
        isOpen={effectiveModalOpen}
        onClose={handleCloseDetails}
        selection={activeRecord}
      />
    </div>
  );
}
