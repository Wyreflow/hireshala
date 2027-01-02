import { useEffect, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ShieldAlert,
  ArrowUpRight,
  HelpCircle,
  Lock,
} from "lucide-react";
import { recruiterProfile } from "../../../services/recruiter/recruiter-profile";
import { tokenStorage } from "../../../utils/helper/tokenStorage";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../utils/helper/recruiterBasePath";

const ALLOWED_UNAPPROVED_SUFFIXES = new Set([
  "/info",
  "/company-info",
  "/profile",
  "/help-support",
]);

const isAllowedWhenUnapproved = (pathname, basePath) => {
  for (const suffix of ALLOWED_UNAPPROVED_SUFFIXES) {
    if (pathname === `${basePath}${suffix}`) {
      return true;
    }
  }
  return false;
};

const syncVerifiedUserStatus = (profile) => {
  const currentUser = tokenStorage.getVerifiedUser?.();
  if (!currentUser || !profile?.accountStatus) return;
  const nextStatus = String(profile.accountStatus).toLowerCase();
  const nextReason = String(profile.rejectionReason || "").trim();
  if (
    String(currentUser.accountStatus || "").toLowerCase() !== nextStatus ||
    String(currentUser.rejectionReason || "").trim() !== nextReason
  ) {
    tokenStorage.setVerifiedUser?.({
      ...currentUser,
      accountStatus: nextStatus,
      rejectionReason: nextReason,
    });
  }
};

export default function AccountVerificationModal({ onStatusApproved }) {
  const location = useLocation();
  const navigate = useNavigate();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);

  const verifiedUser = isManagedPortal ? null : tokenStorage.getVerifiedUser?.();
  const [accountStatus, setAccountStatus] = useState(() =>
    verifiedUser?.accountStatus
      ? String(verifiedUser.accountStatus).toLowerCase()
      : null,
  );
  const [rejectionReason, setRejectionReason] = useState(() =>
    String(verifiedUser?.rejectionReason || "").trim(),
  );

  const fetchStatus = useCallback(async () => {
    if (isManagedPortal) return;
    const res = await recruiterProfile();
    if (!res?.success) return;
    const profile = res.data?.data?.recruiter || res.data?.data || {};
    const nextStatus = String(
      profile.accountStatus || "under_review",
    ).toLowerCase();
    const nextReason = String(profile.rejectionReason || "").trim();
    setAccountStatus(nextStatus);
    setRejectionReason(nextReason);
    syncVerifiedUserStatus(profile);
    if (nextStatus !== "rejected") {
      onStatusApproved?.();
    }
  }, [isManagedPortal, onStatusApproved]);

  useEffect(() => {
    if (isManagedPortal) return undefined;
    const timer = setTimeout(() => {
      void fetchStatus();
    }, 0);

    const handleFocus = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      void fetchStatus();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [isManagedPortal, fetchStatus]);

  if (
    isManagedPortal ||
    accountStatus !== "rejected" ||
    isAllowedWhenUnapproved(location.pathname, basePath)
  ) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recruiter-verification-modal-title"
      data-testid="account-verification-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b flex items-start gap-3.5 bg-red-50/80 border-red-200">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border bg-red-100 text-red-600 border-red-200">
            <ShieldAlert size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="recruiter-verification-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900"
              >
                Your Profile Has Been Rejected
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-red-100 text-red-700 border border-red-200">
                <Lock size={11} />
                Rejected
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Your recruiter profile was rejected by the HireShala admin team. Dashboard features and job/internship posting are locked until you update and resubmit your details.
            </p>
          </div>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5 text-xs sm:text-sm text-red-900">
            <p className="font-semibold">Admin Rejection Reason:</p>
            <p className="mt-1 text-red-800">
              {rejectionReason ||
                "Please review your personal and company details, correct any issues, and resubmit for verification."}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            Next step: Fill in your details again and resubmit your profile to restore dashboard and job posting access.
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => navigate(`${basePath}/help-support`)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold px-4 py-2.5 transition cursor-pointer"
            >
              <HelpCircle size={15} />
              <span>Help &amp; Support</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(`${basePath}/info`)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl text-white text-xs sm:text-sm font-semibold px-4 py-2.5 shadow-xs transition cursor-pointer bg-red-600 hover:bg-red-700"
            >
              <span>Update &amp; Resubmit Details</span>
              <ArrowUpRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
