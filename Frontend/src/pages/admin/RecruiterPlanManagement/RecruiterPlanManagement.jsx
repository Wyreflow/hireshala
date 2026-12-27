import { memo, useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  getAdminRecruiterPlans,
  getAdminRecruiterPlanById,
  updateAdminRecruiterPlan,
} from "../../../services/admin/admin-recruiter-plans";
import { announceProgramPricingChange } from "../../../hooks/useProgramPricing";
import PlanKpiStrip from "./components/PlanKpiStrip";
import RecruiterPlansTable from "./components/RecruiterPlansTable";
import ManageRecruiterPlanView from "./components/ManageRecruiterPlanView";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import LoadErrorBanner from "../../../components/admin/common/LoadErrorBanner";
import { AdminSearchBar } from "../../../components/admin/common";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import { RotateCcw } from "lucide-react";

const RecruiterPlanManagement = () => {
  const [recruiters, setRecruiters] = useState([]);
  const [kpis, setKpis] = useState({
    totalRecruiters: 0,
    defaultPlans: 0,
    activeCustomPlans: 0,
    expiredCustomPlans: 0,
    purchasedPaidServices: 0,
  });
  const [defaults, setDefaults] = useState({
    freeLimitPerMonth: 5,
    applicationLimitPerJob: 50,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalAll: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedRecruiter, setSelectedRecruiter] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId("recruiter-plan-management");
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const res = await getAdminRecruiterPlans({
      search: debouncedSearch,
      filter: activeFilter,
      page,
      limit: rowsPerPage,
    });

    if (!res?.success) {
      setLoadError(res?.message || "Failed to load recruiter plans.");
      setLoading(false);
      return;
    }

    const data = res.data?.data || res.data || {};
    setRecruiters(data.items || []);
    if (data.kpis) setKpis(data.kpis);
    if (data.defaults) setDefaults(data.defaults);
    if (data.pagination) setPagination(data.pagination);
    setLoading(false);
  }, [debouncedSearch, activeFilter, page, rowsPerPage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void fetchPlans();
    });
    return () => {
      active = false;
    };
  }, [fetchPlans]);

  const handleSelectFilter = useCallback((filterKey) => {
    setActiveFilter(filterKey);
    setPage(1);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
    setActiveFilter("All");
    setPage(1);
  }, []);

  const handleOpenManage = useCallback(async (recruiterId) => {
    setLoadingDetail(true);
    const res = await getAdminRecruiterPlanById(recruiterId);
    setLoadingDetail(false);

    const detail = res.data?.data || res.data;
    if (!res?.success || !detail) {
      toast.error(res?.message || "Failed to load recruiter plan details.");
      return;
    }

    setSelectedRecruiter(detail);
    openRouteId(recruiterId);
  }, [openRouteId]);

  const handleBackToList = useCallback(() => {
    setSelectedRecruiter(null);
    closeRouteId();
  }, [closeRouteId]);

  const [pendingPlanSave, setPendingPlanSave] = useState(null);

  const executeSavePlan = useCallback(
    async (recruiterId, payload) => {
      setSaving(true);
      const res = await updateAdminRecruiterPlan(recruiterId, payload);
      setSaving(false);

      if (!res?.success) {
        toast.error(res?.message || "Failed to update recruiter plan.");
        return;
      }

      toast.success(
        res.data?.message ||
          res.message ||
          "Recruiter plan configuration updated successfully."
      );
      announceProgramPricingChange();
      setSelectedRecruiter(null);
      await fetchPlans();
    },
    [fetchPlans]
  );

  const handleSavePlan = useCallback((recruiterId, payload) => {
    setPendingPlanSave({ recruiterId, payload });
  }, []);

  const handleConfirmSavePlan = useCallback(async () => {
    if (!pendingPlanSave) return;
    await executeSavePlan(pendingPlanSave.recruiterId, pendingPlanSave.payload);
    setPendingPlanSave(null);
  }, [pendingPlanSave, executeSavePlan]);

  const renderMainContent = () => {
    if (loadingDetail) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          Loading recruiter plan configuration...
        </div>
      );
    }

    if (selectedRecruiter) {
      return (
        <ManageRecruiterPlanView
          recruiter={selectedRecruiter}
          defaults={defaults}
          saving={saving}
          onBack={handleBackToList}
          onSave={handleSavePlan}
        />
      );
    }

    return (
      <>
        <PlanKpiStrip
          kpis={kpis}
          defaults={defaults}
          activeFilter={activeFilter}
          onSelectFilter={handleSelectFilter}
        />
        <RecruiterPlansTable
          recruiters={recruiters}
          loading={loading}
          activeFilter={activeFilter}
          pagination={pagination}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={(nextSize) => {
            setRowsPerPage(nextSize);
            setPage(1);
          }}
          onManageRecruiter={handleOpenManage}
        />
      </>
    );
  };

  return (
    <div className="space-y-5 pb-12 font-['Inter',sans-serif]">
      {/* Page Header & Search / Filter Controls */}
      <div className="bg-white border border-slate-200/80 rounded-2xl px-4 sm:px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3.5 shadow-2xs">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <span>Recruiter Management</span>
            <span>/</span>
            <span className="text-[#005DF6]">Recruiter Plan Management</span>
            {selectedRecruiter && (
              <span className="text-slate-500">/ View &amp; Manage Plan</span>
            )}
          </div>
          <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 mt-0.5">
            Recruiter Plan Management
          </h1>
          <p className="text-xs text-slate-500 font-normal mt-0.5">
            Monitor monthly free job quotas, custom overrides, and paid postings.
          </p>
        </div>

        {!selectedRecruiter && (
          <div className="flex flex-wrap items-center gap-2.5">
            <AdminSearchBar
              className="w-full sm:w-64"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => {
                setSearch("");
                setDebouncedSearch("");
                setPage(1);
              }}
              placeholder="Search ID, name, company, email..."
            />

            <select
              aria-label="Filter recruiters by plan"
              value={activeFilter}
              onChange={(e) => handleSelectFilter(e.target.value)}
              className="h-9 px-3 text-xs font-medium bg-white border border-slate-200/90 rounded-xl text-slate-700 focus:outline-none focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 cursor-pointer shadow-2xs"
            >
              <option value="All">All Recruiters</option>
              <option value="Default">Default Plan</option>
              <option value="ActiveCustom">Active Custom</option>
              <option value="ExpiredCustom">Expired Custom</option>
              <option value="Disabled">Disabled</option>
              <option value="PaidServices">Purchased Paid Services</option>
            </select>

            {(activeFilter !== "All" || search.trim() !== "") && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100/70 border border-rose-200/70 text-rose-600 hover:text-rose-700 text-xs font-medium transition-colors cursor-pointer shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Filter</span>
              </button>
            )}
          </div>
        )}
      </div>

      {loadError && !selectedRecruiter && (
        <LoadErrorBanner message={loadError} onRetry={fetchPlans} />
      )}

      {renderMainContent()}

      <ConfirmModal
        isOpen={Boolean(pendingPlanSave)}
        onClose={() => setPendingPlanSave(null)}
        onConfirm={handleConfirmSavePlan}
        isLoading={saving}
        variant="primary"
        title="Confirm Plan Changes"
        message={`Are you sure you want to save these plan configuration changes${
          selectedRecruiter?.companyName || selectedRecruiter?.name
            ? ` for ${selectedRecruiter.companyName || selectedRecruiter.name}`
            : ""
        }?`}
        confirmLabel="Save Changes"
      />
    </div>
  );
};

export default memo(RecruiterPlanManagement);
