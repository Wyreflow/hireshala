import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ArrowUpRight, Check, Copy, Sparkles, Wallet } from "lucide-react";
import { useSafeTimeout } from "../../../../../hooks/useSafeTimeout";
import { getCandidateReferEarnOverview } from "../../../../../services/student/referEarn.service";
import StudentReferEarnModal from "../../../../../components/StudentReferEarnModal";
import { useAutoSync } from "../../../../../hooks/useAutoSync";

const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

/**
 * Permanent post-selection view for candidates selected into the Internship Program.
 */
export default function SelectedEnrollmentView({ enrollment }) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [referralAccount, setReferralAccount] = useState(null);
  const [joinedReferral, setJoinedReferral] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const scheduleTimeout = useSafeTimeout();

  const refreshOverview = useCallback(async () => {
    try {
      const res = await getCandidateReferEarnOverview();
      const data = res?.data?.data || res?.data;
      if (data?.eligible && data?.account) {
        setReferralAccount(data.account);
      }
      const joined = data?.joinedReferrals?.["Internship Program"] || null;
      setJoinedReferral(joined?.code ? joined : null);
    } catch {
      // Fallback to existing state safely if offline
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    getCandidateReferEarnOverview()
      .then((res) => {
        if (!mounted) return;
        const data = res?.data?.data || res?.data;
        if (data?.eligible && data?.account) {
          setReferralAccount(data.account);
        }
        const joined = data?.joinedReferrals?.["Internship Program"] || null;
        setJoinedReferral(joined?.code ? joined : null);
      })
      .catch(() => {
        // Fallback to enrollment prop safely if offline
      });
    return () => {
      mounted = false;
    };
  }, []);

  useAutoSync(refreshOverview, { enabled: true, intervalMs: 8000 });

  const displayCode =
    referralAccount?.code || enrollment.referralCode || "—";

  const rewardHeadline = referralAccount
    ? referralAccount.type === "Percentage"
      ? `${referralAccount.value}%`
      : formatINR(referralAccount.value)
    : "₹1,000";

  const referrals = Array.isArray(referralAccount?.referrals)
    ? referralAccount.referrals
    : [];
  const approvedCount = referrals.filter((r) => r.status === "Approved").length;
  const totalEarned = referrals
    .filter((r) => r.status === "Approved")
    .reduce((sum, r) => sum + Number(r.commission || 0), 0);
  const totalPaid = (referralAccount?.payouts || []).reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0
  );
  const remaining = Math.max(0, totalEarned - totalPaid);

  const summaryRows = [
    { label: "Enrollment ID", value: enrollment.enrollmentId, valueClass: "break-all" },
    { label: "Enrollment Date", value: enrollment.enrollmentDate, valueClass: "" },
    {
      label: "Selected Role",
      value: enrollment.role,
      valueClass: "break-words [overflow-wrap:anywhere]",
    },
    ...(joinedReferral?.code
      ? [
          {
            label: "Referred By Code",
            value: joinedReferral.referrerName
              ? `${joinedReferral.code} (${joinedReferral.referrerName})`
              : joinedReferral.code,
            valueClass: "font-mono text-[#0052CC]",
          },
        ]
      : []),
  ];

  const handleCopyReferralCode = async () => {
    const code = displayCode;
    if (!code || code === "—") {
      toast.error("Referral code is not available yet.");
      return;
    }
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(true);
      toast.success("Referral code copied!");
      scheduleTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Could not copy referral code.");
    }
  };

  const handleShareOnWhatsApp = () => {
    const hasCode = displayCode && displayCode !== "—";
    const text = hasCode
      ? `Hey! I got selected for the Hireshala Internship Program. Join using my referral code ${displayCode} and start your career journey: https://hireshala.com`
      : "Hey! I got selected for the Hireshala Internship Program. Check it out and start your career journey: https://hireshala.com";
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="w-full min-h-full bg-[#F5F8FC] px-4 py-6 sm:px-8 sm:py-8 lg:px-10 font-['Inter',sans-serif]">
      <div className="mx-auto max-w-2xl space-y-5 sm:space-y-6">
        {/* Card 1: Congratulations */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-2xs text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100/80 text-emerald-600">
            <Check className="h-5 w-5 stroke-[2.5]" />
          </div>

          <h1 className="mt-4 text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
            Congratulations!
          </h1>
          <p className="mt-1.5 text-base sm:text-lg font-bold text-slate-800">
            Thank You for Choosing Hireshala.
          </p>
          <p className="mx-auto mt-2.5 max-w-md text-xs sm:text-sm leading-relaxed text-slate-500">
            You have been successfully selected for the Internship Program. We look forward to being part of your career journey.
          </p>

          <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50/70 px-4 sm:px-5 divide-y divide-slate-100 text-left">
            {summaryRows.map(({ label, value, valueClass }) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 py-3.5 text-xs sm:text-sm min-w-0"
              >
                <span className="text-slate-500 font-medium shrink-0">{label}</span>
                <span className={`font-semibold text-slate-900 text-right ${valueClass}`}>
                  {value}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-5 text-xs text-slate-400">
            This is your enrollment history.
          </p>
        </div>

        {/* Card 2: Refer & Earn */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A2B72] via-[#154CC0] to-[#286AE8] p-6 sm:p-8 text-white shadow-md">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -left-10 -bottom-14 h-40 w-40 rounded-full bg-sky-300/10 blur-2xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/12 border border-white/20 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-blue-100">
                <Sparkles className="w-3 h-3" />
                Referral Rewards
              </span>
              <h2 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-white">
                Refer &amp; Earn
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-blue-100 max-w-md">
                Share your referral code with friends and earn rewards for every successful program enrollment.
              </p>
            </div>
            {referralAccount && (
              <button
                type="button"
                onClick={() => {
                  setModalOpen(true);
                  void refreshOverview();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer backdrop-blur-xs"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Manage Earnings &amp; Bank Details</span>
              </button>
            )}
          </div>

          <div className="relative mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                {rewardHeadline}
              </p>
              <p className="mt-1 text-xs sm:text-sm font-semibold text-blue-100">
                Earn for every successful referral!
              </p>
            </div>

            {referralAccount && (
              <div className="grid grid-cols-3 gap-2 sm:gap-3 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-xs">
                <div>
                  <span className="block text-[10px] text-blue-100/80">Referrals</span>
                  <strong className="text-sm font-bold text-white tabular-nums">
                    {approvedCount}
                  </strong>
                </div>
                <div className="border-l border-white/15 pl-3">
                  <span className="block text-[10px] text-blue-100/80">Earned</span>
                  <strong className="text-sm font-bold text-white tabular-nums">
                    {formatINR(totalEarned)}
                  </strong>
                </div>
                <div className="border-l border-white/15 pl-3">
                  <span className="block text-[10px] text-blue-100/80">Balance</span>
                  <strong className="text-sm font-bold text-emerald-200 tabular-nums">
                    {formatINR(remaining)}
                  </strong>
                </div>
              </div>
            )}
          </div>

          <div className="relative mt-5 rounded-xl border border-dashed border-white/35 bg-white/12 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-[11px] sm:text-xs text-blue-100 font-medium">
                Your Referral Code
              </span>
              <span className="mt-0.5 block text-base sm:text-lg font-mono font-extrabold tracking-wider text-white break-all">
                {displayCode}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyReferralCode}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#154CC0] hover:bg-blue-50 transition-colors cursor-pointer shadow-xs"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedCode ? "Copied!" : "Copy Code"}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleShareOnWhatsApp}
            className="relative mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3EA955] hover:bg-[#359449] px-5 py-3 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer shadow-xs"
          >
            <span>Share on WhatsApp</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>

          <p className="relative mt-3.5 text-[11px] sm:text-xs text-blue-100/90">
            Rewards are subject to successful enrollment verification and applicable referral terms.
          </p>
        </div>
      </div>

      <StudentReferEarnModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        account={referralAccount}
        onAccountUpdated={setReferralAccount}
      />
    </div>
  );
}
