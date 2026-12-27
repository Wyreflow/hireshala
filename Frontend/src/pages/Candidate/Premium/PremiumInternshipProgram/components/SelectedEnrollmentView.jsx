import { useState } from "react";
import toast from "react-hot-toast";
import { Check, ArrowUpRight } from "lucide-react";
import { useSafeTimeout } from "../../../../../hooks/useSafeTimeout";

/**
 * Permanent post-selection view for candidates selected into the Internship Program.
 */
export default function SelectedEnrollmentView({ enrollment }) {
  const [copiedCode, setCopiedCode] = useState(false);
  const scheduleTimeout = useSafeTimeout();

  const summaryRows = [
    { label: "Enrollment ID", value: enrollment.enrollmentId, valueClass: "break-all" },
    { label: "Enrollment Date", value: enrollment.enrollmentDate, valueClass: "" },
    {
      label: "Selected Role",
      value: enrollment.role,
      valueClass: "break-words [overflow-wrap:anywhere]",
    },
  ];

  const handleCopyReferralCode = async () => {
    const code = enrollment.referralCode;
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
    const hasCode = enrollment.referralCode && enrollment.referralCode !== "—";
    const text = hasCode
      ? `Hey! I got selected for the Hireshala Internship Program. Join using my referral code ${enrollment.referralCode} and start your career journey: https://hireshala.com`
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
        <div className="rounded-2xl bg-gradient-to-br from-[#0F3C9E] via-[#1751C8] to-[#2868E8] p-6 sm:p-8 text-white shadow-sm">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Refer &amp; Earn
          </h2>
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-blue-100">
            Share your referral code with friends and earn rewards for every successful program enrollment.
          </p>

          <div className="mt-5">
            <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              ₹1,000
            </p>
            <p className="mt-1.5 text-xs sm:text-sm font-semibold text-blue-100">
              Earn for every successful referral!
            </p>
          </div>

          <div className="mt-5 rounded-xl border border-dashed border-white/30 bg-white/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-[11px] sm:text-xs text-blue-100 font-medium">
                Your Referral Code
              </span>
              <span className="mt-0.5 block text-sm sm:text-base font-bold tracking-wide text-white break-all">
                {enrollment.referralCode}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyReferralCode}
              className="shrink-0 rounded-lg bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#1751C8] hover:bg-blue-50 transition-colors cursor-pointer shadow-2xs"
            >
              {copiedCode ? "Copied!" : "Copy Code"}
            </button>
          </div>

          <button
            type="button"
            onClick={handleShareOnWhatsApp}
            className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3EA955] hover:bg-[#359449] px-5 py-3 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer shadow-xs"
          >
            <span>Share on WhatsApp</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>

          <p className="mt-3.5 text-[11px] sm:text-xs text-blue-100/90">
            Rewards are subject to successful enrollment verification and applicable referral terms.
          </p>
        </div>
      </div>
    </div>
  );
}
