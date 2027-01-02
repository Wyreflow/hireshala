import { useState } from 'react';
import DeletePostModal from './DeletePostModal';
import ReasonConfirmModal from './ReasonConfirmModal';
import RejectPostModal from './RejectPostModal';
import ConfirmModal from '../../Common_ui/Modal/ConfirmModal';
import ReopenOpportunityModal from '../../common/ReopenOpportunityModal';

const RECHECK_PRESET_REASONS = [
  'Incomplete or unclear role description',
  'Compensation, stipend, or openings need clarification',
  'Location or work mode details need updating',
  'Skills or eligibility criteria need improvement',
];

/**
 * Shared footer action bar for admin Job and Internship view modals.
 * Handles in-flight submission locking and Approve / Reject / Recheck (with reason) / Delete actions.
 */
export default function OpportunityModalFooter({
  itemId,
  status,
  isLive,
  entityLabel = 'post',
  expiredMessage = '',
  deleteConfirmMessage,
  rejectConfirmMessage,
  recheckConfirmMessage = 'Are you sure you want to send this post for recheck / need improvement?',
  allowRecheck = true,
  paidMeta = null,
  onStatusChange,
  onDeletePost,
  onClose,
}) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [isRecheckModalOpen, setIsRecheckModalOpen] = useState(false);
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);

  const normalizedStatus = String(status || '').trim().toLowerCase();
  const isAlreadyLive =
    Boolean(isLive) ||
    normalizedStatus === 'live' ||
    normalizedStatus === 'approved' ||
    normalizedStatus === 'published';
  const isDeleted = normalizedStatus === 'deleted';
  const isRejected = normalizedStatus === 'rejected';
  const isExpired = normalizedStatus === 'expired';
  const isClosed = normalizedStatus === 'closed';
  const canReopenPaid =
    Boolean(paidMeta?.isPaid) &&
    !paidMeta?.isManaged &&
    (isExpired || isClosed);
  const canRecheck =
    Boolean(allowRecheck) && !isAlreadyLive && !isDeleted && !isExpired && normalizedStatus !== 'draft';

  const handleUpdateStatus = async (newStatus) => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      const saved = await onStatusChange?.(itemId, newStatus);
      if (saved) onClose?.();
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmModeration = async (targetStatus, reason, closeModal) => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      const saved = await onStatusChange?.(itemId, targetStatus, { reason });
      if (saved) {
        closeModal(false);
        onClose?.();
      }
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmDelete = async (reason) => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      const saved = onDeletePost
        ? await onDeletePost(itemId, reason)
        : await onStatusChange?.(itemId, 'Deleted', { reason });
      if (saved) {
        setIsDeleteModalOpen(false);
        onClose?.();
      }
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <>
      <div className="shrink-0 px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 z-10">
        <div className="flex flex-wrap items-center gap-2">
          {isExpired && (
            <span
              data-testid="footer-expired-notice"
              className="inline-flex items-center px-3 py-1.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold"
            >
              {expiredMessage || `This ${entityLabel} is already expired`}
            </span>
          )}
          {!isAlreadyLive && !isDeleted && !isExpired && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => setIsApproveModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>✓ Approve / Live</span>
            </button>
          )}
          {!isRejected && !isDeleted && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => setIsRejectModalOpen(true)}
              className="px-4 py-2 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Reject
            </button>
          )}
          {canReopenPaid && (
            <button
              type="button"
              disabled={isUpdating || (paidMeta?.remainingPaidDays !== null && paidMeta.remainingPaidDays <= 0)}
              onClick={() => setIsReopenModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>
                {paidMeta?.remainingPaidDays !== null && paidMeta.remainingPaidDays <= 0
                  ? 'Paid Window Ended (0d left)'
                  : `Reopen (${paidMeta?.remainingPaidDays ?? 0}d left)`}
              </span>
            </button>
          )}
          {canRecheck && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => setIsRecheckModalOpen(true)}
              className="px-4 py-2 rounded-md bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-amber-300/80 text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Recheck / Need improvement
            </button>
          )}
        </div>

        {!isDeleted && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => setIsDeleteModalOpen(true)}
              className="px-4 py-2 rounded-md bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Delete post
            </button>
          </div>
        )}
      </div>

      {isRejectModalOpen && (
        <RejectPostModal
          isOpen
          confirmMessage={rejectConfirmMessage}
          isSubmitting={isUpdating}
          onClose={() => setIsRejectModalOpen(false)}
          onConfirm={(reason) => handleConfirmModeration('Rejected', reason, setIsRejectModalOpen)}
        />
      )}

      {isRecheckModalOpen && (
        <ReasonConfirmModal
          isOpen
          tone="warning"
          titleId="recheck-post-modal-title"
          inputId="admin-recheck-reason"
          title="Confirm Recheck / Need Improvement"
          confirmMessage={`${recheckConfirmMessage} The recruiter will be notified with your comment below so they can improve the listing.`}
          presetReasons={RECHECK_PRESET_REASONS}
          fieldLabel="Reason / improvement needed"
          placeholder="Explain to the recruiter what needs improvement (min 5 characters)..."
          submitLabel="Confirm Recheck"
          submittingLabel="Sending..."
          closeAriaLabel="Close recheck confirmation"
          isSubmitting={isUpdating}
          onClose={() => setIsRecheckModalOpen(false)}
          onConfirm={(reason) => handleConfirmModeration('Recheck', reason, setIsRecheckModalOpen)}
        />
      )}

      {isDeleteModalOpen && (
        <DeletePostModal
          isOpen
          confirmMessage={deleteConfirmMessage}
          isSubmitting={isUpdating}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={handleConfirmDelete}
        />
      )}

      <ConfirmModal
        isOpen={isApproveModalOpen}
        onClose={() => setIsApproveModalOpen(false)}
        onConfirm={async () => {
          await handleUpdateStatus('Live');
          setIsApproveModalOpen(false);
        }}
        isLoading={isUpdating}
        variant="success"
        title={`Approve & Publish ${entityLabel}`}
        message={`Are you sure you want to approve and publish this ${entityLabel} live?`}
        confirmLabel="Approve & Live"
      />

      {isReopenModalOpen && (
        <ReopenOpportunityModal
          isOpen
          onClose={() => setIsReopenModalOpen(false)}
          title={paidMeta?.title || `Reopen ${entityLabel}`}
          isPaid={Boolean(paidMeta?.isPaid)}
          isManaged={Boolean(paidMeta?.isManaged)}
          remainingPaidDays={paidMeta?.remainingPaidDays ?? null}
          paidExpiresAt={paidMeta?.paidExpiresAt || null}
          isSubmitting={isUpdating}
          onConfirm={async (newDeadline) => {
            if (isUpdating) return;
            setIsUpdating(true);
            try {
              const deadlineKey =
                entityLabel.toLowerCase() === 'internship'
                  ? 'applicationDeadline'
                  : 'applicationEndDate';
              const saved = await onStatusChange?.(itemId, 'Live', {
                [deadlineKey]: `${newDeadline}T23:59:59`,
              });
              if (saved) {
                setIsReopenModalOpen(false);
                onClose?.();
              }
            } finally {
              setIsUpdating(false);
            }
          }}
        />
      )}
    </>
  );
}
