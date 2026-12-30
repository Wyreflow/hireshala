import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertCircle,
  BarChart3,
  Download,
  Eye,
  IndianRupee,
  RefreshCw,
  TicketPercent,
  Users,
  Wallet,
} from "lucide-react";
import {
  AdminDataTable,
  AdminFilterTabs,
  AdminPageHeader,
  AdminSelect,
  AdminStatsGrid,
  exportToCsv,
} from "../../../components/admin/common";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import * as couponManagementApi from "../../../services/admin/coupon-management";
import { getAdminReferEarnOverview } from "../../../services/admin/refer-earn";
import AnalyticsBarChartCard from "./components/AnalyticsBarChartCard";
import VoucherAnalyticsDetailModal from "./components/VoucherAnalyticsDetailModal";
import {
  CATEGORY_FILTER_OPTIONS,
  CATEGORY_META,
  CATEGORY_ORDER,
  DATE_FILTER_OPTIONS,
  PROGRAM_ANALYTICS_OPTIONS,
  buildAnalyticsCsvRows,
  computeAnalyticsView,
  formatInr,
  normalizeAnalyticsSources,
} from "./utils/voucherAnalyticsUtils";

const unwrapList = (settledResult, key) => {
  if (settledResult?.status !== "fulfilled" || !settledResult.value?.success) {
    return [];
  }
  const payload = settledResult.value.data?.data || settledResult.value.data || {};
  return Array.isArray(payload[key]) ? payload[key] : [];
};

const makeCol = (key, label, render, extra = {}) => ({
  key,
  label,
  render,
  ...extra,
});

const fetchAnalyticsSources = async () => {
  const fetchAffiliates =
    typeof couponManagementApi.getAdminAffiliateVouchers === "function"
      ? couponManagementApi.getAdminAffiliateVouchers()
      : Promise.resolve({ success: false });

  const results = await Promise.allSettled([
    getAdminReferEarnOverview(),
    couponManagementApi.getAdminBrokerVouchers(),
    couponManagementApi.getAdminCoupons(),
    fetchAffiliates,
  ]);

  const anySucceeded = results.some(
    (res) => res.status === "fulfilled" && res.value?.success
  );

  if (!anySucceeded) {
    return {
      error: "Unable to load voucher and referral analytics.",
      nextSources: [],
    };
  }

  return {
    error: "",
    nextSources: normalizeAnalyticsSources({
      referralAccounts: unwrapList(results[0], "accounts"),
      brokers: unwrapList(results[1], "brokers"),
      coupons: unwrapList(results[2], "vouchers"),
      affiliates: unwrapList(results[3], "affiliates"),
    }),
  };
};

