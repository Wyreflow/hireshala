import { useEffect, useState, memo } from "react";
import { ShieldCheck, ShieldAlert, Clock, BadgeCheck, ArrowUpRight } from "lucide-react";
import { useInRouterContext, useNavigate, useLocation } from "react-router-dom";
import { recruiterProfile } from "../../../../services/recruiter/recruiter-profile";
import BannerCloseButton from "../../common/BannerCloseButton";
import { useDismissedBanners } from "../../common/dismissedBanners";
import { getRecruiterBasePath } from "../../../../utils/helper/recruiterBasePath";

/**
 * Visual config for each verification state. Any value the backend does not
 * recognise (including legacy data) is shown as "under review", which is the
 * state that blocks publishing until an admin approves the recruiter.
 */
const VERIFICATION_VIEWS = {
  approved: {
    title: "Profile Verified",
    message:
      "Your recruiter profile has been verified by the Hireshala team. All recruiter features are unlocked.",
    Icon: ShieldCheck,
    badge: "Verified",
    container: "bg-emerald-50/60 border-emerald-200/80",
    iconBox: "bg-emerald-100 text-emerald-700 border-emerald-200/80",
    titleClass: "text-emerald-900",
    text: "text-emerald-700/90",
    badgeClass: "bg-emerald-600 text-white",
  },
  under_review: {
    title: "Profile Verification Under Review",
    message:
      "Your recruiter profile is currently being reviewed by the Hireshala team. This usually takes up to 24 hours. Full recruiter features will unlock automatically after approval. Please make sure your profile is 100% filled in correctly. Approval will not be granted otherwise.",
    Icon: Clock,
    badge: null,
    container: "bg-amber-50/50 border-amber-200/70",
    iconBox: "bg-amber-100 text-amber-700 border-amber-200/80",
    titleClass: "text-amber-900",
    text: "text-amber-700/90",
    badgeClass: "",
  },
  on_hold: {
    title: "Profile Verification On Hold",
    message:
      "Your recruiter profile verification is on hold. The Hireshala team will contact you if more information is needed.",
    Icon: Clock,
    badge: "On hold",
    container: "bg-slate-50 border-slate-200",
    iconBox: "bg-slate-100 text-slate-600 border-slate-200",
    titleClass: "text-slate-800",
    text: "text-slate-600",
    badgeClass: "bg-slate-600 text-white",
  },
  rejected: {
    title: "Profile Verification Rejected",
    message:
      "Your recruiter profile was rejected. Please update your details and resubmit for verification.",
    Icon: ShieldAlert,
    badge: "REJECTED",
    container: "bg-white border-red-200/90 border-l-4 border-l-red-500",
    iconBox: "bg-red-50 text-red-600 border-red-200",
    titleClass: "text-slate-900",
    text: "text-slate-600",
    badgeClass: "bg-red-100 text-red-700 border border-red-200",
  },
};

const resolveVerificationStatusKey = (accountStatus) => {
  const key = String(accountStatus || "").toLowerCase();
  // Own-property lookup so inherited keys such as "constructor" never match.
  return Object.hasOwn(VERIFICATION_VIEWS, key) ? key : "under_review";
};

const computeOverallCompletion = (profile) => {
  const rec = profile?.profileCompletion;
  const comp = profile?.companyCompletion;
  const hasRec = typeof rec?.percentage === "number";
  const hasComp = typeof comp?.percentage === "number";
  if (!hasRec && !hasComp) return null;

  const percentage =
    hasRec && hasComp
      ? Math.round((rec.percentage + comp.percentage) / 2)
      : hasRec
        ? rec.percentage
        : comp.percentage;

  const incomplete = [
    ...(Array.isArray(rec?.incomplete) ? rec.incomplete : []),
    ...(Array.isArray(comp?.incomplete) ? comp.incomplete : []),
  ];

  return {
    percentage: Math.max(0, Math.min(100, percentage)),
    completed: percentage >= 100 && incomplete.length === 0,
    incomplete,
  };
};

const RouterAwareUpdateButton = ({ onAfterClick }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);

  return (
    <button
      type="button"
      onClick={() => {
        onAfterClick?.();
        navigate(`${basePath}/info`);
      }}
      className="self-start sm:self-center inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap rounded-lg bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white text-xs font-semibold px-4 py-2 shadow-xs transition cursor-pointer"
    >
      <span>Update Details</span>
      <ArrowUpRight size={14} />
    </button>
  );
};

