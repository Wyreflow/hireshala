import { memo, useEffect } from "react";
import {
  X,
  Edit3,
  AlertTriangle,
  RotateCcw,
  Trash2,
  Info,
  CheckCircle2,
  Loader2,
} from "lucide-react";

// Predefined dynamic configuration presets
const PRESET_CONFIGS = {
  edit: {
    icon: Edit3,
    iconColor: "text-[#1E40AF]",
    iconBgColor: "bg-blue-50",
    title: "Edit Opportunity",
    confirmText: "Yes, Edit",
    loadingText: "Redirecting...",
    confirmButtonClass: "bg-blue-600 hover:bg-blue-700",
    renderMessage: (name) => (
      <p>
        Are you sure you want to edit{" "}
        <strong className="text-gray-900">"{name}"</strong>? You will be
        redirected to the edit form.
      </p>
    ),
  },
  close: {
    icon: AlertTriangle,
    iconColor: "text-[#F59E0B]",
    iconBgColor: "bg-amber-50",
    title: "Close Opportunity",
    confirmText: "Yes, Close",
    loadingText: "Closing...",
    confirmButtonClass: "bg-[#F59E0B] hover:bg-[#D97706]",
    renderMessage: (name) => (
      <p>
        Are you sure you want to close{" "}
        <strong className="text-gray-900">"{name}"</strong>? Once closed,
        candidates will no longer be able to submit new applications for this
        position.
      </p>
    ),
  },
  reopen: {
    icon: RotateCcw,
    iconColor: "text-[#059669]",
    iconBgColor: "bg-emerald-50",
    title: "ReOpen Opportunity",
    confirmText: "Yes, ReOpen",
    loadingText: "Reopening...",
    confirmButtonClass: "bg-[#059669] hover:bg-[#047857]",
    renderMessage: (name) => (
      <p>
        Are you sure you want to reopen{" "}
        <strong className="text-gray-900">"{name}"</strong>? It will become
        active again and candidates will be able to apply.
      </p>
    ),
  },
  delete: {
    icon: Trash2,
    iconColor: "text-[#DC2626]",
    iconBgColor: "bg-red-50",
    title: "Delete Opportunity",
    confirmText: "Yes, Delete",
    loadingText: "Deleting...",
    confirmButtonClass: "bg-[#DC2626] hover:bg-[#B91C1C]",
    renderMessage: (name) => (
      <p>
        Are you sure you want to delete{" "}
        <strong className="text-gray-900">"{name}"</strong>? This action cannot
        be undone and will permanently remove this opportunity.
      </p>
    ),
  },
  info: {
    icon: Info,
    iconColor: "text-blue-600",
    iconBgColor: "bg-blue-50",
    title: "Information",
    confirmText: "Continue",
    loadingText: "Processing...",
    confirmButtonClass: "bg-blue-600 hover:bg-blue-700",
    renderMessage: (name) => <p>Are you sure you want to proceed with {name}?</p>,
  },
  success: {
    icon: CheckCircle2,
    iconColor: "text-emerald-600",
    iconBgColor: "bg-emerald-50",
    title: "Success",
    confirmText: "Done",
    loadingText: "Processing...",
    confirmButtonClass: "bg-emerald-600 hover:bg-emerald-700",
    renderMessage: (name) => <p>Action completed for {name}.</p>,
  },
};

const ConfirmationModal = ({
  isOpen,
  type = "info", // "edit" | "close" | "reopen" | "delete" | "info" | "success"
  itemName = "Opportunity",
  title,
  message,
  children,
  confirmText,
  cancelText = "Cancel",
  loadingText,
  isLoading = false,
  icon: CustomIcon,
  iconBgColor,
  iconColor,
  confirmButtonClass,
  confirmButtonStyle,
  onClose,
  onConfirm,
}) => {
  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isLoading) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  // Resolve config from type preset with custom prop overrides
  const preset = PRESET_CONFIGS[type] || PRESET_CONFIGS.info;
  const ModalIcon = CustomIcon || preset.icon;
  const resolvedTitle = title || preset.title;
  const resolvedIconColor = iconColor || preset.iconColor;
  const resolvedIconBgColor = iconBgColor || preset.iconBgColor;
  const resolvedConfirmText = confirmText || preset.confirmText;
  const resolvedLoadingText = loadingText || preset.loadingText;
  const resolvedButtonClass = confirmButtonClass || preset.confirmButtonClass || "";
  const resolvedButtonStyle = confirmButtonStyle || preset.confirmButtonStyle;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <button
        type="button"
        aria-label="Close modal"
        disabled={isLoading}
        onClick={() => {
          if (!isLoading) {
            onClose?.();
          }
        }}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-2xl max-w-md w-full border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="relative px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div
              className={`w-11 h-11 rounded-2xl ${resolvedIconBgColor} ${resolvedIconColor} ring-8 ring-slate-100/70 flex items-center justify-center shrink-0`}
            >
              <ModalIcon size={20} strokeWidth={2.2} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Confirmation
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Opportunity
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug break-words [overflow-wrap:anywhere]">
                {resolvedTitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="p-1.5 -mr-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-3.5 min-w-0 max-h-[65vh] overflow-y-auto overflow-x-hidden break-words [overflow-wrap:anywhere]">
          {itemName && (
            <div className="p-3 bg-slate-50/90 rounded-xl border border-slate-200/80 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                Target Listing
              </span>
              <p className="text-sm font-bold text-slate-900 break-words [overflow-wrap:anywhere]">
                {itemName}
              </p>
            </div>
          )}

          <div className="text-xs sm:text-sm text-slate-600 leading-relaxed min-w-0 break-words [overflow-wrap:anywhere]">
            {children || message || (preset.renderMessage && preset.renderMessage(itemName))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-slate-50/70 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-all cursor-pointer shadow-2xs"
          >
            {cancelText}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4.5 py-2 rounded-xl text-xs font-semibold text-white transition-all hover:opacity-95 active:scale-[0.99] cursor-pointer shadow-sm flex items-center gap-2 ${resolvedButtonClass}`}
            style={resolvedButtonStyle}
          >
            {isLoading && <Loader2 size={14} className="animate-spin" />}
            {isLoading ? resolvedLoadingText : resolvedConfirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default memo(ConfirmationModal);