export default function VoucherAnalytics() {
  const [sources, setSources] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [dateFilter, setDateFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [programFilter, setProgramFilter] = useState("all");
  const [activeTab, setActiveTab] = useState("referral");

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [viewingRecord, setViewingRecord] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const { error, nextSources } = await fetchAnalyticsSources();
      setSources(nextSources);
      setLoadError(error);
    } catch {
      setSources([]);
      setLoadError("Unable to load voucher and referral analytics.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAnalyticsSources()
      .then(({ error, nextSources }) => {
        if (!active) return;
        setSources(nextSources);
        setLoadError(error);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSources([]);
        setLoadError("Unable to load voucher and referral analytics.");
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const analytics = useMemo(
    () =>
      computeAnalyticsView({
        sources,
        dateFilter,
        categoryFilter,
        programFilter,
      }),
    [sources, dateFilter, categoryFilter, programFilter]
  );

  const { summary, enrollmentSeries, programSeries, topSources, rows } = analytics;

  const statCards = useMemo(
    () => [
      {
        id: "enrollments",
        title: "Total Enrollments",
        value: isLoading ? "..." : summary.totalEnrollments,
        subtext: "Across selected voucher categories",
        icon: Users,
        valColor: "text-blue-600",
      },
      {
        id: "revenue",
        title: "Total Revenue",
        value: isLoading ? "..." : formatInr(summary.totalRevenue),
        subtext: "Net collected program payments",
        icon: IndianRupee,
        valColor: "text-emerald-600",
      },
      {
        id: "discounts",
        title: "Total Discounts",
        value: isLoading ? "..." : formatInr(summary.totalDiscounts),
        subtext: "Candidate fee reductions granted",
        icon: TicketPercent,
        valColor: "text-indigo-600",
      },
      {
        id: "pendingCommission",
        title: "Pending Commission",
        value: isLoading ? "..." : formatInr(summary.pendingCommission),
        subtext: "Earned minus transferred payouts",
        icon: Wallet,
        valColor: "text-amber-600",
      },
    ],
    [isLoading, summary]
  );

  const commissionCards = [
    {
      label: "Total Earned",
      value: formatInr(summary.totalEarned),
      cls: "text-slate-900",
    },
    {
      label: "Paid",
      value: formatInr(summary.totalPaid),
      cls: "text-emerald-700",
    },
    {
      label: "Pending",
      value: formatInr(summary.pendingCommission),
      cls: "text-amber-700",
    },
  ];

  const reportTabs = useMemo(
    () =>
      CATEGORY_ORDER.map((cat) => ({
        id: cat,
        label: CATEGORY_META[cat].label,
        count: rows.filter((r) => r.cat === cat).length,
      })),
    [rows]
  );

  const tabRows = useMemo(
    () => rows.filter((r) => r.cat === activeTab),
    [rows, activeTab]
  );

  const totalItems = tabRows.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTabRows = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return tabRows.slice(start, start + rowsPerPage);
  }, [tabRows, safePage, rowsPerPage]);

  const handleExport = () => {
    if (!canCurrentUserExportCsv()) {
      toast.error("You do not have permission to export CSV data.");
      return;
    }
    if (!rows.length) {
      toast.error("No analytics records to export.");
      return;
    }
    exportToCsv(buildAnalyticsCsvRows(rows), "hireshala-voucher-analytics.csv");
  };

  const topColumns = [
    makeCol("rank", "Rank", (row) => (
      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-blue-50 text-[#005DF6] text-[11px] font-bold">
        #{row.rank}
      </span>
    )),
    makeCol("owner", "Name", (row) => (
      <div className="flex items-center gap-2">
        <span className="font-semibold text-slate-800">{row.owner}</span>
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${CATEGORY_META[row.cat]?.badgeCls || ""}`}
        >
          {CATEGORY_META[row.cat]?.shortLabel}
        </span>
      </div>
    )),
    makeCol("uses", "Enrollments", (row) => (
      <span className="font-semibold text-slate-800">
        {Number(row.uses || 0).toLocaleString("en-IN")}
      </span>
    )),
    makeCol("revenue", "Revenue", (row) => (
      <span className="font-semibold text-emerald-700">
        {formatInr(row.revenue)}
      </span>
    )),
  ];

  const reportColumns = [
    makeCol("code", "Voucher Code", (row) => <span className="font-mono text-xs font-bold text-[#005DF6]">{row.code}</span>),
    makeCol("owner", "Owner", (row) => <span className="font-semibold text-slate-800">{row.owner}</span>),
    makeCol("program", "Program", (row) => <span className="text-slate-600">{row.program}</span>),
    makeCol("uses", "Enrollments", (row) => <span className="font-medium text-slate-800">{row.uses}</span>),
    makeCol("revenue", "Revenue", (row) => <span className="font-semibold text-slate-800">{formatInr(row.revenue)}</span>),
    makeCol("discount", "Discount", (row) => <span className="text-slate-600">{formatInr(row.discount)}</span>),
    makeCol("earned", "Commission", (row) => <span className="font-semibold text-indigo-700">{formatInr(row.earned)}</span>),
    makeCol(
      "action",
      "Action",
      (row) => (
        <button
          type="button"
          onClick={() => setViewingRecord(row)}
          aria-label={`View ${row.code}`}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200/80 bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[11px] font-semibold text-[#005DF6] transition cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          View
        </button>
      ),
      { stickyRight: true }
    ),
  ];

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif]">
      <AdminPageHeader
        icon={BarChart3}
        title="Voucher & Referral Analytics"
        subtitle="Performance overview across Candidate Referrals, Broker Vouchers, Discount Vouchers, and Affiliate Marketing."
        badge={`${summary.totalEnrollments.toLocaleString("en-IN")} Enrollments`}
        badgeTone="blue"
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={!canCurrentUserExportCsv()}
              className="h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              Export Report
            </button>
          </>
        }
      />

      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { id: "analytics-filter-date", label: "Filter by period", value: dateFilter, options: DATE_FILTER_OPTIONS, onChange: setDateFilter },
          { id: "analytics-filter-category", label: "Filter by category", value: categoryFilter, options: CATEGORY_FILTER_OPTIONS, onChange: (v) => { setCategoryFilter(v); if (v !== "all") setActiveTab(v); } },
          { id: "analytics-filter-program", label: "Filter by program", value: programFilter, options: PROGRAM_ANALYTICS_OPTIONS, onChange: setProgramFilter },
        ].map((flt) => (
          <AdminSelect
            key={flt.id}
            id={flt.id}
            ariaLabel={flt.label}
            value={flt.value}
            onChange={(val) => {
              flt.onChange(val);
              setCurrentPage(1);
            }}
            options={flt.options}
          />
        ))}
      </div>

      <AdminStatsGrid
        stats={statCards}
        columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <AnalyticsBarChartCard
            title="Enrollment Performance"
            subtitle="By category"
            items={enrollmentSeries}
            isLoading={isLoading}
          />
        </div>
        <div className="lg:col-span-5">
          <AnalyticsBarChartCard
            title="Revenue by Program"
            subtitle="All amounts in INR"
            items={programSeries}
            formatValue={formatInr}
            isLoading={isLoading}
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-sm sm:text-base font-semibold text-slate-800">
            Commission Overview
          </h2>
          <span className="text-[11px] font-medium text-slate-400">
            All amounts in INR
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {commissionCards.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-100 bg-[#F8FAFC] px-4 py-3.5"
            >
              <span className="text-[11px] font-medium text-slate-500">
                {item.label}
              </span>
              <strong className={`block text-lg sm:text-xl font-semibold mt-1.5 ${item.cls}`}>
                {isLoading ? "..." : item.value}
              </strong>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-semibold text-slate-800">
            Top Performing Sources
          </h2>
          <span className="text-xs text-slate-400">Ranked by enrollments</span>
        </div>
        <AdminDataTable
          columns={topColumns}
          data={topSources}
          rowKey="id"
          isLoading={isLoading}
          loadingText="Calculating top sources..."
          emptyText="No enrollments recorded for the selected filters."
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-slate-800">
              Voucher Performance Report
            </h2>
            <span className="text-xs text-slate-400">
              {totalItems} {totalItems === 1 ? "record" : "records"}
            </span>
          </div>
          <AdminFilterTabs
            tabs={reportTabs}
            activeTab={activeTab}
            onTabChange={(tab) => {
              setActiveTab(tab);
              setCurrentPage(1);
            }}
          />
        </div>

        <AdminDataTable
          columns={reportColumns}
          data={paginatedTabRows}
          rowKey="id"
          minWidth="920px"
          isLoading={isLoading}
          loadingText="Loading voucher performance report..."
          emptyText="No records available for this category and filter selection."
          paginationProps={{
            currentPage: safePage,
            totalPages,
            totalItems,
            rowsPerPage,
            onPageChange: setCurrentPage,
            onRowsPerPageChange: (size) => {
              setRowsPerPage(size);
              setCurrentPage(1);
            },
            pageSizeOptions: [5, 10, 20, 50],
          }}
        />
      </div>

      <VoucherAnalyticsDetailModal
        isOpen={Boolean(viewingRecord)}
        onClose={() => setViewingRecord(null)}
        record={viewingRecord}
      />
    </div>
  );
}
