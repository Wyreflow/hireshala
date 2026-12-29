import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertCircle,
  Eye,
  Handshake,
  Pencil,
  Plus,
  RefreshCw,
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
import { canCurrentUserEditModule } from "../../../utils/helper/subAdminAccess";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import {
  createAdminBrokerVoucher,
  deleteAdminBrokerVoucher,
  getAdminBrokerVouchers,
  recordAdminBrokerTransfer,
  updateAdminBrokerVoucher,
} from "../../../services/admin/coupon-management";
import BrokerFormModal from "./components/BrokerFormModal";
import BrokerViewModal from "./components/BrokerViewModal";
import BrokerUsersModal from "./components/BrokerUsersModal";
import BrokerTransferModal from "./components/BrokerTransferModal";
import {
  PROGRAM_FILTER_OPTIONS,
  STATUS_BADGE_MAP,
  STATUS_FILTER_OPTIONS,
  buildBrokerCsvRows,
  formatBrokerCommission,
  formatRupees,
  formatStudentAdditionalDiscount,
} from "./utils/brokerVoucherHelpers";

const EMPTY_STATS = {
  totalBrokers: 0,
  activeBrokers: 0,
  totalReferrals: 0,
  totalCommission: 0,
};

export default function BrokerVoucher() {
  const canEdit = canCurrentUserEditModule("broker_voucher");

  const [brokers, setBrokers] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [programFilter, setProgramFilter] = useState("All");

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingBroker, setEditingBroker] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [viewingBroker, setViewingBroker] = useState(null);
  const [usersBroker, setUsersBroker] = useState(null);
  const [transferBroker, setTransferBroker] = useState(null);
  const [deletingBroker, setDeletingBroker] = useState(null);

  const applyBrokerPayload = useCallback((res) => {
    if (res?.success) {
      const payload = res.data?.data || res.data || {};
      const nextBrokers = Array.isArray(payload.brokers) ? payload.brokers : [];
      setBrokers(nextBrokers);
      setStats(payload.stats || EMPTY_STATS);
      setTransferBroker((prev) =>
        prev ? nextBrokers.find((b) => b.id === prev.id) || null : null
      );
      setLoadError("");
    } else {
      setBrokers([]);
      setStats(EMPTY_STATS);
      setLoadError(res?.message || "Unable to load broker vouchers.");
    }
    setIsLoading(false);
  }, []);

  const fetchBrokers = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    const res = await getAdminBrokerVouchers();
    applyBrokerPayload(res);
  }, [applyBrokerPayload]);

  useEffect(() => {
    let cancelled = false;
    const loadInitial = async () => {
      const res = await getAdminBrokerVouchers();
      if (!cancelled) {
        applyBrokerPayload(res);
      }
    };
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [applyBrokerPayload]);

  const filteredBrokers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return brokers.filter((b) => {
      if (
        q &&
        !`${b.name} ${b.voucherName} ${b.code} ${b.email} ${b.mobile}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (
        statusFilter !== "All" &&
        (b.effectiveStatus || b.status) !== statusFilter
      ) {
        return false;
      }
      if (
        programFilter !== "All" &&
        b.applicableProgram !== programFilter
      ) {
        return false;
      }
      return true;
    });
  }, [brokers, search, statusFilter, programFilter]);

  const totalItems = filteredBrokers.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);

  const paginatedBrokers = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredBrokers.slice(start, start + rowsPerPage);
  }, [filteredBrokers, safePage, rowsPerPage]);

  const statCards = useMemo(
    () => [
      {
        id: "totalBrokers",
        title: "Total Brokers",
        value: isLoading ? "..." : stats.totalBrokers,
        subtext: "Registered broker vouchers",
        valColor: "text-blue-600",
      },
      {
        id: "activeBrokers",
        title: "Active Brokers",
        value: isLoading ? "..." : stats.activeBrokers,
        subtext: "Currently active vouchers",
        valColor: "text-emerald-600",
      },
      {
        id: "totalReferrals",
        title: "Total Referrals",
        value: isLoading ? "..." : stats.totalReferrals,
        subtext: "Recorded successful uses",
        valColor: "text-indigo-600",
      },
      {
        id: "totalCommission",
        title: "Commission Earned",
        value: isLoading ? "..." : formatRupees(stats.totalCommission),
        subtext: "Calculated commission amount",
        valColor: "text-amber-600",
      },
    ],
    [isLoading, stats]
  );

  const existingCodes = useMemo(
    () => brokers.map((b) => b.code).filter(Boolean),
    [brokers]
  );

  const openCreateModal = () => {
    if (!canEdit) return;
    setEditingBroker(null);
    setIsFormOpen(true);
  };

  const openEditModal = (broker) => {
    if (!canEdit) return;
    setViewingBroker(null);
    setEditingBroker(broker);
    setIsFormOpen(true);
  };

  const handleSaveBroker = async (payload) => {
    setIsSubmitting(true);
    try {
      const res = editingBroker
        ? await updateAdminBrokerVoucher(editingBroker.id, payload)
        : await createAdminBrokerVoucher(payload);
      if (res?.success) {
        toast.success(
          editingBroker
            ? "Broker voucher updated successfully."
            : "Broker voucher created successfully."
        );
        setIsFormOpen(false);
        setEditingBroker(null);
        await fetchBrokers();
      } else {
        toast.error(res?.message || "Failed to save broker voucher.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveTransfer = async (brokerId, payload) => {
    setIsSubmitting(true);
    try {
      const res = await recordAdminBrokerTransfer(brokerId, payload);
      if (res?.success) {
        toast.success(
          "Transfer history saved. Pending amount updated automatically."
        );
        setTransferBroker(null);
        await fetchBrokers();
      } else {
        toast.error(res?.message || "Failed to record broker transfer.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (broker) => {
    if (!canEdit) return;
    const nextStatus = broker.status === "Active" ? "Inactive" : "Active";
    const res = await updateAdminBrokerVoucher(broker.id, {
      name: broker.name,
      email: broker.email,
      mobile: broker.mobile,
      whatsapp: broker.whatsapp || "",
      instagram: broker.instagram || "",
      linkedin: broker.linkedin || "",
      address: broker.address || "",
      voucherType: broker.voucherType || "Broker Voucher",
      voucherName: broker.voucherName,
      code: broker.code,
      applicableProgram: broker.applicableProgram,
      usageType: broker.usageType,
      usageLimit: broker.usageType === "Limited" ? broker.usageLimit : 0,
      expiryType: broker.expiryType,
      expiryDate: broker.expiryType === "Limited" ? broker.expiryDate : "",
      commissionType: broker.commissionType,
      commissionValue: broker.commissionValue,
      studentDiscount: broker.studentDiscount,
      studentDiscountType:
        broker.studentDiscount === "Yes" ? broker.studentDiscountType : "",
      studentDiscountValue:
        broker.studentDiscount === "Yes" ? broker.studentDiscountValue : 0,
      accountHolder: broker.accountHolder,
      accountNumber: broker.accountNumber,
      bankName: broker.bankName,
      ifsc: broker.ifsc,
      branch: broker.branch,
      status: nextStatus,
      note: broker.note || "",
    });
    if (res?.success) {
      toast.success(
        `Broker voucher ${nextStatus === "Active" ? "activated" : "deactivated"}.`
      );
      await fetchBrokers();
    } else {
      toast.error(res?.message || "Unable to update status.");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingBroker) return;
    const res = await deleteAdminBrokerVoucher(deletingBroker.id);
    if (res?.success) {
      toast.success("Broker voucher deleted.");
      setDeletingBroker(null);
      await fetchBrokers();
    } else {
      toast.error(res?.message || "Unable to delete broker voucher.");
      setDeletingBroker(null);
    }
  };

  const handleExport = () => {
    if (!canCurrentUserExportCsv()) {
      toast.error("You do not have permission to export CSV data.");
      return;
    }
    if (!filteredBrokers.length) {
      toast.error("No broker records to export.");
      return;
    }
    exportToCsv(
      buildBrokerCsvRows(filteredBrokers),
      "hireshala-broker-vouchers.csv"
    );
  };

  const columns = [
    {
      key: "name",
      label: "Broker Name",
      render: (row) => (
        <div className="min-w-0">
          <div className="font-semibold text-slate-800">{row.name}</div>
          <span className="block text-[10.5px] text-slate-400 mt-0.5 truncate max-w-[170px]">
            {row.voucherName}
          </span>
        </div>
      ),
    },
    {
      key: "email",
      label: "Email",
      render: (row) => <span className="text-slate-600">{row.email}</span>,
    },
    {
      key: "mobile",
      label: "Mobile No.",
      render: (row) => <span className="text-slate-600">{row.mobile}</span>,
    },
    {
      key: "code",
      label: "Voucher Code",
      render: (row) => (
        <span className="font-mono text-xs font-bold text-[#005DF6] tracking-wide">
          {row.code}
        </span>
      ),
    },
    {
      key: "applicableProgram",
      label: "Applicable Program",
      render: (row) => (
        <span className="text-slate-600">{row.applicableProgram}</span>
      ),
    },
    {
      key: "commission",
      label: "Commission",
      render: (row) => (
        <span className="font-semibold text-slate-900">
          {formatBrokerCommission(row)}
        </span>
      ),
    },
    {
      key: "studentDiscount",
      label: "Student Discount",
      render: (row) => (
        <span className="text-slate-700 font-medium">
          {formatStudentAdditionalDiscount(row)}
        </span>
      ),
    },
    {
      key: "referrals",
      label: "Referrals",
      render: (row) => {
        const isUnlimited = row.usageType === "Unlimited";
        const used = Number(row.usedCount || 0);
        const limit = Number(row.usageLimit || 0);
        const pct =
          isUnlimited || limit <= 0 ? 0 : Math.min(100, (used / limit) * 100);
        return (
          <div className="min-w-[110px]">
            <div className="text-slate-700 font-medium">
              {used} / {isUnlimited ? "Unlimited" : limit}
            </div>
            {!isUnlimited && (
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mt-1">
                <div
                  className="h-full bg-[#005DF6] rounded-full transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "users",
      label: "Users",
      render: (row) => {
        const list = Array.isArray(row.appliedUsers) ? row.appliedUsers : [];
        const count = list.length || Number(row.usedCount || 0);
        return (
          <button
            type="button"
            onClick={() => setUsersBroker(row)}
            aria-label={`View students using ${row.code}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200/80 bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#005DF6] hover:bg-[#DBEAFE] transition cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>{count}</span>
          </button>
        );
      },
    },
    {
      key: "totalCommission",
      label: "Commission Earned",
      render: (row) => {
        const earned = Number(row.totalCommission || 0);
        const pendingPayCount = Number(row.pendingPaymentCount || 0);
        if (pendingPayCount > 0 && earned === 0) {
          return (
            <div className="min-w-[130px]">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border bg-amber-50 text-amber-700 border-amber-200">
                Pending Payment
              </span>
              <span className="block text-[10px] text-slate-400 mt-1">
                {pendingPayCount} awaiting full fee
              </span>
            </div>
          );
        }
        return (
          <div className="min-w-[130px]">
            <span className="font-semibold text-slate-900">
              {formatRupees(earned)}
            </span>
            {pendingPayCount > 0 && (
              <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-amber-50 text-amber-700 border-amber-200">
                Pending Payment ({pendingPayCount})
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "transferredAmount",
      label: "Transferred",
      render: (row) => (
        <div className="min-w-[120px]">
          <div className="font-semibold text-slate-900">
            {formatRupees(row.transferredAmount)}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            {canEdit && (
              <button
                type="button"
                onClick={() => setTransferBroker(row)}
                className="text-[11px] font-semibold text-[#005DF6] hover:underline cursor-pointer"
              >
                + Add Transfer
              </button>
            )}
            <button
              type="button"
              onClick={() => setTransferBroker(row)}
              className="text-[11px] font-medium text-slate-500 hover:text-[#005DF6] hover:underline cursor-pointer"
            >
              History ({(row.transfers || []).length})
            </button>
          </div>
        </div>
      ),
    },
    {
      key: "pendingCommission",
      label: "Pending",
      render: (row) => {
        const pending = Number(row.pendingCommission || 0);
        const pendingPayCount = Number(row.pendingPaymentCount || 0);
        return (
          <div>
            <span className="font-semibold text-amber-700">
              {formatRupees(pending)}
            </span>
            {pending === 0 && pendingPayCount > 0 && (
              <span className="block text-[10px] text-slate-400 mt-0.5">
                Pending Payment
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "expiry",
      label: "Expiry",
      render: (row) => (
        <span className="text-slate-600">
          {row.expiryType === "Lifetime" ? "Lifetime" : row.expiryDate || "—"}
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
            onClick={() => setViewingBroker(row)}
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
                  if (
                    Number(row.usedCount || 0) > 0 ||
                    (row.transfers || []).length > 0
                  ) {
                    toast.error(
                      "This broker has referral or payout history. Deactivate the broker instead of deleting it."
                    );
                    return;
                  }
                  setDeletingBroker(row);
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
        icon={Handshake}
        title="Broker Vouchers"
        subtitle="Manage broker accounts, referral vouchers, commissions, payouts, and student discounts."
        badge={`${stats.activeBrokers} Active`}
        badgeTone="emerald"
        actions={
          canEdit ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            >
              <Plus size={15} />
              Create Broker Voucher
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
            onClick={() => void fetchBrokers()}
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
              All Broker Vouchers
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Track partner referral codes, earned commissions, payouts, and student usage.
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

        <div className="p-4 border-b border-slate-100 bg-slate-50/40 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <AdminSearchBar
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search broker name, code, email or mobile..."
          />
          <AdminSelect
            id="broker-filter-status"
            ariaLabel="Filter by status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            }}
            options={STATUS_FILTER_OPTIONS}
          />
          <AdminSelect
            id="broker-filter-program"
            ariaLabel="Filter by program"
            value={programFilter}
            onChange={(val) => {
              setProgramFilter(val);
              setCurrentPage(1);
            }}
            options={PROGRAM_FILTER_OPTIONS}
          />
        </div>

        <AdminDataTable
          columns={columns}
          data={paginatedBrokers}
          rowKey="id"
          minWidth="1350px"
          isLoading={isLoading}
          loadingText="Loading broker vouchers..."
          emptyText="No broker vouchers found. Create your first broker voucher."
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

      <BrokerFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingBroker(null);
        }}
        onSubmit={handleSaveBroker}
        editingBroker={editingBroker}
        existingCodes={existingCodes}
        isSubmitting={isSubmitting}
      />

      <BrokerViewModal
        isOpen={Boolean(viewingBroker)}
        onClose={() => setViewingBroker(null)}
        broker={viewingBroker}
        canEdit={canEdit}
        onEdit={openEditModal}
        onViewUsers={(b) => {
          setViewingBroker(null);
          setUsersBroker(b);
        }}
        onViewTransfers={(b) => {
          setViewingBroker(null);
          setTransferBroker(b);
        }}
      />

      <BrokerUsersModal
        isOpen={Boolean(usersBroker)}
        onClose={() => setUsersBroker(null)}
        broker={usersBroker}
      />

      <BrokerTransferModal
        isOpen={Boolean(transferBroker)}
        onClose={() => setTransferBroker(null)}
        broker={transferBroker}
        canEdit={canEdit}
        onSubmitTransfer={handleSaveTransfer}
        isSubmitting={isSubmitting}
      />

      <ConfirmModal
        isOpen={Boolean(deletingBroker)}
        onClose={() => setDeletingBroker(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Broker Voucher"
        message={`Are you sure you want to delete broker voucher "${deletingBroker?.code || ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
