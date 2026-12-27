import { X, Mail, Phone, Award } from "lucide-react";

const STATUS_BUTTONS = [
  { status: "Selected", label: "Select", activeClass: "bg-[#059669] text-white shadow-xs" },
  { status: "Rejected", label: "Reject", activeClass: "bg-[#DC2626] text-white shadow-xs" },
];

export default function CandidateDetailModal({
  candidate,
  isOpen,
  onClose,
  onUpdateStatus,
  isUpdating = false,
}) {
  const currentStatus = candidate?.status || "Pending";

  if (!isOpen || !candidate) return null;

  const handleStatusChange = (newStatus) => {
    if (isUpdating || newStatus === currentStatus) return;
    if (onUpdateStatus) {
      onUpdateStatus(candidate.id || candidate._id || candidate.uniqueId, newStatus);
    }
  };

  const getStatusBadge = (st) => {
    const s = String(st || "").toUpperCase();
    switch (s) {
      case "SELECTED":
        return "bg-emerald-50 text-emerald-600 border border-emerald-200";
      case "PENDING":
        return "bg-amber-50 text-amber-600 border border-amber-200";
      case "REJECTED":
      case "REFUND":
        return "bg-red-50 text-red-600 border border-red-200";
      case "ONGOING":
        return "bg-blue-50 text-blue-600 border border-blue-200";
      case "RUNNING":
        return "bg-indigo-50 text-indigo-600 border border-indigo-200";
      case "COMPLETED":
        return "bg-teal-50 text-teal-600 border border-teal-200";
      default:
        return "bg-slate-100 text-slate-600 border border-slate-200";
    }
  };

  const isClosed = ["SELECTED", "REJECTED", "REFUND", "COMPLETED"].includes(String(currentStatus).toUpperCase());
  const parsedTimeCycleDays = Number.parseInt(candidate.timeCycle, 10);
  let timeCycleClass = "text-[#165DF5]";
  if (isClosed || Number.isNaN(parsedTimeCycleDays)) {
    timeCycleClass = "text-slate-600";
  } else if (parsedTimeCycleDays <= 7) {
    timeCycleClass = "text-rose-600 font-bold";
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* HEADER */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-[#F8FAFC]">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-[#EEF4FF] text-[#165DF5] flex items-center justify-center font-bold text-base border border-[#D0E2FF]">
              {candidate.name ? candidate.name.charAt(0).toUpperCase() : "C"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-base font-bold text-[#0F172A] break-words [overflow-wrap:anywhere]">
                  {candidate.name || "Enrolled Candidate"}
                </h3>
                {(candidate.studentId || candidate.uniqueId) && (
                  <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-700 font-semibold">
                    {candidate.studentId || candidate.uniqueId}
                  </span>
                )}
                {candidate.enrollmentId && (
                  <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold">
                    {candidate.enrollmentId}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#64748B] mt-0.5 break-words [overflow-wrap:anywhere]">
                {candidate.internshipProfile || "Premium Internship Program"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-all cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 max-h-[75vh] overflow-y-auto overflow-x-hidden space-y-5 min-w-0 break-words [overflow-wrap:anywhere]">
          {/* TOP HIGHLIGHT CARD */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <span className="text-[11px] text-slate-500 font-medium block">
                Internship Profile
              </span>
              <span className="text-sm font-bold text-[#0F172A] mt-0.5 block truncate">
                {candidate.internshipProfile || "Internship Program"}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium block">
                Role
              </span>
              <span className="text-sm font-bold text-[#0F172A] mt-0.5 block truncate">
                {candidate.selectedProfile || "—"}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium block">
                Enrollment Date
              </span>
              <span className="text-sm font-semibold text-[#0F172A] mt-0.5 block">
                {candidate.enrollmentDate || "—"}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium block">
                Time Cycle
              </span>
              <span
                className={`text-sm font-semibold mt-0.5 block ${timeCycleClass}`}
              >
                {isClosed ? "Close" : candidate.timeCycle || "—"}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 font-medium block">
                Status
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold mt-1 ${getStatusBadge(
                  currentStatus
                )}`}
              >
                {currentStatus}
              </span>
            </div>
          </div>

          {/* CONTACT & PROGRAM DETAILS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
            <div className="p-4 rounded-xl border border-slate-100 space-y-2.5 min-w-0">
              <h4 className="text-xs font-semibold text-slate-500 mb-2">
                Contact Information
              </h4>
              <div className="flex items-center gap-2.5 text-xs text-slate-700 min-w-0">
                <Mail size={15} className="text-[#165DF5] shrink-0" />
                <span className="font-medium break-all">{candidate.email || "—"}</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-700 min-w-0">
                <Phone size={15} className="text-[#165DF5] shrink-0" />
                <span className="font-medium break-words [overflow-wrap:anywhere]">{candidate.mobile || candidate.phone || "—"}</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-700 min-w-0">
                <Award size={15} className="text-[#165DF5] shrink-0" />
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                  Program Fee:{" "}
                  <strong className="text-slate-900">
                    {candidate.feePaid || "—"}
                  </strong>
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-100 space-y-2 min-w-0">
              <h4 className="text-xs font-semibold text-slate-500 mb-2">
                Candidate Profile
              </h4>
              <p className="text-xs text-slate-700 break-words [overflow-wrap:anywhere]">
                <strong className="text-slate-900">College:</strong> {candidate.college || "—"}
              </p>
              <p className="text-xs text-slate-700 break-words [overflow-wrap:anywhere]">
                <strong className="text-slate-900">Branch:</strong> {candidate.branch || "—"}
              </p>
              <p className="text-xs text-slate-700 break-words [overflow-wrap:anywhere]">
                <strong className="text-slate-900">Batch / Passing Year:</strong> {candidate.yearOfPassing || "—"}
              </p>
              <p className="text-xs text-slate-700 break-words [overflow-wrap:anywhere]">
                <strong className="text-slate-900">Qualification:</strong> {candidate.qualification || candidate.course || "—"}
              </p>
              <p className="text-xs text-slate-700 break-words [overflow-wrap:anywhere]">
                <strong className="text-slate-900">Joining Availability:</strong> {candidate.joiningAvailability || candidate.joining || "—"}
              </p>
            </div>
          </div>

          {/* STATUS UPDATE ACTION BUTTONS */}
          <div className="p-4 rounded-xl border border-slate-200 space-y-2">
            <h4 className="text-xs font-bold text-slate-800">
              Update Candidate Program Status
            </h4>
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              {STATUS_BUTTONS.map((btn) => {
                const isSelected = String(currentStatus).toUpperCase() === btn.status.toUpperCase();
                return (
                  <button
                    key={btn.status}
                    type="button"
                    disabled={isUpdating}
                    onClick={() => handleStatusChange(btn.status)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? btn.activeClass
                        : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                    } ${isUpdating ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#165DF5] text-white hover:bg-[#1249C7] transition-all cursor-pointer shadow-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
