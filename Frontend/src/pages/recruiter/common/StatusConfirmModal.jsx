import { memo, useEffect } from "react";
import {
  X,
  CheckCircle,
  XCircle,
  UserCheck,
  Clock,
  AlertCircle,
  ArrowRight,
  Sparkles,
} from "lucide-react";

const STATUS_CONFIGS = {
  SHORTLISTED: {
    icon: UserCheck,
    title: "Shortlist Candidate",
    confirmText: "Yes, Shortlist",
    badgeLabel: "Shortlisted",
    gradient: "from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700",
    shadowColor: "shadow-blue-500/25",
    iconBg: "bg-blue-50 text-blue-600 ring-8 ring-blue-50/70",
    statusBadge: "bg-amber-50 text-amber-700 border-amber-200/80",
    infoBg: "bg-blue-50/60 border-blue-100 text-blue-800",
    description:
      "This candidate will be moved to the shortlisted pool for interview scheduling and next rounds.",
  },
  ACCEPTED: {
    icon: CheckCircle,
    title: "Select Candidate",
    confirmText: "Yes, Select Candidate",
    badgeLabel: "Selected",
    gradient: "from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700",
    shadowColor: "shadow-emerald-500/25",
    iconBg: "bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/70",
    statusBadge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    infoBg: "bg-emerald-50/60 border-emerald-100 text-emerald-800",
    description:
      "Great choice! The candidate will be marked as Selected and moved to your Selected Candidates list.",
  },
  REJECTED: {
    icon: XCircle,
    title: "Reject Candidate",
    confirmText: "Yes, Reject Candidate",
    badgeLabel: "Rejected",
    gradient: "from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700",
    shadowColor: "shadow-rose-500/25",
    iconBg: "bg-rose-50 text-rose-600 ring-8 ring-rose-50/70",
    statusBadge: "bg-rose-50 text-rose-700 border-rose-200/80",
    infoBg: "bg-rose-50/60 border-rose-100 text-rose-800",
    description:
      "This application will be marked as rejected. The candidate record will be updated accordingly.",
  },
  UNDER_REVIEW: {
    icon: Clock,
    title: "Mark Under Review",
    confirmText: "Yes, Mark Under Review",
    badgeLabel: "Under Review",
    gradient: "from-purple-600 to-violet-600 hover:from-purple-700 hover:to-violet-700",
    shadowColor: "shadow-purple-500/25",
    iconBg: "bg-purple-50 text-purple-600 ring-8 ring-purple-50/70",
    statusBadge: "bg-purple-50 text-purple-700 border-purple-200/80",
    infoBg: "bg-purple-50/60 border-purple-100 text-purple-800",
    description:
      "Candidate profile will be marked as Under Review to signify screening is in progress.",
  },
  PENDING_INTERVIEW: {
    icon: Clock,
    title: "Mark Pending Interview",
    confirmText: "Yes, Mark Pending Interview",
    badgeLabel: "Pending Interview",
    gradient: "from-purple-600 to-violet-600 hover:from-purple-700 hover:to-violet-700",
    shadowColor: "shadow-purple-500/25",
    iconBg: "bg-purple-50 text-purple-600 ring-8 ring-purple-50/70",
    statusBadge: "bg-purple-50 text-purple-700 border-purple-200/80",
    infoBg: "bg-purple-50/60 border-purple-100 text-purple-800",
    description:
      "Candidate profile will be marked as Pending Interview to signify interview scheduling is in progress.",
  },
};

STATUS_CONFIGS.SELECTED = STATUS_CONFIGS.ACCEPTED;

const StatusConfirmModal = ({
  isOpen,
  candidate,
  statusCode,
  statusLabel,
  onClose,
  onConfirm,
  isLoading = false,
}) => {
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

  if (!isOpen || !candidate) return null;

  const key = (statusCode || statusLabel || "").toUpperCase().replace(/[\s-]+/g, "_");
  const config = STATUS_CONFIGS[key] || {
    icon: AlertCircle,
    title: `Update to ${statusLabel || "New Status"}`,
    confirmText: "Yes, Confirm",
    badgeLabel: statusLabel || "Updated",
    gradient: "from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700",
    shadowColor: "shadow-blue-500/25",
    iconBg: "bg-blue-50 text-blue-600 ring-8 ring-blue-50/70",
    statusBadge: "bg-blue-50 text-blue-700 border-blue-200/80",
    infoBg: "bg-blue-50/60 border-blue-100 text-blue-800",
    description: `Are you sure you want to update candidate status to ${statusLabel}?`,
  };

  const Icon = config.icon;
  const candidateInitial = candidate?.name ? candidate.name.trim().charAt(0).toUpperCase() : "C";
  const currentStatusDisplay = candidate.joiningStatus || candidate.status || "Applied";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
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
        {/* Top Header Card */}
        <div className="relative px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between">
          <div className="flex items-center gap-3.5">
            <div className={`w-11 h-11 rounded-2xl ${config.iconBg} flex items-center justify-center shrink-0 transition-transform`}>
              <Icon size={20} strokeWidth={2.2} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Confirmation
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Action Required
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {config.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="p-1.5 -mr-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 min-w-0 max-h-[70vh] overflow-y-auto overflow-x-hidden break-words [overflow-wrap:anywhere]">
          {/* Candidate Card Chip */}
          <div className="relative overflow-hidden p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 shadow-2xs min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-base flex items-center justify-center shrink-0 shadow-xs">
                {candidateInitial}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <h4 className="text-sm sm:text-base font-bold text-slate-900 min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    {candidate.name}
                  </h4>
                  {candidate.experience && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border border-slate-200/80 text-slate-600 shrink-0">
                      {candidate.experience}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-500 truncate">
                  <span className="truncate">{candidate.role || "—"}</span>
                  {candidate.department && (
                    <>
                      <span className="text-slate-300">•</span>
                      <span className="truncate">{candidate.department}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Status Transition Visual Banner */}
            <div className="mt-3 pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">Current:</span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium text-[11px]">
                  {currentStatusDisplay}
                </span>
              </div>
              <ArrowRight size={13} className="text-slate-400" />
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">New:</span>
                <span className={`px-2 py-0.5 rounded-md font-semibold text-[11px] border shadow-2xs ${config.statusBadge}`}>
                  {config.badgeLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Context / Informative Box */}
          <div className={`p-3 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 min-w-0 ${config.infoBg}`}>
            <Sparkles size={15} className="shrink-0 mt-0.5 opacity-80" />
            <p className="flex-1 min-w-0 break-words [overflow-wrap:anywhere]">{config.description}</p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-slate-50/70 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all cursor-pointer shadow-2xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`inline-flex items-center gap-1.5 px-4.5 py-2 text-xs font-semibold rounded-xl text-white bg-gradient-to-r ${config.gradient} shadow-sm ${config.shadowColor} hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer`}
          >
            <Icon size={13} strokeWidth={2.4} />
            <span>{config.confirmText}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default memo(StatusConfirmModal);
