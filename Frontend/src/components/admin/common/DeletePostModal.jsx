import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

const PRESET_REASONS = [
  'Fake or misleading listing details',
  'Duplicate opportunity posting',
  'Violates HireShala platform guidelines',
  'Position already filled or expired',
];

const MIN_REASON_LENGTH = 5;
const MAX_REASON_LENGTH = 500;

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
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const trimmed = reason.trim();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (trimmed.length < MIN_REASON_LENGTH) {
      setError(`Please enter a clear reason (at least ${MIN_REASON_LENGTH} characters).`);
      return;
    }
    setError('');
    await onConfirm?.(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-post-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle size={16} />
            </span>
            <h3 id="delete-post-modal-title" className="text-base font-bold text-slate-900">
              Confirm Delete Post
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close delete confirmation"
            className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {confirmMessage} It will be removed immediately from the Student Portal and shown to
            the recruiter with your reason below.
          </p>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-500 block">
              Quick reasons
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setReason(preset);
                    setError('');
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200/80 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-delete-reason"
              className="text-xs font-semibold text-slate-800 block"
            >
              Reason for deletion <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="admin-delete-reason"
              rows={3}
              maxLength={MAX_REASON_LENGTH}
              value={reason}
              disabled={isSubmitting}
              onChange={(e) => {
                setReason(e.target.value);
                if (error && e.target.value.trim().length >= MIN_REASON_LENGTH) {
                  setError('');
                }
              }}
              placeholder="Explain to the recruiter why this post is being deleted..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15 resize-none"
            />
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-rose-600">{error}</span>
              <span className="text-slate-400 ml-auto">
                {reason.length}/{MAX_REASON_LENGTH}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || trimmed.length < MIN_REASON_LENGTH}
              className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
