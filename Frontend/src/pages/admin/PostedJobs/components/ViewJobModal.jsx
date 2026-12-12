import { useMemo } from 'react';
import { X } from 'lucide-react';
import { OpportunityDetailSections, normalizeResponsibilities } from '../../../../components/Common_ui/RichTextContent';
import OpportunityModalFooter from '../../../../components/admin/common/OpportunityModalFooter';
import OpportunityReasonBanner from '../../../../components/admin/common/OpportunityReasonBanner';
import { getExpiredDeadlineNote } from '../../../../components/admin/common/opportunityStatusTabs';
import useAdminApplicants from '../../../../hooks/useAdminApplicants';
import { getAdminJobApplicants } from '../../../../services/admin/admin-jobs';

export default function ViewJobModal({
  isOpen,
  onClose,
  job,
  onStatusChange,
  onDeletePost,
  onOpenApplications,
}) {
  // Normalize responsibilities: preserve HTML strings intact; otherwise normalize plain-text bullets
  const normalizedResponsibilities = useMemo(() => {
    if (!job) return [];
    const fallback = job.description
      ? [
          job.description,
          'Collaborate with cross-functional engineering teams to architect scalable solutions.',
          'Participate in agile development, sprint planning, and thorough peer code reviews.',
          'Troubleshoot, debug, and optimize application throughput and responsiveness.',
        ]
      : [
          'Design, build, and maintain efficient, reusable, and reliable code.',
          'Collaborate with product managers and designers to implement innovative features.',
          'Ensure the best possible performance, quality, and responsiveness of applications.',
        ];
    return normalizeResponsibilities(job.responsibilities, fallback);
  }, [job]);

  const rawStatus = (job?.status || 'Under Review');
  const status = rawStatus === 'Pending' ? 'Under Review' : rawStatus;
  const isLive = status?.toLowerCase() === 'live' || status?.toLowerCase() === 'approved';
  const rawDeadlineVal = job?.rawApplicationEndDate || job?.applicationEndDate || job?.deadline;
  const expiredDeadlineNote = getExpiredDeadlineNote(status, rawDeadlineVal, 'job');
  const jobId = job?.job_id || job?.id;

  const { summary: fetchedSummary } = useAdminApplicants({
    isOpen: Boolean(isOpen && job && isLive && !job.activity),
    id: jobId,
    fetcher: getAdminJobApplicants,
  });

  if (!isOpen || !job) return null;

  const title = job.jobTitle || job.title || 'Job Details';
  const uniqueId = job.uniqueId || (job.job_id ? `JOB-${job.job_id}` : 'JOB-101');
  const company = job.company || 'Company';
  const postedDate = job.postedDate || '28 Oct 2026';
  const recruiterName = job.recruiter?.name || job.recruiterName || 'Recruiter';
  const isManaged = Boolean(
    job.isManaged ||
    job.isManagedRecruiter ||
    job.recruiter?.isManaged ||
    (job.recruiterRole && job.recruiterRole.toLowerCase().includes('managed')) ||
    (job.recruiter?.role && job.recruiter?.role.toLowerCase().includes('managed')) ||
    (job.recruiterID && String(job.recruiterID).toUpperCase().includes('HSMR')) ||
    (job.recruiter?.id && String(job.recruiter?.id).toUpperCase().includes('HSMR'))
  );
  const recruiterID = job.recruiterID || job.recruiter?.id || (isManaged ? 'HSMR01' : 'HSR01');
  const experience = job.experience || '1-3 Years';
  const formatLoc = (loc) => {
    if (!loc) return 'Remote';
    if (typeof loc === 'string') return loc;
    if (typeof loc === 'object') {
      const parts = [loc.city, loc.state, loc.country].filter(Boolean);
      return parts.join(', ') || loc.address || 'Remote';
    }
    return String(loc);
  };
  const location = formatLoc(job.location);
  const mode = job.mode ? (job.mode.charAt(0).toUpperCase() + job.mode.slice(1)) : 'Remote';
  const packageVal = job.package || job.salary || '12 LPA';
  const openings = job.openings ?? job.numberOfOpenings ?? 0;
  const applicationEndDate = job.deadline || job.applicationEndDate || '15 Nov 2026';
  const postType = job.postType || 'Paid';
  const mobile = job.recruiter?.phone || job.mobile || '+91 98765 43210';
  const email = job.recruiter?.email || job.email || 'recruiter@company.example';

  const activity = job.activity || {
    totalApplications: fetchedSummary?.total ?? job.application ?? 0,
    selected: fetchedSummary?.selected ?? '—',
    rejected: fetchedSummary?.rejected ?? '—',
    pendingInterview: fetchedSummary?.pending ?? '—',
  };

  const about =
    job.description ||
    job.about ||
    'Drive end-to-end design, implementation, and enhancement of scalable production systems and client-facing platforms.';

  const whoCanApply =
    job.whoCanApply ||
    'Graduates or experienced professionals with strong computer science foundations and relevant technical expertise.';

  const skills = Array.isArray(job.skillsRequired)
    ? job.skillsRequired.join(', ')
    : (job.skills || 'React, Node.js, SQL, Problem Solving, System Design');

  const perks =
    job.perks ||
    'Health insurance coverage, flexible work hours, annual performance bonus, and learning allowance.';

  const additionalInfo =
    job.additionalInfo ||
    'Candidates are encouraged to link their GitHub, portfolio, or past live projects.';

  // Status Badge Pill matching Screenshots 2 & 4
  const getStatusBadge = (st) => {
    const s = st?.toLowerCase();
    if (s === 'live' || s === 'approved') {
      return (
        <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#166534]">
          Live
        </span>
      );
    }
    if (s === 'rejected' || s === 'delete' || s === 'deleted') {
      return (
        <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-[#FEE2E2] text-[#991B1B]">
          {s === 'deleted' ? 'Deleted' : 'Rejected'}
        </span>
      );
    }
    if (s === 'on hold') {
      return (
        <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
          On Hold
        </span>
      );
    }
    if (s === 'expired') {
      return (
        <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
          Expired
        </span>
      );
    }
    return (
      <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-[#FEF3C7] text-[#92400E]">
        {st || 'Under Review'}
      </span>
    );
  };

  // Post Type Badge Pill
  const getPostTypeBadge = (type) => {
    if (type?.toLowerCase() === 'paid') {
      return (
        <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-[#F3E8FF] text-[#7E22CE]">
          Paid
        </span>
      );
    }
    return (
      <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-[#DBEAFE] text-[#1D4ED8]">
        {type || 'Free'}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs font-['Inter',sans-serif] animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150">
        {/* Modal Top Header */}
        <div className="shrink-0 p-4 sm:p-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-white z-10">
          <div>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">
              {title}
            </h3>
            <p className="text-xs text-slate-400 font-normal mt-0.5">
              {uniqueId} · {company} · Posted {postedDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X size={18} strokeWidth={2.5} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs text-slate-600">
          {/* Top Banner: Current status & Post type */}
          <div className="bg-[#EFF6FF] border border-[#BFDBFE]/70 rounded-xl px-4 py-3 flex flex-wrap items-center gap-6 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-normal">Current status:</span>
              {getStatusBadge(status)}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-normal">Post type:</span>
              {getPostTypeBadge(postType)}
            </div>
          </div>

          <OpportunityReasonBanner
            status={status}
            rejectionReason={job.rejectionReason}
            deletionReason={job.deletionReason}
            expiredDeadlineNote={expiredDeadlineNote}
          />

          {/* 10 Key Details Cards (3 columns) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Row 1 */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Job Title
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {title}
              </span>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Company Name
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {company}
              </span>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Recruiter Name
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {recruiterName}
              </span>
            </div>

            {/* Row 2 */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Experience
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {experience}
              </span>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Location
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {location}
              </span>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Work Mode
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {mode}
              </span>
            </div>

            {/* Row 3 */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Package
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {packageVal}
              </span>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Number of Openings
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {openings}
              </span>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Date Posted
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {postedDate}
              </span>
            </div>

            {/* Row 4 */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-2xs">
              <span className="text-[10px] font-medium text-slate-400 block mb-1">
                Application End Date
              </span>
              <span className="text-sm font-bold text-slate-800 block">
                {applicationEndDate}
              </span>
            </div>
          </div>

          <OpportunityDetailSections details={{ about, responsibilities: normalizedResponsibilities, whoCanApply, skills, perks, additionalInfo }} />

          {/* Section: Recruiter contact */}
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-slate-900 tracking-tight">
              Recruiter contact
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <span className="text-[10px] font-medium text-slate-400 block mb-0.5">
                  Recruiter ID
                </span>
                <span className="text-xs font-bold text-slate-800 block font-mono">
                  {recruiterID}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <span className="text-[10px] font-medium text-slate-400 block mb-0.5">
                  Mobile No.
                </span>
                <span className="text-xs font-bold text-slate-800 block">
                  {mobile}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <span className="text-[10px] font-medium text-slate-400 block mb-0.5">
                  Email ID
                </span>
                <span className="text-xs font-bold text-slate-800 block">
                  {email}
                </span>
              </div>
            </div>
          </div>

          {/* Section: Application overview (Shown when job is Live) */}
          {isLive && (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <h4 className="text-sm font-bold text-slate-900 tracking-tight">
                Application overview
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 sm:p-4 shadow-2xs">
                  <span className="text-xs text-slate-500 font-medium block mb-1">
                    Total applications
                  </span>
                  <div className="text-xl sm:text-2xl font-medium text-slate-900">
                    {activity.totalApplications ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 sm:p-4 shadow-2xs">
                  <span className="text-xs text-slate-500 font-medium block mb-1">
                    Selected
                  </span>
                  <div className="text-xl sm:text-2xl font-medium text-slate-900">
                    {activity.selected ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 sm:p-4 shadow-2xs">
                  <span className="text-xs text-slate-500 font-medium block mb-1">
                    Rejected
                  </span>
                  <div className="text-xl sm:text-2xl font-medium text-slate-900">
                    {activity.rejected ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 sm:p-4 shadow-2xs">
                  <span className="text-xs text-slate-500 font-medium block mb-1">
                    Pending interview
                  </span>
                  <div className="text-xl sm:text-2xl font-medium text-slate-900">
                    {activity.pendingInterview ?? 0}
                  </div>
                </div>
              </div>

              {/* View all applications button */}
              <button
                type="button"
                onClick={() => {
                  if (onOpenApplications) {
                    onOpenApplications(job);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <span>View all applications</span>
                <span>→</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <OpportunityModalFooter
          itemId={job.job_id || job.id}
          status={status}
          isLive={isLive}
          entityLabel="job"
          expiredMessage="This job is already expired"
          deleteConfirmMessage="Are you sure you want to delete this job post?"
          rejectConfirmMessage="Are you sure you want to reject this job post?"
          onStatusChange={onStatusChange}
          onDeletePost={onDeletePost}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
