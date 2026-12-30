import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { getCandidateReferEarnOverview } from "../../../../../services/student/referEarn.service";
import { useAutoSync } from "../../../../../hooks/useAutoSync";
import InternshipReferEarnPanel from "./InternshipReferEarnPanel";

/**
 * Permanent post-selection view for candidates selected into the Internship Program,
 * presented as a unified split confirmation & Refer & Earn showcase card.
 */
export default function SelectedEnrollmentView({ enrollment }) {
  const [referralAccount, setReferralAccount] = useState(null);
  const [joinedReferral, setJoinedReferral] = useState(null);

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

  return (
    <div className="w-full min-h-[calc(100vh-80px)] lg:h-[calc(100vh-80px)] bg-[#F5F8FC] px-3 py-3 sm:px-5 sm:py-4 flex flex-col overflow-x-hidden font-['Inter',sans-serif]">
      <div className="w-full flex-1 min-h-0 rounded-[24px] border border-slate-200/85 bg-white shadow-md overflow-hidden grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr]">
        {/* Left: Enrollment Confirmation */}
        <div className="relative z-10 bg-white p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-3 py-1 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Enrollment Confirmed</span>
              </span>
              <span className="text-xs font-medium text-slate-400">
                Internship Program
              </span>
            </div>

            <div className="mt-6 flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600">
                <Check className="h-5 w-5 stroke-[2.5]" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-slate-900 leading-tight">
                  Congratulations!
                </h1>
                <p className="mt-0.5 text-sm sm:text-[15px] font-bold text-slate-800">
                  Thank You for Choosing Hireshala.
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs sm:text-sm leading-relaxed text-slate-500">
              You have been successfully selected for the Internship Program. We look forward to being part of your career journey.
            </p>

            <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/75 px-4 sm:px-5 divide-y divide-slate-100 text-left">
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
          </div>

          <div className="mt-6 pt-3 flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-400">This is your enrollment history.</span>
            <span className="font-semibold text-emerald-600">Verified &amp; Active</span>
          </div>
        </div>

        {/* Right: Merged Refer & Earn Panel */}
        <InternshipReferEarnPanel
          referralCodeFallback={enrollment.referralCode}
          referralAccount={referralAccount}
          onAccountUpdated={setReferralAccount}
          onRefreshOverview={refreshOverview}
        />
      </div>
    </div>
  );
}
