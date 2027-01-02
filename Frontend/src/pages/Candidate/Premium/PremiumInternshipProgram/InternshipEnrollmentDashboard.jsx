import { useState, useEffect, useRef, useCallback } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Check, AlertCircle, RefreshCw, ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { getInternshipProgramStatus } from "../../../../services/student/internshipProgramPayment.service";
import { getCandidateReferEarnOverview } from "../../../../services/student/referEarn.service";
import Loader from "../../../../components/Common_ui/Loader/Loader";
import SelectedEnrollmentView from "./components/SelectedEnrollmentView";
import InternshipReferEarnPanel from "./components/InternshipReferEarnPanel";
import { useAutoSync } from "../../../../hooks/useAutoSync";

const formatDateValue = (isoValue, monthFormat = "short") => {
  if (!isoValue) return "—";
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: monthFormat,
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatProgramFee = (amount, currency = "INR", paymentStatus = "SUCCESS") => {
  const statusText = paymentStatus === "SUCCESS" ? "Paid" : paymentStatus || "Paid";
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return statusText;
  }
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  return `${symbol}${numericAmount.toLocaleString("en-IN")} · ${statusText}`;
};

const getStatusTone = (statusCode, isExpired) => {
  const normalized = String(statusCode || "").toUpperCase();
  if (normalized === "SELECTED") {
    return {
      pill: "bg-[#EEF4FF] text-[#1D4ED8] border-[#BFDBFE]",
      dot: "bg-[#2563EB]",
      text: "text-[#1D4ED8]",
    };
  }
  if (normalized === "COMPLETED") {
    return {
      pill: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
      dot: "bg-[#64748B]",
      text: "text-[#475569]",
    };
  }
  if (normalized === "ONGOING" || normalized === "RUNNING") {
    return {
      pill: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
      dot: "bg-[#059669]",
      text: "text-[#047857]",
    };
  }
  if (normalized === "REJECTED") {
    return {
      pill: "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]",
      dot: "bg-[#E11D48]",
      text: "text-[#BE123C]",
    };
  }
  if (normalized === "REFUND") {
    return {
      pill: "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]",
      dot: "bg-[#7C3AED]",
      text: "text-[#6D28D9]",
    };
  }
  if (isExpired) {
    return {
      pill: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-600",
      text: "text-amber-800",
    };
  }
  return {
    pill: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    dot: "bg-[#D97706]",
    text: "text-[#B45309]",
  };
};

const mapStatusToEnrollment = (data) => {
  const commitmentDays =
    Number.isFinite(Number(data?.commitmentDays)) && Number(data.commitmentDays) > 0
      ? Number(data.commitmentDays)
      : 0;
  const daysPassed = Math.max(0, Number(data?.daysPassed) || 0);
  const remainingDays = Math.max(0, Number(data?.remainingDays) || 0);

  return {
    enrollmentId: data?.enrollmentId || "—",
    programName: data?.programName || "Premium Internship Program",
    role: data?.selectedRole || "—",
    candidateType: data?.selectedCandidateType || "—",
    fee: formatProgramFee(data?.amount, data?.currency, data?.paymentStatus),
    currentProgramFee: data?.currentProgramFee,
    currentProgramCurrency: data?.currentProgramCurrency || data?.currency || "INR",
    statusCode: data?.status || "PENDING",
    status: data?.statusLabel || data?.status || "Waiting List",
    enrollmentDate: formatDateValue(data?.enrollmentDate, "short"),
    deadline: formatDateValue(data?.selectionDeadline, "long"),
    shortDeadline: formatDateValue(data?.selectionDeadline, "short"),
    commitmentPeriod: commitmentDays > 0 ? `${commitmentDays} Days` : "—",
    commitmentDays,
    remainingDays,
    daysPassed,
    totalDays: commitmentDays,
    isExpired: Boolean(data?.isExpired),
    referralCode:
      data?.referralCode ||
      data?.studentReferralCode ||
      data?.candidateReferralCode ||
      data?.user?.referralCode ||
      "—",
  };
};

