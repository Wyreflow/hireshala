import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Award,
  Download,
  Eye,
  Gift,
  IndianRupee,
  Info,
  Pencil,
  RefreshCw,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import {
  AdminDataTable,
  AdminPageHeader,
  AdminSearchBar,
  AdminSelect,
  AdminStatsGrid,
  exportToCsv,
} from "../../../components/admin/common";
import {
  getAdminReferEarnOverview,
  recordAdminReferralPayout,
  saveDefaultReferralSettings,
  updateAdminReferralAccount,
  updateAdminReferralBank,
} from "../../../services/admin/refer-earn";
import {
  INITIAL_COMMISSION_DEFAULTS,
  REFERRAL_PROGRAM_FILTER_OPTIONS,
  REFERRAL_STATUS_FILTER_OPTIONS,
  formatCommissionLabel,
  formatINR,
  getApprovedReferralCount,
  getEarnedCommission,
  getPaidCommission,
  getRemainingCommission,
} from "./utils/referEarnUtils";
import EditReferralAccountModal from "./components/EditReferralAccountModal";
import ViewReferralDetailsModal from "./components/ViewReferralDetailsModal";
import { useAutoSync } from "../../../hooks/useAutoSync";

export default function ReferAndEarn({
  initialAccounts,
  disableAutoFetch = false,
}) {
  const [accounts, setAccounts] = useState(() =>
    Array.isArray(initialAccounts) ? initialAccounts : []
  );
  const [defaultType, setDefaultType] = useState(
    INITIAL_COMMISSION_DEFAULTS.type
  );
  const [defaultValue, setDefaultValue] = useState(
    INITIAL_COMMISSION_DEFAULTS.value
  );
  const [loading, setLoading] = useState(
    !disableAutoFetch && !Array.isArray(initialAccounts)
  );
  const [savingDefaults, setSavingDefaults] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [programFilter, setProgramFilter] = useState("All");

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [viewingAccountId, setViewingAccountId] = useState(null);
  const [editingAccountId, setEditingAccountId] = useState(null);

  const fetchOverview = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const res = await getAdminReferEarnOverview();
    if (!silent) setLoading(false);

    if (res?.success) {
      const payload = res.data?.data || res.data || {};
      if (Array.isArray(payload.accounts)) {
        setAccounts(payload.accounts);
      }
      if (payload.defaultSettings) {
        setDefaultType(payload.defaultSettings.type || "Fixed");
        setDefaultValue(payload.defaultSettings.value ?? 1000);
      }
    } else if (!silent) {
      toast.error(res?.message || "Failed to load Refer & Earn overview.");
    }
  }, []);

  useEffect(() => {
    if (disableAutoFetch || Array.isArray(initialAccounts)) return undefined;
    let active = true;
    getAdminReferEarnOverview()
      .then((res) => {
        if (!active) return;
        setLoading(false);
        if (res?.success) {
          const payload = res.data?.data || res.data || {};
          if (Array.isArray(payload.accounts)) {
            setAccounts(payload.accounts);
          }
          if (payload.defaultSettings) {
            setDefaultType(payload.defaultSettings.type || "Fixed");
            setDefaultValue(payload.defaultSettings.value ?? 1000);
          }
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [disableAutoFetch, initialAccounts]);

  const autoSyncEnabled = !disableAutoFetch && !Array.isArray(initialAccounts);
  useAutoSync(
    () => {
      void fetchOverview({ silent: true });
    },
    { enabled: autoSyncEnabled, intervalMs: 8000 }
  );

  const handleSaveDefaults = async () => {
    const numericVal = Number(defaultValue);
    if (
      Number.isNaN(numericVal) ||
      numericVal <= 0 ||
      (defaultType === "Percentage" && numericVal > 100)
    ) {
      toast.error(
        defaultType === "Percentage"
          ? "Enter a valid commission percentage between 0.01 and 100."
          : "Enter a valid commission amount greater than 0."
      );
      return;
    }

    if (disableAutoFetch || Array.isArray(initialAccounts)) {
      setDefaultValue(numericVal);
      setAccounts((prev) =>
        prev.map((acc) => ({
          ...acc,
          type: defaultType,
          value: numericVal,
        }))
      );
      toast.success("Default referral commission settings saved.");
      return;
    }

    setSavingDefaults(true);
    const res = await saveDefaultReferralSettings({
      type: defaultType,
      value: numericVal,
    });
    setSavingDefaults(false);

    if (res?.success) {
      const saved = res.data?.data || res.data;
      const savedType = saved?.type || defaultType;
      const savedValue = saved?.value ?? numericVal;
      setDefaultType(savedType);
      setDefaultValue(savedValue);
      setAccounts((prev) =>
        prev.map((acc) => ({
          ...acc,
          type: savedType,
          value: savedValue,
        }))
      );
      void fetchOverview({ silent: true });
      toast.success("Default referral commission settings applied to all accounts.");
    } else {
      toast.error(
        res?.fieldErrors?.[0]?.message ||
          res?.message ||
          "Failed to save default settings."
      );
    }
  };

  const replaceAccountInState = (updatedAccount) => {
    if (!updatedAccount?.id) return;
    setAccounts((prev) =>
      prev.map((acc) => (acc.id === updatedAccount.id ? updatedAccount : acc))
    );
  };

  const handleSaveAccountChanges = async (accountId, updates) => {
    if (disableAutoFetch || Array.isArray(initialAccounts)) {
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.id === accountId ? { ...acc, ...updates } : acc
        )
      );
      setEditingAccountId(null);
      toast.success("Referral account updated successfully.");
      return;
    }

    const res = await updateAdminReferralAccount(accountId, updates);
    if (res?.success) {
      const updated = res.data?.data || res.data;
      replaceAccountInState(updated);
      setEditingAccountId(null);
      toast.success("Referral account updated successfully.");
    } else {
      toast.error(
        res?.fieldErrors?.[0]?.message ||
          res?.message ||
          "Failed to update referral account."
      );
    }
  };

  const handleSaveBankDetails = async (accountId, bankData) => {
    if (disableAutoFetch || Array.isArray(initialAccounts)) {
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.id === accountId ? { ...acc, bank: bankData } : acc
        )
      );
      toast.success("Bank details saved.");
      return;
    }

    const res = await updateAdminReferralBank(accountId, bankData);
    if (res?.success) {
      const updated = res.data?.data || res.data;
      replaceAccountInState(updated);
      toast.success("Bank details saved.");
    } else {
      toast.error(
        res?.fieldErrors?.[0]?.message ||
          res?.message ||
          "Failed to save bank details."
      );
    }
  };

  const handleRecordPayout = async (accountId, payoutRecord) => {
    if (disableAutoFetch || Array.isArray(initialAccounts)) {
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.id === accountId
            ? { ...acc, payouts: [...(acc.payouts || []), payoutRecord] }
            : acc
        )
      );
      toast.success("Commission payout recorded.");
      return;
    }

    const res = await recordAdminReferralPayout(accountId, payoutRecord);
    if (res?.success) {
      const updated = res.data?.data || res.data;
      replaceAccountInState(updated);
      toast.success("Commission payout recorded.");
    } else {
      toast.error(
        res?.fieldErrors?.[0]?.message ||
          res?.message ||
          "Failed to record commission payout."
      );
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (
        q &&
        !`${acc.name || ""} ${acc.hireshalaId || ""} ${acc.code || ""} ${acc.email || ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (statusFilter !== "All" && acc.status !== statusFilter) return false;
      if (programFilter !== "All" && acc.program !== programFilter) return false;
      return true;
    });
  }, [accounts, search, statusFilter, programFilter]);

  const totalItems = filteredAccounts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedAccounts = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredAccounts.slice(start, start + rowsPerPage);
  }, [filteredAccounts, safePage, rowsPerPage]);

  const statCards = useMemo(() => {
    const activeCount = accounts.filter((a) => a.status === "Active").length;
    const totalReferrals = accounts.reduce(
      (sum, a) => sum + getApprovedReferralCount(a),
      0
    );
    const totalEarned = accounts.reduce(
      (sum, a) => sum + getEarnedCommission(a),
      0
    );
    const totalRemaining = accounts.reduce(
      (sum, a) => sum + getRemainingCommission(a),
      0
    );

    return [
      {
        id: "eligible-candidates",
        title: "Eligible Candidates",
        value: accounts.length,
        subtext: "Approved enrollments",
        tone: "primary",
        icon: Users,
      },
      {
        id: "active-accounts",
        title: "Active Accounts",
        value: activeCount,
        subtext: "Active referral codes",
        tone: "emerald",
        icon: UserCheck,
      },
      {
        id: "total-referrals",
        title: "Approved Referrals",
        value: totalReferrals,
        subtext: "Successful referrals",
        tone: "indigo",
        icon: Award,
      },
      {
        id: "total-earned",
        title: "Total Commission Earned",
        value: formatINR(totalEarned),
        subtext: "Approved commission",
        tone: "emerald",
        icon: IndianRupee,
      },
      {
        id: "remaining-commission",
        title: "Remaining Commission",
        value: formatINR(totalRemaining),
        subtext: "Pending payout",
        tone: "warning",
        icon: Wallet,
      },
    ];
  }, [accounts]);

  const handleExportCsv = () => {
    if (filteredAccounts.length === 0) {
      toast.error("No referral accounts to export.");
      return;
    }
    const headers = [
      "Candidate",
      "Hireshala ID",
      "Referral Code",
      "Program",
      "Commission Type",
      "Commission Value",
      "Approved Referrals",
      "Total Earned",
      "Paid",
      "Remaining",
      "Status",
    ];
    const rows = filteredAccounts.map((a) => [
      a.name,
      a.hireshalaId,
      a.code,
      a.program,
      a.type,
      a.value,
      getApprovedReferralCount(a),
      getEarnedCommission(a),
      getPaidCommission(a),
      getRemainingCommission(a),
      a.status,
    ]);
    exportToCsv(
      `hireshala-refer-earn-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  const viewingAccount = useMemo(
    () => accounts.find((a) => a.id === viewingAccountId) || null,
    [accounts, viewingAccountId]
  );

  const editingAccount = useMemo(
    () => accounts.find((a) => a.id === editingAccountId) || null,
    [accounts, editingAccountId]
  );

  const columns = useMemo(
    () => [
      {
        key: "sn",
        label: "SN",
        cellClassName: "py-3.5 px-3.5 text-xs text-slate-500 tabular-nums",
        render: (_row, idx) => (safePage - 1) * rowsPerPage + idx + 1,
      },
      {
        key: "candidate",
        label: "Candidate Details",
        cellClassName: "py-3.5 px-3.5",
        render: (row) => (
          <div>
            <p className="text-xs font-semibold text-slate-800">{row.name}</p>
            <span className="block text-[11px] text-slate-400 mt-0.5">
              {row.program}
            </span>
          </div>
        ),
      },
      {
        key: "hireshalaId",
        label: "Hireshala ID",
        cellClassName:
          "py-3.5 px-3.5 font-mono text-xs text-slate-700 whitespace-nowrap",
        render: (row) => row.hireshalaId,
      },
      {
        key: "code",
        label: "Voucher Code",
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (row) => (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#EFF5FF] border border-[#BFDBFE]/80 font-mono text-xs font-bold text-[#005DF6]">
            {row.code}
          </span>
        ),
      },
      {
        key: "commission",
        label: "Commission Type",
        cellClassName: "py-3.5 px-3.5 text-xs text-slate-700 whitespace-nowrap",
        render: (row) => formatCommissionLabel(row.type, row.value),
      },
      {
        key: "referrals",
        label: "Total Referrals",
        cellClassName:
          "py-3.5 px-3.5 text-xs font-semibold text-slate-800 tabular-nums",
        render: (row) => getApprovedReferralCount(row),
      },
      {
        key: "earned",
        label: "Total Earned",
        cellClassName:
          "py-3.5 px-3.5 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap",
        render: (row) => formatINR(getEarnedCommission(row)),
      },
      {
        key: "paid",
        label: "Amount Paid",
        cellClassName:
          "py-3.5 px-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap",
        render: (row) => formatINR(getPaidCommission(row)),
      },
      {
        key: "remaining",
        label: "Remaining Amount",
        cellClassName:
          "py-3.5 px-3.5 text-xs font-bold text-[#005DF6] tabular-nums whitespace-nowrap",
        render: (row) => formatINR(getRemainingCommission(row)),
      },
      {
        key: "status",
        label: "Status",
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (row) => (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              row.status === "Active"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            {row.status}
          </span>
        ),
      },
      {
        key: "actions",
        label: "Actions",
        stickyRight: true,
        render: (row) => (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewingAccountId(row.id)}
              title="View Details"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#005DF6]" />
              <span>View</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingAccountId(row.id)}
              title="Edit Account"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-slate-600" />
              <span>Edit</span>
            </button>
          </div>
        ),
      },
    ],
    [safePage, rowsPerPage]
  );

  const activeAccountCount = accounts.filter(
    (a) => a.status === "Active"
  ).length;

  return (
    <div className="space-y-5 pb-12 font-['Inter',sans-serif]">
      <AdminPageHeader
        icon={Gift}
        title="Refer & Earn Management"
        subtitle="Manage enrolled candidates, referral codes, commissions and payouts."
        badge={`${activeAccountCount} Active`}
        badgeTone="emerald"
        actions={
          !disableAutoFetch && (
            <button
              type="button"
              onClick={() => void fetchOverview()}
              disabled={loading}
              className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          )
        }
      />

      {/* Eligibility Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-[#EFF5FF]/90 px-4 py-3 text-xs text-[#1E40AF] leading-relaxed">
        <Info className="w-4 h-4 text-[#005DF6] shrink-0 mt-0.5" />
        <div>
          <strong>Eligibility:</strong> Refer &amp; Earn is automatically enabled
          for Internship Program candidates once approved and for Corporate
          Launchpad candidates after completing their full program payment.
          Corporate Launchpad referrals also credit after the referred friend
          completes full payment.
        </div>
      </div>

      {/* 5 KPI Cards */}
      <AdminStatsGrid
        stats={statCards}
        columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
      />

      {/* Default Referral Commission Settings */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm sm:text-[15px] font-semibold text-slate-800">
            Default Referral Commission Settings
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            Auto Configuration
          </span>
        </div>

        <div className="p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
            <div>
              <label
                htmlFor="default-commission-type"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Default Commission Type
              </label>
              <select
                id="default-commission-type"
                value={defaultType}
                onChange={(e) => setDefaultType(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
              >
                <option value="Fixed">Fixed Amount (₹)</option>
                <option value="Percentage">Percentage (%)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="default-commission-value"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Commission Value
              </label>
              <input
                id="default-commission-value"
                type="number"
                min="0.01"
                step="0.01"
                value={defaultValue}
                onChange={(e) => setDefaultValue(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
              />
            </div>

            <div>
              <button
                type="button"
                onClick={() => void handleSaveDefaults()}
                disabled={savingDefaults}
                className="w-full sm:w-auto h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
              >
                {savingDefaults ? "Saving..." : "Save Default Settings"}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Default ₹1,000 per successful referral. Alternatively, choose a
            percentage of the eligible enrollment amount. Saving applies to all
            existing and new referral accounts.
          </p>
        </div>
      </div>

      {/* Enrolled Candidates – Refer & Earn Accounts Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-800">
              Enrolled Candidates – Refer &amp; Earn Accounts
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Search by candidate, Hireshala ID, or referral code and manage
              commissions or payouts.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        <div className="p-4 border-b border-slate-100 bg-slate-50/40 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <AdminSearchBar
            value={search}
            onChange={(e) => {
              setSearch(typeof e === "string" ? e : e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search candidate, Hireshala ID or referral code..."
          />
          <AdminSelect
            id="refer-filter-status"
            ariaLabel="Filter by referral account status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            }}
            options={REFERRAL_STATUS_FILTER_OPTIONS}
          />
          <AdminSelect
            id="refer-filter-program"
            ariaLabel="Filter by enrolled program"
            value={programFilter}
            onChange={(val) => {
              setProgramFilter(val);
              setCurrentPage(1);
            }}
            options={REFERRAL_PROGRAM_FILTER_OPTIONS}
          />
        </div>

        <AdminDataTable
          columns={columns}
          data={paginatedAccounts}
          rowKey="id"
          loading={loading}
          minWidth="1060px"
          emptyText="No enrolled referral accounts yet."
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

      <EditReferralAccountModal
        isOpen={Boolean(editingAccount)}
        onClose={() => setEditingAccountId(null)}
        account={editingAccount}
        onSave={handleSaveAccountChanges}
      />

      <ViewReferralDetailsModal
        isOpen={Boolean(viewingAccount)}
        onClose={() => setViewingAccountId(null)}
        account={viewingAccount}
        onEditAccount={(acc) => {
          setViewingAccountId(null);
          setEditingAccountId(acc.id);
        }}
        onSaveBankDetails={handleSaveBankDetails}
        onRecordPayout={handleRecordPayout}
      />
    </div>
  );
}
