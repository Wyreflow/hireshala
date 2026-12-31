import { X, Check, ArrowRight, Zap, ShieldCheck, AlertCircle, Lock } from "lucide-react";
import usePostingQuota from "../../../../hooks/usePostingQuota";
import useProgramPricing from "../../../../hooks/useProgramPricing";

function resolveModalQuotaState(
  {
    opportunityType,
    freeLimit,
    usedCount,
    remainingCount,
    isQuotaDisabled,
    disabledNote,
    appsPerPost,
  },
  quota,
  paidJobPost,
  freeJobPost
) {
  const starterPriceDisplay = paidJobPost?.price
    ? `₹${Number(paidJobPost.price).toLocaleString("en-IN")}`
    : quota.paidPrice || "₹2,999";

  const isJob = String(opportunityType).toLowerCase().includes("job");
  const typeLabel = isJob ? "Job" : "Internship";
  const totalLimit = freeLimit ?? quota.total ?? 5;
  const used = usedCount !== undefined ? usedCount : (quota.used ?? 0);
  const remaining =
    remainingCount !== undefined
      ? remainingCount
      : (quota.remaining ?? Math.max(0, totalLimit - used));
  const isFreeServiceOff = quota.planType !== "Custom" && freeJobPost?.isActive === false;
  const quotaDisabled = Boolean(isQuotaDisabled ?? quota.isQuotaDisabled) || isFreeServiceOff;
  const resolvedDisabledNote =
    (isFreeServiceOff ? freeJobPost?.disabledDescription : null) ??
    disabledNote ??
    quota.disabledNote ??
    "";
  const resolvedAppsPerPost = appsPerPost ?? quota.appsPerPost ?? 50;
  const isUnlimitedApps =
    String(resolvedAppsPerPost).toLowerCase() === "unlimited";
  const isFreeDisabled = quotaDisabled || used >= totalLimit || remaining <= 0;
  const isStarterDisabled = paidJobPost?.isActive === false;
  const starterDisabledNote =
    paidJobPost?.disabledDescription ||
    "Starter job posting is currently unavailable.";
  const starterVisibilityDays =
    Number(paidJobPost?.visibilityDuration) > 0
      ? Math.trunc(Number(paidJobPost.visibilityDuration))
      : 30;
  const isStarterUnlimitedApps =
    String(paidJobPost?.applicationCapacity || "").trim().toLowerCase() === "unlimited" ||
    String(paidJobPost?.applicationsPerJob || "").trim().toLowerCase() === "unlimited";
  const starterAppsCount = Number(paidJobPost?.applicationsPerJob);
  const starterAppsText = isStarterUnlimitedApps
    ? "Unlimited applications"
    : Number.isFinite(starterAppsCount) && starterAppsCount > 0
      ? `Up to ${starterAppsCount.toLocaleString("en-IN")} applications`
      : "Unlimited applications";

  return {
    starterPriceDisplay,
    isJob,
    typeLabel,
    totalLimit,
    used,
    remaining,
    quotaDisabled,
    resolvedDisabledNote,
    resolvedAppsPerPost,
    isUnlimitedApps,
    isFreeDisabled,
    isStarterDisabled,
    starterDisabledNote,
    starterVisibilityDays,
    starterAppsText,
  };
}

