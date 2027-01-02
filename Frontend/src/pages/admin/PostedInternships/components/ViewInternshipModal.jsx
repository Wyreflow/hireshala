import { useMemo } from 'react';
import { normalizeResponsibilities } from '../../../../components/Common_ui/richTextUtils';
import OpportunityViewModal from '../../../../components/admin/common/OpportunityViewModal';
import { getExpiredDeadlineNote } from '../../../../components/admin/common/opportunityStatusTabs';
import { resolveRecruiterDisplay } from '../../../../utils/helper/adminMapperUtils';

export default function ViewInternshipModal({
  isOpen,
  onClose,
  internship,
  onStatusChange,
  onDeletePost,
  onOpenApplications,
  allowRecheck = true,
}) {
  // Normalize responsibilities: preserve HTML strings intact; otherwise normalize plain-text bullets
  const normalizedResponsibilities = useMemo(() => {
    if (!internship) return [];
    return normalizeResponsibilities(internship.responsibilities, []);
  }, [internship]);

  if (!isOpen || !internship) return null;

  const title = internship.title || 'Internship Details';
  const uniqueId = internship.uniqueId || '-';
  const company = internship.company || 'Company';
  const postedDate = internship.postedDate || '28 Oct 2026';
  const recruiterName = internship.recruiterName || 'Recruiter';
  const recruiterID = resolveRecruiterDisplay(internship, undefined, { checkRole: true });
  const duration = internship.duration || '3 months';
  const formatLoc = (loc) => {
    if (!loc) return 'Remote';
    if (typeof loc === 'string') return loc;
    if (typeof loc === 'object') {
      const parts = [loc.city, loc.state, loc.country].filter(Boolean);
      return parts.join(', ') || loc.address || 'Remote';
    }
    return String(loc);
  };
  const location = formatLoc(internship.location);
  const mode = internship.mode || 'Remote';
  const stipend = internship.stipend || '₹8,000 / month';
  const openings = internship.openings ?? 3;
  const applicationEndDate = internship.applicationEndDate || '';
  const postType = internship.postType || 'Free';
  const status = internship.status || 'Under Review';
  const mobile = internship.mobile || '9876543210';
  const email = internship.recruiter?.email || internship.email || 'contact@example.com';

  // Only the total is known here; the status breakdown lives in the Applications popup.
  const activity = internship.activity || {
    totalApplications: internship.application ?? 0,
  };

  const about = internship.about || 'Not specified';

  const whoCanApply = internship.whoCanApply || 'Not specified';

  const skills = Array.isArray(internship.skills)
    ? internship.skills.join(', ')
    : (internship.skills || 'Not specified');

  const preferredQualifications =
    internship.preferredQualifications ||
    internship.preferredQualification ||
    'Not specified';

  const perks = internship.perks || 'Not specified';

  const additionalInfo = internship.additionalInfo || 'Not specified';

  const isLive = status?.toLowerCase() === 'live' || status?.toLowerCase() === 'approved';
  const rawDeadlineVal =
    internship.rawApplicationDeadline ||
    internship.applicationDeadline ||
    internship.applicationEndDate;
  const expiredDeadlineNote = getExpiredDeadlineNote(status, rawDeadlineVal, 'internship');

  const detailCards = [
    { label: 'Internship Title', value: title },
    { label: 'Company Name', value: company },
    { label: 'Recruiter Name', value: recruiterName },
    { label: 'Duration', value: duration },
    { label: 'Location', value: location },
    { label: 'Work Mode', value: mode },
    { label: 'Stipend', value: stipend },
    { label: 'Number of Openings', value: openings },
    { label: 'Date Posted', value: postedDate },
    ...(applicationEndDate ? [{ label: 'Application End Date', value: applicationEndDate }] : []),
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
        isPaid: Boolean(internship.isPaid || postType?.toLowerCase() === 'paid'),
        isManaged: Boolean(internship.isManaged),
        remainingPaidDays: internship.remainingPaidDays ?? null,
        paidExpiresAt: internship.paidExpiresAt || null,
        closedAt: internship.closedAt || null,
        reopenedAt: internship.reopenedAt || null,
        reopenHistory: internship.reopenHistory || [],
      }}
      reasonProps={{
        rejectionReason: internship.rejectionReason,
        recheckReason: internship.recheckReason,
        deletionReason: internship.deletionReason,
        expiredDeadlineNote,
      }}
      detailCards={detailCards}
      detailSections={{
        aboutTitle: 'About the Internship',
        responsibilitiesTitle: 'Roles & Responsibilities',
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
      activityFallback="—"
      onOpenApplications={() => onOpenApplications?.(internship)}
      footerProps={{
        itemId: internship.id,
        status,
        isLive,
        entityLabel: 'internship',
        expiredMessage: 'This internship is already expired',
        deleteConfirmMessage: 'Are you sure you want to delete this internship post?',
        rejectConfirmMessage: 'Are you sure you want to reject this internship post?',
        allowRecheck,
        onStatusChange,
        onDeletePost,
      }}
      onClose={onClose}
    />
  );
}
