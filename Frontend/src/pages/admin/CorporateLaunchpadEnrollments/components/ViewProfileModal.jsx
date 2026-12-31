import { useState, useMemo, useRef } from "react";
import toast from "react-hot-toast";
import { Check, Copy, Pencil, Trash2 } from "lucide-react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import {
  updateLaunchpadEnrollmentStatus,
  recordLaunchpadOfflinePayment,
  updateLaunchpadOfflinePayment,
  deleteLaunchpadOfflinePayment,
} from "../../../../services/admin/corporate-launchpad-enrollments";
import {
  DEFAULT_TOTAL_FEE,
  DEFAULT_PORTAL_FEE,
  formatINR,
  formatDisplayDate,
  computeTimeCycleDisplay,
  isVerifiedPayment,
  mapBackendToStudent,
} from "../data/launchpadHelpers";
import { StatusBadge } from "./LaunchpadEnrollmentTable";
import ConfirmModal from "../../../../components/Common_ui/Modal/ConfirmModal";
import CandidateFeedbackSection from "../../../../components/admin/common/CandidateFeedbackSection";

const formatIstIsoDate = (date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const getTodayIso = () => formatIstIsoDate(new Date());

const toDateInputValue = (value) => {
  if (!value) return getTodayIso();
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return getTodayIso();
  return formatIstIsoDate(d);
};

const PAYMENT_MODES = [
  "UPI / QR",
  "Bank Transfer / NEFT / IMPS",
  "Cash",
  "Cheque / DD",
];

const RECEIVED_ACCOUNTS = [
  "Company Bank Account",
  "Company UPI",
  "Cash Counter",
  "Other Company Account",
];

const VERIFICATION_OPTIONS = [
  { value: "Verified — Receipt confirmed", label: "Verified — Receipt confirmed" },
  { value: "Pending", label: "Pending verification" },
  { value: "Rejected", label: "Rejected — Not confirmed" },
];

const renderVerificationBadge = (verification) => {
  const val = String(verification || "Verified — Receipt confirmed");
  const lower = val.trim().toLowerCase();
  if (lower.startsWith("verified")) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#ECFDF5] text-[#059669] whitespace-nowrap">
        Verified
      </span>
    );
  }
  if (lower.includes("pending")) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FFF7ED] text-[#EA580C] whitespace-nowrap">
        Pending
      </span>
    );
  }
  return (
    <span className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FEF2F2] text-[#DC2626] whitespace-nowrap">
      Rejected
    </span>
  );
};

