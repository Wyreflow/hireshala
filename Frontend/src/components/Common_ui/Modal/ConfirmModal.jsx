import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const VARIANT_STYLES = {
  danger: {
    icon: AlertTriangle,
    iconBox: "bg-rose-50 text-rose-600",
    confirmBtn: "bg-rose-600 hover:bg-rose-700 text-white",
  },
  warning: {
    icon: AlertTriangle,
    iconBox: "bg-amber-50 text-amber-600",
    confirmBtn: "bg-amber-600 hover:bg-amber-700 text-white",
  },
  success: {
    icon: CheckCircle2,
    iconBox: "bg-emerald-50 text-emerald-600",
    confirmBtn: "bg-emerald-600 hover:bg-emerald-700 text-white",
  },
  info: {
    icon: Info,
    iconBox: "bg-blue-50 text-blue-600",
    confirmBtn: "bg-[#0046BD] hover:bg-[#003796] text-white",
  },
  primary: {
    icon: CheckCircle2,
    iconBox: "bg-blue-50 text-blue-600",
    confirmBtn: "bg-[#0046BD] hover:bg-[#003796] text-white",
  },
};

/**
 * Universal confirmation modal shared across HireShala (Admin, Recruiter, Candidate).
 */
export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  children,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "primary",
  isLoading = false,
  maxWidth = "max-w-md",
}) {
  const [submitting, setSubmitting] = useState(false);
  const busy = isLoading || submitting;
  const theme = VARIANT_STYLES[variant] || VARIANT_STYLES.primary;
  const Icon = theme.icon;

  useEffect(() => {
    if (!isOpen || !onClose || busy) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, busy]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (busy || !onConfirm) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 animate-in fade-in duration-150 font-['Inter',sans-serif]"
    >
      <button
        type="button"
        aria-label="Close modal"
        disabled={busy}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs cursor-default"
      />
      <div
        className={`relative z-10 bg-white rounded-2xl shadow-xl border border-slate-100 w-full ${maxWidth} max-h-[90vh] overflow-hidden flex flex-col`}
      >
        {/* Header */}
        <div className="p-5 pb-4 flex items-start justify-between gap-3 border-b border-slate-100 min-w-0 shrink-0">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${theme.iconBox}`}
            >
              <Icon className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-slate-800 leading-snug mt-1 min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            aria-label="Close modal"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 text-sm text-slate-600 leading-relaxed min-w-0 max-h-[65vh] overflow-y-auto overflow-x-hidden break-words [overflow-wrap:anywhere]">
          {children ?? <p className="break-words [overflow-wrap:anywhere]">{message}</p>}
        </div>

        {/* Footer */}
        <div className="p-4 px-5 border-t border-slate-100 flex items-center justify-end gap-2.5 bg-slate-50/40 min-w-0 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${theme.confirmBtn}`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
