import ReasonConfirmModal from './ReasonConfirmModal';

const REJECT_PRESET_REASONS = [
  'Incomplete or unclear opportunity details',
  'Compensation or stipend details missing',
  'Unverified company or contact details',
  'Violates HireShala platform guidelines',
];

/**
 * Confirmation modal requiring Admin to provide a mandatory rejection comment
 * (5-500 chars) before marking a posted job or internship as REJECTED.
 */
export default function RejectPostModal({
  isOpen,
  confirmMessage = 'Are you sure you want to reject this post?',
  isSubmitting = false,
  onClose,
  onConfirm,
}) {
  return (
    <ReasonConfirmModal
      isOpen={isOpen}
      titleId="reject-post-modal-title"
      inputId="admin-reject-reason"
      title="Confirm Reject Post"
      confirmMessage={`${confirmMessage} The recruiter will be notified with your comment below so they can review what went wrong.`}
      presetReasons={REJECT_PRESET_REASONS}
      fieldLabel="Reason for rejection"
      placeholder="Explain to the recruiter why this post is being rejected (min 5 characters)..."
      submitLabel="Confirm Reject"
      submittingLabel="Rejecting..."
      closeAriaLabel="Close reject confirmation"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