const VerificationBanner = ({ initialStatus = null }) => {
  // null until the real status is known, so a wrong state is never flashed.
  const [accountStatus, setAccountStatus] = useState(initialStatus);
  const [rejectionReason, setRejectionReason] = useState("");
  const [completion, setCompletion] = useState(null);
  const { dismissedKeys, dismiss } = useDismissedBanners();
  const inRouter = useInRouterContext();

  useEffect(() => {
    if (initialStatus !== null) return undefined;
    let isActive = true;

    const load = async () => {
      const res = await recruiterProfile();
      if (!isActive || !res?.success) return;
      const profile = res.data?.data?.recruiter || res.data?.data || {};
      setAccountStatus(profile.accountStatus || "under_review");
      setRejectionReason(String(profile.rejectionReason || "").trim());
      setCompletion(computeOverallCompletion(profile));
    };
    void load();

    let lastSyncAt = Date.now();
    const handleSync = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      const now = Date.now();
      if (now - lastSyncAt < 5000) return;
      lastSyncAt = now;
      void load();
    };
    window.addEventListener("focus", handleSync);
    document.addEventListener("visibilitychange", handleSync);

    return () => {
      isActive = false;
      window.removeEventListener("focus", handleSync);
      document.removeEventListener("visibilitychange", handleSync);
    };
  }, [initialStatus]);

  if (accountStatus === null) return null;

  const statusKey = resolveVerificationStatusKey(accountStatus);
  const dismissKey = `verification-banner:${statusKey}`;
  if (dismissedKeys.has(dismissKey)) return null;

  const view = VERIFICATION_VIEWS[statusKey];
  const { Icon } = view;

  let displayMessage = view.message;
  let scoreBadge = view.badge;
  let scoreBadgeClass = view.badgeClass;

  if (statusKey === "under_review" && completion) {
    scoreBadge = `${completion.percentage}% Complete`;
    if (completion.completed) {
      scoreBadgeClass = "bg-emerald-600 text-white";
      displayMessage =
        "You have completed 100% of your profile. Verification is currently being conducted by the HireShala team, and once completed, we will notify you of your account status shortly.";
    } else {
      scoreBadgeClass = "bg-amber-600 text-white";
      const missingText =
        completion.incomplete.length > 0
          ? ` Remaining: ${completion.incomplete.slice(0, 4).join(", ")}${
              completion.incomplete.length > 4 ? ` (+${completion.incomplete.length - 4} more)` : ""
            }.`
          : "";
      displayMessage = `You have completed ${completion.percentage}% of your profile. Please complete the remaining details so admin can review and approve your account.${missingText}`;
    }
  } else if (statusKey === "rejected") {
    displayMessage = rejectionReason
      ? `Reason: ${rejectionReason}`
      : view.message;
  }

  return (
    <div
      className={`${view.container} relative border rounded-xl p-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 shadow-2xs`}
      data-testid="verification-banner"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1 pr-7 sm:pr-0">
        <div
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg ${view.iconBox} flex items-center justify-center shrink-0 border mt-0.5 sm:mt-0`}
        >
          <Icon size={18} strokeWidth={2} />
        </div>

        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={`${view.titleClass} font-semibold text-sm sm:text-base tracking-tight leading-snug`}>
              {view.title}
            </h3>
            {scoreBadge ? (
              <span
                className={`${scoreBadgeClass} inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide`}
              >
                {accountStatus === "approved" ? <BadgeCheck size={12} /> : null}
                {scoreBadge}
              </span>
            ) : null}
          </div>

          {statusKey === "rejected" ? (
            <div className="mt-1.5 flex flex-col gap-2">
              <p className="text-xs text-slate-600 leading-relaxed">
                Please update the required details below and resubmit your profile for review.
              </p>
              <div className="inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 self-start max-w-full rounded-lg bg-red-50/70 border border-red-200/80 px-3 py-1.5 text-xs text-red-900">
                <span className="font-semibold text-red-700 shrink-0">Reason:</span>
                <span className="font-medium break-words min-w-0">
                  {rejectionReason || "Profile details require correction before approval."}
                </span>
              </div>
            </div>
          ) : (
            <p className={`${view.text} text-xs sm:text-[13px] mt-1 sm:mt-0.5 leading-relaxed`}>{displayMessage}</p>
          )}

          {statusKey === "under_review" && completion ? (
            <div className="mt-2 w-full max-w-xs h-1.5 bg-amber-200/70 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  completion.completed ? "bg-emerald-500" : "bg-amber-500"
                }`}
                style={{ width: `${completion.percentage}%` }}
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
        {statusKey === "rejected" ? (
          inRouter ? (
            <RouterAwareUpdateButton />
          ) : (
            <button
              type="button"
              onClick={() => window.location.assign("/recruiter/info")}
              className="w-full sm:w-auto self-start sm:self-center inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap rounded-lg bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white text-xs font-semibold px-4 py-2 shadow-xs transition cursor-pointer"
            >
              <span>Update Details</span>
              <ArrowUpRight size={14} />
            </button>
          )
        ) : null}

        <div className="absolute top-3 right-3 sm:static shrink-0">
          <BannerCloseButton onClick={() => dismiss(dismissKey)} />
        </div>
      </div>
    </div>
  );
};

export default memo(VerificationBanner);
