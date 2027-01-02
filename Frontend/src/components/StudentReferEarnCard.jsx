import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ArrowUpRight, Check, ChevronRight, Copy, Share2, Sparkles, UserCheck, Wallet } from "lucide-react";
import { getCandidateReferEarnOverview } from "../services/student/referEarn.service";
import StudentReferEarnModal from "./StudentReferEarnModal";
import { useAutoSync } from "../hooks/useAutoSync";

const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

export default function StudentReferEarnCard({
  programLabel = "Corporate Launchpad",
  className = "",
  expanded = false,
}) {
  const [account, setAccount] = useState(null);
  const [eligible, setEligible] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const refreshOverview = useCallback(async () => {
    try {
      const res = await getCandidateReferEarnOverview(programLabel);
      const data = res?.data?.data || res?.data;
      if (data?.eligible && data?.account) {
        setEligible(true);
        setAccount(data.account);
      } else if (data?.eligible === false) {
        setEligible(false);
        setAccount(null);
      }
    } catch {
      // Keep current state safely if offline
    }
  }, [programLabel]);

  useEffect(() => {
    let mounted = true;
    getCandidateReferEarnOverview(programLabel)
      .then((res) => {
        if (!mounted) return;
        const data = res?.data?.data || res?.data;
        if (data?.eligible && data?.account) {
          setEligible(true);
          setAccount(data.account);
        }
      })
      .catch(() => {
        // Card stays hidden cleanly if ineligible or offline
      });
    return () => {
      mounted = false;
    };
  }, [programLabel]);

  useAutoSync(refreshOverview, { enabled: true, intervalMs: 30000 });

  if (!eligible || !account) return null;

  const rewardHeadline =
    account.type === "Percentage" ? `${account.value}%` : formatINR(account.value);

  const referrals = Array.isArray(account.referrals) ? account.referrals : [];
  const approvedCount = referrals.filter((r) => r.status === "Approved").length;
  const totalEarned = referrals
    .filter((r) => r.status === "Approved")
    .reduce((sum, r) => sum + Number(r.commission || 0), 0);
  const totalPaid = (account.payouts || []).reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0
  );
  const remaining = Math.max(0, totalEarned - totalPaid);

  const handleCopyCode = async () => {
    if (!account.code || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(account.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Could not copy referral code.");
    }
  };

  const handleShareOnWhatsApp = () => {
    const text = `Hey! I am enrolled in the Hireshala ${programLabel}. Join using my referral code ${account.code} and start your career journey: https://hireshala.com`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <>
      <div
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0A2B72] via-[#1347B8] to-[#1D5FE0] px-5 py-3.5 sm:px-6 sm:py-4 text-white shadow-sm border border-white/10 flex flex-col justify-between ${className}`}
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -left-10 -bottom-12 h-32 w-32 rounded-full bg-sky-300/10 blur-2xl" />

        {/* Top row: Header + Reward Rate + Compact Stats + Manage Button */}
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/12 border border-white/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-100">
                <Sparkles className="w-3 h-3" />
                Referral Rewards
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 border border-emerald-300/35 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-100">
                <span>Earn</span>
                <strong className="font-extrabold text-white">{rewardHeadline}</strong>
                <span>/ referral</span>
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Refer &amp; Earn
              </h2>
              <p className="text-xs text-blue-100/90">
                Share your code with friends &amp; earn after enrollment completion.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="grid grid-cols-3 gap-2.5 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 backdrop-blur-xs">
              <div>
                <span className="block text-[9.5px] uppercase tracking-wider text-blue-100/75">
                  Referrals
                </span>
                <strong className="text-xs sm:text-sm font-bold text-white tabular-nums">
                  {approvedCount}
                </strong>
              </div>
              <div className="border-l border-white/15 pl-2.5">
                <span className="block text-[9.5px] uppercase tracking-wider text-blue-100/75">
                  Earned
                </span>
                <strong className="text-xs sm:text-sm font-bold text-white tabular-nums">
                  {formatINR(totalEarned)}
                </strong>
              </div>
              <div className="border-l border-white/15 pl-2.5">
                <span className="block text-[9.5px] uppercase tracking-wider text-blue-100/75">
                  Balance
                </span>
                <strong className="text-xs sm:text-sm font-bold text-emerald-200 tabular-nums">
                  {formatINR(remaining)}
                </strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setModalOpen(true);
                void refreshOverview();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-blue-50 border border-white px-3.5 py-2 text-xs font-bold text-[#0A2B72] shadow-sm hover:shadow active:scale-[0.98] transition cursor-pointer"
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#E8F0FE] text-[#1346BD] shrink-0">
                <Wallet className="w-3.5 h-3.5 stroke-[2.3]" />
              </span>
              <span>Manage Earnings &amp; Bank Details</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#1346BD] shrink-0" />
            </button>
          </div>
        </div>

        {/* Middle row (expanded mode): High-contrast 3-step referral flow */}
        {expanded && (
          <div className="relative my-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/25 bg-white/14 px-3.5 py-2 backdrop-blur-xs shadow-2xs">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#1346BD] shadow-xs">
                <Share2 className="w-3.5 h-3.5 stroke-[2.3]" />
              </span>
              <div className="min-w-0">
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-blue-100 leading-tight">
                  Step 1
                </span>
                <span className="block text-xs font-extrabold text-white leading-snug">
                  Share Code
                </span>
                <span className="block text-[10.5px] font-medium text-blue-50/90 leading-tight">
                  Send your unique code to peers
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-white/25 bg-white/14 px-3.5 py-2 backdrop-blur-xs shadow-2xs">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#1346BD] shadow-xs">
                <UserCheck className="w-3.5 h-3.5 stroke-[2.3]" />
              </span>
              <div className="min-w-0">
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-blue-100 leading-tight">
                  Step 2
                </span>
                <span className="block text-xs font-extrabold text-white leading-snug">
                  Friend Enrolls
                </span>
                <span className="block text-[10.5px] font-medium text-blue-50/90 leading-tight">
                  They complete program enrollment
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300/40 bg-emerald-400/18 px-3.5 py-2 backdrop-blur-xs shadow-2xs">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-400 text-emerald-950 shadow-xs">
                <Wallet className="w-3.5 h-3.5 stroke-[2.3]" />
              </span>
              <div className="min-w-0">
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-emerald-200 leading-tight">
                  Step 3
                </span>
                <span className="block text-xs font-extrabold text-white leading-snug">
                  Earn {rewardHeadline}
                </span>
                <span className="block text-[10.5px] font-medium text-emerald-50/95 leading-tight">
                  Credited after verification
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Bottom bar: Code Chip + Copy & Share Actions */}
        <div className="relative mt-2.5 pt-2.5 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="inline-flex items-center justify-between sm:justify-start gap-3 rounded-xl border border-dashed border-white/30 bg-white/10 px-3 py-1.5">
            <span className="text-[11px] font-medium text-blue-100">
              Your Referral Code
            </span>
            <span className="text-sm font-mono font-extrabold tracking-wider text-white">
              {account.code}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1347B8] hover:bg-blue-50 transition-colors cursor-pointer shadow-xs"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedCode ? "Copied!" : "Copy Code"}</span>
            </button>

            <button
              type="button"
              onClick={handleShareOnWhatsApp}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3EA955] hover:bg-[#359449] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer shadow-xs"
            >
              <span>Share on WhatsApp</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <StudentReferEarnModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        account={account}
        onAccountUpdated={setAccount}
      />
    </>
  );
}
