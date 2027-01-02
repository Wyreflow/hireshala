import { useMemo } from 'react';
import { normalizeResponsibilities } from '../../../../components/Common_ui/richTextUtils';
import OpportunityViewModal from '../../../../components/admin/common/OpportunityViewModal';
import { getExpiredDeadlineNote } from '../../../../components/admin/common/opportunityStatusTabs';
import useAdminApplicants from '../../../../hooks/useAdminApplicants';
import { getAdminJobApplicants } from '../../../../services/admin/admin-jobs';
import { resolveRecruiterDisplay } from '../../../../utils/helper/adminMapperUtils';

export default function ViewJobModal({
  isOpen,
  onClose,
  job,
  onStatusChange,
  onDeletePost,
  onOpenApplications,
  allowRecheck = true,
}) {
  // Normalize responsibilities: preserve HTML strings intact; otherwise normalize plain-text bullets
  const normalizedResponsibilities = useMemo(() => {
    if (!job) return [];
    return normalizeResponsibilities(job.responsibilities, []);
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
  const uniqueId = job.uniqueId || (job.job_id ? `JOB-${job.job_id}` : '—');
  const company = job.company || '—';
  const postedDate = job.postedDate || '—';
  const recruiterName = job.recruiter?.name || job.recruiterName || '—';
  const recruiterID = resolveRecruiterDisplay(job, undefined, { checkRole: true });
  const experience = job.experience || '—';
  const formatLoc = (loc) => {
    if (!loc) return '—';
    if (typeof loc === 'string') return loc;
    if (typeof loc === 'object') {
      const parts = [loc.city, loc.state, loc.country].filter(Boolean);
      return parts.join(', ') || loc.address || '—';
    }
    return String(loc);
  };
  const location = formatLoc(job.location);
  const mode = job.mode ? (job.mode.charAt(0).toUpperCase() + job.mode.slice(1)) : '—';
  const packageVal = job.package || job.salary || '—';
  const openings = job.openings ?? job.numberOfOpenings ?? '—';
  const applicationEndDate = job.deadline || job.applicationEndDate || '';
  const postType = job.postType || 'Paid';
  const mobile = job.recruiter?.phone || job.mobile || '—';
  const email = job.recruiter?.email || job.email || '—';

  const activity = job.activity || {
    totalApplications: fetchedSummary?.total ?? job.application ?? 0,
    selected: fetchedSummary?.selected ?? '—',
    rejected: fetchedSummary?.rejected ?? '—',
    pendingInterview: fetchedSummary?.pending ?? '—',
  };

  const about =
    job.description ||
    job.about ||
    'Not specified';

  const whoCanApply = job.whoCanApply || 'Not specified';

  const skills = Array.isArray(job.skillsRequired)
    ? job.skillsRequired.join(', ')
    : (job.skills || 'Not specified');

  const preferredQualifications =
    job.preferredQualifications ||
    job.preferredQualification ||
    'Not specified';

  const perks = job.perks || 'Not specified';

  const additionalInfo = job.additionalInfo || 'Not specified';

  const detailCards = [
    { label: 'Job Title', value: title },
    { label: 'Company Name', value: company },
    { label: 'Recruiter Name', value: recruiterName },
    { label: 'Experience', value: experience },
    { label: 'Location', value: location },
    { label: 'Work Mode', value: mode },
    { label: 'Package', value: packageVal },
    { label: 'Number of Openings', value: openings },
    { label: 'Date Posted', value: postedDate },
    ...(applicationEndDate
      ? [{ label: 'Application End Date', value: applicationEndDate }]
      : []),
  ];

  return (
    <OpportunityViewModal
      title={title}
      uniqueId={uniqueId}
      company={company}
      postedDate={postedDate}
      status={status}
      postType={postType}
      paidMeta={{
        title,
        isPaid: Boolean(job.isPaid || postType?.toLowerCase() === 'paid'),
        isManaged: Boolean(job.isManaged),
        remainingPaidDays: job.remainingPaidDays ?? null,
        paidExpiresAt: job.paidExpiresAt || null,
        closedAt: job.closedAt || null,
        reopenedAt: job.reopenedAt || null,
        reopenHistory: job.reopenHistory || [],
      }}
      reasonProps={{
        rejectionReason: job.rejectionReason,
        recheckReason: job.recheckReason,
        deletionReason: job.deletionReason,
        expiredDeadlineNote,
      }}
      detailCards={detailCards}
      detailSections={{
        aboutTitle: 'About the Role',
        responsibilitiesTitle: 'Roles and Responsibility',
        about,
        responsibilities: normalizedResponsibilities,
        skills,
        preferredQualifications,
        whoCanApply,
        perks,
        additionalInfo,
      }}
      recruiterContact={{ id: recruiterID, mobile, email }}
      isLive={isLive}
      activity={activity}
      activityFallback={0}
      onOpenApplications={() => onOpenApplications?.(job)}
      footerProps={{
        itemId: job.job_id || job.id,
        status,
        isLive,
        entityLabel: 'job',
        expiredMessage: 'This job is already expired',
        deleteConfirmMessage: 'Are you sure you want to delete this job post?',
        rejectConfirmMessage: 'Are you sure you want to reject this job post?',
        allowRecheck,
        onStatusChange,
        onDeletePost,
      }}
      onClose={onClose}
    />
  );
}
