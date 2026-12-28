import { useState, useMemo, useRef } from "react";
import toast from "react-hot-toast";
import { X, Calendar } from "lucide-react";
import {
  EnrollmentDetailGrid,
  ActivityHistorySection,
  TimelineList,
} from "./EnrollmentModalSections";

const STATUS_LABEL_MAP = {
  PENDING: "Payment Completed / Under Review",
  SELECTED: "Accepted / Onboarding Pending",
  ONGOING: "Ongoing Internship",
  RUNNING: "Ongoing Internship",
  COMPLETED: "Internship Closed",
  REJECTED: "Rejected / Refund Pending",
  REFUND: "Refunded",
};

const normalizeStatusKey = (status, rawStatus) => {
  const candidates = [rawStatus, status];
  for (const val of candidates) {
    const upper = String(val || "").trim().toUpperCase();
    if (!upper) continue;
    if (STATUS_LABEL_MAP[upper]) return upper;
    if (upper === "ONGOING INTERNSHIP" || upper === "RUNNING INTERNSHIP") {
      return "ONGOING";
    }
    if (upper === "ACCEPTED / ONBOARDING PENDING") return "SELECTED";
    if (upper === "PAYMENT COMPLETED / UNDER REVIEW") return "PENDING";
    if (upper === "INTERNSHIP CLOSED") return "COMPLETED";
    if (upper === "REJECTED / REFUND PENDING") return "REJECTED";
    if (upper === "REFUNDED") return "REFUND";
  }
  return String(rawStatus || status || "PENDING").trim().toUpperCase();
};

const getEnrollmentStatusLabel = (status, rawStatus) => {
  const key = normalizeStatusKey(status, rawStatus);
  return STATUS_LABEL_MAP[key] || status || "Payment Completed / Under Review";
};

const formatDisplayDate = (value) => {
  if (!value) return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      });
    }
  }
  return value;
};

const formatDisplayTime = (value) => {
  if (!value) return "Time not recorded";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Time not recorded";
  return parsed.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
};

const formatTimelineTimestamp = (dateVal, timeVal, fallbackIsoTime) => {
  const formattedDate = formatDisplayDate(dateVal);
  const resolvedTime =
    timeVal || (fallbackIsoTime ? formatDisplayTime(fallbackIsoTime) : null);
  return (
    [formattedDate, resolvedTime]
      .filter((v) => v && v !== "—" && v !== "Time not recorded")
      .join(", ") || "—"
  );
};

const REFUND_MODES = [
  "UPI",
  "Bank Transfer / NEFT / IMPS",
  "Original Payment Method",
  "Other",
];

