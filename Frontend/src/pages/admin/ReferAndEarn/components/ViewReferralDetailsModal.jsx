import { useState } from "react";
import toast from "react-hot-toast";
import {
  Activity,
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  Copy,
  Gift,
  History,
  IndianRupee,
  Info,
  Layers,
  Mail,
  Pencil,
  Percent,
  Phone,
  Ticket,
  UserCheck,
  Wallet,
} from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import {
  BANK_VERIFICATION_STATUSES,
  formatCommissionLabel,
  formatINR,
  getApprovedReferralCount,
  getEarnedCommission,
  getRemainingCommission,
} from "../utils/referEarnUtils";

const DETAIL_TABS = [
  { id: "profile", label: "Profile Details", icon: UserCheck },
  { id: "referrals", label: "Referral History", icon: History },
  { id: "bank", label: "Bank Details", icon: Building2 },
  { id: "payout", label: "Payout History", icon: Wallet },
];

const getTodayIso = () => new Date().toISOString().slice(0, 10);

export default function ViewReferralDetailsModal({
  isOpen,
  onClose,
  account,
  onEditAccount,
  onSaveBankDetails,
  onRecordPayout,
}) {
  const [prevId, setPrevId] = useState(account?.id || null);
  const [activeTab, setActiveTab] = useState("profile");
  const [copiedCode, setCopiedCode] = useState(false);

  // Bank form state
  const [bankForm, setBankForm] = useState(() => ({
    holder: account?.bank?.holder || "",
    name: account?.bank?.name || "",
    account: account?.bank?.account || "",
    ifsc: account?.bank?.ifsc || "",
    branch: account?.bank?.branch || "",
    status: account?.bank?.status || "Not Submitted",
  }));

  // Payout form state
  const [payoutForm, setPayoutForm] = useState(() => ({
    amount: "",
    date: getTodayIso(),
    transaction: "",
    remark: "",
  }));

  if ((account?.id || null) !== prevId) {
    setPrevId(account?.id || null);
    setActiveTab("profile");
    setBankForm({
      holder: account?.bank?.holder || "",
      name: account?.bank?.name || "",
      account: account?.bank?.account || "",
      ifsc: account?.bank?.ifsc || "",
      branch: account?.bank?.branch || "",
      status: account?.bank?.status || "Not Submitted",
    });
    setPayoutForm({
      amount: "",
      date: getTodayIso(),
      transaction: "",
      remark: "",
    });
  }

  if (!isOpen || !account) return null;

  const remainingAmount = getRemainingCommission(account);
  const earnedAmount = getEarnedCommission(account);
  const approvedCount = getApprovedReferralCount(account);

  const handleCopyCode = async () => {
    if (!account.code || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(account.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleBankSubmit = (e) => {
    e.preventDefault();
    onSaveBankDetails(account.id, {
      holder: bankForm.holder.trim(),
      name: bankForm.name.trim(),
      account: bankForm.account.trim(),
      ifsc: bankForm.ifsc.trim().toUpperCase(),
      branch: bankForm.branch.trim(),
      status: bankForm.status,
    });
  };

  const handlePayoutSubmit = (e) => {
    e.preventDefault();
    const numericAmount = Number(payoutForm.amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      toast.error("Enter a valid payout amount greater than ₹0.");
      return;
    }
    if (numericAmount > remainingAmount) {
      toast.error("Payout cannot exceed remaining commission.");
      return;
    }
    if (!payoutForm.transaction.trim()) {
      toast.error("Enter a Transaction / UTR ID.");
      return;
    }

    onRecordPayout(account.id, {
      amount: numericAmount,
      date: payoutForm.date || getTodayIso(),
      transaction: payoutForm.transaction.trim(),
      remark: payoutForm.remark.trim(),
    });

    setPayoutForm({
      amount: "",
      date: getTodayIso(),
      transaction: "",
      remark: "",
    });
  };

  const profileRows = [
    {
      label: "Candidate Name",
      value: account.name,
      icon: UserCheck,
      iconClass: "bg-blue-50 text-[#005DF6]",
    },
    {
      label: "Hireshala ID",
      value: account.hireshalaId,
      icon: BadgeCheck,
      iconClass: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Email ID",
      value: account.email,
      icon: Mail,
      iconClass: "bg-slate-100 text-slate-600",
    },
    {
      label: "Mobile Number",
      value: account.mobile,
      icon: Phone,
      iconClass: "bg-slate-100 text-slate-600",
    },
    {
      label: "Enrolled Program",
      value: account.program,
      icon: Layers,
      iconClass: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Enrollment Amount",
      value: formatINR(account.enrollmentAmount),
      icon: IndianRupee,
      iconClass: "bg-emerald-50 text-emerald-600",
    },
    ...(account.joinedWithCode
      ? [
          {
            label: "Joined Via Referral Code",
            value: account.joinedReferrerName
              ? `${account.joinedWithCode} (${account.joinedReferrerName})`
              : account.joinedWithCode,
            icon: Ticket,
            iconClass: "bg-blue-50 text-[#005DF6]",
          },
        ]
      : []),
    {
      label: "Commission",
      value: formatCommissionLabel(account.type, account.value),
      icon: Percent,
      iconClass: "bg-amber-50 text-amber-600",
    },
    {
      label: "Account Status",
      value: account.status,
      icon: Activity,
      iconClass:
        account.status === "Active"
          ? "bg-emerald-50 text-emerald-600"
          : "bg-slate-100 text-slate-600",
    },
    {
      label: "Account Created",
      value: account.createdAt,
      icon: Calendar,
      iconClass: "bg-slate-100 text-slate-600",
    },
  ];

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={Gift}
      title="Candidate Referral Details"
      subtitle={`${account.name} · ${account.hireshalaId}`}
      maxWidth="max-w-4xl"
      footer={
        <div className="flex items-center justify-end gap-2.5 w-full">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onEditAccount(account)}
            className="h-9 px-4 rounded-lg bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Account
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 border-b border-slate-200 pb-2.5">
          {DETAIL_TABS.map((tab) => {
            const TabIcon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  isSelected
                    ? "bg-[#EFF5FF] text-[#005DF6] border border-[#BFDBFE]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-slate-200/70"
                }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="h-[430px] sm:h-[460px] overflow-y-auto pr-1">
          {/* TAB 1: PROFILE DETAILS */}
          {activeTab === "profile" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-slate-200/80 bg-slate-50/60 flex items-start gap-3 h-full min-h-[68px]">
                <div className="w-8 h-8 rounded-md bg-blue-50 text-[#005DF6] flex items-center justify-center shrink-0 mt-0.5">
                  <Gift className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-[11px] text-slate-500 mb-1">
                    Referral Code
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-xs font-mono font-bold text-[#005DF6]">
                      {account.code}
                    </strong>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedCode ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {profileRows.map((item) => {
                const ItemIcon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="p-3 rounded-lg border border-slate-200/80 bg-white flex items-start gap-3 h-full min-h-[68px]"
                  >
                    <div
                      className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${item.iconClass}`}
                    >
                      <ItemIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] text-slate-500 mb-0.5">
                        {item.label}
                      </span>
                      <strong className="text-xs font-semibold text-slate-800 break-words">
                        {item.value || "—"}
                      </strong>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 pb-1.5 border-b border-slate-100">
                Commission Summary
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3.5">
                  <span className="block text-[11px] text-slate-500">
                    Total Referrals
                  </span>
                  <strong className="mt-1 block text-lg font-bold text-slate-900 tabular-nums">
                    {approvedCount}
                  </strong>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3.5">
                  <span className="block text-[11px] text-slate-500">
                    Total Earned
                  </span>
                  <strong className="mt-1 block text-lg font-bold text-emerald-700 tabular-nums">
                    {formatINR(earnedAmount)}
                  </strong>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3.5">
                  <span className="block text-[11px] text-slate-500">
                    Remaining Amount
                  </span>
                  <strong className="mt-1 block text-lg font-bold text-[#005DF6] tabular-nums">
                    {formatINR(remainingAmount)}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: REFERRAL HISTORY */}
        {activeTab === "referrals" && (
          <div className="rounded-lg border border-slate-200 overflow-x-auto">
            {(account.referrals || []).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No referral records available.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap [overflow-wrap:normal] break-normal">
                    <th className="py-3 px-3.5">Referral ID</th>
                    <th className="py-3 px-3.5">Candidate</th>
                    <th className="py-3 px-3.5">Program</th>
                    <th className="py-3 px-3.5">Enrollment Amount</th>
                    <th className="py-3 px-3.5">Commission</th>
                    <th className="py-3 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 [overflow-wrap:normal] break-normal">
                  {account.referrals.map((refItem) => (
                    <tr key={refItem.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {refItem.recordId || refItem.id}
                      </td>
                      <td className="py-3 px-3.5 font-semibold text-slate-800 whitespace-nowrap">
                        {refItem.name}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600 whitespace-nowrap">
                        {refItem.program}
                      </td>
                      <td className="py-3 px-3.5 tabular-nums text-slate-700 whitespace-nowrap">
                        {formatINR(refItem.amount)}
                      </td>
                      <td className="py-3 px-3.5 font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {refItem.status === "Approved"
                          ? formatINR(refItem.commission)
                          : "—"}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap [overflow-wrap:normal] break-normal ${
                            refItem.status === "Approved"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : refItem.status === "Pending Full Payment"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-rose-50 text-rose-700 border-rose-200"
                          }`}
                        >
                          {refItem.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 3: BANK DETAILS */}
        {activeTab === "bank" && (
          <form onSubmit={handleBankSubmit} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-blue-200/80 bg-[#EFF5FF]/80 px-3.5 py-2.5 text-xs text-[#1E40AF]">
              <Info className="w-4 h-4 text-[#005DF6] shrink-0 mt-0.5" />
              <span>
                Bank details are private and used strictly for verifying and
                processing candidate referral commission payouts.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="admin-bank-holder"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Account Holder Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="admin-bank-holder"
                  type="text"
                  required
                  value={bankForm.holder}
                  onChange={(e) =>
                    setBankForm((prev) => ({ ...prev, holder: e.target.value }))
                  }
                  placeholder="Enter account holder name"
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-bank-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Bank Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="admin-bank-name"
                  type="text"
                  required
                  value={bankForm.name}
                  onChange={(e) =>
                    setBankForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="e.g. HDFC Bank"
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-bank-account"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Account Number <span className="text-rose-500">*</span>
                </label>
                <input
                  id="admin-bank-account"
                  type="text"
                  required
                  value={bankForm.account}
                  onChange={(e) =>
                    setBankForm((prev) => ({ ...prev, account: e.target.value }))
                  }
                  placeholder="Enter bank account number"
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-bank-ifsc"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  IFSC Code <span className="text-rose-500">*</span>
                </label>
                <input
                  id="admin-bank-ifsc"
                  type="text"
                  required
                  value={bankForm.ifsc}
                  onChange={(e) =>
                    setBankForm((prev) => ({
                      ...prev,
                      ifsc: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="e.g. HDFC0001234"
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono uppercase text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-bank-branch"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Branch
                </label>
                <input
                  id="admin-bank-branch"
                  type="text"
                  value={bankForm.branch}
                  onChange={(e) =>
                    setBankForm((prev) => ({ ...prev, branch: e.target.value }))
                  }
                  placeholder="Branch city / name"
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-bank-status"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Verification Status
                </label>
                <select
                  id="admin-bank-status"
                  value={bankForm.status}
                  onChange={(e) =>
                    setBankForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                >
                  {BANK_VERIFICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold transition cursor-pointer"
              >
                Save Bank Details
              </button>
            </div>
          </form>
        )}

        {/* TAB 4: PAYOUT HISTORY */}
        {activeTab === "payout" && (
          <div className="space-y-5">
            <form
              onSubmit={handlePayoutSubmit}
              className="rounded-lg border border-slate-200/90 bg-slate-50/50 p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Record Commission Payout
                </h3>
                <span className="text-xs font-semibold text-[#005DF6] tabular-nums">
                  Remaining Balance: {formatINR(remainingAmount)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="admin-payout-amount"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Payment Amount (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="admin-payout-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={payoutForm.amount}
                    onChange={(e) =>
                      setPayoutForm((prev) => ({
                        ...prev,
                        amount: e.target.value,
                      }))
                    }
                    placeholder="Enter payout amount"
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-payout-date"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Payment Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="admin-payout-date"
                    type="date"
                    required
                    value={payoutForm.date}
                    onChange={(e) =>
                      setPayoutForm((prev) => ({ ...prev, date: e.target.value }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-payout-transaction"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Transaction / UTR ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="admin-payout-transaction"
                    type="text"
                    required
                    value={payoutForm.transaction}
                    onChange={(e) =>
                      setPayoutForm((prev) => ({
                        ...prev,
                        transaction: e.target.value,
                      }))
                    }
                    placeholder="e.g. UTR100004"
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-payout-remark"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Payment Remarks
                  </label>
                  <input
                    id="admin-payout-remark"
                    type="text"
                    value={payoutForm.remark}
                    onChange={(e) =>
                      setPayoutForm((prev) => ({
                        ...prev,
                        remark: e.target.value,
                      }))
                    }
                    placeholder="Optional payout note"
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
                  />
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={remainingAmount <= 0}
                  className="h-9 px-4 rounded-lg bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Record Payout
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Previous Payouts
              </h3>
              <div className="rounded-lg border border-slate-200 overflow-x-auto">
                {(account.payouts || []).length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    No payout history available.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-3.5">Date</th>
                        <th className="py-3 px-3.5">Amount</th>
                        <th className="py-3 px-3.5">Transaction ID</th>
                        <th className="py-3 px-3.5">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {account.payouts.map((payout, idx) => (
                        <tr
                          key={`${payout.transaction}-${idx}`}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="py-3 px-3.5 text-slate-600 whitespace-nowrap">
                            {payout.date}
                          </td>
                          <td className="py-3 px-3.5 font-semibold text-emerald-700 tabular-nums">
                            {formatINR(payout.amount)}
                          </td>
                          <td className="py-3 px-3.5 font-mono text-[11px] text-slate-700">
                            {payout.transaction}
                          </td>
                          <td className="py-3 px-3.5 text-slate-500">
                            {payout.remark || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </AdminModal>
  );
}
