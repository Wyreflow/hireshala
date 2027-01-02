import { memo, useState } from "react";
import {
  Mail,
  Phone,
  Building,
  Briefcase,
  Calendar,
  Tag,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  FileText,
  Ticket,
} from "lucide-react";
import AdminModal from "../../../../components/admin/common/AdminModal";

const RecruiterEnquiryModal = ({ isOpen, onClose, enquiry, onToggleStatus }) => {
  const [copiedId, setCopiedId] = useState(false);

  if (!isOpen || !enquiry) return null;

  const isPending = enquiry.status === "Pending";
  const ticketCode = enquiry.ticketId || enquiry.uniqueId;
  const recruiterCode = enquiry.recruiterId || enquiry.uniqueId;
  const messageText = enquiry.message || "No additional message provided.";
  const displayCategory =
    enquiry.category === "Other" && enquiry.customCategory?.trim()
      ? `Other - ${enquiry.customCategory.trim()}`
      : enquiry.category;

  const handleCopyTicketId = async () => {
    if (!ticketCode || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(ticketCode);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-lg"
      className="!rounded-xl border-slate-200/90 shadow-xl"
      headerClassName="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50/60"
      bodyClassName="px-5 py-4 space-y-4 overflow-y-auto min-w-0 break-words [overflow-wrap:anywhere]"
      footerClassName="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 bg-slate-50/60"
      headerSlot={
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE]/80 flex items-center justify-center text-[#1D4ED8] shrink-0 mt-0.5">
            <Ticket className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {ticketCode && (
                <button
                  type="button"
                  onClick={handleCopyTicketId}
                  title="Copy Ticket ID"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE]/80 text-[11px] font-mono font-semibold transition cursor-pointer"
                >
                  <span>{ticketCode}</span>
                  {copiedId ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-70" />
                  )}
                </button>
              )}

              {recruiterCode && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80 text-[11px] font-mono font-medium">
                  Recruiter ID: {recruiterCode}
                </span>
              )}

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  isPending
                    ? "bg-amber-50 text-amber-700 border-amber-200/90"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200/90"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPending ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                {enquiry.status}
              </span>
            </div>

            <p className="text-xs text-slate-500 mt-1">
              Enquiry Details & Management
            </p>
          </div>
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={() => onToggleStatus(enquiry.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shadow-xs ${
              isPending
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-amber-600 hover:bg-amber-700 text-white"
            }`}
          >
            {isPending ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark as Resolved</span>
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5" />
                <span>Mark as Pending</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            Close
          </button>
        </>
      }
    >
      {/* Recruiter & Company Summary */}
      <div className="bg-slate-50/80 border border-slate-200/90 rounded-lg p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-900 truncate">
            {enquiry.recruiterName}
          </h4>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
            <Briefcase className="w-3 h-3 text-slate-400" />
            {enquiry.designation || "Recruiter"}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="font-medium text-slate-800">{enquiry.companyName}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/70">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <a
              href={`mailto:${enquiry.email}`}
              className="hover:text-[#1D4ED8] transition truncate"
              title={enquiry.email}
            >
              {enquiry.email}
            </a>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <a
              href={`tel:${enquiry.mobile}`}
              className="hover:text-[#1D4ED8] transition truncate"
            >
              {enquiry.mobile}
            </a>
          </div>
        </div>
      </div>

      {/* Meta Information */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-lg border border-slate-200/90 bg-white">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            <Tag className="w-3 h-3 text-slate-400" />
            <span>Category</span>
          </div>
          <p className="text-xs font-semibold text-slate-800 whitespace-normal break-words leading-snug">
            {displayCategory}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-slate-200/90 bg-white">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>Enquiry Date</span>
          </div>
          <p className="text-xs font-semibold text-slate-800">
            {enquiry.enquiryDate}
          </p>
        </div>
      </div>

      {/* Subject */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Subject
        </p>
        <div className="px-3.5 py-2.5 rounded-lg bg-slate-50/80 border border-slate-200/90 text-[13px] font-semibold text-slate-900 break-words">
          {enquiry.subject}
        </div>
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <FileText className="w-3.5 h-3.5 text-slate-400" />
            <span>Enquiry Message</span>
          </div>
          <span className="text-[11px] text-slate-400">
            {messageText.length} chars
          </span>
        </div>
        <div className="p-3.5 rounded-lg bg-white border border-slate-200/90 text-[13px] text-slate-700 leading-relaxed min-h-[100px] max-h-[200px] overflow-y-auto whitespace-pre-wrap break-words shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)]">
          {messageText}
        </div>
      </div>
    </AdminModal>
  );
};

export default memo(RecruiterEnquiryModal);

