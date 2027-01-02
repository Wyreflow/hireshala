import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  Hash,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import { getCandidateReferEarnOverview } from "../../../../../services/student/referEarn.service";
import { useAutoSync } from "../../../../../hooks/useAutoSync";
import InternshipReferEarnPanel from "./InternshipReferEarnPanel";

/**
 * Permanent post-selection view for candidates selected into the Internship Program,
 * presented as a unified split confirmation & Refer & Earn showcase card.
 */
export default function SelectedEnrollmentView({ enrollment }) {
  const [referralAccount, setReferralAccount] = useState(null);
  const [referEligible, setReferEligible] = useState(null);
  const [joinedReferral, setJoinedReferral] = useState(null);

  const applyOverview = useCallback((res) => {
    const data = res?.data?.data || res?.data;
    if (typeof data?.eligible === "boolean") {
      setReferEligible(data.eligible);
    }
    if (data?.eligible && data?.account) {
      setReferralAccount(data.account);
    } else if (data?.eligible === false) {
      setReferralAccount(null);
    }
    const joined = data?.joinedReferrals?.["Internship Program"] || null;
    setJoinedReferral(joined?.code ? joined : null);
  }, []);

  const refreshOverview = useCallback(async () => {
    try {
      const res = await getCandidateReferEarnOverview("Internship Program");
      applyOverview(res);
    } catch {
      // Fallback to existing state safely if offline
    }
  }, [applyOverview]);

  useEffect(() => {
    let mounted = true;
    getCandidateReferEarnOverview("Internship Program")
      .then((res) => {
        if (!mounted) return;
        applyOverview(res);
      })
      .catch(() => {
        // Fallback to enrollment prop safely if offline
      });
    return () => {
      mounted = false;
    };
  }, [applyOverview]);

  useAutoSync(refreshOverview, { enabled: true, intervalMs: 30000 });

  const summaryRows = [
    { label: "Enrollment ID", value: enrollment.enrollmentId, valueClass: "break-all font-mono", Icon: Hash },
    { label: "Enrollment Date", value: enrollment.enrollmentDate, valueClass: "", Icon: Calendar },
    {
      label: "Selected Role",
      value: enrollment.role,
      valueClass: "break-words [overflow-wrap:anywhere]",
      Icon: Briefcase,
    },
    ...(joinedReferral?.code
      ? [
          {
            label: "Referred By Code",
            value: joinedReferral.referrerName
              ? `${joinedReferral.code} (${joinedReferral.referrerName})`
              : joinedReferral.code,
            valueClass: "font-mono text-[#0052CC]",
            Icon: ShieldCheck,
          },
        ]
      : []),
  ];

  const normalizedStatus = String(enrollment?.statusCode || "SELECTED").toUpperCase();
  const isPending = normalizedStatus === "PENDING";
  const isCompleted = normalizedStatus === "COMPLETED";
  const isOngoing = normalizedStatus === "ONGOING" || normalizedStatus === "RUNNING";
  const showReferEarnPanel =
    ["SELECTED", "ONGOING", "RUNNING", "COMPLETED", "ONBOARDED"].includes(normalizedStatus) &&
    referEligible !== false;

  const topBadge = isCompleted
    ? {
        label: "Completed",
        pill: "bg-emerald-50 border-emerald-200 text-emerald-700",
        Icon: Award,
        heroGradient: "from-emerald-500 to-teal-600 shadow-emerald-200/80",
      }
    : isOngoing
      ? {
          label: "Ongoing",
          pill: "bg-[#EEF4FF] border-blue-200 text-[#1346BD]",
          Icon: Rocket,
          heroGradient: "from-[#1346BD] to-[#2363E6] shadow-blue-200/80",
        }
      : isPending
        ? {
            label: enrollment?.status || "Waiting List",
            pill: "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]",
            Icon: Clock,
            heroGradient: "from-amber-500 to-orange-500 shadow-amber-200/80",
          }
        : {
            label: "Application Accepted",
            pill: "bg-emerald-50 border-emerald-200 text-emerald-700",
            Icon: CheckCircle2,
            heroGradient: "from-emerald-500 to-emerald-600 shadow-emerald-200/80",
          };

  const TopStageIcon = topBadge.Icon;

  const stageSteps = [
    {
      id: "accepted",
      label: "Application Accepted",
      sublabel: isPending ? "Pending review" : "Selected & confirmed",
      state: isPending ? "highlighted" : "done",
      Icon: isPending ? Clock : CheckCircle2,
    },
    {
      id: "ongoing",
      label: "Ongoing",
      sublabel: isCompleted ? "Completed" : isOngoing ? "In progress" : "Next stage",
      state: isCompleted ? "done" : isPending ? "upcoming" : "highlighted",
      Icon: Rocket,
    },
    {
      id: "completed",
      label: "Completed",
      sublabel: isCompleted ? "Program finished" : "Final stage",
      state: isCompleted ? "done" : "upcoming",
      Icon: Award,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl lg:min-h-[calc(100vh-116px)] px-4 py-2 sm:px-6 sm:py-2.5 lg:px-8 flex flex-col overflow-x-hidden font-['Inter',sans-serif]">
      <div className="w-full flex-1 flex flex-col gap-3">
        {/* Top: Enrollment Confirmation & Stage Progress */}
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#F8FAFF] via-white to-[#F2FBF7] px-4 sm:px-6 pt-3 sm:pt-3.5 pb-3 border-b border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold shadow-2xs ${topBadge.pill}`}>
                <TopStageIcon className="h-3.5 w-3.5 stroke-[2.25]" />
                <span>{topBadge.label}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                <GraduationCap className="h-3.5 w-3.5 text-slate-500" />
                <span>Internship Program</span>
              </span>
            </div>

            <div className="flex items-start gap-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${topBadge.heroGradient}`}>
                <TopStageIcon className="h-5 w-5 stroke-[2.25]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight">
                  Congratulations!
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm font-bold text-slate-800">
                  Thank You for Choosing Hireshala.
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {isCompleted
                    ? "You have successfully completed the Internship Program. Your enrollment and completion details are verified below."
                    : isPending
                      ? "Your enrollment is confirmed and under review. We look forward to being part of your career journey."
                      : "You have been successfully selected for the Internship Program. We look forward to being part of your career journey."}
                </p>
              </div>
            </div>
          </div>

          <div className="p-3.5 sm:px-6 sm:py-3 flex flex-col gap-2.5">
            {/* Highlighted 3-Stage Progress (hidden once Completed) */}
            {isCompleted ? (
              <div className="rounded-xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50 via-emerald-50/75 to-teal-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-2xs">
                    <Award className="h-4 w-4 stroke-[2.25]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-emerald-950 leading-tight">
                      Program Successfully Completed
                    </p>
                    <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
                      All internship milestones have been completed and verified.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/90 border border-emerald-200 px-3 py-1 text-[11px] font-bold text-emerald-700 shrink-0">
                  <Check className="h-3 w-3 stroke-[2.5]" />
                  Verified Completion
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {stageSteps.map((step) => {
                  const isDone = step.state === "done";
                  const isHighlighted = step.state === "highlighted";
                  const StepIcon = step.Icon;
                  return (
                    <div
                      key={step.id}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-all ${
                        isDone
                          ? "border-emerald-200/90 bg-emerald-50/75"
                          : isHighlighted
                            ? "border-blue-300 bg-[#EEF4FF] ring-1 ring-blue-200/80 shadow-2xs"
                            : "border-slate-200/90 bg-slate-50/60"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isDone
                              ? "bg-emerald-600 text-white"
                              : isHighlighted
                                ? "bg-[#1346BD] text-white shadow-2xs"
                                : "bg-slate-200/90 text-slate-600"
                          }`}
                        >
                          {isDone ? (
                            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                          ) : (
                            <StepIcon className="h-3.5 w-3.5 stroke-[2.25]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-bold leading-tight truncate ${
                              isDone
                                ? "text-emerald-950"
                                : isHighlighted
                                  ? "text-[#0B2E7A]"
                                  : "text-slate-700"
                            }`}
                          >
                            {step.label}
                          </p>
                          <p
                            className={`text-[10.5px] font-medium mt-0.5 leading-none ${
                              isDone
                                ? "text-emerald-700"
                                : isHighlighted
                                  ? "text-[#1346BD]"
                                  : "text-slate-500"
                            }`}
                          >
                            {step.sublabel}
                          </p>
                        </div>
                      </div>
                      {isHighlighted && (
                        <span className="h-2 w-2 rounded-full bg-[#1346BD] shrink-0 animate-pulse" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 rounded-xl border border-slate-200/80 bg-[#F8FAFC] text-left">
              {summaryRows.map(({ label, value, valueClass, Icon }) => (
                <div key={label} className="min-w-0 px-3.5 py-2 flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200/80 text-slate-500">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[10.5px] text-slate-500 font-medium">{label}</span>
                    <span className={`mt-0.5 block text-xs sm:text-[13px] font-bold text-slate-900 ${valueClass}`}>
                      {value}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-1.5 flex items-center justify-between gap-3 text-xs border-t border-slate-100">
              <span className="text-slate-400">This is your enrollment history.</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified &amp; Active
              </span>
            </div>
          </div>
        </div>

        {/* Bottom: Refer & Earn Panel */}
        {showReferEarnPanel && (
          <div className="flex-1 flex flex-col rounded-2xl overflow-hidden shadow-md border border-blue-900/10 [&>*]:flex-1">
            <InternshipReferEarnPanel
              layout="stacked"
              referralCodeFallback={enrollment.referralCode}
              referralAccount={referralAccount}
              onAccountUpdated={setReferralAccount}
              onRefreshOverview={refreshOverview}
            />
          </div>
        )}
      </div>
    </div>
  );
}
