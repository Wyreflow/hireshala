import { useState, useEffect, useRef } from "react";
import { Navigate } from "react-router-dom";
import { Check, AlertCircle, RefreshCw } from "lucide-react";
import { getInternshipProgramStatus } from "../../../../services/student/internshipProgramPayment.service";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import Loader from "../../../../components/Common_ui/Loader/Loader";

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
  if (normalized === "SELECTED" || normalized === "COMPLETED") {
    return {
      pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
      dot: "bg-emerald-600",
      text: "text-emerald-700",
    };
  }
  if (normalized === "ONGOING" || normalized === "RUNNING") {
    return {
      pill: "bg-blue-50 text-blue-700 border-blue-200",
      dot: "bg-blue-600",
      text: "text-blue-700",
    };
  }
  if (normalized === "REFUND") {
    return {
      pill: "bg-rose-50 text-rose-700 border-rose-200",
      dot: "bg-rose-600",
      text: "text-rose-700",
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
    pill: "bg-[#FFF7ED] text-[#EA580C] border-[#FFEDD5]",
    dot: "bg-[#EA580C]",
    text: "text-[#EA580C]",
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
  const { profile, isLoading: isProfileLoading } = useCandidateProfile();
  const { internshipProgram } = useProgramPricing();

  const [enrollment, setEnrollment] = useState(null);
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

  const progressPercentage =
    enrollment.totalDays > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((enrollment.daysPassed / enrollment.totalDays) * 100))
        )
      : 0;
  const statusTone = getStatusTone(enrollment.statusCode, enrollment.isExpired);
  const currentProgramFee =
    enrollment.currentProgramFee ?? internshipProgram?.price;
  const currentProgramCurrency =
    enrollment.currentProgramCurrency ?? internshipProgram?.currency;
  const formattedCurrentProgramFee =
    Number.isFinite(Number(currentProgramFee)) && Number(currentProgramFee) > 0
      ? `${currentProgramCurrency === "INR" ? "₹" : `${currentProgramCurrency} `}${Number(currentProgramFee).toLocaleString("en-IN")}`
      : "Not available";

  return (
    <div className="w-full min-h-full bg-[#F8FAFD] px-4 py-5 sm:px-8 sm:py-7 lg:px-10 font-['Inter',sans-serif]">
      <div className="mx-auto max-w-5xl space-y-5 sm:space-y-6">
        {/* ========================================================
            TOP BRAND HEADER
        ======================================================== */}
        <div className="flex items-center justify-between pb-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#012C95]">
            Hireshala
          </h1>
          <span className="text-xs sm:text-sm font-semibold text-slate-600">
            Student ID: {isProfileLoading
              ? "Loading..."
              : profile?.studentId || "Unavailable"}
          </span>
        </div>

        {/* ========================================================
            PAGE TITLE & SUBTITLE
        ======================================================== */}
        <div className="space-y-1">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Internship Enrollment
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-normal">
            Track your enrollment and internship selection status.
          </p>
        </div>

        {/* ========================================================
            PAYMENT SUCCESS BANNER
        ======================================================== */}
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-[#F0FDF4] px-4 py-3.5 text-xs sm:text-sm font-medium text-emerald-800 shadow-2xs">
          <Check className="h-4 w-4 shrink-0 text-emerald-600 stroke-[2.5]" />
          <span>Payment successful! Your internship enrollment is confirmed.</span>
        </div>

        {verificationError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm font-medium text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{verificationError}</span>
            </div>
            <button
              type="button"
              disabled={isRetrying}
              onClick={handleRetryVerification}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`} />
              <span>{isRetrying ? "Retrying..." : "Retry"}</span>
            </button>
          </div>
        )}

        {/* ========================================================
            CARD 1: SELECTION STATUS
        ======================================================== */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-2xs space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Selection Status
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${statusTone.pill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusTone.dot}`} />
              {enrollment.status}
            </span>
          </div>

          {/* 3 Stats Boxes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100/90">
              <span className="text-xs font-medium text-slate-400">
                Enrollment Date
              </span>
              <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900">
                {enrollment.enrollmentDate}
              </p>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100/90">
              <span className="text-xs font-medium text-slate-400">
                Commitment Period
              </span>
              <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900">
                {enrollment.commitmentPeriod}
              </p>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100/90">
              <span className="text-xs font-medium text-slate-400">
                Remaining Time
              </span>
              <p className="mt-1 text-lg sm:text-xl font-bold text-[#2563EB]">
                {enrollment.remainingDays} Days
              </p>
            </div>
          </div>

          {/* Selection Timeline */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-bold text-slate-800">
                Selection Timeline
              </span>
              <span className="text-xs font-medium text-slate-500">
                Day {enrollment.daysPassed} / {enrollment.totalDays}
              </span>
            </div>

            {/* Timeline Bar */}
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all duration-500"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{enrollment.enrollmentDate}</span>
              <span>{enrollment.shortDeadline}</span>
            </div>
          </div>
        </div>

        {/* ========================================================
            CARD 2: ENROLLMENT DETAILS
        ======================================================== */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-2xs">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-6">
            Enrollment Details
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-8">
            {/* Enrollment ID */}
            <div>
              <span className="text-xs font-medium text-slate-400">
                Enrollment ID
              </span>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {enrollment.enrollmentId}
              </p>
            </div>

            {/* Internship Program */}
            <div>
              <span className="text-xs font-medium text-slate-400">
                Internship Program
              </span>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {enrollment.programName}
              </p>
            </div>

            {/* Selected Role */}
            <div>
              <span className="text-xs font-medium text-slate-400">
                Selected Role
              </span>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {enrollment.role}
              </p>
            </div>

            {/* Current Program Fee */}
            <div>
              <span className="text-xs font-medium text-slate-400">
                Current Program Fee
              </span>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formattedCurrentProgramFee}
              </p>
            </div>

            {/* Amount Paid */}
            <div>
              <span className="text-xs font-medium text-slate-400">
                Amount Paid
              </span>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {enrollment.fee}
              </p>
            </div>

            {/* Selection Deadline */}
            <div>
              <span className="text-xs font-medium text-slate-400">
                Selection Deadline
              </span>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {enrollment.deadline}
              </p>
            </div>

            {/* Current Status */}
            <div>
              <span className="text-xs font-medium text-slate-400">
                Current Status
              </span>
              <p className={`mt-1 text-sm font-bold ${statusTone.text}`}>
                {enrollment.status}
              </p>
            </div>
          </div>
        </div>

        {/* ========================================================
            CARD 3: SELECTION ASSURANCE
        ======================================================== */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-2xs">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-2">
            {enrollment.commitmentDays > 0
              ? `${enrollment.commitmentDays}-Day Selection Assurance`
              : "Selection Assurance"}
          </h3>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-500 font-normal">
            Hireshala will support your internship selection{" "}
            {enrollment.commitmentDays > 0
              ? `within ${enrollment.commitmentDays} days of enrollment`
              : "within the commitment period"}
            . If you are not selected within this period, a 100% refund of the
            program service charge applies, subject to applicable program terms.
          </p>
        </div>
      </div>
    </div>
  );
}