const getVerificationErrorMessage = (err) => {
  const status = err?.response?.status;
  if (status === 401) {
    return "Your session could not be verified. Please sign in again or retry verification.";
  }
  if (status === 403) {
    return "You do not have permission to access this enrollment status.";
  }
  if (status === 404) {
    return "Your candidate profile could not be found right now. Please retry verification.";
  }
  if (status === 500 || status === 503) {
    return "Enrollment verification is temporarily unavailable. Please try again shortly.";
  }
  return "Could not verify your enrollment status. Please check your connection and try again.";
};

export default function InternshipEnrollmentDashboard() {
  const navigate = useNavigate();

  const [enrollment, setEnrollment] = useState(null);
  const [referralAccount, setReferralAccount] = useState(null);
  const [referEligible, setReferEligible] = useState(null);
  const [joinedReferral, setJoinedReferral] = useState(null);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [isVerifyingEnrollment, setIsVerifyingEnrollment] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const isVerificationInFlightRef = useRef(false);

  const handleRetryVerification = () => {
    if (isVerificationInFlightRef.current) {
      return;
    }
    isVerificationInFlightRef.current = true;
    setVerificationError("");
    setIsRetrying(true);
    if (!isEnrolled) {
      setIsVerifyingEnrollment(true);
    }
    setRetryCount((prev) => prev + 1);
  };

  // Fetch authoritative enrollment status from backend
  useEffect(() => {
    let isMounted = true;
    isVerificationInFlightRef.current = true;

    getInternshipProgramStatus()
      .then((res) => {
        if (!isMounted) return;
        const data = res?.data?.data;
        if (data?.enrolled === true) {
          setEnrollment(mapStatusToEnrollment(data));
          setIsEnrolled(true);
          setVerificationError("");
          try {
            localStorage.setItem("internshipProgramEnrolled", "true");
          } catch {
            // Ignore storage errors
          }
        } else if (data?.enrolled === false) {
          setEnrollment(null);
          setIsEnrolled(false);
          setVerificationError("");
          try {
            localStorage.removeItem("internshipProgramEnrolled");
            localStorage.removeItem("internshipEnrollment");
          } catch {
            // Ignore storage errors
          }
        } else {
          setVerificationError(
            "Unable to verify your enrollment status right now. Please try again."
          );
        }
        isVerificationInFlightRef.current = false;
        setIsRetrying(false);
        setIsVerifyingEnrollment(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setVerificationError(getVerificationErrorMessage(err));
        isVerificationInFlightRef.current = false;
        setIsRetrying(false);
        setIsVerifyingEnrollment(false);
      });

    return () => {
      isMounted = false;
      isVerificationInFlightRef.current = false;
    };
  }, [retryCount]);

  const applyReferEarnData = useCallback((res) => {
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

  const refreshReferEarn = useCallback(async () => {
    try {
      const res = await getCandidateReferEarnOverview("Internship Program");
      applyReferEarnData(res);
    } catch {
      // Referral summary is optional
    }
  }, [applyReferEarnData]);

  useEffect(() => {
    let mounted = true;
    if (!isEnrolled) return undefined;
    getCandidateReferEarnOverview("Internship Program")
      .then((res) => {
        if (!mounted) return;
        applyReferEarnData(res);
      })
      .catch(() => {
        // Referral summary is optional for non-selected views
      });
    return () => {
      mounted = false;
    };
  }, [isEnrolled, applyReferEarnData]);

  // Auto-update enrollment status & referral metrics without refresh
  const shouldSyncWaitingList =
    isEnrolled &&
    !["COMPLETED", "REFUND", "REJECTED"].includes(
      String(enrollment?.statusCode || "").toUpperCase()
    );

  useAutoSync(
    () => {
      if (isVerificationInFlightRef.current) return;
      getInternshipProgramStatus()
        .then((res) => {
          const data = res?.data?.data;
          if (data?.enrolled === true) {
            setEnrollment(mapStatusToEnrollment(data));
          }
        })
        .catch(() => {
          // Ignore silent poll errors
        });
      getCandidateReferEarnOverview("Internship Program")
        .then((res) => {
          applyReferEarnData(res);
        })
        .catch(() => {
          // Ignore silent poll errors
        });
    },
    { enabled: shouldSyncWaitingList, intervalMs: 30000 }
  );

  if (isVerifyingEnrollment) {
    return (
      <div className="w-full min-h-[60vh] flex items-center justify-center">
        <Loader showText text="Verifying enrollment..." />
      </div>
    );
  }

  if (!isEnrolled && verificationError) {
    return (
      <div className="w-full min-h-[60vh] bg-[#F8FAFD] px-4 py-10 flex items-center justify-center font-['Inter',sans-serif]">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-2xs space-y-4"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Unable to Verify Enrollment
            </h2>
            <p className="text-sm text-slate-600">{verificationError}</p>
          </div>
          <button
            type="button"
            disabled={isRetrying}
            onClick={handleRetryVerification}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0052CC] hover:bg-[#0041a8] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`} />
            <span>{isRetrying ? "Retrying..." : "Retry"}</span>
          </button>
        </div>
      </div>
    );
  }

  // If not enrolled, do not show enrollment dashboard — redirect to program page
  if (!isEnrolled || !enrollment) {
    return <Navigate to="/student/internship-program" replace />;
  }

  const normalizedStatus = String(enrollment.statusCode || "").toUpperCase();
  if (["SELECTED", "ONGOING", "RUNNING", "COMPLETED", "ONBOARDED"].includes(normalizedStatus)) {
    return <SelectedEnrollmentView enrollment={enrollment} />;
  }

  const statusTone = getStatusTone(enrollment.statusCode, enrollment.isExpired);
  const showReferEarnPanel =
    ["SELECTED", "ONGOING", "RUNNING", "COMPLETED", "ONBOARDED"].includes(normalizedStatus) &&
    referEligible === true;

  return (
    <div className="w-full min-h-[calc(100vh-80px)] bg-[#F5F8FC] px-3 py-3 sm:px-5 sm:py-4 flex flex-col overflow-x-hidden font-['Inter',sans-serif]">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #enrollment-confirmation-print,
          #enrollment-confirmation-print * {
            visibility: visible !important;
          }
          #enrollment-confirmation-print {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            padding: 16px !important;
            background: #ffffff !important;
          }
        }
      `}</style>
      <div className="w-full flex-1 flex flex-col space-y-2.5 min-h-0">
        {/* Back to Dashboard */}
        <button
          type="button"
          onClick={() => navigate("/student/dashboard")}
          className="print:hidden w-fit inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Dashboard</span>
        </button>

        {verificationError && (
          <div
            role="alert"
            className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{verificationError}</span>
            </div>
            <button
              type="button"
              disabled={isRetrying}
              onClick={handleRetryVerification}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`} />
              <span>{isRetrying ? "Retrying..." : "Retry"}</span>
            </button>
          </div>
        )}

        <div className="flex-1 flex flex-col gap-3.5">
          {/* Top: Enrollment Confirmation, Selection Status, Overview & Assurance */}
          <div
            id="enrollment-confirmation-print"
            className={`relative z-10 rounded-[18px] border border-slate-200/85 bg-white shadow-sm p-4 sm:p-5 flex flex-col justify-between space-y-2.5 ${
              showReferEarnPanel ? "" : "flex-1"
            }`}
          >
            <div className="space-y-3">
              {/* Top Confirmed Banner & Selection Status */}
              <div className="flex items-start sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100/90 text-emerald-600">
                    <Check className="h-5 w-5 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-base sm:text-xl font-bold tracking-tight text-slate-900 leading-tight">
                      Enrollment Confirmed!
                    </h1>
                    <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500">
                      Your payment was successful. Welcome to the Hireshala Internship Program.
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border shrink-0 ${statusTone.pill}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusTone.dot}`} />
                  {enrollment.status}
                </span>
              </div>

              <div className="border-t border-slate-100 pt-2.5 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-900">
                    Internship Selection Status
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-600">
                    Enrollment ID:{" "}
                    <span className="font-bold text-slate-900">{enrollment.enrollmentId}</span>
                  </p>
                </div>
                <p className="text-[11px] sm:text-xs leading-snug text-slate-500">
                  Your enrollment is confirmed. Our team will assist you with the internship selection process. You will receive updates on your registered contact details.
                </p>
              </div>

              {/* Enrollment Overview */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/75 p-3 sm:p-3.5">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 mb-2">
                  Enrollment Overview
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-y-2 gap-x-4">
                  <div>
                    <span className="text-[10.5px] font-medium text-slate-400">Program</span>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-bold text-slate-900">
                      {enrollment.programName}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10.5px] font-medium text-slate-400">Selected Role</span>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-bold text-slate-900">
                      {enrollment.role}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10.5px] font-medium text-slate-400">Candidate Type</span>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-bold text-slate-900">
                      {enrollment.candidateType}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10.5px] font-medium text-slate-400">Enrollment Date</span>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-bold text-slate-900">
                      {enrollment.enrollmentDate}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10.5px] font-medium text-slate-400">Selection Deadline</span>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-bold text-slate-900">
                      {enrollment.deadline}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10.5px] font-medium text-slate-400">Commitment Period</span>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-bold text-slate-900">
                      {enrollment.commitmentPeriod}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10.5px] font-medium text-slate-400">Amount Paid</span>
                    <p className="mt-0.5 text-xs sm:text-[13px] font-bold text-emerald-600">
                      {enrollment.fee}
                    </p>
                  </div>

                  {joinedReferral?.code && (
                    <div className="col-span-2">
                      <span className="text-[10.5px] font-medium text-slate-400">Referred By Code</span>
                      <p className="mt-0.5 text-xs sm:text-[13px] font-bold font-mono text-[#0052CC]">
                        {joinedReferral.referrerName
                          ? `${joinedReferral.code} (${joinedReferral.referrerName})`
                          : joinedReferral.code}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Selection Assurance */}
              <div className="rounded-xl border border-blue-100 bg-[#F4F8FF] p-3 sm:p-3.5 flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white border border-blue-100 text-[#1E3A8A] shadow-2xs">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-[13px] font-bold text-[#0F3388]">
                    {enrollment.commitmentDays > 0
                      ? `${enrollment.commitmentDays}-Day Selection Assurance`
                      : "Selection Assurance"}
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                    Hireshala provides selection support{" "}
                    {enrollment.commitmentDays > 0
                      ? `within ${enrollment.commitmentDays} days of enrollment`
                      : "within the commitment period"}
                    . If you are not selected within this period, you are eligible for a 100% refund of the program service charge, subject to applicable program terms.
                  </p>
                </div>
              </div>
            </div>

            <div className="print:hidden flex flex-wrap items-center justify-between gap-3 pt-0.5">
              <button
                type="button"
                onClick={() => navigate("/student/dashboard")}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] font-semibold text-emerald-600">
                Verified &amp; Active
              </span>
            </div>
          </div>

          {/* Bottom: Persistent Refer & Earn Panel across Ongoing, Approved & Closed stages */}
          {showReferEarnPanel && (
            <div className="flex-1 flex flex-col rounded-[18px] overflow-hidden shadow-md border border-blue-900/10 [&>*]:flex-1">
              <InternshipReferEarnPanel
                layout="stacked"
                referralCodeFallback={enrollment.referralCode}
                referralAccount={referralAccount}
                onAccountUpdated={setReferralAccount}
                onRefreshOverview={refreshReferEarn}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
