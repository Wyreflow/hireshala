import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Plus, RotateCcw, Search, UserPlus, X } from "lucide-react";
import {
  AdminPageHeader,
  AdminStatsGrid,
  CommonPagination,
  CustomFilterSelect,
  DateRangePickerPopover,
} from "../../../components/admin/common";
import LoadErrorBanner from "../../../components/admin/common/LoadErrorBanner";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { exportToCsv } from "../../../utils/helper/exportCsv";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import { canCurrentUserEditModule } from "../../../utils/helper/subAdminAccess";
import {
  createAdminCreatedRecruiter,
  getAdminCreatedRecruiterOverview,
  getAdminCreatedRecruiters,
  updateAdminCreatedRecruiterAccess,
  updateAdminCreatedRecruiterCompany,
  updateAdminCreatedRecruiterPlan,
  updateAdminCreatedRecruiterProfile,
  updateAdminCreatedRecruiterStatus,
} from "../../../services/admin/admin-created-recruiters";
import { announceProgramPricingChange } from "../../../hooks/useProgramPricing";
import {
  mapBackendRecruiter,
  mapBackendRecruiters,
  mergeRecruiterOverview,
  mergeRecruiterPlan,
  toBackendRecruiterStatus,
  toUiAccessFields,
  toUiRecruiterStatus,
} from "../RecruiterAccounts/utils/recruiterMapper";
import { filterRecruiters } from "../RecruiterAccounts/utils/recruiterFilters";
import AdminCreatedRecruiterTable from "./components/AdminCreatedRecruiterTable";

const CreateAdminRecruiterView = lazy(
  () => import("./components/CreateAdminRecruiterView"),
);
const RecruiterAccountDetails = lazy(
  () => import("../RecruiterAccounts/Components/RecruiterAccountDetails"),
);

const PAGE_SIZE = 100;

const STATUS_TABS = [
  { key: "All", label: "All" },
  { key: "Verified", label: "Verified" },
  { key: "Rejected", label: "Rejected" },
  { key: "Blacklist", label: "Blacklist" },
];

const COMPANY_SIZES = [
  "1–10 employees",
  "11–50 employees",
  "51–200 employees",
  "201–500 employees",
  "500+ employees",
];

const ACCESS_ACTION_MESSAGES = {
  block: "Recruiter blocked. Their live posts are hidden.",
  unblock: "Recruiter unblocked. Their hidden posts are live again.",
  blacklist: "Recruiter blacklisted. Their live posts are hidden.",
  unblacklist: "Recruiter removed from the blacklist.",
  delete: "Recruiter account deleted.",
};

const fetchAllAdminCreatedRecruiters = async () => {
  const recruiters = [];
  let stats = null;
  let currentPage = 1;
  let totalPages = 1;

  while (currentPage <= totalPages) {
    const res = await getAdminCreatedRecruiters({
      page: currentPage,
      limit: PAGE_SIZE,
    });
    if (!res?.success) {
      return {
        recruiters: [],
        stats: null,
        error: res?.message || "Failed to load admin-created recruiters",
      };
    }
    const payload = res.data?.data || {};
    if (currentPage === 1 && payload.stats) {
      stats = payload.stats;
    }
    recruiters.push(...mapBackendRecruiters(payload.recruiters));
    totalPages = payload.pagination?.totalPages || 1;
    currentPage += 1;
  }

  return { recruiters, stats, error: "" };
};

