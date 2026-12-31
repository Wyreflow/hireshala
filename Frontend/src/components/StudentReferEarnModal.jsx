import { useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowUpRight,
  Award,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  History,
  IndianRupee,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { updateCandidateReferralBank } from "../services/student/referEarn.service";

const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const statusPillClass = (status) => {
  if (status === "Approved" || status === "Verified") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (status === "Pending Full Payment" || status === "Not Verified") {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (status === "Voided" || status === "Rejected") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
};

const BANK_STATUS_META = {
  Verified: {
    banner: "border-emerald-200 bg-emerald-50/80 text-emerald-900",
    sub: "Your bank account is verified and ready for commission payouts.",
    Icon: ShieldCheck,
  },
  "Not Verified": {
    banner: "border-amber-200 bg-amber-50/80 text-amber-900",
    sub: "Details submitted. Our team will verify your account shortly.",
    Icon: Clock,
  },
  Rejected: {
    banner: "border-rose-200 bg-rose-50/80 text-rose-900",
    sub: "Verification was not approved. Please review and update your bank details.",
    Icon: X,
  },
  "Not Submitted": {
    banner: "border-slate-200 bg-slate-50 text-slate-700",
    sub: "Add your bank account details to receive referral commission payouts.",
    Icon: Building2,
  },
};

const BANK_FIELD_LIMITS = {
  holder: { min: 2, max: 60 },
  name: { min: 2, max: 60 },
  account: { min: 6, max: 18 },
  ifsc: { exact: 11 },
  branch: { min: 2, max: 24 },
};

const BANK_PATTERNS = {
  holder: /^[A-Za-z][A-Za-z\s.'-]{1,59}$/,
  name: /^[A-Za-z][A-Za-z\s.&-]{1,59}$/,
  account: /^\d{6,18}$/,
  ifsc: /^[A-Z0-9]{11}$/,
  branch: /^[A-Za-z0-9\s,.'()-]{2,24}$/,
};

const sanitizeBankInput = (field, rawValue) => {
  const value = String(rawValue ?? "");
  switch (field) {
    case "holder":
      return value.replace(/[^A-Za-z\s.'-]/g, "").slice(0, BANK_FIELD_LIMITS.holder.max);
    case "name":
      return value.replace(/[^A-Za-z\s.&-]/g, "").slice(0, BANK_FIELD_LIMITS.name.max);
    case "account":
      return value.replace(/\D/g, "").slice(0, BANK_FIELD_LIMITS.account.max);
    case "ifsc":
      return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, BANK_FIELD_LIMITS.ifsc.exact);
    case "branch":
      return value.replace(/[^A-Za-z0-9\s,.'()-]/g, "").slice(0, BANK_FIELD_LIMITS.branch.max);
    default:
      return value;
  }
};

const validateBankForm = (form) => {
  const errors = {};
  const holder = form.holder.trim();
  const name = form.name.trim();
  const account = form.account.trim();
  const ifsc = form.ifsc.trim().toUpperCase();
  const branch = form.branch.trim();

  if (holder.length < BANK_FIELD_LIMITS.holder.min || !BANK_PATTERNS.holder.test(holder)) {
    errors.holder = "Account holder name must be 2–60 letters only.";
  }
  if (name.length < BANK_FIELD_LIMITS.name.min || !BANK_PATTERNS.name.test(name)) {
    errors.name = "Bank name must be 2–60 letters only.";
  }
  if (!BANK_PATTERNS.account.test(account)) {
    errors.account = "Account number must be 6–18 digits only.";
  }
  if (!BANK_PATTERNS.ifsc.test(ifsc)) {
    errors.ifsc = "IFSC code must be 11 alphanumeric characters (e.g. HDFC0001234).";
  }
  if (branch && (!BANK_PATTERNS.branch.test(branch) || !/[A-Za-z]/.test(branch))) {
    errors.branch = "Branch must be 2–24 characters and include letters.";
  }

  return errors;
};

const getInitials = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export default function StudentReferEarnModal({
  isOpen,
  onClose,
  account,
  onAccountUpdated,
}) {
  const [prevId, setPrevId] = useState(account?.id || null);
  const [activeTab, setActiveTab] = useState("overview");
  const [copied, setCopied] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [bankErrors, setBankErrors] = useState({});

  const [bankForm, setBankForm] = useState(() => ({
    holder: sanitizeBankInput("holder", account?.bank?.holder || ""),
    name: sanitizeBankInput("name", account?.bank?.name || ""),
    account: sanitizeBankInput("account", account?.bank?.account || ""),
    ifsc: sanitizeBankInput("ifsc", account?.bank?.ifsc || ""),
    branch: sanitizeBankInput("branch", account?.bank?.branch || ""),
  }));

  if ((account?.id || null) !== prevId) {
    setPrevId(account?.id || null);
    setActiveTab("overview");
    setBankErrors({});
    setBankForm({
      holder: sanitizeBankInput("holder", account?.bank?.holder || ""),
      name: sanitizeBankInput("name", account?.bank?.name || ""),
      account: sanitizeBankInput("account", account?.bank?.account || ""),
      ifsc: sanitizeBankInput("ifsc", account?.bank?.ifsc || ""),
      branch: sanitizeBankInput("branch", account?.bank?.branch || ""),
    });
  }

  if (!isOpen || !account) return null;

  const referrals = Array.isArray(account.referrals) ? account.referrals : [];
  const payouts = Array.isArray(account.payouts) ? account.payouts : [];
  const approvedReferrals = referrals.filter((r) => r.status === "Approved");
  const totalEarned = approvedReferrals.reduce(
    (sum, r) => sum + Number(r.commission || 0),
    0
  );
  const totalPaid = payouts.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const remaining = Math.max(0, totalEarned - totalPaid);

  const rewardLabel =
    account.type === "Percentage"
      ? `${account.value}% per referral`
      : `${formatINR(account.value)} per referral`;

  const bankStatus = account.bank?.status || "Not Submitted";
  const bankMeta = BANK_STATUS_META[bankStatus] || BANK_STATUS_META["Not Submitted"];
  const BankBannerIcon = bankMeta.Icon;

  const tabs = [
    { id: "overview", label: "Overview", icon: Gift },
    {
      id: "referrals",
      label: "Referral History",
      icon: History,
      count: referrals.length,
    },
    { id: "bank", label: "Bank Details", icon: Building2 },
    {
      id: "payouts",
      label: "Payout History",
      icon: Wallet,
      count: payouts.length,
    },
  ];

  const handleCopy = async () => {
    if (!account.code || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(account.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy referral code.");
    }
  };

  const handleShareWhatsApp = () => {
    const text = `Hey! Join Hireshala using my referral code ${account.code} and kickstart your career journey: https://hireshala.com`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleBankFieldChange = (field, rawValue) => {
    const sanitized = sanitizeBankInput(field, rawValue);
    setBankForm((prev) => ({ ...prev, [field]: sanitized }));
    setBankErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleBankSubmit = async (e) => {
    e.preventDefault();
    if (savingBank) return;
    const errors = validateBankForm(bankForm);
    if (Object.keys(errors).length > 0) {
      setBankErrors(errors);
      toast.error(Object.values(errors)[0]);
      return;
    }
    setBankErrors({});
    const cleanIfsc = bankForm.ifsc.trim().toUpperCase();
    setSavingBank(true);
    try {
      const response = await updateCandidateReferralBank({
        holder: bankForm.holder.trim(),
        name: bankForm.name.trim(),
        account: bankForm.account.trim(),
        ifsc: cleanIfsc,
        branch: bankForm.branch.trim(),
        ...(account?.program ? { program: account.program } : {}),
      });
      const updatedAccount = response?.data?.data || response?.data;
      if (updatedAccount) {
        onAccountUpdated?.(updatedAccount);
      }
      toast.success("Bank details saved for verification.");
    } catch (err) {
      const fieldMsg = err?.response?.data?.errors?.[0]?.message;
      toast.error(
        fieldMsg ||
          err?.response?.data?.message ||
          "Could not save bank details. Please verify your inputs."
      );
    } finally {
      setSavingBank(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[3px] p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-refer-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden font-['Inter',sans-serif]">
        {/* Clean White Header */}
        <div className="bg-white px-5 sm:px-6 py-4 text-slate-900 border-b border-slate-200">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md bg-slate-100 border border-slate-200 text-[#0052CC] flex items-center justify-center shrink-0">
                <Gift className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2
                    id="student-refer-modal-title"
                    className="text-base sm:text-lg font-bold tracking-tight text-slate-900"
                  >
                    Refer &amp; Earn — Rewards &amp; Payouts
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {account.status}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-500 mt-0.5 truncate">
                  {account.program} · ID: {account.hireshalaId} · {rewardLabel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden sm:block text-right rounded-md bg-slate-50 border border-slate-200 px-3 py-1.5">
                <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                  Available Balance
                </span>
                <strong className="text-sm font-bold text-slate-900 tabular-nums">
                  {formatINR(remaining)}
                </strong>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Refer & Earn modal"
                className="w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-slate-200 bg-slate-50 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {tabs.map((tab) => {
            const TabIcon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  selected
                    ? "bg-white text-[#0052CC] border border-slate-300 shadow-2xs"
                    : "text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent"
                }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`ml-0.5 rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                      selected
                        ? "bg-blue-50 text-[#0052CC]"
                        : "bg-slate-200/80 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body — Fixed equal dimensions across every tab */}
        <div className="h-[460px] overflow-y-auto p-5 sm:p-6 space-y-4">
          {activeTab === "overview" && (
            <div className="space-y-4">
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-stretch">
                <div className="h-full min-h-[82px] flex flex-col justify-between rounded-md border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Approved Referrals
                    </span>
                    <Award className="w-3.5 h-3.5 text-[#0052CC] shrink-0" />
                  </div>
                  <strong className="mt-1.5 block text-xl font-bold text-slate-900 tabular-nums">
                    {approvedReferrals.length}
                  </strong>
                </div>
                <div className="h-full min-h-[82px] flex flex-col justify-between rounded-md border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Total Earned
                    </span>
                    <IndianRupee className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  </div>
                  <strong className="mt-1.5 block text-xl font-bold text-emerald-700 tabular-nums">
                    {formatINR(totalEarned)}
                  </strong>
                </div>
                <div className="h-full min-h-[82px] flex flex-col justify-between rounded-md border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Amount Paid
                    </span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </div>
                  <strong className="mt-1.5 block text-xl font-bold text-slate-800 tabular-nums">
                    {formatINR(totalPaid)}
                  </strong>
                </div>
                <div className="h-full min-h-[82px] flex flex-col justify-between rounded-md border border-slate-200 bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Remaining Balance
                    </span>
                    <Wallet className="w-3.5 h-3.5 text-[#0052CC] shrink-0" />
                  </div>
                  <strong className="mt-1.5 block text-xl font-bold text-slate-900 tabular-nums">
                    {formatINR(remaining)}
                  </strong>
                </div>
              </div>

              {/* Referral Code Share Pass */}
              <div className="rounded-md border border-slate-200 bg-slate-50/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[#0052CC]">
                    <Sparkles className="w-3 h-3" />
                    Your Personal Referral Code
                  </span>
                  <div className="mt-1 flex items-center gap-2.5 flex-wrap">
                    <strong className="text-xl sm:text-2xl font-mono font-extrabold tracking-wide text-slate-900">
                      {account.code}
                    </strong>
                    <span className="rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-semibold text-[#0F3C9E]">
                      {rewardLabel}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="h-9 px-3.5 rounded-md bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? "Copied!" : "Copy Code"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    className="h-9 px-3.5 rounded-md bg-[#3EA955] hover:bg-[#359449] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span>WhatsApp</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Program Reward Rules */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                <div className="h-full rounded-md border border-slate-200 bg-white p-4 text-xs flex flex-col justify-center">
                  <p className="font-semibold text-slate-800">
                    Internship Program Referrals
                  </p>
                  <p className="mt-1 text-slate-500 leading-relaxed">
                    Reward is credited immediately once your friend&apos;s
                    Internship Program enrollment payment succeeds.
                  </p>
                </div>
                <div className="h-full rounded-md border border-slate-200 bg-white p-4 text-xs flex flex-col justify-center">
                  <p className="font-semibold text-slate-800">
                    Corporate Launchpad Referrals
                  </p>
                  <p className="mt-1 text-slate-500 leading-relaxed">
                    Shows as Pending initially and credits once your friend
                    completes their full Launchpad payment.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "referrals" && (
            <div className="min-h-full rounded-md border border-slate-200 bg-white overflow-hidden flex flex-col">
              {referrals.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-14 px-4 text-center space-y-2">
                  <div className="mx-auto w-10 h-10 rounded-md bg-blue-50 text-[#0052CC] flex items-center justify-center">
                    <History className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">
                    No referrals recorded yet
                  </p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Share your code <strong className="font-mono text-slate-600">{account.code}</strong> with friends so they can enter it at checkout.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4">Friend</th>
                        <th className="py-3 px-4">Program</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Commission</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {referrals.map((r) => (
                        <tr
                          key={r.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 h-7 rounded-full bg-blue-50 border border-blue-100 text-[#0052CC] text-[10.5px] font-bold flex items-center justify-center shrink-0">
                                {getInitials(r.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 truncate">
                                  {r.name}
                                </p>
                                {r.createdAt && (
                                  <span className="text-[10.5px] text-slate-400">
                                    {r.createdAt}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[11px]">
                              {r.program}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusPillClass(
                                r.status
                              )}`}
                            >
                              {r.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold tabular-nums">
                            {r.status === "Approved" ? (
                              <span className="text-emerald-700">
                                {formatINR(r.commission)}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium">
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "bank" && (
            <form onSubmit={(e) => void handleBankSubmit(e)} className="space-y-4">
              <div
                className={`flex items-start justify-between gap-3 rounded-md border px-4 py-3 ${bankMeta.banner}`}
              >
                <div className="flex items-start gap-2.5">
                  <BankBannerIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold">
                      Verification Status: {bankStatus}
                    </p>
                    <p className="text-[11px] opacity-85 mt-0.5">
                      {bankMeta.sub}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusPillClass(
                    bankStatus
                  )}`}
                >
                  {bankStatus}
                </span>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50/50 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="student-bank-holder"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Account Holder Name <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">
                      {bankForm.holder.length}/{BANK_FIELD_LIMITS.holder.max}
                    </span>
                  </div>
                  <input
                    id="student-bank-holder"
                    type="text"
                    required
                    minLength={BANK_FIELD_LIMITS.holder.min}
                    maxLength={BANK_FIELD_LIMITS.holder.max}
                    value={bankForm.holder}
                    onChange={(e) => handleBankFieldChange("holder", e.target.value)}
                    placeholder="Full name as per bank passbook"
                    aria-invalid={Boolean(bankErrors.holder)}
                    className={`w-full h-9 rounded-md border bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 ${
                      bankErrors.holder
                        ? "border-rose-400 focus:ring-rose-500/15 focus:border-rose-500"
                        : "border-slate-200 focus:ring-[#0052CC]/15 focus:border-[#0052CC]"
                    }`}
                  />
                  {bankErrors.holder ? (
                    <span className="mt-1 block text-[10.5px] text-rose-600">
                      {bankErrors.holder}
                    </span>
                  ) : (
                    <span className="mt-1 block text-[10.5px] text-slate-400">
                      Letters only (2–60 characters)
                    </span>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="student-bank-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Bank Name <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">
                      {bankForm.name.length}/{BANK_FIELD_LIMITS.name.max}
                    </span>
                  </div>
                  <input
                    id="student-bank-name"
                    type="text"
                    required
                    minLength={BANK_FIELD_LIMITS.name.min}
                    maxLength={BANK_FIELD_LIMITS.name.max}
                    value={bankForm.name}
                    onChange={(e) => handleBankFieldChange("name", e.target.value)}
                    placeholder="e.g. HDFC Bank"
                    aria-invalid={Boolean(bankErrors.name)}
                    className={`w-full h-9 rounded-md border bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 ${
                      bankErrors.name
                        ? "border-rose-400 focus:ring-rose-500/15 focus:border-rose-500"
                        : "border-slate-200 focus:ring-[#0052CC]/15 focus:border-[#0052CC]"
                    }`}
                  />
                  {bankErrors.name ? (
                    <span className="mt-1 block text-[10.5px] text-rose-600">
                      {bankErrors.name}
                    </span>
                  ) : (
                    <span className="mt-1 block text-[10.5px] text-slate-400">
                      Letters only (2–60 characters)
                    </span>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="student-bank-account"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Account Number <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">
                      {bankForm.account.length}/{BANK_FIELD_LIMITS.account.max}
                    </span>
                  </div>
                  <input
                    id="student-bank-account"
                    type="text"
                    inputMode="numeric"
                    required
                    minLength={BANK_FIELD_LIMITS.account.min}
                    maxLength={BANK_FIELD_LIMITS.account.max}
                    value={bankForm.account}
                    onChange={(e) => handleBankFieldChange("account", e.target.value)}
                    placeholder="Enter bank account number"
                    aria-invalid={Boolean(bankErrors.account)}
                    className={`w-full h-9 rounded-md border bg-white px-3 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 ${
                      bankErrors.account
                        ? "border-rose-400 focus:ring-rose-500/15 focus:border-rose-500"
                        : "border-slate-200 focus:ring-[#0052CC]/15 focus:border-[#0052CC]"
                    }`}
                  />
                  {bankErrors.account ? (
                    <span className="mt-1 block text-[10.5px] text-rose-600">
                      {bankErrors.account}
                    </span>
                  ) : (
                    <span className="mt-1 block text-[10.5px] text-slate-400">
                      Digits only (6–18 numbers)
                    </span>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="student-bank-ifsc"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      IFSC Code <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">
                      {bankForm.ifsc.length}/{BANK_FIELD_LIMITS.ifsc.exact}
                    </span>
                  </div>
                  <input
                    id="student-bank-ifsc"
                    type="text"
                    required
                    minLength={BANK_FIELD_LIMITS.ifsc.exact}
                    maxLength={BANK_FIELD_LIMITS.ifsc.exact}
                    value={bankForm.ifsc}
                    onChange={(e) => handleBankFieldChange("ifsc", e.target.value)}
                    placeholder="e.g. HDFC0001234"
                    aria-invalid={Boolean(bankErrors.ifsc)}
                    className={`w-full h-9 rounded-md border bg-white px-3 text-xs font-mono uppercase text-slate-800 focus:outline-none focus:ring-2 ${
                      bankErrors.ifsc
                        ? "border-rose-400 focus:ring-rose-500/15 focus:border-rose-500"
                        : "border-slate-200 focus:ring-[#0052CC]/15 focus:border-[#0052CC]"
                    }`}
                  />
                  {bankErrors.ifsc ? (
                    <span className="mt-1 block text-[10.5px] text-rose-600">
                      {bankErrors.ifsc}
                    </span>
                  ) : (
                    <span className="mt-1 block text-[10.5px] text-slate-400">
                      11 alphanumeric characters (e.g. HDFC0001234)
                    </span>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="student-bank-branch"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Branch
                    </label>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">
                      {bankForm.branch.length}/{BANK_FIELD_LIMITS.branch.max}
                    </span>
                  </div>
                  <input
                    id="student-bank-branch"
                    type="text"
                    maxLength={BANK_FIELD_LIMITS.branch.max}
                    value={bankForm.branch}
                    onChange={(e) => handleBankFieldChange("branch", e.target.value)}
                    placeholder="Branch city / name"
                    aria-invalid={Boolean(bankErrors.branch)}
                    className={`w-full h-9 rounded-md border bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 ${
                      bankErrors.branch
                        ? "border-rose-400 focus:ring-rose-500/15 focus:border-rose-500"
                        : "border-slate-200 focus:ring-[#0052CC]/15 focus:border-[#0052CC]"
                    }`}
                  />
                  {bankErrors.branch ? (
                    <span className="mt-1 block text-[10.5px] text-rose-600">
                      {bankErrors.branch}
                    </span>
                  ) : (
                    <span className="mt-1 block text-[10.5px] text-slate-400">
                      Optional (less than 25 characters)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-400">
                  Admin reviews submitted details before releasing payouts.
                </p>
                <button
                  type="submit"
                  disabled={savingBank}
                  className="h-9 px-4 rounded-md bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  <span>{savingBank ? "Saving..." : "Save Bank Details"}</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === "payouts" && (
            <div className="min-h-full rounded-md border border-slate-200 bg-white overflow-hidden flex flex-col">
              {payouts.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-14 px-4 text-center space-y-2">
                  <div className="mx-auto w-10 h-10 rounded-md bg-slate-100 text-slate-500 flex items-center justify-center">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">
                    No payouts recorded yet
                  </p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Once your bank details are verified and our team transfers your commission, payout records will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">UTR / Transaction ID</th>
                        <th className="py-3 px-4">Remarks</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payouts.map((p, idx) => (
                        <tr
                          key={`${p.transaction}-${idx}`}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {p.date}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
                              {p.transaction}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-500">
                            {p.remark || "—"}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-emerald-700 tabular-nums">
                            {formatINR(p.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">
            Subject to Hireshala referral verification terms
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
