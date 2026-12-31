import { X } from 'lucide-react';
import { OpportunityDetailSections } from '../../Common_ui/RichTextContent';
import OpportunityModalFooter from './OpportunityModalFooter';
import OpportunityReasonBanner from './OpportunityReasonBanner';
import OpportunityStatusPill from './OpportunityStatusPill';

function renderPostTypeBadge(postType) {
  if (postType?.toLowerCase() === 'paid') {
    return (
      <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#F3E8FF] text-[#7E22CE] border border-purple-200/70">
        Paid
      </span>
    );
  }
  return (
    <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#DBEAFE] text-[#1D4ED8] border border-blue-200/70">
      {postType || 'Free'}
    </span>
  );
}

/**
 * Shared modal layout for Admin ViewJobModal and ViewInternshipModal.
 */
export default function OpportunityViewModal({
  title,
  uniqueId,
  company,
  postedDate,
  status,
  postType,
  reasonProps,
  detailCards,
  detailSections,
  recruiterContact,
  isLive,
  activity,
  activityFallback = 0,
  onOpenApplications,
  footerProps,
  onClose,
}) {
  const overviewMetrics = [
    { label: 'Total applications', value: activity?.totalApplications ?? 0 },
    { label: 'Selected', value: activity?.selected ?? activityFallback },
    { label: 'Rejected', value: activity?.rejected ?? activityFallback },
    { label: 'Pending interview', value: activity?.pendingInterview ?? activityFallback },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs font-['Inter',sans-serif] animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-5xl rounded-lg shadow-2xl border border-slate-200/90 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150">
        {/* Modal Top Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200/80 flex items-start justify-between gap-4 bg-slate-50/80 z-10 min-w-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight wrap-anywhere">
                {title}
              </h3>
              <OpportunityStatusPill status={status} />
              {renderPostTypeBadge(postType)}
            </div>
            <p className="text-xs text-slate-500 font-medium mt-1 wrap-anywhere">
              {uniqueId} · {company} · Posted {postedDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Close"
          >
            <X size={16} strokeWidth={2.5} />
          </button>
        </div>

        {/* Scrollable Two-Column Body */}
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-5 sm:p-6 text-xs text-slate-600">
          <div className="space-y-4">
            <OpportunityReasonBanner status={status} {...reasonProps} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0">
              {/* Left Column: Role Details & Application Overview */}
              <div className="lg:col-span-8 space-y-5 min-w-0">
                <div className="bg-white border border-slate-200/90 rounded-md p-4 sm:p-5">
                  <OpportunityDetailSections details={detailSections} />
                </div>

                {/* Section: Application overview */}
                {isLive && (
                  <div className="bg-slate-50/60 border border-slate-200/80 rounded-md p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Application overview
                      </h4>
                      <button
                        type="button"
                        onClick={onOpenApplications}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-md shadow-xs transition-colors cursor-pointer"
                      >
                        <span>View all applications</span>
                        <span>→</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {overviewMetrics.map(({ label, value }) => (
                        <div
                          key={label}
                          className="bg-white border border-slate-200/90 rounded-md p-3 shadow-2xs"
                        >
                          <span className="text-[11px] text-slate-500 font-medium block mb-1">
                            {label}
                          </span>
                          <div className="text-lg sm:text-xl font-bold text-slate-900">
                            {value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Sidebar: Key Specs & Recruiter Contact */}
              <aside className="lg:col-span-4 space-y-4 min-w-0">
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-md overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200/80 bg-slate-100/60">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Opportunity summary
                    </h4>
                  </div>
                  <dl className="divide-y divide-slate-200/70 px-4">
                    {detailCards.map(({ label, value }) => (
                      <div
                        key={label}
                        className="py-2.5 flex items-start justify-between gap-3 min-w-0"
                      >
                        <dt className="text-[11px] font-medium text-slate-500 shrink-0">
                          {label}
                        </dt>
                        <dd className="text-xs font-semibold text-slate-900 text-right wrap-anywhere">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Recruiter contact card */}
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-md overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200/80 bg-slate-100/60">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Recruiter contact
                    </h4>
                  </div>
                  <dl className="divide-y divide-slate-200/70 px-4">
                    <div className="py-2.5 flex items-start justify-between gap-3 min-w-0">
                      <dt className="text-[11px] font-medium text-slate-500 shrink-0">
                        Recruiter ID
                      </dt>
                      <dd className="text-xs font-bold text-slate-800 font-mono text-right wrap-anywhere">
                        {recruiterContact.id}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-start justify-between gap-3 min-w-0">
                      <dt className="text-[11px] font-medium text-slate-500 shrink-0">
                        Mobile No.
                      </dt>
                      <dd className="text-xs font-semibold text-slate-800 text-right wrap-anywhere">
                        {recruiterContact.mobile}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-start justify-between gap-3 min-w-0">
                      <dt className="text-[11px] font-medium text-slate-500 shrink-0">
                        Email ID
                      </dt>
                      <dd className="text-xs font-semibold text-slate-800 text-right wrap-anywhere">
                        {recruiterContact.email}
                      </dd>
                    </div>
                  </dl>
                </div>
              </aside>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <OpportunityModalFooter {...footerProps} onClose={onClose} />
      </div>
    </div>
  );
}