function FreePlanCard({
  isFreeDisabled,
  isFreeDeadlineExceeded,
  resolvedFreeActiveDays,
  quotaDisabled,
  resolvedDisabledNote,
  totalLimit,
  used,
  remaining,
  resolvedAppsPerPost,
  isUnlimitedApps,
  isSubmitting,
  onSelectPlan,
}) {
  const isCardDisabled = isFreeDisabled || isFreeDeadlineExceeded;
  const cardClass = isCardDisabled
    ? "bg-slate-50/70 border border-dashed border-slate-300 opacity-75"
    : "bg-white border border-slate-200/90 hover:border-slate-300 shadow-2xs";

  let disabledMessage = "";
  if (isFreeDisabled) {
    disabledMessage = quotaDisabled
      ? resolvedDisabledNote ||
        "Free posting is currently disabled for your account by admin."
      : `All ${totalLimit} free postings used for this month. Free option is disabled until next month.`;
  } else if (isFreeDeadlineExceeded) {
    disabledMessage = `Selected deadline exceeds the ${resolvedFreeActiveDays}-day Free plan limit. Shorten the deadline or choose Starter Plan.`;
  }

  let disabledButtonLabel = "";
  if (isFreeDisabled) {
    disabledButtonLabel = quotaDisabled
      ? resolvedDisabledNote || "Free Plan Disabled"
      : `Free Limit Reached (${used}/${totalLimit})`;
  } else if (isFreeDeadlineExceeded) {
    disabledButtonLabel = `Deadline Exceeds ${resolvedFreeActiveDays} Days`;
  }

  let statusBadgeText = `${remaining} left`;
  if (isFreeDisabled) {
    statusBadgeText = `Exhausted (${used}/${totalLimit})`;
  } else if (isFreeDeadlineExceeded) {
    statusBadgeText = `Max ${resolvedFreeActiveDays} days`;
  }

  const appsLabel = isUnlimitedApps
    ? "Unlimited applications per post"
    : `Up to ${resolvedAppsPerPost} applications per post`;

  return (
    <div
      className={`relative rounded-xl p-4 sm:p-4.5 flex flex-col justify-between transition-all ${cardClass}`}
    >
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
            Monthly Allowance
          </span>
          {isCardDisabled ? (
            <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 flex items-center gap-1">
              <Lock size={10} />
              <span>{statusBadgeText}</span>
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60">
              {remaining} left
            </span>
          )}
        </div>

        <h3 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-1.5">
          <span>Free Plan</span>
          {isCardDisabled && (
            <span className="text-[10px] font-medium text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200/60">
              {isFreeDisabled ? "Disabled" : "Unavailable"}
            </span>
          )}
        </h3>

        <div className="flex items-baseline gap-1 mb-1.5">
          <span className="text-2xl font-bold text-slate-900 tracking-tight">₹0</span>
          <span className="text-xs text-slate-400 font-normal">/ post</span>
        </div>

        <p className="text-[11.5px] text-slate-500 leading-snug pb-3 border-b border-slate-100">
          Essential recruitment tools using your monthly allowance.
        </p>

        {isCardDisabled && (
          <div className="bg-rose-50/80 border border-rose-200/70 rounded-lg p-2.5 my-2.5 flex items-start gap-1.5 text-[11px] text-rose-700 leading-tight">
            <AlertCircle size={13} className="text-rose-600 shrink-0 mt-0.5" />
            <p>{disabledMessage}</p>
          </div>
        )}

        <ul className={`space-y-2 py-3 text-[11.5px] ${isCardDisabled ? "text-slate-400" : "text-slate-600"}`}>
          <li className="flex items-start gap-2">
            <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
            <span>{totalLimit} posts per month limit</span>
          </li>
          <li className="flex items-start gap-2">
            <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
            <span>{resolvedFreeActiveDays}-day visibility per post</span>
          </li>
          <li className="flex items-start gap-2">
            <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
            <span>{appsLabel}</span>
          </li>
          <li className="flex items-start gap-2">
            <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
            <span>Candidate profiles &amp; status management</span>
          </li>
          <li className="flex items-start gap-2">
            <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
            <span>Standard support</span>
          </li>
        </ul>
      </div>

      <div className="pt-2 border-t border-slate-100 mt-1">
        {isCardDisabled ? (
          <div>
            <button
              type="button"
              disabled={true}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-100 text-slate-400 font-medium text-xs cursor-not-allowed flex items-center justify-center gap-1.5"
            >
              <Lock size={12} />
              <span>{disabledButtonLabel}</span>
            </button>
            <p className="text-center text-[10px] text-rose-500 font-medium mt-1">
              {isFreeDisabled ? "Free option disabled" : "Shorten deadline for Free plan"}
            </p>
          </div>
        ) : (
          <div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onSelectPlan("free")}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-all shadow-2xs cursor-pointer active:scale-98 disabled:opacity-50 text-center"
            >
              Continue with Free ({remaining} left)
            </button>
            <p className="text-center text-[10px] text-slate-400 mt-1">
              No payment required
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * PublishingPlanModal — Compact, Clean, Professional & Lightweight
 * Shows Free vs Per Job Post publishing options.
 * Disables Free option after quota is reached or disabled.
 */
const PublishingPlanModal = ({
  isOpen,
  onClose,
  onSelectPlan,
  opportunityType = "job",
  isSubmitting = false,
  freeLimit,
  usedCount,
  remainingCount,
  isQuotaDisabled,
  disabledNote,
  appsPerPost,
  selectedPlan = "free",
  isFreeDeadlineExceeded = false,
  freeActiveDays,
}) => {
  const quota = usePostingQuota();
  const { freeJobPost, paidJobPost } = useProgramPricing();

  if (!isOpen) return null;

  const state = resolveModalQuotaState(
    {
      opportunityType,
      freeLimit,
      usedCount,
      remainingCount,
      isQuotaDisabled,
      disabledNote,
      appsPerPost,
    },
    quota,
    paidJobPost,
    freeJobPost
  );

  const {
    starterPriceDisplay,
    isJob,
    typeLabel,
    totalLimit,
    remaining,
    quotaDisabled,
    resolvedDisabledNote,
    isFreeDisabled,
    isStarterDisabled,
    starterDisabledNote,
    starterVisibilityDays,
    starterAppsText,
  } = state;

  const resolvedFreeActiveDays =
    Number(freeActiveDays) > 0
      ? Math.trunc(Number(freeActiveDays))
      : Number(freeJobPost?.postLiveDuration) > 0
        ? Math.trunc(Number(freeJobPost.postLiveDuration))
        : 30;
  const isFreeUnavailable = isFreeDisabled || isFreeDeadlineExceeded;

  const getPlanCardClass = () => {
    if (isStarterDisabled) {
      return "bg-slate-50/70 border border-dashed border-slate-300 opacity-75";
    }
    if (isFreeUnavailable || selectedPlan === "premium") {
      return "bg-white border-2 border-[#1D61E7] shadow-sm ring-2 ring-blue-50";
    }
    return "bg-white border border-[#1D61E7] shadow-2xs";
  };

  let disabledHeaderText = `Monthly free limit reached (${totalLimit}/${totalLimit}). Choose Per ${typeLabel} Post to publish.`;
  if (isFreeDisabled && isStarterDisabled) {
    disabledHeaderText =
      "Posting is currently unavailable. Both Free and Starter plans are disabled by admin.";
  } else if (isFreeDisabled && quotaDisabled) {
    disabledHeaderText = `${resolvedDisabledNote || "Free posting is currently disabled for your account"}. Choose Per ${typeLabel} Post to publish.`;
  } else if (!isFreeDisabled && isFreeDeadlineExceeded) {
    disabledHeaderText = `Selected deadline exceeds the ${resolvedFreeActiveDays}-day Free plan limit. Shorten the deadline or choose Per ${typeLabel} Post to publish.`;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150 font-inter">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close publishing plan modal"
        disabled={isSubmitting}
        onClick={onClose}
        className="absolute inset-0 w-full h-full bg-transparent border-0 p-0 cursor-default"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-[720px] bg-white rounded-2xl shadow-xl p-5 sm:p-6 border border-slate-200/90 overflow-hidden z-10 animate-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Close modal"
          className="absolute top-4 right-4 sm:top-5 sm:right-5 w-8 h-8 rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
        >
          <X size={16} />
        </button>

        {/* Header */}
        <div className="pr-8">
          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-[#1D61E7] border border-blue-200/60 uppercase tracking-wider mb-1.5">
            <Zap size={10} className="fill-[#1D61E7]" />
            <span>Publishing Options</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Choose how to publish your {typeLabel}
          </h2>
          <p className="text-xs text-slate-500 font-normal mt-0.5 leading-relaxed">
            {isFreeUnavailable ? (
              <span className="text-rose-600 font-medium">{disabledHeaderText}</span>
            ) : (
              <>
                Select <span className="font-medium text-slate-700">Free Plan</span> ({remaining} left this month) or <span className="font-medium text-slate-700">Per {typeLabel} Post</span> for unlimited reach.
              </>
            )}
          </p>
        </div>

        {/* Plans Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 items-stretch">
          <FreePlanCard
            isFreeDisabled={state.isFreeDisabled}
            isFreeDeadlineExceeded={isFreeDeadlineExceeded}
            resolvedFreeActiveDays={resolvedFreeActiveDays}
            quotaDisabled={state.quotaDisabled}
            resolvedDisabledNote={state.resolvedDisabledNote}
            totalLimit={state.totalLimit}
            used={state.used}
            remaining={state.remaining}
            resolvedAppsPerPost={state.resolvedAppsPerPost}
            isUnlimitedApps={state.isUnlimitedApps}
            isSubmitting={isSubmitting}
            onSelectPlan={onSelectPlan}
          />

          {/* ================= CARD 2: PER JOB POST (STARTER) ================= */}
          <div
            className={`relative rounded-xl p-4 sm:p-4.5 flex flex-col justify-between transition-all ${getPlanCardClass()}`}
          >
            {/* Top-Right Badge */}
            <div className={`absolute -top-2.5 right-4 text-white text-[9.5px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-2xs flex items-center gap-1 ${isStarterDisabled ? "bg-rose-600" : "bg-[#1D61E7]"}`}>
              <Zap size={9} className="fill-white" />
              <span>{isStarterDisabled ? "Unavailable" : isFreeUnavailable ? "Available" : "Recommended"}</span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-semibold text-[#1D61E7] uppercase tracking-wider">
                  Starter Plan
                </span>
                <span className="text-[10px] font-semibold text-[#1D61E7] bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200/60">
                  Per Paid Post
                </span>
              </div>

              <h3 className="text-base font-bold text-slate-900 mb-1">
                Per {isJob ? "Job" : "Internship"} Post
              </h3>

              <div className="flex items-baseline gap-1 mb-1.5">
                <span className="text-2xl font-bold text-slate-900 tracking-tight">{starterPriceDisplay}</span>
                <span className="text-xs text-slate-400 font-normal">
                  / {isJob ? "job" : "internship"}
                </span>
              </div>

              <p className="text-[11.5px] text-slate-500 leading-snug pb-3 border-b border-slate-100">
                Single one-time payment. Not a monthly subscription.
              </p>

              {/* Features List */}
              <ul className="space-y-2 py-3 text-[11.5px] text-slate-700">
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-slate-900">{starterAppsText}</strong> per post
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-slate-900">Promotion included</strong> for visibility
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span>Featured {typeLabel.toLowerCase()} visibility on search</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span>Candidate profile &amp; resume access</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span>{starterVisibilityDays}-day active visibility + Priority support</span>
                </li>
              </ul>
            </div>

            {/* Action Button */}
            <div className="pt-2 border-t border-slate-100 mt-1">
              <button
                type="button"
                disabled={isSubmitting || isStarterDisabled}
                onClick={() => onSelectPlan("premium")}
                className={`w-full h-9 px-3 rounded-lg font-semibold text-xs transition-all flex items-center justify-center gap-1.5 text-center ${
                  isStarterDisabled
                    ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                    : "bg-[#1D61E7] hover:bg-blue-700 text-white shadow-xs cursor-pointer active:scale-98 disabled:opacity-50"
                }`}
              >
                <span>
                  {isStarterDisabled
                    ? "Starter Plan Unavailable"
                    : `Choose Per ${isJob ? "Job" : "Internship"} Post (${starterPriceDisplay})`}
                </span>
                {!isStarterDisabled && <ArrowRight size={13} />}
              </button>
              <p className="text-center text-[10px] text-slate-400 mt-1">
                {isStarterDisabled ? starterDisabledNote : "Taxes shown before payment"}
              </p>
            </div>
          </div>
        </div>

        {/* Modal Bottom Note */}
        <div className="bg-slate-50 border border-slate-200/70 rounded-lg p-2.5 flex items-start gap-2 mt-4 text-[10.5px] text-slate-500 leading-snug">
          <ShieldCheck size={13} className="text-[#1D61E7] shrink-0 mt-0.5" />
          <p>
            <span className="font-semibold text-slate-700">Note: </span>
            Starter pricing is charged per {typeLabel.toLowerCase()} post with {starterVisibilityDays}-day visibility. Promotional placement and candidate access are subject to HireShala platform policies.
          </p>
        </div>
      </div>
    </div>
  );
};

export default PublishingPlanModal;
