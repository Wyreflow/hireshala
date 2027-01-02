import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowUpRight, Check, ChevronRight, Copy, Sparkles, Wallet } from "lucide-react";
import { useSafeTimeout } from "../../../../../hooks/useSafeTimeout";
import StudentReferEarnModal from "../../../../../components/StudentReferEarnModal";

const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

/**
 * Unified right-side Refer & Earn panel with a curved left wave transition
 * used across both active/ongoing/closed and selected internship enrollment views.
 */
export default function InternshipReferEarnPanel({
  referralCodeFallback = "—",
  referralAccount = null,
  onAccountUpdated,
  onRefreshOverview,
  layout = "split",
}) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const scheduleTimeout = useSafeTimeout();

  const displayCode =
    referralAccount?.code || referralCodeFallback || "—";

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
      scheduleTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Could not copy referral code.");
    }
  };

  const handleShareOnWhatsApp = () => {
    const hasCode = displayCode && displayCode !== "—";
    const text = hasCode
      ? `Hey! I joined the Hireshala Internship Program. Use my referral code ${displayCode} and start your career journey: https://hireshala.com`
      : "Hey! I joined the Hireshala Internship Program. Check it out and start your career journey: https://hireshala.com";
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const isStacked = layout === "stacked";

  return (
    <>
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#072670] via-[#1346BD] to-[#2363E6] text-white ${
          isStacked
            ? "px-4 py-3.5 sm:px-5 sm:py-4 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] lg:items-center gap-3.5"
            : "p-5 sm:p-6 lg:py-6 lg:px-7 lg:pl-14 flex flex-col justify-between"
        }`}
      >
        {/* Smooth concave S-curve transition from left white panel */}
        {!isStacked && (
          <svg
            aria-hidden="true"
            viewBox="0 0 60 400"
            preserveAspectRatio="none"
            className="hidden lg:block pointer-events-none absolute inset-y-0 -left-px h-full w-11 z-10"
          >
            <path
              d="M0,0 L28,0 C55,115 2,265 44,400 L0,400 Z"
              fill="#FFFFFF"
            />
          </svg>
        )}

        {/* Ambient glow circles */}
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute left-10 -bottom-14 h-36 w-36 rounded-full bg-sky-300/10 blur-2xl" />

        <div className={`relative z-10 ${isStacked ? "space-y-2" : "space-y-3"}`}>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
                <Sparkles className="w-3 h-3" />
                Referral Rewards
              </span>

              {!isStacked && referralAccount && (
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(true);
                    if (onRefreshOverview) void onRefreshOverview();
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 border border-white px-3 py-1.5 text-xs font-bold text-[#0A2B72] shadow-sm transition cursor-pointer"
                >
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#E8F0FE] text-[#1346BD] shrink-0">
                    <Wallet className="w-3.5 h-3.5 stroke-[2.3]" />
                  </span>
                  <span>Manage Earnings &amp; Bank Details</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#1346BD] shrink-0" />
                </button>
              )}
            </div>

            <h2 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Refer &amp; Earn
            </h2>
            <p className="mt-1 text-xs leading-snug text-blue-100/95">
              Share your referral code with friends and earn rewards for every successful program enrollment.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 pt-0.5">
            <div className="min-w-0">
              <p className="text-2xl sm:text-[30px] font-extrabold tracking-tight text-white leading-none">
                {rewardHeadline}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-blue-100">
                Earn for every successful referral!
              </p>
            </div>

            {referralAccount && (
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-2 backdrop-blur-xs shrink-0">
                <div>
                  <span className="block text-[9.5px] text-blue-100/80">Referrals</span>
                  <strong className="text-xs sm:text-sm font-bold text-white tabular-nums">
                    {approvedCount}
                  </strong>
                </div>
                <div className="border-l border-white/15 pl-2.5">
                  <span className="block text-[9.5px] text-blue-100/80">Earned</span>
                  <strong className="text-xs sm:text-sm font-bold text-white tabular-nums">
                    {formatINR(totalEarned)}
                  </strong>
                </div>
                <div className="border-l border-white/15 pl-2.5">
                  <span className="block text-[9.5px] text-blue-100/80">Balance</span>
                  <strong className="text-xs sm:text-sm font-bold text-emerald-200 tabular-nums">
                    {formatINR(remaining)}
                  </strong>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={`relative z-10 ${isStacked ? "space-y-2" : "space-y-2.5 mt-4"}`}>
          {isStacked && referralAccount && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(true);
                  if (onRefreshOverview) void onRefreshOverview();
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 border border-white px-3 py-1.5 text-xs font-bold text-[#0A2B72] shadow-sm transition cursor-pointer"
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#E8F0FE] text-[#1346BD] shrink-0">
                  <Wallet className="w-3.5 h-3.5 stroke-[2.3]" />
                </span>
                <span>Manage Earnings &amp; Bank Details</span>
                <ChevronRight className="w-3.5 h-3.5 text-[#1346BD] shrink-0" />
              </button>
            </div>
          )}
          <div className="rounded-xl border border-dashed border-white/35 bg-white/12 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <span className="block text-[10.5px] text-blue-100/90 font-medium">
                Your Referral Code
              </span>
              <span className="mt-0.5 block text-sm sm:text-base font-mono font-extrabold tracking-wider text-white break-all">
                {displayCode}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyReferralCode}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-[#1346BD] hover:bg-blue-50 transition-colors cursor-pointer shadow-xs"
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
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#38A951] hover:bg-[#319747] px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer shadow-xs"
          >
            <span>Share on WhatsApp</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>

          <p className="text-[10.5px] text-blue-100/85 leading-snug">
            Rewards are subject to successful enrollment verification and applicable referral terms.
          </p>
        </div>
      </div>

      <StudentReferEarnModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        account={referralAccount}
        onAccountUpdated={onAccountUpdated}
      />
    </>
  );
}
