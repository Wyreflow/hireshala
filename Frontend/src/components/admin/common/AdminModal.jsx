import React, { memo, useEffect } from "react";
import { X } from "lucide-react";

function AdminModalComponent({
  isOpen,
  onClose,
  title,
  subtitle,
  icon: Icon,
  headerSlot,
  maxWidth = "max-w-lg",
  children,
  footer,
  className = "",
  headerClassName = "p-5 pb-4 flex items-start justify-between gap-3 border-b border-slate-100",
  bodyClassName = "p-5 overflow-y-auto space-y-4 min-w-0 break-words [overflow-wrap:anywhere]",
  footerClassName = "p-4 px-5 border-t border-slate-100 flex items-center justify-end gap-2.5 bg-slate-50/40",
  closeLabel = "Close modal",
}) {
  useEffect(() => {
    if (!isOpen || !onClose) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150 font-['Inter',sans-serif]"
    >
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs cursor-default"
      />
      <div
        className={`relative z-10 bg-white rounded-2xl shadow-xl border border-slate-100 w-full ${maxWidth} overflow-hidden max-h-[90vh] flex flex-col ${className}`}
      >
        {/* Modal Header */}
        <div className={`min-w-0 shrink-0 ${headerClassName}`}>
          {headerSlot ?? (
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {Icon && (
                <div className="w-9 h-9 rounded-lg bg-blue-50/80 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                  {React.isValidElement(Icon) ? Icon : <Icon className="w-4 h-4" />}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-slate-800 leading-snug break-words [overflow-wrap:anywhere]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-xs text-slate-400 font-light mt-0.5 break-words [overflow-wrap:anywhere]">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label={closeLabel}
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className={`min-w-0 break-words [overflow-wrap:anywhere] overflow-x-hidden ${bodyClassName}`}>{children}</div>

        {/* Modal Footer */}
        {footer && <div className={`min-w-0 shrink-0 ${footerClassName}`}>{footer}</div>}
      </div>
    </div>
  );
}

const AdminModal = memo(AdminModalComponent);
export default AdminModal;
