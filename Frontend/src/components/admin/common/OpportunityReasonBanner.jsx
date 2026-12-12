import { AlertCircle, Clock, Trash2 } from 'lucide-react';

const REASON_CONFIG = {
  deleted: {
    testId: 'admin-deletion-reason-banner',
    heading: 'Deletion reason',
    fallback: 'No deletion reason provided.',
    Icon: Trash2,
    boxClass: 'border-rose-200 bg-rose-50/90 text-rose-900',
    iconClass: 'text-rose-600',
    headingClass: 'text-rose-800',
    textClass: 'text-rose-700',
  },
  rejected: {
    testId: 'admin-rejection-reason-banner',
    heading: 'Rejection comment',
    fallback: 'No rejection reason provided.',
    Icon: AlertCircle,
    boxClass: 'border-rose-200 bg-rose-50/90 text-rose-900',
    iconClass: 'text-rose-600',
    headingClass: 'text-rose-800',
    textClass: 'text-rose-700',
  },
  expired: {
    testId: 'admin-expired-deadline-note',
    heading: 'Already expired',
    fallback: 'This post is already expired.',
    Icon: Clock,
    boxClass: 'border-amber-200 bg-amber-50/90 text-amber-900',
    iconClass: 'text-amber-600',
    headingClass: 'text-amber-900',
    textClass: 'text-amber-800',
  },
};

/**
 * Displays admin moderation comments (rejectionReason / deletionReason)
 * and expired status guidance inside Admin ViewJobModal / ViewInternshipModal.
 */
export default function OpportunityReasonBanner({
  status,
  rejectionReason = '',
  deletionReason = '',
  expiredDeadlineNote = '',
}) {
  const normalized = String(status || '').trim().toLowerCase();
  const config = REASON_CONFIG[normalized];
  if (!config) return null;

  const messageByStatus = {
    deleted: deletionReason,
    rejected: rejectionReason,
    expired: expiredDeadlineNote,
  };
  const { Icon } = config;

  return (
    <div
      data-testid={config.testId}
      className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${config.boxClass}`}
    >
      <Icon size={15} className={`shrink-0 mt-0.5 ${config.iconClass}`} />
      <div className="min-w-0">
        <p className={`font-semibold ${config.headingClass}`}>{config.heading}</p>
        <p className={`mt-0.5 break-words ${config.textClass}`}>
          {messageByStatus[normalized] || config.fallback}
        </p>
      </div>
    </div>
  );
}