export default function ViewProfileModal({
  isOpen,
  onClose,
  student,
  onUpdateStudent,
  onRefresh,
}) {
  const paymentFormRef = useRef(null);

  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(getTodayIso());
  const [paymentMode, setPaymentMode] = useState("UPI / QR");
  const [paymentAccount, setPaymentAccount] = useState("Company Bank Account");
  const [verificationStatus, setVerificationStatus] = useState(
    "Verified — Receipt confirmed"
  );
  const [reference, setReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [formError, setFormError] = useState("");
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [pendingStatusTransition, setPendingStatusTransition] = useState(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState(null);

  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectionReason, setRejectionReason] = useState(
    student?.rejectionReason || ""
  );
  const [onboardingCompanyName, setOnboardingCompanyName] = useState(
    student?.onboardingCompanyName || ""
  );
  const [onboardingStartDate, setOnboardingStartDate] = useState("");
  const [onboardingEndDate, setOnboardingEndDate] = useState("");
  const [onboardingDateError, setOnboardingDateError] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const scheduleTimeout = useSafeTimeout();

  const metrics = useMemo(() => {
    if (!student) {
      return {
        totalFee: DEFAULT_TOTAL_FEE,
        portalPaid: DEFAULT_PORTAL_FEE,
        offlinePaid: 0,
        totalPaid: DEFAULT_PORTAL_FEE,
        remainingDue: DEFAULT_TOTAL_FEE - DEFAULT_PORTAL_FEE,
        payments: [],
        lastOfflinePayment: null,
        latestPaymentMode: "Portal Online",
      };
    }

    const totalFee = student.totalFee || student.fee || DEFAULT_TOTAL_FEE;
    const payments = Array.isArray(student.payments) ? student.payments : [];
    const portalPaid =
      student.portalPaid !== undefined
        ? Number(student.portalPaid)
        : payments
          .filter((p) => !p.isOffline)
          .reduce((sum, p) => sum + Number(p.amount || 0), 0) || DEFAULT_PORTAL_FEE;
    const offlinePaid =
      student.offlinePaid !== undefined
        ? Number(student.offlinePaid)
        : payments
          .filter((p) => p.isOffline && isVerifiedPayment(p))
          .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalPaid =
      student.totalPaid !== undefined
        ? Number(student.totalPaid)
        : portalPaid + offlinePaid;
    const remainingDue =
      student.remainingDue !== undefined
        ? Number(student.remainingDue)
        : Math.max(0, totalFee - totalPaid);

    const verifiedOfflineEntries = payments.filter(
      (p) => p.isOffline && isVerifiedPayment(p)
    );
    const lastOfflinePayment =
      student.lastOfflinePayment !== undefined
        ? student.lastOfflinePayment
        : verifiedOfflineEntries.length
          ? verifiedOfflineEntries[verifiedOfflineEntries.length - 1]
          : null;
    const latestPaymentMode =
      student.latestPaymentMode ||
      (lastOfflinePayment ? lastOfflinePayment.mode : payments[0]?.mode || "Portal Online");

    return {
      totalFee,
      portalPaid,
      offlinePaid,
      totalPaid,
      remainingDue,
      payments,
      lastOfflinePayment,
      latestPaymentMode,
    };
  }, [student]);

  if (!isOpen || !student) return null;

  const currentStatus = student.currentStatus || "Registration Completed";
  const timeCycleDisplay = computeTimeCycleDisplay(student, currentStatus);

  const editingPayment = editingPaymentId
    ? metrics.payments.find((p) => String(p.id) === String(editingPaymentId))
    : null;
  const editingVerifiedOffset =
    editingPayment && isVerifiedPayment(editingPayment)
      ? Number(editingPayment.amount) || 0
      : 0;
  const effectiveMaxBalance = metrics.remainingDue + editingVerifiedOffset;

  const isFormUnlocked =
    Boolean(editingPaymentId) ||
    ((currentStatus === "Approved / Payment Pending" ||
      currentStatus === "Approved/Payment Due" ||
      currentStatus === "Payment Due") &&
      metrics.remainingDue > 0) ||
    (currentStatus !== "Registration Completed" &&
      currentStatus !== "Not Approved" &&
      currentStatus !== "Rejected / Refund Pending" &&
      currentStatus !== "Rejected" &&
      currentStatus !== "Refunded" &&
      currentStatus !== "Closed" &&
      metrics.remainingDue > 0);

  const resetPaymentForm = () => {
    setEditingPaymentId(null);
    setAmount("");
    setPaymentDate(getTodayIso());
    setPaymentMode("UPI / QR");
    setPaymentAccount("Company Bank Account");
    setVerificationStatus("Verified — Receipt confirmed");
    setReference("");
    setRemarks("");
    setFormError("");
  };

  const applyServerUpdate = (serverData) => {
    const mapped = mapBackendToStudent(serverData, (student.sNo || 1) - 1);
    const updated = {
      ...student,
      ...mapped,
      id: student.id || mapped.id,
    };
    onUpdateStudent?.(updated);
    onRefresh?.();
    return updated;
  };

  const handleStatusTransition = async (
    backendStatus,
    reason = "",
    extraPayload = {}
  ) => {
    const targetId = student.enrollmentId || student.id;
    if (!targetId) {
      toast.error("Missing enrollment ID.");
      return;
    }

    setIsUpdatingStatus(true);
    try {
      const res = await updateLaunchpadEnrollmentStatus(targetId, {
        status: backendStatus,
        ...(reason ? { rejectionReason: reason } : {}),
        ...extraPayload,
      });

      if (!res?.success) {
        toast.error(res?.message || "Failed to update enrollment status.");
        return;
      }

      const payload = res.data?.data || res.data;
      applyServerUpdate(payload);
      setShowRejectBox(false);
      setRejectionReason(reason || "");

      if (backendStatus === "ONGOING") {
        toast.success(
          `Approved ${student.name} (${student.uniqueId}). Offline payment entry is now enabled.`
        );
      } else if (backendStatus === "REJECTED") {
        toast.success(`Enrollment ${student.uniqueId} marked as Rejected / Refund Pending.`);
      } else if (backendStatus === "REFUND") {
        toast.success(`Enrollment ${student.uniqueId} marked as Refunded.`);
      } else if (backendStatus === "ONBOARDED") {
        toast.success(`${student.name} (${student.uniqueId}) marked as Onboarded.`);
      } else if (backendStatus === "CLOSED") {
        toast.success(`Enrollment ${student.uniqueId} marked as Closed.`);
      } else if (backendStatus === "COMPLETED") {
        toast.success(
          `${student.name} (${student.uniqueId}) marked as Payment Completed / Onboarding Pending.`
        );
      } else {
        toast.success("Approval status updated successfully.");
      }
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleCopyEnrollmentId = async () => {
    const id = student.uniqueId;
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      scheduleTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleConfirmRejection = () => {
    const trimmed = rejectionReason.trim();
    if (!trimmed) {
      toast.error("Please enter a rejection reason first.");
      return;
    }
    void handleStatusTransition("REJECTED", trimmed);
  };

  const handleSaveOnboarding = (e) => {
    e.preventDefault();
    setOnboardingDateError("");
    const trimmedCompany = onboardingCompanyName.trim();
    if (!trimmedCompany) {
      setOnboardingDateError("Please enter the company name.");
      return;
    }
    if (!onboardingStartDate || !onboardingEndDate) {
      setOnboardingDateError("Please select both start date and end date.");
      return;
    }
    if (onboardingEndDate < onboardingStartDate) {
      setOnboardingDateError("End date cannot be before start date.");
      return;
    }
    void handleStatusTransition("ONBOARDED", "", {
      onboardingCompanyName: trimmedCompany,
      onboardingStartDate,
      onboardingEndDate,
    });
  };

  const handleFillRemaining = () => {
    if (effectiveMaxBalance > 0) {
      setAmount(String(effectiveMaxBalance));
      setFormError("");
    }
  };

  const handleStartEditPayment = (payment) => {
    setEditingPaymentId(payment.id);
    setAmount(String(payment.amount || ""));
    setPaymentDate(toDateInputValue(payment.date));
    setPaymentMode(
      PAYMENT_MODES.includes(payment.mode) ? payment.mode : "UPI / QR"
    );
    setPaymentAccount(
      RECEIVED_ACCOUNTS.includes(payment.account)
        ? payment.account
        : "Company Bank Account"
    );
    setVerificationStatus(
      payment.verification || "Verified — Receipt confirmed"
    );
    setReference(payment.reference && payment.reference !== "—" ? payment.reference : "");
    setRemarks(payment.remarks || "");
    setFormError("");
    setConfirmDeleteId(null);
    paymentFormRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  };

  const handleDeletePayment = async (paymentId) => {
    const targetId = student.enrollmentId || student.id;
    if (!targetId || !paymentId) return;

    setDeletingPaymentId(paymentId);
    try {
      const res = await deleteLaunchpadOfflinePayment(targetId, paymentId);
      if (!res?.success) {
        toast.error(res?.message || "Failed to delete payment record.");
        return;
      }

      const payload = res.data?.data || res.data;
      applyServerUpdate(payload);
      if (String(editingPaymentId) === String(paymentId)) {
        resetPaymentForm();
      }
      setConfirmDeleteId(null);
      toast.success("Payment record deleted successfully.");
    } finally {
      setDeletingPaymentId(null);
    }
  };

  const handleSaveOfflinePayment = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!isFormUnlocked) {
      setFormError(
        "Enrollment must be approved with remaining balance before recording payments."
      );
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError("Please enter a valid payment amount greater than ₹0.");
      return;
    }

    const isVerified = isVerifiedPayment({
      verification: verificationStatus,
      isOffline: true,
    });
    if (isVerified && numericAmount > effectiveMaxBalance) {
      setFormError(
        `Amount cannot exceed remaining balance of ${formatINR(effectiveMaxBalance)}.`
      );
      return;
    }

    if (!paymentDate) {
      setFormError("Please select the payment date.");
      return;
    }

    if (!paymentAccount) {
      setFormError("Please select where the payment was received.");
      return;
    }

    const targetId = student.enrollmentId || student.id;
    const payloadBody = {
      amount: numericAmount,
      date: paymentDate,
      mode: paymentMode,
      account: paymentAccount,
      verification: verificationStatus,
      reference: reference.trim(),
      remarks: remarks.trim() || "Offline payment recorded by admin",
    };

    setIsSubmittingPayment(true);
    try {
      const res = editingPaymentId
        ? await updateLaunchpadOfflinePayment(targetId, editingPaymentId, payloadBody)
        : await recordLaunchpadOfflinePayment(targetId, payloadBody);

      if (!res?.success) {
        const errMsg = res?.message || "Failed to save payment record.";
        setFormError(errMsg);
        toast.error(errMsg);
        return;
      }

      const payload = res.data?.data || res.data;
      const updated = applyServerUpdate(payload);
      const wasEditing = Boolean(editingPaymentId);
      resetPaymentForm();

      if (wasEditing) {
        toast.success(`Updated payment record (${formatINR(numericAmount)}).`);
      } else if (updated.remainingDue === 0) {
        toast.success(
          `Recorded ${formatINR(numericAmount)} (${paymentMode}). Full ${formatINR(metrics.totalFee)} fee completed!`
        );
      } else {
        toast.success(
          `Recorded ${formatINR(numericAmount)} (${paymentMode}). Remaining due: ${formatINR(updated.remainingDue)}.`
        );
      }
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  return (
    <div className="max-w-6xl w-full mx-auto space-y-4 font-['Inter',sans-serif] animate-in fade-in duration-200">
      {/* Top Action Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            Back to Enrollments
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {student.name}
              </h2>
              {student.studentId && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                  {student.studentId}
                </span>
              )}
              <span className="text-xs font-bold text-[#1D4ED8]">
                {student.uniqueId}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {student.jobRole || "—"} · Registered {student.registrationDate || "—"} ·{" "}
              {student.workModeLocation || "—"}
            </p>
          </div>
        </div>

        <StatusBadge status={currentStatus} />
      </div>

      {/* Section 1: Student & Enrollment Details */}
      <section className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-2xs space-y-3.5">
        <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Student &amp; Enrollment Details
            </h3>
            <p className="text-xs text-slate-500">
              Complete candidate profile, applied job role, and registration metadata
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
            Portal Reg. Txn: {student.portalTxnId || student.uniqueId} ({formatINR(metrics.portalPaid)} Paid)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Enrollment ID
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              <p className="text-xs font-bold text-[#1D4ED8]">{student.uniqueId}</p>
              {student.uniqueId && (
                <button
                  type="button"
                  onClick={handleCopyEnrollmentId}
                  aria-label={copiedId ? "Enrollment ID copied" : "Copy enrollment ID"}
                  title={copiedId ? "Copied" : "Copy"}
                  className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md transition ${
                    copiedId
                      ? "bg-emerald-50 text-emerald-600"
                      : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  }`}
                >
                  {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                </button>
              )}
            </div>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Full Name
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1">{student.name}</p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Student ID
            </p>
            <p className="text-xs font-bold text-slate-700 mt-1">{student.studentId || "—"}</p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Email ID
            </p>
            <p className="text-xs font-semibold text-slate-800 mt-1 break-all">
              {student.email || "—"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Mobile No
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1">
              {student.phone || "—"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Candidate Type
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1">
              {student.candidateType || "Fresher"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Qualification / Course
            </p>
            <p className="text-xs font-semibold text-slate-800 mt-1">
              {student.qualification && student.qualification !== "—"
                ? student.qualification
                : student.branchQualification || student.degree || "—"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Applied Job Role
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1">
              {student.jobRole || "—"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Joining Availability
            </p>
            <p className="text-xs font-semibold text-slate-800 mt-1">
              {student.joiningAvailability || "—"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Work Mode &amp; Location
            </p>
            <p className="text-xs font-semibold text-slate-800 mt-1">
              {student.workModeLocation || "—"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Registration Date
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1">
              {student.registrationDate || "—"}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Portal ₹1,000 Txn ID
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1 break-all">
              {student.portalTxnId || student.uniqueId}
            </p>
          </div>
          {currentStatus !== "Registration Completed" &&
            currentStatus !== "Not Approved" &&
            student.approvedDate &&
            student.approvedDate !== "—" && (
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Approved Date
                </p>
                <p className="text-xs font-bold text-slate-900 mt-1">
                  {student.approvedDate}
                </p>
              </div>
            )}
          {(currentStatus === "Payment Completed / Onboarding Pending" ||
            currentStatus === "Payment Completed" ||
            currentStatus === "Onboarded") &&
            student.paymentCompleteDate &&
            student.paymentCompleteDate !== "—" && (
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Payment Complete Date
                </p>
                <p className="text-xs font-bold text-[#059669] mt-1">
                  {student.paymentCompleteDate}
                </p>
              </div>
            )}
          {(currentStatus === "Onboarded" || currentStatus === "Closed") && (
            <>
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Onboarded Date
                </p>
                <p className="text-xs font-bold text-[#1D4ED8] mt-1">
                  {student.onboardedDate || "—"}
                </p>
              </div>
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Company Name
                </p>
                <p className="text-xs font-bold text-slate-900 mt-1">
                  {student.onboardingCompanyName || "—"}
                </p>
              </div>
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Start Date
                </p>
                <p className="text-xs font-bold text-slate-900 mt-1">
                  {student.onboardingStartDate || "—"}
                </p>
              </div>
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  End Date
                </p>
                <p className="text-xs font-bold text-slate-900 mt-1">
                  {student.onboardingEndDate || "—"}
                </p>
              </div>
              {currentStatus === "Closed" && (
                <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Closed Date
                  </p>
                  <p className="text-xs font-bold text-slate-700 mt-1">
                    {student.closedDate || "—"}
                  </p>
                </div>
              )}
            </>
          )}
          {(currentStatus === "Rejected / Refund Pending" ||
            currentStatus === "Rejected" ||
            currentStatus === "Refunded") && (
              <>
                <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Rejected Date
                  </p>
                  <p className="text-xs font-bold text-[#DC2626] mt-1">
                    {student.rejectedDate || "—"}
                  </p>
                </div>
                <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Rejection Reason
                  </p>
                  <p
                    title={student.rejectionReason || ""}
                    className="text-xs font-semibold text-[#DC2626] mt-1 break-words"
                  >
                    {student.rejectionReason || "Not specified"}
                  </p>
                </div>
              </>
            )}
          {currentStatus === "Refunded" && (
            <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Refunded Date
              </p>
              <p className="text-xs font-bold text-[#7E22CE] mt-1">
                {student.refundedDate || "—"}
              </p>
            </div>
          )}
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Time Cycle
            </p>
            <p
              className="text-xs font-bold mt-1"
              style={{ color: timeCycleDisplay.style.color }}
            >
              {timeCycleDisplay.label}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Coupon &amp; Discount
            </p>
            {student.couponCode || student.discountAmount > 0 ? (
              <p className="text-xs font-bold text-[#059669] mt-1">
                {student.couponCode ? (
                  <span className="font-mono text-[#1D4ED8] mr-1.5">
                    {student.couponCode}
                  </span>
                ) : null}
                {student.discountAmount > 0
                  ? `${formatINR(student.discountAmount)} off`
                  : ""}
              </p>
            ) : (
              <p className="text-xs font-semibold text-slate-400 mt-1">—</p>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Enrollment Actions */}
      <section className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-2xs space-y-3.5">

        {(currentStatus === "Registration Completed" ||
          currentStatus === "Not Approved") && (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-900">Awaiting Admin Approval</p>
                <p>
                  {student.isSnapshotTimeCycle ? (
                    <>
                      Approving sets Approved Date to today, moves status to{" "}
                      <strong className="text-[#EA580C]">Approved / Payment Pending</strong>, and unlocks offline payment entry below. Time Cycle continues from the saved Registration Start Date.
                    </>
                  ) : (
                    <>
                      Approving sets Approved Date to today, starts the legacy Time Cycle, moves status to{" "}
                      <strong className="text-[#EA580C]">Approved / Payment Pending</strong>, and unlocks offline payment entry below.
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={() => setShowRejectBox((prev) => !prev)}
                  className="px-4 py-2 rounded-lg bg-[#FEF2F2] hover:bg-rose-100 disabled:opacity-50 border border-rose-200 text-[#DC2626] text-xs font-bold transition cursor-pointer"
                >
                  Reject Enrollment
                </button>
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={() => setPendingStatusTransition("ONGOING")}
                  className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
                >
                  {isUpdatingStatus ? "Updating..." : "Approve Enrollment"}
                </button>
              </div>
            </div>
          )}

        {(currentStatus === "Approved / Payment Pending" ||
          currentStatus === "Approved/Payment Due" ||
          currentStatus === "Payment Due") && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFF7ED] border border-orange-200 rounded-lg px-4 py-2.5 text-xs">
              <div className="text-orange-950">
                <span className="font-bold">
                  Approved on {student.approvedDate || "—"}
                </span>
                <span className="mx-1.5">·</span>
                <span>
                  Remaining Due: <strong>{formatINR(metrics.remainingDue)}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold text-[#EA580C]">
                  Offline payment entry unlocked below
                </span>
              </div>
            </div>
          )}

        {showRejectBox && (
          <div className="bg-[#FEF2F2] border border-rose-200 rounded-xl p-4 space-y-3">
            <label
              htmlFor="rejectReasonInput"
              className="block text-xs font-bold text-rose-900"
            >
              Rejection Reason <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              id="rejectReasonInput"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter reason for rejecting this enrollment..."
              className="w-full px-3.5 py-2 text-xs bg-white border border-rose-300 rounded-lg focus:outline-none focus:border-rose-600"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowRejectBox(false);
                  setRejectionReason("");
                }}
                className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={handleConfirmRejection}
                className="px-4 py-1.5 rounded-lg bg-[#DC2626] hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        )}

        {(currentStatus === "Payment Completed / Onboarding Pending" ||
          currentStatus === "Payment Completed") && (
            <form onSubmit={handleSaveOnboarding} className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Onboarding details
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  Set the onboarding dates. Saving these details moves the candidate to Onboarded.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="onboardingCompanyNameInput"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    Company name
                  </label>
                  <input
                    id="onboardingCompanyNameInput"
                    type="text"
                    value={onboardingCompanyName}
                    onChange={(e) => {
                      setOnboardingCompanyName(e.target.value);
                      setOnboardingDateError("");
                    }}
                    placeholder="Enter company name"
                    className="w-full px-3.5 py-2.5 text-xs font-medium bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-[#0A58D0] focus:ring-2 focus:ring-[#0A58D0]/10"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboardingStartDateInput"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    Start date
                  </label>
                  <input
                    id="onboardingStartDateInput"
                    type="date"
                    value={onboardingStartDate}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker?.();
                      } catch {
                        // Fallback when browser blocks programmatic showPicker
                      }
                    }}
                    onChange={(e) => {
                      setOnboardingStartDate(e.target.value);
                      setOnboardingDateError("");
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-medium bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-[#0A58D0] focus:ring-2 focus:ring-[#0A58D0]/10 cursor-pointer"
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboardingEndDateInput"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    End date
                  </label>
                  <input
                    id="onboardingEndDateInput"
                    type="date"
                    value={onboardingEndDate}
                    min={onboardingStartDate || undefined}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker?.();
                      } catch {
                        // Fallback when browser blocks programmatic showPicker
                      }
                    }}
                    onChange={(e) => {
                      setOnboardingEndDate(e.target.value);
                      setOnboardingDateError("");
                    }}
                    className="w-full px-3.5 py-2.5 text-xs font-medium bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-[#0A58D0] focus:ring-2 focus:ring-[#0A58D0]/10 cursor-pointer"
                  />
                </div>
              </div>

              {onboardingDateError && (
                <p className="text-xs font-medium text-[#DC2626]">
                  {onboardingDateError}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isUpdatingStatus}
                  className="px-5 py-2.5 rounded-xl bg-[#0A58D0] hover:bg-[#0847ad] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shadow-2xs"
                >
                  {isUpdatingStatus ? "Updating..." : "Save & update onboarding"}
                </button>
              </div>
            </form>
          )}

        {currentStatus === "Onboarded" && (
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#EFF6FF] border border-blue-200 rounded-lg px-4 py-2.5 text-xs text-[#1D4ED8]">
            <p className="font-semibold">
              Candidate is Approved, Payment Completed ({student.paymentCompleteDate || "—"}), and Onboarded
              {student.onboardingCompanyName ? ` at ${student.onboardingCompanyName}` : ""}
              {student.onboardingStartDate &&
                student.onboardingStartDate !== "—" &&
                student.onboardingEndDate &&
                student.onboardingEndDate !== "—"
                ? ` (${student.onboardingStartDate} – ${student.onboardingEndDate}).`
                : "."}
            </p>
            <button
              type="button"
              disabled={isUpdatingStatus}
              onClick={() => setPendingStatusTransition("CLOSED")}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shrink-0"
            >
              {isUpdatingStatus ? "Updating..." : "Mark as Closed"}
            </button>
          </div>
        )}

        {currentStatus === "Closed" && (
          <div className="bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700 font-semibold">
            Enrollment Closed
            {student.closedDate && student.closedDate !== "—"
              ? ` on ${student.closedDate}`
              : ""}
            {student.onboardingCompanyName ? ` · ${student.onboardingCompanyName}` : ""}.
          </div>
        )}

        {(currentStatus === "Rejected / Refund Pending" ||
          currentStatus === "Rejected") && (
            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FEF2F2] border border-rose-200 rounded-lg px-4 py-2.5 text-xs text-[#DC2626]">
              <div className="space-y-1">
                <p className="font-bold">Enrollment Rejected · Refund Pending</p>
                <p>
                  <span className="font-semibold">Reason:</span>{" "}
                  {student.rejectionReason || "Not specified"}
                </p>
              </div>
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => setPendingStatusTransition("REFUND")}
                className="px-4 py-2 rounded-lg bg-[#7E22CE] hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
              >
                {isUpdatingStatus ? "Updating..." : "Mark as Refunded"}
              </button>
            </div>
          )}

        {currentStatus === "Refunded" && (
          <div className="bg-[#F3E8FF] border border-purple-200 rounded-lg px-4 py-2.5 text-xs text-[#7E22CE] space-y-1">
            <p className="font-bold">
              Enrollment Refunded
              {student.refundedDate && student.refundedDate !== "—"
                ? ` · ${student.refundedDate}`
                : ""}
            </p>
            {student.rejectionReason && (
              <p>
                <span className="font-semibold">Reason:</span>{" "}
                {student.rejectionReason}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Section 3: Fee Summary & Record Offline Payment */}
      <section className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-2xs space-y-5">
        <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Fee Summary &amp; Record Offline Payment
            </h3>
            <p className="text-xs text-slate-500">
              {formatINR(metrics.portalPaid)} paid via portal at registration; remaining{" "}
              {formatINR(Math.max(0, metrics.totalFee - metrics.portalPaid))} paid directly to the team is logged manually here.
            </p>
          </div>
          {student.paymentCompleteDate && student.paymentCompleteDate !== "—" && (
            <span className="px-3 py-1 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#059669] text-xs font-bold">
              Payment Complete Date: {student.paymentCompleteDate}
            </span>
          )}
        </div>

        {/* 4 Compact Fee Metric Boxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Total Program Fee
            </p>
            <p className="text-lg font-bold text-slate-900 mt-1">
              {formatINR(metrics.totalFee)}
            </p>
            {(student.couponCode || student.discountAmount > 0) && (
              <p className="mt-1 text-[11px] font-medium text-[#059669]">
                {student.couponCode ? `Coupon: ${student.couponCode}` : "Discount applied"}
                {student.discountAmount > 0
                  ? ` · ${formatINR(student.discountAmount)} off`
                  : ""}
              </p>
            )}
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Portal Registration Paid
            </p>
            <p className="text-lg font-bold text-[#1D4ED8] mt-1">
              {formatINR(metrics.portalPaid)}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Offline Installments Paid
            </p>
            <p className="text-lg font-bold text-[#059669] mt-1">
              {formatINR(metrics.offlinePaid)}
            </p>
          </div>
          <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Remaining Due
            </p>
            <p
              className={`text-lg font-bold mt-1 ${metrics.remainingDue > 0 ? "text-[#EA580C]" : "text-[#059669]"
                }`}
            >
              {formatINR(metrics.remainingDue)}
            </p>
          </div>
        </div>

        {/* Last Payment & Date + Payment Mode Section inside View */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Last Payment &amp; Date
              </p>
              {metrics.lastOfflinePayment ? (
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-base font-bold text-[#059669]">
                    + {formatINR(metrics.lastOfflinePayment.amount)}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    on {formatDisplayDate(metrics.lastOfflinePayment.date)}
                  </span>
                </div>
              ) : (
                <p className="text-xs font-medium text-slate-500 mt-1">
                  No verified offline installment recorded yet
                </p>
              )}
            </div>
            {metrics.lastOfflinePayment?.reference &&
              metrics.lastOfflinePayment.reference !== "—" && (
                <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-600">
                  Ref: {metrics.lastOfflinePayment.reference}
                </span>
              )}
          </div>

          <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Payment Mode
              </p>
              <div className="mt-1.5">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold ${metrics.latestPaymentMode === "Portal Online"
                    ? "bg-slate-200/70 text-slate-700"
                    : "bg-blue-50 text-[#1D4ED8] border border-blue-200/70"
                    }`}
                >
                  {metrics.latestPaymentMode}
                </span>
              </div>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              {metrics.payments.length}{" "}
              {metrics.payments.length === 1 ? "entry" : "entries"} in ledger
            </span>
          </div>
        </div>

        {/* Record / Edit Offline Payment Form */}
        <div
          ref={paymentFormRef}
          className="bg-[#F8FAFC] border border-slate-200 border-l-[3px] border-l-[#1D4ED8] rounded-r-xl rounded-l-sm p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  {editingPaymentId ? "Edit Offline Payment" : "Record Offline Payment"}
                </h4>
                {editingPaymentId && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-[#1D4ED8] text-[10.5px] font-bold">
                    Editing Entry
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-slate-500 mt-0.5">
                {isFormUnlocked
                  ? `Available balance limit: ${formatINR(effectiveMaxBalance)} (out of ${formatINR(metrics.totalFee)} total fee).`
                  : "Record direct installment received from the candidate."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {editingPaymentId && (
                <button
                  type="button"
                  onClick={resetPaymentForm}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold transition cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                disabled={!isFormUnlocked || isSubmittingPayment}
                onClick={handleFillRemaining}
                className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 disabled:opacity-50 border border-blue-200 text-[#1D4ED8] text-[11px] font-bold transition cursor-pointer"
              >
                Fill Remaining Balance
              </button>
            </div>
          </div>

          {!isFormUnlocked && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 text-xs font-medium text-amber-900">
              {currentStatus === "Registration Completed" ||
                currentStatus === "Not Approved"
                ? 'Registration is completed and awaiting approval. Click "Approve Enrollment" above to unlock offline payment recording.'
                : currentStatus === "Rejected / Refund Pending" ||
                  currentStatus === "Rejected"
                  ? "This enrollment is Rejected / Refund Pending. Offline payment recording is disabled."
                  : currentStatus === "Refunded"
                    ? "This enrollment is Refunded. Offline payment recording is disabled."
                    : `Full fee of ${formatINR(metrics.totalFee)} has been completed${student.paymentCompleteDate && student.paymentCompleteDate !== "—"
                      ? ` on ${student.paymentCompleteDate}`
                      : ""
                    }. Edit or delete an existing offline entry below to adjust payments.`}
            </div>
          )}

          <form
            onSubmit={handleSaveOfflinePayment}
            noValidate
            className={`space-y-3.5 ${!isFormUnlocked ? "opacity-60" : ""}`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="payAmountInput"
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Amount Received (₹) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  id="payAmountInput"
                  min="1"
                  max={effectiveMaxBalance}
                  step="1"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setFormError("");
                  }}
                  placeholder={
                    isFormUnlocked
                      ? `Max ${formatINR(effectiveMaxBalance)}`
                      : "e.g., 40000"
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="payDateInput"
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Payment Date <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  id="payDateInput"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  value={paymentDate}
                  onChange={(e) => {
                    setPaymentDate(e.target.value);
                    setFormError("");
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="payModeSelect"
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Payment Mode <span className="text-rose-600">*</span>
                </label>
                <select
                  id="payModeSelect"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#2563EB]"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="payAccountSelect"
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Payment Received In <span className="text-rose-600">*</span>
                </label>
                <select
                  id="payAccountSelect"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  value={paymentAccount}
                  onChange={(e) => setPaymentAccount(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#2563EB]"
                >
                  {RECEIVED_ACCOUNTS.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="payVerificationSelect"
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Verification Status <span className="text-rose-600">*</span>
                </label>
                <select
                  id="payVerificationSelect"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  value={verificationStatus}
                  onChange={(e) => setVerificationStatus(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#2563EB]"
                >
                  {VERIFICATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="payRefInput"
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Transaction ID
                </label>
                <input
                  type="text"
                  id="payRefInput"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  value={reference}
                  onChange={(e) => {
                    setReference(e.target.value);
                    setFormError("");
                  }}
                  placeholder="Enter Transaction ID / UTR"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-9">
                <label
                  htmlFor="payRemarksInput"
                  className="block text-[11px] font-bold text-slate-700 mb-1"
                >
                  Remarks
                </label>
                <input
                  type="text"
                  id="payRemarksInput"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g., 1st offline installment verified by accounts"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div className="lg:col-span-3">
                <button
                  type="submit"
                  disabled={!isFormUnlocked || isSubmittingPayment}
                  className="w-full px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1e40af] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
                >
                  {isSubmittingPayment
                    ? "Saving..."
                    : editingPaymentId
                      ? "Update Payment"
                      : "Record Payment"}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Only payments marked <strong>Verified</strong> count toward Paid Amount and Remaining Due.
            </p>

            {formError && (
              <p role="alert" className="text-xs font-bold text-rose-600">
                {formError}
              </p>
            )}
          </form>
        </div>

        {/* Payment History Ledger Table */}
        <div className="space-y-2">
          <h4 className="text-xs sm:text-sm font-bold text-slate-900">
            Payment History Ledger
          </h4>
          <div className="overflow-x-auto border border-[#E5E7EB] rounded-xl">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-3.5">S.No.</th>
                  <th className="py-2.5 px-3.5">Payment Date</th>
                  <th className="py-2.5 px-3.5">Amount Paid</th>
                  <th className="py-2.5 px-3.5">Payment Mode</th>
                  <th className="py-2.5 px-3.5">Payment Received In</th>
                  <th className="py-2.5 px-3.5">Verification Status</th>
                  <th className="py-2.5 px-3.5">Transaction ID</th>
                  <th className="py-2.5 px-3.5">Remarks</th>
                  <th className="py-2.5 px-3.5">Recorded By</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs bg-white">
                {metrics.payments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="py-6 px-4 text-center text-xs text-slate-400"
                    >
                      No payment entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  metrics.payments.map((p, idx) => (
                    <tr key={p.id || idx} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 text-slate-500 font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-800 whitespace-nowrap">
                        {formatDisplayDate(p.date)}
                      </td>
                      <td className="py-2.5 px-3.5 font-bold text-[#059669] whitespace-nowrap">
                        {formatINR(p.amount)}
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-800 whitespace-nowrap">
                        {p.mode}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700 whitespace-nowrap">
                        {p.account || (p.isOffline ? "Company Bank Account" : "Portal Gateway")}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        {renderVerificationBadge(p.verification)}
                      </td>
                      <td className="py-2.5 px-3.5 font-medium text-slate-700 whitespace-nowrap">
                        {p.reference || "—"}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600">
                        {p.remarks || "—"}
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-700 whitespace-nowrap">
                        {p.recordedBy || "Admin"}
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        {!p.isOffline ? (
                          <span className="text-[11px] font-medium text-slate-400">
                            Portal
                          </span>
                        ) : confirmDeleteId === p.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingPaymentId === p.id}
                              onClick={() => void handleDeletePayment(p.id)}
                              className="px-2 py-1 rounded bg-[#DC2626] hover:bg-rose-700 text-white text-[10.5px] font-bold cursor-pointer"
                            >
                              {deletingPaymentId === p.id ? "Deleting..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-600 text-[10.5px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEditPayment(p)}
                              aria-label="Edit payment"
                              title="Edit payment"
                              className="p-1.5 rounded-md text-slate-500 hover:text-[#1D4ED8] hover:bg-blue-50 transition cursor-pointer"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              aria-label="Delete payment"
                              title="Delete payment"
                              className="p-1.5 rounded-md text-slate-500 hover:text-[#DC2626] hover:bg-rose-50 transition cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <CandidateFeedbackSection
          candidateId={student?.candidateId || student?.candidate?._id}
          userId={student?.userId}
          email={student?.email}
          initialFeedback={student?.adminFeedback || student?.feedbackNotes || ""}
        />
      </section>

      <ConfirmModal
        isOpen={Boolean(pendingStatusTransition)}
        onClose={() => setPendingStatusTransition(null)}
        onConfirm={async () => {
          if (!pendingStatusTransition) return;
          await handleStatusTransition(pendingStatusTransition);
          setPendingStatusTransition(null);
        }}
        isLoading={isUpdatingStatus}
        variant={pendingStatusTransition === "ONGOING" ? "success" : "primary"}
        title={
          pendingStatusTransition === "ONGOING"
            ? "Approve Enrollment"
            : pendingStatusTransition === "REFUND"
              ? "Mark Enrollment as Refunded"
              : pendingStatusTransition === "CLOSED"
                ? "Mark Enrollment as Closed"
                : "Mark Candidate as Onboarded"
        }
        message={
          pendingStatusTransition === "ONGOING"
            ? "Are you sure you want to approve this Corporate Launchpad enrollment?"
            : pendingStatusTransition === "REFUND"
              ? "Are you sure you want to mark this rejected enrollment as Refunded?"
              : pendingStatusTransition === "CLOSED"
                ? "Are you sure you want to close this Onboarded enrollment?"
                : "Are you sure you want to mark this candidate as Onboarded?"
        }
        confirmLabel={
          pendingStatusTransition === "ONGOING"
            ? "Approve Enrollment"
            : pendingStatusTransition === "REFUND"
              ? "Mark as Refunded"
              : pendingStatusTransition === "CLOSED"
                ? "Mark as Closed"
                : "Mark as Onboarded"
        }
      />
    </div>
  );
}