function DateInput({ id, label, value, onChange }) {
  const inputRef = useRef(null);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    try {
      el.showPicker?.();
    } catch {
      // Fallback when browser blocks programmatic showPicker
    }
  };

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-700 mb-1">
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="date"
          value={value}
          onChange={onChange}
          onClick={openPicker}
          className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-xs text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Open ${label} calendar`}
          onClick={openPicker}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <Calendar size={14} />
        </button>
      </div>
    </div>
  );
}

export default function CandidateDetailModal({
  candidate,
  isOpen,
  onClose,
  onUpdateStatus,
  isUpdating = false,
}) {
  const candidateId = candidate?.id || candidate?._id || candidate?.uniqueId;
  const [prevCandidateId, setPrevCandidateId] = useState(candidateId);
  const [startDate, setStartDate] = useState(candidate?.internshipStartDate || "");
  const [endDate, setEndDate] = useState(candidate?.internshipEndDate || candidate?.endDate || "");
  const [refundMode, setRefundMode] = useState(candidate?.refundMode || "");
  const [refundDate, setRefundDate] = useState(candidate?.refundDate || "");
  const [transactionId, setTransactionId] = useState(candidate?.transactionId || "");
  const [refundNotes, setRefundNotes] = useState(candidate?.refundNotes || "");
  const [feedback, setFeedback] = useState(
    candidate?.feedbackNotes || candidate?.feedback || candidate?.notes || ""
  );

  if (candidateId !== prevCandidateId) {
    setPrevCandidateId(candidateId);
    setStartDate(candidate?.internshipStartDate || "");
    setEndDate(candidate?.internshipEndDate || candidate?.endDate || "");
    setRefundMode(candidate?.refundMode || "");
    setRefundDate(candidate?.refundDate || "");
    setTransactionId(candidate?.transactionId || "");
    setRefundNotes(candidate?.refundNotes || "");
    setFeedback(
      candidate?.feedbackNotes || candidate?.feedback || candidate?.notes || ""
    );
  }

  const currentStatus = candidate?.status || "Pending";
  const statusKey = normalizeStatusKey(currentStatus, candidate?.rawStatus);
  const statusLabel = getEnrollmentStatusLabel(currentStatus, candidate?.rawStatus);

  const detailItems = useMemo(() => {
    if (!candidate) return [];
    const items = [
      { label: "Enrollment ID", value: candidate.enrollmentId || "—" },
      { label: "Student ID", value: candidate.studentId || candidate.uniqueId || "—" },
      { label: "Name", value: candidate.name || "Not provided" },
      { label: "Email ID", value: candidate.email || "—", valueClass: "break-all" },
      { label: "Mobile number", value: candidate.mobile || candidate.phone || "—" },
      {
        label: "Qualification",
        value:
          candidate.qualification ||
          candidate.degree ||
          candidate.course ||
          "—",
      },
      {
        label: "Internship profile",
        value: candidate.selectedProfile || candidate.internshipProfile || "Not assigned",
      },
      { label: "Enrollment date", value: candidate.enrollmentDate || "—" },
      {
        label: "Payment completed date",
        value: candidate.paymentCompletedDate || candidate.enrollmentDate || "—",
      },
      { label: "Current status", value: statusLabel },
    ];
    if (candidate.timeCycle) {
      items.push({ label: "Time Cycle", value: candidate.timeCycle });
    }
    items.push({ label: "Program Fee", value: candidate.feePaid || "—" });
    return items;
  }, [candidate, statusLabel]);

  const activityCards = useMemo(() => {
    if (!candidate) return [];
    const cards = [
      {
        label: "Enrolled",
        date: candidate.enrollmentDate || "—",
        time:
          candidate.enrollmentTime ||
          formatDisplayTime(candidate.createdAt),
      },
      {
        label: "Payment",
        date:
          candidate.paymentCompletedDate ||
          (candidate.paymentDate ? formatDisplayDate(candidate.paymentDate) : null) ||
          candidate.enrollmentDate ||
          "—",
        time:
          candidate.paymentTime ||
          formatDisplayTime(candidate.paymentDate),
      },
    ];
    if (["SELECTED", "ONGOING", "RUNNING", "COMPLETED"].includes(statusKey)) {
      cards.push({
        label: "Accepted",
        date:
          candidate.acceptedDate ||
          (candidate.acceptedAt ? formatDisplayDate(candidate.acceptedAt) : null) ||
          candidate.enrollmentDate ||
          "—",
        time:
          candidate.acceptedTime ||
          formatDisplayTime(candidate.acceptedAt),
      });
    }
    if (["ONGOING", "RUNNING", "COMPLETED"].includes(statusKey)) {
      const onboardingTime =
        candidate.startTime || formatDisplayTime(candidate.startedAt);
      cards.push(
        {
          label: "Internship starts",
          date: formatDisplayDate(startDate || candidate.joiningDate),
          time: onboardingTime,
        },
        {
          label: "Internship ends",
          date: formatDisplayDate(endDate),
          time: candidate.endTime || onboardingTime,
        }
      );
    }
    if (statusKey === "COMPLETED") {
      cards.push({
        label: "Closed",
        date: formatDisplayDate(
          candidate.closedDate || candidate.completedAt || endDate
        ),
        time:
          candidate.closedTime ||
          formatDisplayTime(candidate.completedAt),
      });
    }
    if (statusKey === "REFUND") {
      cards.push({
        label: "Refunded",
        date: formatDisplayDate(
          refundDate || candidate.refundDate || candidate.refundedAt
        ),
        time:
          candidate.refundTime ||
          formatDisplayTime(candidate.refundedAt),
      });
    }
    return cards;
  }, [candidate, statusKey, startDate, endDate, refundDate]);

  if (!isOpen || !candidate) return null;

  const triggerStatusUpdate = (nextStatus, extraData) => {
    if (isUpdating || !onUpdateStatus) return;
    onUpdateStatus(candidateId, nextStatus, extraData);
  };

  const handleSaveOnboarding = () => {
    if (!startDate || !endDate) {
      toast.error("Please select both internship start date and end date.");
      return;
    }
    if (endDate < startDate) {
      toast.error("Internship end date cannot be before start date.");
      return;
    }
    triggerStatusUpdate("Ongoing", {
      internshipStartDate: startDate,
      internshipEndDate: endDate,
    });
  };

  const handleUpdateRefund = () => {
    if (!refundMode) {
      toast.error("Please select a refund mode.");
      return;
    }
    if (!refundDate) {
      toast.error("Please select a refund date.");
      return;
    }
    if (!transactionId.trim()) {
      toast.error("Please enter the transaction ID / UTR.");
      return;
    }
    triggerStatusUpdate("Refund", {
      refundMode,
      refundDate,
      transactionId: transactionId.trim(),
      refundNotes: refundNotes.trim(),
    });
  };

  const handleSaveFeedback = () => {
    if (onUpdateStatus) {
      const targetStatus = candidate?.rawStatus || statusKey || "PENDING";
      const extra = { feedbackNotes: feedback.trim() };
      if (targetStatus === "ONGOING" || targetStatus === "RUNNING") {
        if (startDate) extra.internshipStartDate = startDate;
        if (endDate) extra.internshipEndDate = endDate;
      }
      triggerStatusUpdate(targetStatus, extra);
      return;
    }
    toast.success("Candidate feedback saved");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto font-['Inter',sans-serif]"
    >
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-3xl max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* HEADER */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-white shrink-0 min-w-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-base sm:text-lg font-bold text-[#0F172A] break-words [overflow-wrap:anywhere]">
              {candidate.name || "Enrolled Candidate"} · Enrollment details
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5 break-words [overflow-wrap:anywhere]">
              {candidate.enrollmentId ? `${candidate.enrollmentId} | ` : ""}
              {statusLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 overflow-y-auto overflow-x-hidden space-y-6 min-w-0 break-words [overflow-wrap:anywhere]">
          {/* SECTION 1: CANDIDATE & ENROLLMENT DETAILS */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-slate-900">
              Candidate &amp; enrollment details
            </h4>
            <EnrollmentDetailGrid items={detailItems} />
          </div>

          {/* SECTION 2: IMPORTANT DATES & ACTIVITY HISTORY */}
          <ActivityHistorySection cards={activityCards} />

          {/* SECTION 3: STATUS-SPECIFIC ACTION / RECORD */}
          {statusKey === "PENDING" && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Application decision
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review the candidate&apos;s details before accepting or rejecting the application.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => triggerStatusUpdate("Rejected")}
                  className="px-4 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Reject application
                </button>
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => triggerStatusUpdate("Selected")}
                  className="px-4 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Accept application
                </button>
              </div>
            </div>
          )}

          {statusKey === "SELECTED" && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Onboarding details
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Set the internship dates. Saving these details moves the candidate to Ongoing Internship.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <DateInput
                  id="onboard-start"
                  label="Internship start date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <DateInput
                  id="onboard-end"
                  label="Internship end date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={handleSaveOnboarding}
                  className="px-4 py-2 rounded-lg bg-[#165DF5] hover:bg-[#1249C7] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Save &amp; update onboarding
                </button>
              </div>
            </div>
          )}

          {(statusKey === "ONGOING" || statusKey === "RUNNING") && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <h4 className="text-sm font-bold text-slate-900">
                Internship progress
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="pb-2 border-b border-slate-100">
                  <span className="block text-[11px] text-slate-400">Internship start date</span>
                  <span className="mt-1 block text-xs sm:text-[13px] font-semibold text-slate-900">
                    {formatDisplayDate(startDate || candidate.joiningDate)}
                  </span>
                </div>
                <div className="pb-2 border-b border-slate-100">
                  <span className="block text-[11px] text-slate-400">Scheduled end date</span>
                  <span className="mt-1 block text-xs sm:text-[13px] font-semibold text-slate-900">
                    {formatDisplayDate(endDate)}
                  </span>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() =>
                    triggerStatusUpdate("Completed", {
                      closedDate: new Date().toISOString().slice(0, 10),
                    })
                  }
                  className="px-4 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Close internship
                </button>
              </div>
            </div>
          )}

          {statusKey === "COMPLETED" && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Internship closure record
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  This is a read-only record of the completed internship.
                </p>
              </div>
              <TimelineList
                rows={[
                  {
                    label: "Application accepted",
                    timestamp: formatTimelineTimestamp(
                      candidate.acceptedDate || candidate.acceptedAt,
                      candidate.acceptedTime,
                      candidate.acceptedAt
                    ),
                  },
                  {
                    label: "Onboarding details saved",
                    timestamp: formatTimelineTimestamp(
                      candidate.startedAt || startDate || candidate.joiningDate,
                      candidate.startTime,
                      candidate.startedAt
                    ),
                  },
                  {
                    label: "Internship start/end dates set",
                    timestamp: formatTimelineTimestamp(
                      candidate.startedAt || startDate || candidate.joiningDate,
                      candidate.endTime || candidate.startTime,
                      candidate.startedAt
                    ),
                  },
                  {
                    label: "Internship closed",
                    timestamp: formatTimelineTimestamp(
                      candidate.closedDate || candidate.completedAt || endDate,
                      candidate.closedTime,
                      candidate.completedAt
                    ),
                  },
                  {
                    label: "Enrollment submitted",
                    timestamp: formatTimelineTimestamp(
                      candidate.enrollmentDate,
                      candidate.enrollmentTime,
                      candidate.createdAt
                    ),
                  },
                  {
                    label: "Payment completed",
                    timestamp: formatTimelineTimestamp(
                      candidate.paymentCompletedDate ||
                        candidate.paymentDate ||
                        candidate.enrollmentDate,
                      candidate.paymentTime,
                      candidate.paymentDate
                    ),
                  },
                ]}
              />
              <div>
                <span className="block text-[11px] font-medium text-slate-400">
                  Feedback / closure notes
                </span>
                <p className="mt-1 text-xs font-semibold text-slate-800">
                  {feedback.trim() || "No feedback added."}
                </p>
              </div>
            </div>
          )}

          {statusKey === "REJECTED" && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <h4 className="text-sm font-bold text-slate-900">
                Refund processing
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="refund-mode" className="block text-xs font-medium text-slate-700 mb-1">
                    Refund mode
                  </label>
                  <select
                    id="refund-mode"
                    value={refundMode}
                    onChange={(e) => setRefundMode(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white outline-none focus:border-blue-500"
                  >
                    <option value="">Select refund mode</option>
                    {REFUND_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <DateInput
                  id="refund-date"
                  label="Refund date"
                  value={refundDate}
                  onChange={(e) => setRefundDate(e.target.value)}
                />
                <div className="sm:col-span-2">
                  <label htmlFor="refund-tx" className="block text-xs font-medium text-slate-700 mb-1">
                    Transaction ID / UTR
                  </label>
                  <input
                    id="refund-tx"
                    type="text"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="Enter transaction reference"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-800 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="refund-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Bank details / refund notes
                  </label>
                  <textarea
                    id="refund-notes"
                    rows={3}
                    value={refundNotes}
                    onChange={(e) => setRefundNotes(e.target.value)}
                    placeholder="Paste bank details or refund confirmation details here..."
                    className="w-full p-3 rounded-lg border border-slate-200 text-xs text-slate-800 outline-none focus:border-blue-500 resize-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    You can paste the complete bank/refund details as a paragraph.
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={handleUpdateRefund}
                  className="px-4 py-2 rounded-lg bg-[#165DF5] hover:bg-[#1249C7] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Update refund details
                </button>
              </div>
            </div>
          )}

          {statusKey === "REFUND" && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <h4 className="text-sm font-bold text-slate-900">
                Refund record &amp; complete history
              </h4>
              <EnrollmentDetailGrid
                items={[
                  { label: "Refund mode", value: refundMode || "Not recorded" },
                  { label: "Refund date", value: formatDisplayDate(refundDate) },
                  { label: "Transaction ID / UTR", value: transactionId || "Not recorded" },
                ]}
              />
              <TimelineList
                rows={[
                  {
                    label: "Enrollment submitted",
                    timestamp: [
                      formatDisplayDate(candidate.enrollmentDate),
                      candidate.enrollmentTime,
                    ]
                      .filter((v) => v && v !== "—")
                      .join(", ") || "—",
                  },
                  {
                    label: "Payment completed",
                    timestamp: [
                      formatDisplayDate(candidate.paymentCompletedDate || candidate.enrollmentDate),
                      candidate.paymentTime,
                    ]
                      .filter((v) => v && v !== "—")
                      .join(", ") || "—",
                  },
                  {
                    label: "Application rejected",
                    timestamp: [
                      formatDisplayDate(candidate.rejectedDate),
                      candidate.rejectedTime,
                    ]
                      .filter((v) => v && v !== "—")
                      .join(", ") || "—",
                  },
                  {
                    label: "Refund processed",
                    timestamp: [
                      formatDisplayDate(refundDate),
                      candidate.refundTime,
                    ]
                      .filter((v) => v && v !== "—")
                      .join(", ") || "—",
                  },
                ]}
              />
            </div>
          )}

          {/* SECTION 4: CANDIDATE FEEDBACK */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Candidate Feedback
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Feedback is shared across this candidate&apos;s enrollment record. Any update here will appear in every status view.
              </p>
            </div>
            <div>
              <label htmlFor="candidate-feedback" className="block text-xs font-medium text-slate-700 mb-1.5">
                Feedback / internal notes
              </label>
              <textarea
                id="candidate-feedback"
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Add feedback or internal notes for this candidate..."
                className="w-full p-3 rounded-lg border border-slate-200 text-xs text-slate-800 outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveFeedback}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Save feedback
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
