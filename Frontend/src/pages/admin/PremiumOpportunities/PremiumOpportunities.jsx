import { useState, useCallback, useEffect, useMemo, lazy, Suspense } from "react";
import toast from "react-hot-toast";
import { Download } from "lucide-react";
import { exportToCsv } from "../../../components/admin/common";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import { resolveAdminRecruiterId } from "../../../utils/helper/adminMapperUtils";
import OpportunityTabs from "./components/OpportunityTabs";
import OpportunityKpiCards from "./components/OpportunityKpiCards";
import OpportunityFilters from "./components/OpportunityFilters";
import OpportunityTable from "./components/OpportunityTable";
import {
  deletePremiumOpportunity,
  getPremiumOpportunities,
  updatePremiumOpportunityStatus,
} from "../../../services/admin/premiumOpportunitiesService";

const OpportunityDetailModal = lazy(() => import("./components/OpportunityDetailModal"));

const EMPTY_STATS = {
  totalOpportunities: 0,
  thisMonth: 0,
  thisYear: 0,
  active: 0,
  inactive: 0,
  totalApplications: 0,
};

const EXPORT_HEADERS = [
  "S.NO.",
  "JOB ID",
  "PROFILE",
  "TYPE",
  "RECRUITER NAME",
  "RECRUITER ID",
  "MOBILE NO.",
  "EMAIL ID",
  "POSTED DATE",
  "TOTAL APPLICATIONS",
  "TODAY",
  "THIS MONTH",
  "PENDING INTERVIEWS",
  "COMPLETED INTERVIEWS",
  "STATUS",
];

