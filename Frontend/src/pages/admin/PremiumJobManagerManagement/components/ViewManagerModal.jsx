import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import ConfirmModal from "../../../../components/Common_ui/Modal/ConfirmModal";

export default function ViewManagerModal({
  isOpen,
  onClose,
  manager,
  hrAccounts = [],
  onEditManager,
  onBlockManager,
  onDeleteManager,
  onViewHr,
}) {
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // "block" | "delete" | null

  if (!isOpen || !manager) return null;

  const isBlocked = String(manager.status || "").toLowerCase() === "blocked";

  const assignedHrs = hrAccounts.filter(
    (h) =>
      h.assignedManagerId === manager.id ||
      h.assignedManagerId === manager.managerID ||
      (manager._id && h.assignedManagerMongoId === manager._id)
  );
  const assignedCount = assignedHrs.length;

  const handleBlockClick = () => {
    setConfirmAction("block");
  };

  const handleDeleteClick = () => {
    setConfirmAction("delete");
  };

  const handleConfirmAction = async () => {
    if (confirmAction === "block") {
      try {
        setIsActionLoading(true);
        await onBlockManager?.(manager);
      } finally {
        setIsActionLoading(false);
        setConfirmAction(null);
      }
      return;
    }

    if (confirmAction === "delete") {
      try {
        setIsActionLoading(true);
        await onDeleteManager?.(manager);
        setConfirmAction(null);
        onClose();
      } finally {
        setIsActionLoading(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Manager Account Details
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isActionLoading}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 font-['Inter',sans-serif]">
          {/* Section 1: Manager Information Boxes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Manager Name
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                {manager.name || manager.fullName}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Manager ID
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                {manager.id || manager.managerID}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Status
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                  manager.status === "Active" || manager.status === "active"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-600 border border-slate-200"
                }`}
              >
                {manager.status}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Email ID
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900 break-all">
                {manager.email}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Mobile Number
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                {manager.mobile || manager.mobileNumber}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Account Created
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                {manager.accountCreated || "Recently"}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Expiry Date
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                {manager.expiryDate || "No expiry"}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                Last Activity
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                {manager.lastActive || "Active recently"}
              </p>
            </div>
          </div>

          {/* Section 2: Assigned HR Performance */}
          <div>
            <h4 className="text-xs sm:text-[13px] font-bold text-slate-900 mb-3">
              Assigned HR Performance
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                  Assigned HRs
                </span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                  {assignedCount}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                  Total Applications
                </span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                  {manager.totalApplications ?? 0}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                  Applications Today
                </span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                  {manager.today ?? 0}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                  This Month
                </span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                  {manager.thisMonth ?? 0}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                  This Year
                </span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                  {manager.thisYear ?? 0}
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Assigned HR List */}
          <div>
            <h4 className="text-xs sm:text-[13px] font-bold text-slate-900 mb-2">
              Assigned HR Recruiter Accounts ({assignedCount})
            </h4>

            {assignedCount === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-500 text-center">
                No HR recruiter accounts currently assigned to this manager.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {assignedHrs.map((hr) => (
                  <div
                    key={hr.id || hr.recruiterId}
                    className="p-3 rounded-xl border border-slate-100 flex items-center justify-between hover:bg-slate-50/70 transition-colors"
                  >
                    <div>
                      <h5 className="text-xs sm:text-[13px] font-bold text-slate-900">
                        {hr.name}
                      </h5>
                      <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                        {hr.id} · {hr.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewHr?.(hr)}
                      className="text-blue-600 hover:text-blue-800 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      View HR
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-2.5 bg-white">
          <button
            type="button"
            onClick={onClose}
            disabled={isActionLoading}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isActionLoading}
            onClick={() => {
              onClose();
              onEditManager?.(manager);
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            Edit
          </button>
          <button
            type="button"
            disabled={isActionLoading}
            onClick={handleBlockClick}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isActionLoading && <Loader2 size={12} className="animate-spin" />}
            <span>{manager.status === "Active" || manager.status === "active" ? "Block" : "Unblock"}</span>
          </button>
          <button
            type="button"
            disabled={isActionLoading}
            onClick={handleDeleteClick}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isActionLoading && <Loader2 size={12} className="animate-spin" />}
            <span>Delete</span>
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
        isLoading={isActionLoading}
        variant={confirmAction === "delete" ? "danger" : isBlocked ? "primary" : "warning"}
        title={
          confirmAction === "delete"
            ? "Delete Manager Account"
            : isBlocked
            ? "Unblock Manager Account"
            : "Block Manager Account"
        }
        message={
          confirmAction === "delete"
            ? `Are you sure you want to delete manager ${manager.name || manager.fullName}? This will unassign all their assigned HR accounts.`
            : isBlocked
            ? `Are you sure you want to unblock ${manager.name || manager.fullName}?`
            : `Are you sure you want to block ${manager.name || manager.fullName}?`
        }
        confirmLabel={
          confirmAction === "delete"
            ? "Delete Manager"
            : isBlocked
            ? "Unblock"
            : "Block"
        }
      />
    </div>
  );
}
