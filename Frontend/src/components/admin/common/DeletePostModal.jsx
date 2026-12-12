import ReasonConfirmModal from './ReasonConfirmModal';

const PRESET_REASONS = [
  'Fake or misleading listing details',
  'Duplicate opportunity posting',
  'Violates HireShala platform guidelines',
  'Position already filled or expired',
];

/**
 * Confirmation modal asking Admin permission and a mandatory reason before
 * soft-deleting a posted job or internship.
 */
export default function DeletePostModal({
  isOpen,
  confirmMessage = 'Are you sure you want to delete this post?',
  isSubmitting = false,
  onClose,
  onConfirm,
}) {
  return (
    <ReasonConfirmModal
      isOpen={isOpen}
      titleId="delete-post-modal-title"
      inputId="admin-delete-reason"
      title="Confirm Delete Post"
      confirmMessage={`${confirmMessage} It will be removed immediately from the Student Portal and shown to the recruiter with your reason below.`}
      presetReasons={PRESET_REASONS}
      fieldLabel="Reason for deletion"
      placeholder="Explain to the recruiter why this post is being deleted..."
      submitLabel="Confirm Delete"
      submittingLabel="Deleting..."
      closeAriaLabel="Close delete confirmation"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
