import { useState } from "react";
import { X, ChevronDown, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";

const JOINING_STATUS_OPTIONS = [
  { label: "Joining Pending", value: "JOINING_PENDING" },
  { label: "Offer Accepted", value: "OFFER_ACCEPTED" },
  { label: "Joined", value: "JOINED" },
  { label: "Not Joined", value: "NOT_JOINED" },
  { label: "Offer Declined", value: "OFFER_DECLINED" },
];

const displayToStatusCode = (value) => {
  const key = String(value || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
  const map = {
    joining_pending: "JOINING_PENDING",
    offer_accepted: "OFFER_ACCEPTED",
    joined: "JOINED",
    not_joined: "NOT_JOINED",
    offer_declined: "OFFER_DECLINED",
  };
  if (map[key]) return map[key];
  if (JOINING_STATUS_OPTIONS.some((o) => o.value === value)) return value;
  return "JOINING_PENDING";
};

const JoiningModal = ({ isOpen, onClose, candidate, onConfirmJoining }) => {
  const [prevCandidateId, setPrevCandidateId] = useState(candidate?.id || candidate?.applicationId);
  const [joiningStatus, setJoiningStatus] = useState(() =>
    candidate ? displayToStatusCode(candidate.joiningStatus || candidate.status) : "JOINING_PENDING"
  );
  const [joiningDate, setJoiningDate] = useState(() =>
    candidate?.joiningDate || new Date().toISOString().split("T")[0]
  );
  const [workMode, setWorkMode] = useState(() => candidate?.workMode || "In-Office");
  const [notes, setNotes] = useState(() => candidate?.notes || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const currentCandidateId = candidate?.id || candidate?.applicationId;
  if (currentCandidateId !== prevCandidateId) {
    setPrevCandidateId(currentCandidateId);
    setJoiningStatus(displayToStatusCode(candidate?.joiningStatus || candidate?.status));
    setJoiningDate(candidate?.joiningDate || new Date().toISOString().split("T")[0]);
    setWorkMode(candidate?.workMode || "In-Office");
    setNotes(candidate?.notes || "");
    setIsSubmitting(false);
    setShowConfirm(false);
  }

  if (!isOpen || !candidate) return null;

  const selectedStatusLabel =
    JOINING_STATUS_OPTIONS.find((opt) => opt.value === joiningStatus)?.label ||
    joiningStatus;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!onConfirmJoining) {
      toast.error("No confirmation handler provided");
      return;
    }
    setShowConfirm(true);
  };

  const handleConfirmSubmit = async () => {
    if (!onConfirmJoining) return;
    setIsSubmitting(true);
    try {
      await onConfirmJoining(candidate, {
        joiningStatus,
        joiningDate,
        workMode,
        notes,
      });
      setShowConfirm(false);
    } finally {
      setIsSubmitting(false);
    }
    // Parent closes the modal on success; on failure it stays open.
  };

  const candidateInitial = candidate?.name
    ? candidate.name.trim().charAt(0).toUpperCase()
    : "C";

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col border border-slate-200/80 shadow-xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 min-w-0 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-slate-900 break-words [overflow-wrap:anywhere]">
              Update Candidate Status
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 break-words [overflow-wrap:anywhere]">
              Update candidate post-hiring and onboarding status
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 min-w-0 overflow-y-auto overflow-x-hidden break-words [overflow-wrap:anywhere]">
          {/* Candidate Card Summary matching user screenshot */}
          <div className="flex items-center gap-3 p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 min-w-0">
            <div className="w-11 h-11 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center text-lg shrink-0">
              {candidateInitial}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 break-words [overflow-wrap:anywhere]">
                {candidate.name}
              </h4>
              <p className="text-xs text-slate-500 break-words [overflow-wrap:anywhere]">
                {candidate.role || "—"}
              </p>
            </div>
          </div>

          {/* JOINING STATUS Dropdown matching screenshot */}
          <div>
            <label htmlFor="joining-status-select" className="block text-[11px] font-bold text-slate-700 tracking-wider uppercase mb-1.5">
              JOINING STATUS
            </label>
            <div className="relative">
              <select
                id="joining-status-select"
                value={joiningStatus}
                onChange={(e) => setJoiningStatus(e.target.value)}
                className="w-full h-10 px-3.5 pr-9 text-xs sm:text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 appearance-none cursor-pointer transition-colors"
              >
                {JOINING_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Expected Joining Date */}
         

          {/* Work Mode */}
          

          {/* Onboarding Notes */}
         

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <CheckCircle2 size={13} />
              <span>{isSubmitting ? "Updating..." : "Update Status"}</span>
            </button>
          </div>
        </form>
      </div>
      <ConfirmModal
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={handleConfirmSubmit}
        isLoading={isSubmitting}
        title="Confirm Status Update"
        message={`Are you sure you want to update ${candidate?.name || "this candidate"}'s status to ${selectedStatusLabel}?`}
        confirmLabel="Yes, Update"
      />
    </div>
  );
};

export default JoiningModal;
