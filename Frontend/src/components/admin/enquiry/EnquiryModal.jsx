import { CheckCircle2, Clock } from 'lucide-react';
import AdminModal from '../common/AdminModal';
import AdminDetailList from '../common/AdminDetailList';
import CandidateFeedbackSection from '../common/CandidateFeedbackSection';

export default function EnquiryModal({
  enquiry,
  onClose,
  onStatusChange,
  categoryLabel = 'Profile / Topic',
  categoryKey = 'internshipProfile',
  extraColumns = [],
  uniqueIdLabel = 'Unique ID',
}) {
  if (!enquiry) return null;

  const categoryValue =
    enquiry[categoryKey] ||
    enquiry.internshipProfile ||
    enquiry.topic ||
    enquiry.subject ||
    '';
  const statusTone = {
    Pending: 'bg-amber-50 text-amber-600 border-amber-200',
    'In Progress': 'bg-blue-50 text-blue-600 border-blue-200',
    Resolved: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    Closed: 'bg-slate-100 text-slate-600 border-slate-200',
  }[enquiry.status] || 'bg-slate-50 text-slate-600 border-slate-200';

  const detailRows = [
    { label: 'Student ID', value: enquiry.studentId || '—' },
    { label: uniqueIdLabel, value: enquiry.uniqueId },
    { label: 'Mobile No.', value: enquiry.mobile || enquiry.whatsapp },
    { label: categoryLabel, value: categoryValue, hidden: !categoryValue },
    ...extraColumns.map((col) => ({
      label: col.label,
      value: enquiry[col.key],
      hidden: !enquiry[col.key] || enquiry[col.key] === '—',
    })),
    { label: 'Enquiry Date', value: enquiry.enquiryDate },
  ];

  return (
    <AdminModal
      isOpen={Boolean(enquiry)}
      onClose={onClose}
      title="Enquiry Details"
      maxWidth="max-w-[540px]"
      className="border-none shadow-2xl"
      headerClassName="px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between border-b border-slate-100"
      bodyClassName="px-4 sm:px-6 py-4 flex flex-col gap-4 overflow-y-auto"
      footerClassName="px-4 sm:px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      footer={
        <>
          <span className="text-xs text-slate-500 font-normal">Change Status:</span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {[
              { label: 'Pending', icon: Clock, active: 'bg-amber-500 text-white border-amber-500' },
              { label: 'Resolved', icon: CheckCircle2, active: 'bg-emerald-600 text-white border-emerald-600' },
            ].map(({ label, icon: StatusIcon, active }) => (
              <button
                key={label}
                type="button"
                onClick={() => onStatusChange(enquiry.id, label)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-normal border transition-all cursor-pointer ${enquiry.status === label ? `${active} shadow-xs` : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                aria-pressed={enquiry.status === label}
              >
                <StatusIcon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </>
      }
    >
      {/* User profile summary */}
      <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 min-w-0">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0A58D0] text-white shadow-sm font-medium text-lg">
          {enquiry.name ? enquiry.name.charAt(0) : 'U'}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="text-base font-medium text-slate-800 break-words [overflow-wrap:anywhere]">{enquiry.name}</span>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-normal ${statusTone}`}
            >
              {enquiry.status}
            </span>
          </div>
          <span className="text-xs text-slate-500 font-normal break-all">{enquiry.email}</span>
        </div>
      </div>

      {/* Details list */}
      <AdminDetailList rows={detailRows}>
        <div className="flex flex-col gap-1 pt-1 min-w-0">
          <span className="text-slate-500 font-normal">Description</span>
          <p className="text-slate-600 bg-white p-3 rounded-xl border border-slate-200/80 leading-relaxed font-normal break-words [overflow-wrap:anywhere]">
            {enquiry.description || 'No description provided.'}
          </p>
        </div>
      </AdminDetailList>

      <CandidateFeedbackSection
        candidateId={enquiry?.candidateId}
        userId={enquiry?.userId}
        email={enquiry?.email}
        initialFeedback={enquiry?.adminFeedback || enquiry?.feedbackNotes || ''}
      />
    </AdminModal>
  );
}
