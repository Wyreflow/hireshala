import { AlertCircle, Clock, Trash2 } from 'lucide-react';

/**
 * Displays admin moderation comments (rejectionReason / deletionReason)
 * and expired-deadline guidance inside Admin ViewJobModal / ViewInternshipModal.
 */
export default function OpportunityReasonBanner({
  status,
  rejectionReason = '',
  deletionReason = '',
  expiredDeadlineNote = '',
}) {
  const normalized = String(status || '').trim().toLowerCase();
  const isRejected = normalized === 'rejected';
  const isDeleted = normalized === 'deleted';
  const isExpired = normalized === 'expired';

  if (isDeleted) {
    return (
      <div
        data-testid="admin-deletion-reason-banner"
        className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5"
      >
        <Trash2 size={15} className="text-rose-600 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="font-semibold text-rose-800">Deletion reason</p>
          <p className="mt-0.5 text-rose-700 break-words">
            {deletionReason || 'No deletion reason provided.'}
          </p>
        </div>
      </div>
    );
  }

  if (isRejected) {
    return (
      <div
        data-testid="admin-rejection-reason-banner"
        className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5"
      >
        <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="font-semibold text-rose-800">Rejection comment</p>
          <p className="mt-0.5 text-rose-700 break-words">
            {rejectionReason || 'No rejection reason provided.'}
          </p>
        </div>
      </div>
    );
  }

  if (isExpired) {
    return (
      <div
        data-testid="admin-expired-deadline-note"
        className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5"
      >
        <Clock size={15} className="text-amber-600 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="font-semibold text-amber-900">Already expired</p>
          <p className="mt-0.5 text-amber-800 break-words">
            {expiredDeadlineNote || 'This post is already expired.'}
          </p>
        </div>
      </div>
    );
  }

  return null;
}
