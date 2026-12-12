import { useState } from 'react';
import DeletePostModal from './DeletePostModal';
import RejectPostModal from './RejectPostModal';

/**
 * Shared footer action bar for admin Job and Internship view modals.
 * Handles in-flight submission locking and Approve / Reject (with reason) / Recheck / Delete actions.
 */
export default function OpportunityModalFooter({
  itemId,
  status,
  isLive,
  entityLabel = 'post',
  expiredMessage = '',
  deleteConfirmMessage,
  rejectConfirmMessage,
  onStatusChange,
  onDeletePost,
  onClose,
}) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);

  const normalizedStatus = String(status || '').trim().toLowerCase();
  const isAlreadyLive =
    Boolean(isLive) ||
    normalizedStatus === 'live' ||
    normalizedStatus === 'approved' ||
    normalizedStatus === 'published';
  const isDeleted = normalizedStatus === 'deleted';
  const isRejected = normalizedStatus === 'rejected';
  const isExpired = normalizedStatus === 'expired';
  const canRecheck = !isDeleted && !isExpired && normalizedStatus !== 'draft';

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

  const handleConfirmReject = async (reason) => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      const saved = await onStatusChange?.(itemId, 'Rejected', { reason });
      if (saved) {
        setIsRejectModalOpen(false);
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
      <div className="shrink-0 p-4 sm:p-5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3 z-10">
        <div className="flex flex-wrap items-center gap-2.5">
          {isExpired && (
            <span
              data-testid="footer-expired-notice"
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold"
            >
              {expiredMessage || `This ${entityLabel} is already expired`}
            </span>
          )}
          {!isAlreadyLive && !isDeleted && !isExpired && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => handleUpdateStatus('Live')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>✓ Approve / Live</span>
            </button>
          )}
          {!isRejected && !isDeleted && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => setIsRejectModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Reject
            </button>
          )}
          {canRecheck && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => handleUpdateStatus('Recheck')}
              className="px-4 py-2 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-amber-200 text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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
              className="px-4 py-2 rounded-lg bg-[#E2E8F0] hover:bg-rose-100 hover:text-rose-700 text-slate-700 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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
          onConfirm={handleConfirmReject}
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
    </>
  );
}
