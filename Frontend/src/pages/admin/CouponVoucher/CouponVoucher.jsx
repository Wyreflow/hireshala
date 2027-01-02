import { useState, useEffect, useMemo, useCallback } from "react";
import toast from "react-hot-toast";
import {
  AlertCircle,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  TicketPercent,
  Trash2,
  Users,
} from "lucide-react";
import {
  AdminDataTable,
  AdminPageHeader,
  AdminSearchBar,
  AdminSelect,
  AdminStatsGrid,
  exportToCsv,
} from "../../../components/admin/common";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import {
  canCurrentUserEditModule,
} from "../../../utils/helper/subAdminAccess";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import {
  createAdminCoupon,
  deleteAdminCoupon,
  getAdminCoupons,
  updateAdminCoupon,
} from "../../../services/admin/coupon-management";
import CouponFormModal from "./components/CouponFormModal";
import CouponViewModal from "./components/CouponViewModal";
import CouponCandidatesModal from "./components/CouponCandidatesModal";
import {
  PROGRAM_FILTER_OPTIONS,
  STATUS_BADGE_MAP,
  STATUS_FILTER_OPTIONS,
  VALIDITY_FILTER_OPTIONS,
  buildCouponCsvRows,
  formatCouponDiscount,
} from "./utils/couponHelpers";

const EMPTY_STATS = {
  totalCount: 0,
  activeCount: 0,
  totalRedemptions: 0,
  remainingUses: 0,
};

