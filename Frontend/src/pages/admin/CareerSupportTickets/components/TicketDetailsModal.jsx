import { memo } from "react";
import { X } from "lucide-react";
import CandidateFeedbackSection from "../../../../components/admin/common/CandidateFeedbackSection";

const TicketDetailsModal = ({ isOpen, onClose, ticket, onToggleStatus, isUpdating = false }) => {
  if (!isOpen || !ticket) return null;

  const isClosed = ticket.status === "Closed";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto font-['Inter',sans-serif]">
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden my-6 max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 sm:py-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-white shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight break-words [overflow-wrap:anywhere]">
              Career Support Ticket — {ticket.studentName}
            </h2>
            <p className="text-xs text-[#64748B] mt-1 break-words [overflow-wrap:anywhere]">
              {ticket.ticketId ? `Ticket ID: ${ticket.ticketId} · ` : ""}Ticket received on {ticket.submittedOn || "—"} · {ticket.uniqueId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] transition cursor-pointer shrink-0"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-6 flex-1 bg-white min-w-0 break-words [overflow-wrap:anywhere]">
          {/* Section 1: Ticket Information */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-3.5 bg-[#2563EB] rounded-full" />
              <h3 className="text-xs font-bold text-[#0F172A]">Ticket Information</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Ticket ID */}
              <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                  Ticket ID
                </span>
                <p className="text-xs font-semibold text-[#2563EB]">
                  {ticket.ticketId || "—"}
                </p>
              </div>

              {/* Ticket Subject */}
              <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                  Ticket Subject
                </span>
                <p className="text-xs font-semibold text-[#0F172A] leading-snug">
                  {ticket.subject}
                </p>
              </div>

              {/* Ticket Status */}
              <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                  Ticket Status
                </span>
                <p className="text-xs font-semibold text-[#0F172A]">
                  {ticket.status}
                </p>
              </div>

              {/* Submitted On */}
              <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                  Submitted On
                </span>
                <p className="text-xs font-semibold text-[#0F172A]">
                  {ticket.submittedOn || "—"}
                </p>
              </div>
            </div>

            {/* Ticket Summary / Student Message */}
            <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5 mt-3">
              <span className="block text-[10px] font-medium text-[#64748B] mb-1.5">
                Ticket Summary / Student Message
              </span>
              <p className="text-xs text-[#334155] leading-relaxed">
                {ticket.description || "—"}
              </p>
            </div>
          </div>

          {/* Section 2: Student Contact Details */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-3.5 bg-[#2563EB] rounded-full" />
              <h3 className="text-xs font-bold text-[#0F172A]">Student Contact Details</h3>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Student Name
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.studentName}
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Unique ID
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.studentId || "—"}
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Mobile Number
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.mobile}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Email ID
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A] break-all">
                    {ticket.email}
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Availability
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.availability}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Career Preferences */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-3.5 bg-[#2563EB] rounded-full" />
              <h3 className="text-xs font-bold text-[#0F172A]">Career Preferences</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                  Looking For
                </span>
                <p className="text-xs font-semibold text-[#0F172A]">
                  {ticket.lookingFor}
                </p>
              </div>

              <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                  Passing Year
                </span>
                <p className="text-xs font-semibold text-[#0F172A]">
                  {ticket.passingYear}
                </p>
              </div>

              <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                  Looking For Role / Profile
                </span>
                <p className="text-xs font-semibold text-[#0F172A]">
                  {ticket.lookingForRole || "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Section 4: Student Location & Education */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-3.5 bg-[#2563EB] rounded-full" />
              <h3 className="text-xs font-bold text-[#0F172A]">Student Location & Education</h3>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Current State
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.currentState}
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Current City
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.currentCity}
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Birthplace State
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.birthplaceState || "—"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    College State
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.collegeState || "—"}
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl p-3.5">
                  <span className="block text-[10px] font-medium text-[#64748B] mb-1">
                    Degree
                  </span>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {ticket.degree}
                  </p>
                </div>
              </div>
            </div>

            <CandidateFeedbackSection
              candidateId={ticket?.candidateId}
              userId={ticket?.userId}
              email={ticket?.email}
              initialFeedback={ticket?.adminFeedback || ticket?.feedbackNotes || ""}
            />
          </div>
        </div>

        {Number.isFinite(ticket.sessionsTotal) && (
          <p className="px-6 py-2.5 border-t border-slate-100 bg-slate-50/60 text-[11px] text-[#475569] shrink-0">
            Sessions used: <strong className="font-semibold text-[#0F172A]">{ticket.sessionsUsed} of {ticket.sessionsTotal}</strong>
            {" · "}
            {isClosed
              ? "Reopening this ticket gives its session back."
              : "Closing this ticket uses 1 session."}
          </p>
        )}

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2.5 bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => {
              if (onToggleStatus) onToggleStatus(ticket.id);
            }}
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition shadow-xs cursor-pointer disabled:cursor-wait disabled:opacity-60"
          >
            {isUpdating ? "Saving..." : isClosed ? "Reopen Ticket" : "Mark as Closed"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default memo(TicketDetailsModal);