export default function AdminCreatedRecruiters() {
  const [data, setData] = useState([]);
  const [serverStats, setServerStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [locationFilter, setLocationFilter] = useState("All locations");
  const [sizeFilter, setSizeFilter] = useState("All company sizes");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [lastLoginFilter, setLastLoginFilter] = useState("Any last login");

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [viewMode, setViewMode] = useState("list"); // 'list' | 'create' | 'details'
  const [selectedRecruiter, setSelectedRecruiter] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId(
    "admin-created-recruiters",
  );

  const canEdit = canCurrentUserEditModule("admin_created_recruiters");

  useEffect(() => {
    let active = true;

    const load = async () => {
      const result = await fetchAllAdminCreatedRecruiters();
      if (!active) return;
      setData(result.recruiters);
      setServerStats(result.stats);
      setLoadError(result.error);
      setIsLoading(false);
    };
    void load();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setLoadError("");
    setReloadKey((k) => k + 1);
  }, []);

  const kpiCards = useMemo(() => {
    const now = new Date();
    const todayPrefix = now.toISOString().slice(0, 10);
    const monthPrefix = todayPrefix.slice(0, 7);

    const verifiedCount = data.filter(
      (r) =>
        !r.accessBlocked &&
        (r.status?.toLowerCase().includes("verified") ||
          r.status?.toLowerCase().includes("approved")),
    ).length;

    const createdTodayLocal = data.filter((r) =>
      String(r.accountCreationDate || "").startsWith(todayPrefix),
    ).length;
    const createdMonthLocal = data.filter((r) =>
      String(r.accountCreationDate || "").startsWith(monthPrefix),
    ).length;

    return [
      {
        title: "Total Admin Created",
        value: serverStats?.total ?? data.length,
        tone: "primary",
      },
      {
        title: "Verified & Active",
        value: serverStats?.verified ?? verifiedCount,
        tone: "success",
      },
      {
        title: "Created Today",
        value: serverStats?.createdToday ?? createdTodayLocal,
        tone: "warning",
      },
      {
        title: "Created This Month",
        value: serverStats?.createdThisMonth ?? createdMonthLocal,
        tone: "indigo",
      },
    ];
  }, [data, serverStats]);

  const locations = useMemo(
    () => Array.from(new Set(data.map((r) => r.location).filter(Boolean))),
    [data],
  );

  const statusCounts = useMemo(
    () => ({
      All: data.length,
      Verified: data.filter(
        (r) =>
          r.status?.toLowerCase().includes("verified") ||
          r.status?.toLowerCase().includes("approved"),
      ).length,
      Rejected: data.filter((r) => r.status?.toLowerCase().includes("rejected"))
        .length,
      Blacklist: data.filter((r) =>
        r.status?.toLowerCase().includes("blacklist"),
      ).length,
    }),
    [data],
  );

  const filtered = useMemo(
    () =>
      filterRecruiters(data, {
        statusFilter,
        locationFilter,
        sizeFilter,
        startDate,
        endDate,
        lastLoginFilter,
        search,
      }),
    [
      data,
      statusFilter,
      locationFilter,
      sizeFilter,
      startDate,
      endDate,
      lastLoginFilter,
      search,
    ],
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * rowsPerPage;
  const pageRows = filtered.slice(start, start + rowsPerPage);

  const hasActiveFilters = Boolean(
    search.trim() ||
      statusFilter !== "All" ||
      locationFilter !== "All locations" ||
      sizeFilter !== "All company sizes" ||
      startDate ||
      endDate ||
      lastLoginFilter !== "Any last login",
  );

  const handleReset = useCallback(() => {
    setSearch("");
    setStatusFilter("All");
    setLocationFilter("All locations");
    setSizeFilter("All company sizes");
    setStartDate("");
    setEndDate("");
    setLastLoginFilter("Any last login");
    setPage(1);
  }, []);

  const showUpdatedRow = useCallback((updated) => {
    setData((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setSelectedRecruiter((current) =>
      current && current.id === updated.id ? updated : current,
    );
  }, []);

  const handleCreateRecruiter = useCallback(async (payload) => {
    const res = await createAdminCreatedRecruiter(payload);
    if (!res?.success) {
      const message =
        res?.fieldErrors?.[0]?.message ||
        res?.message ||
        "Failed to create verified recruiter account";
      toast.error(message);
      return { success: false, message };
    }

    const raw = res.data?.data?.recruiter || res.data?.recruiter;
    if (raw) {
      const mapped = mapBackendRecruiter(raw);
      setData((prev) => [mapped, ...prev.filter((r) => r.id !== mapped.id)]);
    }
    setReloadKey((k) => k + 1);
    toast.success("Verified recruiter account created successfully!");
    return { success: true };
  }, []);

  const refreshRecruiterDetails = useCallback(async (recruiter) => {
    if (!recruiter?.id) return;
    const overviewRes = await getAdminCreatedRecruiterOverview(recruiter.id);
    const enriched = overviewRes.success
      ? mergeRecruiterOverview(recruiter, overviewRes.data?.data)
      : { ...recruiter, overviewFailed: true };

    setData((prev) => prev.map((r) => (r.id === enriched.id ? enriched : r)));
    setSelectedRecruiter((current) =>
      current && current.id === enriched.id
        ? { ...current, ...enriched, status: current.status }
        : current,
    );
  }, []);

  const handleViewRecruiter = useCallback(
    async (recruiter) => {
      setSelectedRecruiter(recruiter);
      setViewMode("details");
      openRouteId(recruiter.id);
      await refreshRecruiterDetails(recruiter);
    },
    [openRouteId, refreshRecruiterDetails],
  );

  const selectedRecruiterRef = useRef(selectedRecruiter);
  useEffect(() => {
    selectedRecruiterRef.current = selectedRecruiter;
  }, [selectedRecruiter]);

  const handleUpdateStatus = useCallback(
    async (id, newStatus, _unusedAccess, reason) => {
      const current = data.find((r) => r.id === id);
      const backendStatus = toBackendRecruiterStatus(newStatus);
      if (current && newStatus === current.status) return false;
      if (!backendStatus) {
        toast.error("Invalid recruiter status selected.");
        return false;
      }

      const res = await updateAdminCreatedRecruiterStatus(
        id,
        backendStatus,
        reason,
      );
      if (!res.success) {
        toast.error(res.message || "Failed to update recruiter status");
        return false;
      }

      const savedStatus = res.data?.data?.accountStatus || backendStatus;
      const uiStatus = toUiRecruiterStatus(
        savedStatus,
        current?.profileCompleted,
      );
      if (current) {
        showUpdatedRow({
          ...current,
          status: uiStatus,
          accountStatus: savedStatus,
        });
      }
      toast.success(`Recruiter status updated to "${uiStatus}"`);
      return true;
    },
    [data, showUpdatedRow],
  );

  const handleAccessAction = useCallback(
    async (id, action, reason) => {
      const current = data.find((r) => r.id === id);
      const res = await updateAdminCreatedRecruiterAccess(id, action, reason);
      if (!res.success) {
        toast.error(res.message || `Failed to ${action} the recruiter`);
        return false;
      }

      if (action === "delete") {
        setData((prev) => prev.filter((r) => r.id !== id));
        setViewMode("list");
        setSelectedRecruiter(null);
        closeRouteId();
      } else if (current) {
        const saved = res.data?.data || {};
        showUpdatedRow({
          ...current,
          ...toUiAccessFields(
            saved.accessStatus,
            saved.accessReason,
            current.accountStatus,
            current.profileCompleted,
          ),
        });
      }

      toast.success(ACCESS_ACTION_MESSAGES[action] || "Recruiter access updated");
      return true;
    },
    [closeRouteId, data, showUpdatedRow],
  );

  const handleUpdateProfile = useCallback(async (recruiterId, payload) => {
    const res = await updateAdminCreatedRecruiterProfile(recruiterId, payload);
    if (!res?.success) {
      const message =
        res?.fieldErrors?.[0]?.message ||
        res?.message ||
        "Failed to update recruiter details";
      toast.error(message);
      return { success: false, message };
    }

    const saved = res.data?.data?.profile || res.data?.profile || {};
    const applyProfile = (rec) => {
      const nextFirst = saved.firstName ?? rec.firstName;
      const nextLast = saved.lastName ?? rec.lastName;
      const nextName =
        `${nextFirst || ""} ${nextLast || ""}`.trim() || rec.name;
      return {
        ...rec,
        firstName: nextFirst,
        lastName: nextLast,
        name: nextName,
        email: saved.personalEmail ?? rec.email,
        mobile: saved.contactNumber ?? rec.mobile,
        whatsappNo: saved.whatsappNumber ?? rec.whatsappNo,
        designation: saved.designation ?? rec.designation,
        employeeId: saved.employeeId ?? rec.employeeId,
        workLocation: saved.workLocation ?? rec.workLocation,
        location: saved.workLocation ?? rec.location,
        linkedinUrl: saved.linkedinUrl ?? rec.linkedinUrl,
      };
    };

    setData((prev) =>
      prev.map((r) => (r.id === recruiterId ? applyProfile(r) : r)),
    );
    setSelectedRecruiter((prev) =>
      prev && prev.id === recruiterId ? applyProfile(prev) : prev,
    );
    toast.success("Recruiter details updated successfully");
    return { success: true, profile: saved };
  }, []);

  const handleUpdateCompany = useCallback(async (recruiterId, payload) => {
    const res = await updateAdminCreatedRecruiterCompany(recruiterId, payload);
    if (!res?.success) {
      const message =
        res?.fieldErrors?.[0]?.message ||
        res?.message ||
        "Failed to update company details";
      toast.error(message);
      return { success: false, message };
    }

    const saved = res.data?.data?.company || res.data?.company || {};
    const applyCompany = (rec) => ({
      ...rec,
      company: saved.name ?? rec.company,
      isCompanyListed:
        typeof saved.isListed === "boolean"
          ? saved.isListed
          : (rec.isCompanyListed ?? null),
      officialEmail: saved.officialEmail ?? rec.officialEmail,
      companyContactNumber: saved.contactNumber ?? rec.companyContactNumber,
      companyWhatsapp: saved.whatsappNumber ?? rec.companyWhatsapp,
      website: saved.website ?? rec.website,
      websiteUrl: saved.website ?? rec.websiteUrl,
      linkedinCompanyPage: saved.linkedin ?? rec.linkedinCompanyPage,
      instagramProfile: saved.instagram ?? rec.instagramProfile,
      registrationNumber:
        saved.registrationNumber ??
        saved.cinNumber ??
        rec.registrationNumber ??
        rec.cinNumber ??
        "",
      cinNumber: saved.cinNumber ?? rec.cinNumber,
      yearFounded: saved.yearFounded ?? rec.yearFounded,
      companySize: saved.companySize ?? rec.companySize,
      industry: saved.industry ?? rec.industry,
      headquarters: saved.headquarters ?? rec.headquarters,
      fullAddress: saved.fullAddress ?? rec.fullAddress,
    });

    setData((prev) =>
      prev.map((r) => (r.id === recruiterId ? applyCompany(r) : r)),
    );
    setSelectedRecruiter((prev) =>
      prev && prev.id === recruiterId ? applyCompany(prev) : prev,
    );
    toast.success("Company details updated successfully");
    return { success: true, company: saved };
  }, []);

  const handleUpdatePlan = useCallback(async (recruiterId, payload) => {
    const res = await updateAdminCreatedRecruiterPlan(recruiterId, payload);
    if (!res?.success) {
      const message =
        res?.fieldErrors?.[0]?.message ||
        res?.message ||
        "Failed to update recruiter plan";
      toast.error(message);
      return { success: false, message };
    }

    const savedPlan = res.data?.data || res.data;
    setData((prev) =>
      prev.map((r) => (r.id === recruiterId ? mergeRecruiterPlan(r, savedPlan) : r)),
    );
    setSelectedRecruiter((current) =>
      current && current.id === recruiterId
        ? mergeRecruiterPlan(current, savedPlan)
        : current,
    );

    announceProgramPricingChange();
    toast.success(
      savedPlan?.planType === "Custom"
        ? "Custom Credit Plan saved"
        : "Switched to Free Plan",
    );
    return { success: true, data: savedPlan };
  }, []);

  const handleDeleteRecruiter = useCallback(
    (id, reason) => handleAccessAction(id, "delete", reason),
    [handleAccessAction],
  );

  const handleExportCsv = useCallback(() => {
    if (!canCurrentUserExportCsv()) return;
    if (filtered.length === 0) {
      toast.error("No records to export");
      return;
    }

    const headers = [
      "S.No",
      "Company Name",
      "Recruiter Name",
      "Recruiter ID",
      "Designation",
      "Email ID",
      "Mobile No",
      "Location",
      "Company Website",
      "Company Size",
      "Account Creation Date",
      "Verification Status",
      "Last Login",
    ];

    const rows = filtered.map((r, index) => [
      index + 1,
      r.company,
      r.name,
      r.uniqueId,
      r.designation,
      r.email || r.companyEmail,
      r.mobile || r.contactNo,
      r.location,
      r.website,
      r.companySize,
      r.accountCreationDate,
      r.status,
      r.lastLogin || "Never",
    ]);

    exportToCsv("admin-created-recruiters", headers, rows);
    toast.success("Admin-created recruiters exported successfully");
  }, [filtered]);

  if (viewMode === "create") {
    return (
      <Suspense fallback={null}>
        <CreateAdminRecruiterView
          onBack={() => setViewMode("list")}
          onCreateRecruiter={handleCreateRecruiter}
        />
      </Suspense>
    );
  }

  if (viewMode === "details" && selectedRecruiter) {
    return (
      <Suspense fallback={null}>
        <RecruiterAccountDetails
          recruiter={selectedRecruiter}
          breadcrumbLabel="Admin Created Recruiters"
          onBack={() => {
            setViewMode("list");
            setSelectedRecruiter(null);
            closeRouteId();
          }}
          onUpdateStatus={handleUpdateStatus}
          onAccessAction={handleAccessAction}
          onUpdateProfile={handleUpdateProfile}
          onUpdateCompany={handleUpdateCompany}
          onUpdatePlan={handleUpdatePlan}
          onDelete={handleDeleteRecruiter}
        />
      </Suspense>
    );
  }

  return (
    <div className="space-y-5 font-['Inter',sans-serif]">
      <AdminPageHeader
        icon={UserPlus}
        title="Admin Created Recruiters"
        subtitle="Create verified recruiter accounts directly and manage admin-created company recruiters."
        badge="Pre-Verified Flow"
        badgeTone="emerald"
        actions={
          canEdit ? (
            <button
              type="button"
              onClick={() => {
                setViewMode("create");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#012C95] hover:bg-[#002068] px-4 py-2.5 text-[13.5px] font-medium text-white shadow-xs transition cursor-pointer"
            >
              <Plus size={16} strokeWidth={2.2} />
              <span>Create Recruiter Account</span>
            </button>
          ) : null
        }
      />

      {loadError ? (
        <LoadErrorBanner message={loadError} onRetry={handleRetry} />
      ) : null}

      <AdminStatsGrid
        stats={kpiCards}
        columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
        className="sm:gap-5"
      />

      {/* Directory Filter Card */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-visible relative z-20">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-t-2xl">
          <div>
            <h3 className="text-base font-semibold text-slate-900 tracking-tight">
              Recruiter Directory
            </h3>
            <p className="text-xs text-slate-500 font-normal mt-0.5">
              Filter admin-created recruiter accounts by verification status, location, size, or creation date.
            </p>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100/70 border border-rose-200/70 rounded-lg transition-colors cursor-pointer self-start sm:self-auto font-medium shadow-2xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear All Filters</span>
            </button>
          )}
        </div>

        {/* Status Tabs */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-[#FAFBFD] overflow-x-auto scrollbar-hide">
          <div className="flex items-center gap-2 min-w-max">
            {STATUS_TABS.map((tab) => {
              const count = statusCounts[tab.key] ?? 0;
              const isActive = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs transition-all cursor-pointer select-none shrink-0 ${
                    isActive
                      ? "bg-[#005DF6] text-white shadow-xs font-medium"
                      : "bg-white border border-slate-200/90 text-slate-700 hover:bg-slate-50 hover:border-slate-300 font-normal"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      isActive
                        ? "bg-white/20 text-white font-medium"
                        : "bg-slate-100 text-slate-500 font-normal"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Filters */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex items-end gap-2.5 sm:gap-3">
            <div className="flex-1 min-w-[200px]">
              <label
                htmlFor="admin-created-recruiter-search"
                className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none"
              >
                Search Admin Created Recruiters
              </label>
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  id="admin-created-recruiter-search"
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by company, recruiter name, recruiter ID, email, mobile, or location..."
                  className="w-full h-9 pl-9 pr-9 text-xs bg-white border border-slate-200/90 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6] transition-all shadow-2xs font-normal"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setPage(1);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    title="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className={`h-9 px-4 text-xs rounded-xl transition-all cursor-pointer font-normal border inline-flex items-center justify-center gap-1.5 shadow-2xs shrink-0 ${
                hasActiveFilters
                  ? "bg-blue-50/80 text-[#005DF6] border-[#005DF6]/40 hover:bg-blue-100/80 font-medium"
                  : "text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border-slate-200/90"
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-start">
            <CustomFilterSelect
              label="Location"
              value={locationFilter}
              onChange={(val) => {
                setLocationFilter(val);
                setPage(1);
              }}
              options={locations}
              allLabel="All locations"
              allValue="All locations"
              placeholder="All locations"
              className="w-full"
            />

            <CustomFilterSelect
              label="Company Size"
              value={sizeFilter}
              onChange={(val) => {
                setSizeFilter(val);
                setPage(1);
              }}
              options={COMPANY_SIZES}
              allLabel="All company sizes"
              allValue="All company sizes"
              placeholder="All company sizes"
              className="w-full"
            />

            <CustomFilterSelect
              label="Last Login"
              value={lastLoginFilter}
              onChange={(val) => {
                setLastLoginFilter(val);
                setPage(1);
              }}
              options={["Today", "This Week", "This Month", "Never"]}
              allLabel="Any last login"
              allValue="Any last login"
              placeholder="Any last login"
              align="right"
              className="w-full"
            />

            <div className="w-full">
              <span className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none truncate">
                Creation Date
              </span>
              <DateRangePickerPopover
                label=""
                startDate={startDate}
                endDate={endDate}
                placeholder="Any creation date"
                onChange={({ startDate: s, endDate: e }) => {
                  setStartDate(s || "");
                  setEndDate(e || "");
                  setPage(1);
                }}
                onClear={() => {
                  setStartDate("");
                  setEndDate("");
                  setPage(1);
                }}
                placement="bottom"
                align="right"
                className="w-full"
              />
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <p className="text-xs text-slate-500">
          Loading admin-created recruiter accounts...
        </p>
      ) : null}

      <AdminCreatedRecruiterTable
        rows={pageRows}
        startIndex={start}
        onViewRecruiter={handleViewRecruiter}
        onExportFiltered={handleExportCsv}
        pagination={
          <CommonPagination
            currentPage={safePage}
            totalPages={pageCount}
            totalItems={filtered.length}
            rowsPerPage={rowsPerPage}
            onPageChange={setPage}
            onRowsPerPageChange={(n) => {
              setRowsPerPage(n);
              setPage(1);
            }}
          />
        }
      />
    </div>
  );
}