export default function CouponVoucher() {
  const canEdit = canCurrentUserEditModule("coupon_and_voucher");

  const [vouchers, setVouchers] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [programFilter, setProgramFilter] = useState("All");
  const [validityFilter, setValidityFilter] = useState("All");

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [viewingVoucher, setViewingVoucher] = useState(null);
  const [candidatesVoucher, setCandidatesVoucher] = useState(null);
  const [deletingVoucher, setDeletingVoucher] = useState(null);

  const fetchCoupons = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    const res = await getAdminCoupons();
    if (res?.success) {
      const payload = res.data?.data || res.data || {};
      setVouchers(Array.isArray(payload.vouchers) ? payload.vouchers : []);
      setStats(payload.stats || EMPTY_STATS);
    } else {
      setVouchers([]);
      setStats(EMPTY_STATS);
      setLoadError(res?.message || "Unable to load discount coupons.");
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchCoupons();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchCoupons]);

  const filteredVouchers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (
        query &&
        !`${v.code} ${v.name} ${v.voucherId || ""}`
          .toLowerCase()
          .includes(query)
      ) {
        return false;
      }
      if (
        statusFilter !== "All" &&
        (v.effectiveStatus || v.status) !== statusFilter
      ) {
        return false;
      }
      if (
        programFilter !== "All" &&
        v.applicableProgram !== programFilter
      ) {
        return false;
      }
      if (validityFilter !== "All" && v.expiryType !== validityFilter) {
        return false;
      }
      return true;
    });
  }, [vouchers, search, statusFilter, programFilter, validityFilter]);

  const totalItems = filteredVouchers.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);

  const paginatedVouchers = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredVouchers.slice(start, start + rowsPerPage);
  }, [filteredVouchers, safePage, rowsPerPage]);

  const statCards = useMemo(
    () => [
      {
        id: "totalCount",
        title: "Total Discount Coupons",
        value: isLoading ? "..." : stats.totalCount,
        subtext: "All created discount coupon codes",
        valColor: "text-blue-600",
      },
      {
        id: "activeCount",
        title: "Active Discount Coupons",
        value: isLoading ? "..." : stats.activeCount,
        subtext: "Currently available for candidates",
        valColor: "text-emerald-600",
      },
      {
        id: "totalRedemptions",
        title: "Total Redemptions",
        value: isLoading ? "..." : stats.totalRedemptions,
        subtext: "Successful code uses",
        valColor: "text-indigo-600",
      },
      {
        id: "remainingUses",
        title: "Remaining Uses",
        value: isLoading ? "..." : stats.remainingUses,
        subtext: "Across limited-use codes",
        valColor: "text-amber-600",
      },
    ],
    [isLoading, stats]
  );

  const existingCodes = useMemo(
    () => vouchers.map((v) => v.code).filter(Boolean),
    [vouchers]
  );

  const openCreateModal = () => {
    if (!canEdit) return;
    setEditingVoucher(null);
    setIsFormOpen(true);
  };

  const openEditModal = (voucher) => {
    if (!canEdit) return;
    setViewingVoucher(null);
    setEditingVoucher(voucher);
    setIsFormOpen(true);
  };

  const handleSaveCoupon = async (payload) => {
    setIsSubmitting(true);
    try {
      const res = editingVoucher
        ? await updateAdminCoupon(editingVoucher.id, payload)
        : await createAdminCoupon(payload);
      if (res?.success) {
        toast.success(
          editingVoucher
            ? "Discount coupon updated successfully."
            : "Discount coupon created successfully."
        );
        setIsFormOpen(false);
        setEditingVoucher(null);
        await fetchCoupons();
      } else {
        toast.error(res?.message || "Failed to save discount coupon.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (voucher) => {
    if (!canEdit) return;
    const nextStatus = voucher.status === "Active" ? "Inactive" : "Active";
    const res = await updateAdminCoupon(voucher.id, {
      voucherType: voucher.voucherType || "Discount Voucher",
      name: voucher.name,
      code: voucher.code,
      discountType: voucher.discountType,
      discountValue: voucher.discountValue,
      applicableProgram: voucher.applicableProgram,
      usageType: voucher.usageType,
      usageLimit: voucher.usageType === "Limited" ? voucher.usageLimit : 0,
      expiryType: voucher.expiryType,
      expiryDate: voucher.expiryType === "Limited" ? voucher.expiryDate : "",
      status: nextStatus,
      internalNote: voucher.internalNote || "",
    });
    if (res?.success) {
      toast.success(
        `Discount coupon ${nextStatus === "Active" ? "activated" : "deactivated"}.`
      );
      await fetchCoupons();
    } else {
      toast.error(res?.message || "Unable to update status.");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingVoucher) return;
    const res = await deleteAdminCoupon(deletingVoucher.id);
    if (res?.success) {
      toast.success("Discount coupon deleted.");
      setDeletingVoucher(null);
      await fetchCoupons();
    } else {
      toast.error(res?.message || "Unable to delete discount coupon.");
      setDeletingVoucher(null);
    }
  };

  const handleExport = () => {
    if (!canCurrentUserExportCsv()) {
      toast.error("You do not have permission to export CSV data.");
      return;
    }
    if (!filteredVouchers.length) {
      toast.error("No discount coupons to export.");
      return;
    }
    exportToCsv(
      buildCouponCsvRows(filteredVouchers),
      "hireshala-discount-coupons.csv"
    );
  };

  const columns = [
    {
      key: "code",
      label: "Coupon Code",
      render: (row) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xs font-bold text-[#005DF6] tracking-wide">
              {row.code}
            </span>
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
              {row.voucherType === "Coupon" ? "Coupon" : "Discount Coupon"}
            </span>
          </div>
          <span className="block text-[10.5px] text-slate-400 mt-0.5">
            ID: {row.voucherId}
          </span>
        </div>
      ),
    },
    {
      key: "name",
      label: "Coupon Name",
      render: (row) => (
        <span className="font-medium text-slate-800">{row.name}</span>
      ),
    },
    {
      key: "discount",
      label: "Discount",
      render: (row) => (
        <span className="font-semibold text-slate-900">
          {formatCouponDiscount(row)}
        </span>
      ),
    },
    {
      key: "program",
      label: "Applicable Program",
      render: (row) => (
        <span className="text-slate-600">{row.applicableProgram}</span>
      ),
    },
    {
      key: "validity",
      label: "Validity",
      render: (row) => (
        <span className="text-slate-600">{row.expiryType}</span>
      ),
    },
    {
      key: "usage",
      label: "Usage",
      render: (row) => {
        const isUnlimited = row.usageType === "Unlimited";
        const used = Number(row.usedCount || 0);
        const limit = Number(row.usageLimit || 0);
        const remaining = isUnlimited
          ? "Unlimited"
          : `${Math.max(0, limit - used)} remaining`;
        const pct =
          isUnlimited || limit <= 0 ? 0 : Math.min(100, (used / limit) * 100);

        return (
          <div className="min-w-[125px]">
            <div className="text-slate-700 font-medium">
              {used} / {isUnlimited ? "Unlimited" : limit}
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-[#005DF6] rounded-full transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="block text-[10px] text-slate-400 mt-0.5">
              {remaining}
            </span>
          </div>
        );
      },
    },
    {
      key: "appliedCandidates",
      label: "Candidates Applied",
      render: (row) => {
        const list = Array.isArray(row.appliedCandidates)
          ? row.appliedCandidates
          : [];
        if (list.length === 0) {
          return <span className="text-slate-400">No candidates</span>;
        }
        const firstCandidate = list[0];
        const extraCount = list.length - 1;
        return (
          <button
            type="button"
            onClick={() => setCandidatesVoucher(row)}
            aria-label={`View candidates who applied ${row.code}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200/80 bg-[#EFF6FF] px-2.5 py-1 text-left text-[11px] font-semibold text-[#005DF6] hover:bg-[#DBEAFE] transition cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-[140px]">
              {firstCandidate?.name || "Candidate"}
            </span>
            {extraCount > 0 && (
              <span className="rounded-full bg-[#005DF6] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                +{extraCount}
              </span>
            )}
          </button>
        );
      },
    },
    {
      key: "expiryDate",
      label: "Expiry Date",
      render: (row) => (
        <span className="text-slate-600">
          {row.expiryType === "Lifetime" ? "No Expiry" : row.expiryDate || "—"}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => {
        const effective = row.effectiveStatus || row.status || "Active";
        const cls = STATUS_BADGE_MAP[effective] || STATUS_BADGE_MAP.Active;
        return (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border ${cls}`}
          >
            {effective}
          </span>
        );
      },
    },
    {
      key: "actions",
      label: "Actions",
      stickyRight: true,
      render: (row) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={() => setViewingVoucher(row)}
            aria-label={`View ${row.code}`}
            title="View details"
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#005DF6] hover:bg-blue-50 transition cursor-pointer"
          >
            <Eye size={14} />
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => openEditModal(row)}
                aria-label={`Edit ${row.code}`}
                title="Edit"
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#005DF6] hover:bg-blue-50 transition cursor-pointer"
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={() => void handleToggleStatus(row)}
                className="px-2 py-1 rounded-lg text-[10.5px] font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer"
              >
                {row.status === "Active" ? "Deactivate" : "Activate"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (Number(row.usedCount || 0) > 0) {
                    toast.error(
                      "This discount coupon has redemption history. Deactivate it instead of deleting it."
                    );
                    return;
                  }
                  setDeletingVoucher(row);
                }}
                aria-label={`Delete ${row.code}`}
                title="Delete"
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif]">
      <AdminPageHeader
        icon={TicketPercent}
        title="Discount Coupon"
        subtitle="Create, manage, and track discount coupons for candidate programs."
        badge={`${stats.activeCount} Active`}
        badgeTone="emerald"
        actions={
          canEdit ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            >
              <Plus size={15} />
              Create Discount Coupon
            </button>
          ) : null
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
            onClick={() => void fetchCoupons()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      <AdminStatsGrid
        stats={statCards}
        columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      />

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-800">
              All Discount Coupons
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Filter by status, program, or validity and monitor redemptions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={!canCurrentUserExportCsv()}
              className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-slate-100 bg-slate-50/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <AdminSearchBar
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search coupon code or name..."
          />
          <AdminSelect
            id="coupon-filter-status"
            ariaLabel="Filter by status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            }}
            options={STATUS_FILTER_OPTIONS}
          />
          <AdminSelect
            id="coupon-filter-program"
            ariaLabel="Filter by program"
            value={programFilter}
            onChange={(val) => {
              setProgramFilter(val);
              setCurrentPage(1);
            }}
            options={PROGRAM_FILTER_OPTIONS}
          />
          <AdminSelect
            id="coupon-filter-validity"
            ariaLabel="Filter by validity"
            value={validityFilter}
            onChange={(val) => {
              setValidityFilter(val);
              setCurrentPage(1);
            }}
            options={VALIDITY_FILTER_OPTIONS}
          />
        </div>

        <AdminDataTable
          columns={columns}
          data={paginatedVouchers}
          rowKey="id"
          minWidth="980px"
          isLoading={isLoading}
          loadingText="Loading discount coupons..."
          emptyText="No discount coupons found. Create your first discount coupon."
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

      <CouponFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingVoucher(null);
        }}
        onSubmit={handleSaveCoupon}
        editingVoucher={editingVoucher}
        existingCodes={existingCodes}
        isSubmitting={isSubmitting}
      />

      <CouponViewModal
        isOpen={Boolean(viewingVoucher)}
        onClose={() => setViewingVoucher(null)}
        voucher={viewingVoucher}
        canEdit={canEdit}
        onEdit={openEditModal}
        onViewCandidates={(voucher) => {
          setViewingVoucher(null);
          setCandidatesVoucher(voucher);
        }}
      />

      <CouponCandidatesModal
        isOpen={Boolean(candidatesVoucher)}
        onClose={() => setCandidatesVoucher(null)}
        voucher={candidatesVoucher}
      />

      <ConfirmModal
        isOpen={Boolean(deletingVoucher)}
        onClose={() => setDeletingVoucher(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Discount Coupon"
        message={`Are you sure you want to delete "${deletingVoucher?.code || ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