export default function PremiumOpportunities() {
  const [opportunities, setOpportunities] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [activeTab, setActiveTab] = useState("All");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [selectedOpportunity, setSelectedOpportunity] = useState(null);
  const { routeId, openRouteId, closeRouteId } = useRouteModalId("premium-opportunities");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let isActive = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const isAllType = !typeFilter || typeFilter === "All" || typeFilter === "All Types";
        const isAllStatus = !statusFilter || statusFilter === "All" || statusFilter === "All Status";

        const result = await getPremiumOpportunities({
          search: debouncedSearch || "",
          type: isAllType ? activeTab : typeFilter,
          status: isAllStatus ? "All" : statusFilter,
          page: currentPage,
          limit: rowsPerPage,
        });
        if (!isActive) return;
        if (!result?.success) {
          setError(result?.message || "Could not load premium opportunities.");
          return;
        }
        const payload = result.data?.data || result.data || {};
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload.opportunities)
          ? payload.opportunities
          : Array.isArray(payload.items)
          ? payload.items
          : [];
        setOpportunities(list);
        setStats(payload.stats || EMPTY_STATS);
        setPagination(
          payload.pagination || {
            page: currentPage,
            limit: rowsPerPage,
            total: list.length,
            totalPages: Math.max(1, Math.ceil(list.length / rowsPerPage)),
          }
        );
      } catch (err) {
        if (isActive) setError(err?.message || "Could not load premium opportunities.");
      } finally {
        if (isActive) setLoading(false);
      }
    };
    void load();
    return () => { isActive = false; };
  }, [activeTab, debouncedSearch, statusFilter, typeFilter, currentPage, rowsPerPage, refreshKey]);

  const handleExportReport = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    const rows = opportunities.map((op, idx) => [
      idx + 1,
      op.jobId,
      op.profile,
      op.type,
      op.recruiterName,
      resolveAdminRecruiterId(op, { managed: true, fallback: "" }),
      op.mobile,
      op.email,
      op.postedDate,
      op.totalApplications,
      op.today,
      op.thisMonth,
      op.pendingInterviews,
      op.completedInterviews,
      op.status,
    ]);
    exportToCsv("premium_opportunities_report", EXPORT_HEADERS, rows);
    toast.success("Premium opportunities report exported successfully");
  }, [opportunities]);

  const handlePageChange = useCallback((newPage) => setCurrentPage(newPage), []);
  const handleRowsPerPageChange = useCallback((newSize) => { setRowsPerPage(newSize); setCurrentPage(1); }, []);
  const handleSelectOpportunity = useCallback((opportunity) => {
    setSelectedOpportunity(opportunity);
    setIsModalOpen(true);
    openRouteId(opportunity?.id || opportunity?.jobId);
  }, [openRouteId]);
  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setSelectedOpportunity(null);
    closeRouteId();
  }, [closeRouteId]);

  const handleDeletePost = useCallback(
    async (opportunity, reason) => {
      if (!opportunity?.id) return false;
      const res = await deletePremiumOpportunity(opportunity.type, opportunity.id, reason);
      if (!res?.success) {
        toast.error(res?.message || "Failed to delete post");
        return false;
      }
      setOpportunities((prev) => prev.filter((item) => item.id !== opportunity.id));
      setRefreshKey((k) => k + 1);
      toast.success(`${opportunity.type || "Opportunity"} post deleted successfully`);
      return true;
    },
    []
  );

  const handleStatusChange = useCallback(async (opportunity, nextStatus) => {
    if (!opportunity?.id || !nextStatus) return false;
    const res = await updatePremiumOpportunityStatus(
      opportunity.type,
      opportunity.id,
      nextStatus
    );
    if (!res?.success) {
      toast.error(res?.message || "Failed to update opportunity status");
      return false;
    }

    const updatedStatus = res.data?.data?.status || nextStatus;
    setOpportunities((prev) =>
      prev.map((item) =>
        item.id === opportunity.id ? { ...item, status: updatedStatus } : item
      )
    );
    setSelectedOpportunity((prev) =>
      prev && prev.id === opportunity.id ? { ...prev, status: updatedStatus } : prev
    );
    setRefreshKey((k) => k + 1);
    toast.success(
      `${opportunity.type || "Opportunity"} status updated to "${updatedStatus}"`
    );
    return true;
  }, []);

  const routeMatchedOpportunity = useMemo(
    () =>
      routeId
        ? opportunities.find(
            (op) => String(op.id) === String(routeId) || String(op.jobId) === String(routeId)
          ) || null
        : null,
    [routeId, opportunities]
  );
  const activeOpportunity = selectedOpportunity || routeMatchedOpportunity;
  const effectiveModalOpen = isModalOpen || Boolean(routeMatchedOpportunity);

  const hasActiveFilters = Boolean(
    debouncedSearch.trim() ||
      activeTab !== "All" ||
      (statusFilter && statusFilter !== "All" && statusFilter !== "All Status") ||
      (typeFilter && typeFilter !== "All" && typeFilter !== "All Types")
  );

  const handleClearFilters = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
    setActiveTab("All");
    setTypeFilter("All");
    setStatusFilter("All");
    setCurrentPage(1);
  }, []);

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto min-h-screen bg-[#F8FAFC] font-['Inter',sans-serif]">
      <OpportunityTabs activeTab={activeTab} onTabChange={(value) => {
        setActiveTab(value);
        setTypeFilter(value);
        setCurrentPage(1);
      }} />
      <OpportunityKpiCards stats={stats} loading={loading} />

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
          <h2 className="text-sm font-bold text-[#0F172A] whitespace-nowrap">
            Opportunity Listing{" "}
            <span className="font-normal text-xs text-[#64748B]">
              ({pagination.total} records shown)
            </span>
          </h2>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <OpportunityFilters
              search={search}
              setSearch={setSearch}
              statusFilter={statusFilter}
              setStatusFilter={(value) => { setStatusFilter(value); setCurrentPage(1); }}
              typeFilter={typeFilter}
              setTypeFilter={(value) => { const normalized = !value || value === "All Types" ? "All" : value; setTypeFilter(normalized); setActiveTab(normalized); setCurrentPage(1); }}
              statusOptions={["Active", "Inactive"]}
              typeOptions={["Job", "Internship"]}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={handleClearFilters}
            />
            <button
              type="button"
              onClick={handleExportReport}
              disabled={loading || opportunities.length === 0}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:bg-slate-50 text-xs font-semibold text-[#334155] shadow-2xs transition active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5 stroke-[2.2] text-[#64748B]" />
              <span>Export Report</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        <OpportunityTable
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearFilters}
          opportunities={opportunities}
          loading={loading}
          totalItems={pagination.total}
          totalPages={pagination.totalPages}
          currentPage={currentPage}
          rowsPerPage={rowsPerPage}
          onPageChange={handlePageChange}
          onRowsPerPageChange={handleRowsPerPageChange}
          onSelectOpportunity={handleSelectOpportunity}
          onStatusChange={handleStatusChange}
        />
      </div>

      {effectiveModalOpen && (
        <Suspense fallback={null}>
          <OpportunityDetailModal
            isOpen={effectiveModalOpen}
            onClose={handleCloseModal}
            opportunity={activeOpportunity}
            onDeletePost={handleDeletePost}
            onStatusChange={handleStatusChange}
          />
        </Suspense>
      )}
    </div>
  );
}
