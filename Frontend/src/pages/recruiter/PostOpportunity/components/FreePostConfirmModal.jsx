import { useEffect } from "react";
import { X, ShieldCheck, CheckCircle2, Loader2 } from "lucide-react";

/**
 * FreePostConfirmModal — Enterprise confirmation dialog before publishing
 * a Job or Internship using the recruiter's Free Plan allowance.
 */
const FreePostConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  opportunityType = "job",
  opportunityTitle = "",
  remainingCount,
  isSubmitting = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const isJob = String(opportunityType).toLowerCase().includes("job");
  const typeLabel = isJob ? "Job" : "Internship";
  const displayTitle = opportunityTitle?.trim() || `Untitled ${typeLabel}`;
  const hasRemaining = typeof remainingCount === "number" && remainingCount >= 0;
  const remainingAfter = hasRemaining ? Math.max(0, remainingCount - 1) : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150 font-inter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="free-post-confirm-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close confirmation modal"
        disabled={isSubmitting}
        onClick={() => {
          if (!isSubmitting) onClose?.();
        }}
        className="absolute inset-0 w-full h-full bg-transparent border-0 p-0 cursor-default"
      />

      {/* Modal Card */}
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#1D61E7] ring-8 ring-slate-100/70 flex items-center justify-center shrink-0">
              <ShieldCheck size={20} strokeWidth={2.2} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#1D61E7]">
                  Confirm Publication
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Free Plan
                </span>
              </div>
              <h3
                id="free-post-confirm-title"
                className="text-base sm:text-lg font-bold text-slate-900 leading-snug"
              >
                Confirm Free {typeLabel} Posting
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close confirmation dialog"
            className="p-1.5 -mr-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="p-3.5 bg-slate-50/90 rounded-xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {typeLabel} Title
              </span>
              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/70">
                Free Plan (₹0)
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900 break-words">
              {displayTitle}
            </p>
            {hasRemaining && (
              <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                1 free post will be used from your monthly allowance (
                <span className="font-semibold text-slate-700">
                  {remainingAfter} remaining
                </span>{" "}
                after posting).
              </p>
            )}
          </div>

          <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
            Are you sure you want to publish this {typeLabel.toLowerCase()} using your{" "}
            <span className="font-semibold text-slate-800">Free Plan</span>? Once
            confirmed, it will be submitted for review before going live.
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            Go Back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="h-9 px-4 rounded-lg bg-[#1D61E7] hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Submitting...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                <span>Confirm &amp; Post {typeLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FreePostConfirmModal;
