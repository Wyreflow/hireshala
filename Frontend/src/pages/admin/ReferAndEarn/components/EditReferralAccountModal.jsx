import { useState } from "react";
import toast from "react-hot-toast";
import { Info, Pencil } from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import {
  formatINR,
  getApprovedReferralCount,
  getEarnedCommission,
  getRemainingCommission,
} from "../utils/referEarnUtils";

export default function EditReferralAccountModal({
  isOpen,
  onClose,
  account,
  onSave,
}) {
  const [prevId, setPrevId] = useState(account?.id || null);
  const [type, setType] = useState(account?.type || "Fixed");
  const [value, setValue] = useState(account?.value ?? 1000);
  const [status, setStatus] = useState(account?.status || "Active");

  if ((account?.id || null) !== prevId) {
    setPrevId(account?.id || null);
    setType(account?.type || "Fixed");
    setValue(account?.value ?? 1000);
    setStatus(account?.status || "Active");
  }

  if (!isOpen || !account) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const numericVal = Number(value);
    if (
      Number.isNaN(numericVal) ||
      numericVal <= 0 ||
      (type === "Percentage" && numericVal > 100)
    ) {
      toast.error(
        type === "Percentage"
          ? "Enter a valid commission percentage between 0.01 and 100."
          : "Enter a valid commission amount greater than 0."
      );
      return;
    }

    onSave(account.id, {
      type,
      value: numericVal,
      status,
    });
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={Pencil}
      title="Edit Referral Account"
      subtitle="Update candidate referral commission configuration and account status."
      maxWidth="max-w-2xl"
      footer={
        <div className="flex items-center justify-end gap-2.5 w-full">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-referral-account-form"
            className="h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold transition cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      }
    >
      <form
        id="edit-referral-account-form"
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-[#EFF5FF]/80 px-3.5 py-2.5 text-xs text-[#1E40AF]">
          <Info className="w-4 h-4 text-[#005DF6] shrink-0 mt-0.5" />
          <span>
            Candidate identity and enrollment information are read-only. Update
            commission and account status below.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="edit-ref-name"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Candidate Name
            </label>
            <input
              id="edit-ref-name"
              type="text"
              value={account.name}
              disabled
              className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500 cursor-not-allowed"
            />
          </div>
          <div>
            <label
              htmlFor="edit-ref-hireshala-id"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Hireshala ID
            </label>
            <input
              id="edit-ref-hireshala-id"
              type="text"
              value={account.hireshalaId}
              disabled
              className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono font-medium text-slate-500 cursor-not-allowed"
            />
          </div>
          <div>
            <label
              htmlFor="edit-ref-code"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Referral Code
            </label>
            <input
              id="edit-ref-code"
              type="text"
              value={account.code}
              disabled
              className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono font-semibold text-[#005DF6] cursor-not-allowed"
            />
          </div>
          <div>
            <label
              htmlFor="edit-ref-program"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Enrolled Program
            </label>
            <input
              id="edit-ref-program"
              type="text"
              value={account.program}
              disabled
              className="w-full h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500 cursor-not-allowed"
            />
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-100">
            Commission Configuration
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="edit-ref-type"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Commission Type
              </label>
              <select
                id="edit-ref-type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
              >
                <option value="Fixed">Fixed Amount (₹)</option>
                <option value="Percentage">Percentage (%)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-ref-value"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Commission Value
              </label>
              <input
                id="edit-ref-value"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="edit-ref-status"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Account Status
              </label>
              <select
                id="edit-ref-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6]"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-100">
            Account Summary
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <span className="block text-[11px] text-slate-500">
                Total Referrals
              </span>
              <strong className="mt-1 block text-lg font-bold text-slate-900 tabular-nums">
                {getApprovedReferralCount(account)}
              </strong>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <span className="block text-[11px] text-slate-500">
                Total Earned
              </span>
              <strong className="mt-1 block text-lg font-bold text-emerald-700 tabular-nums">
                {formatINR(getEarnedCommission(account))}
              </strong>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <span className="block text-[11px] text-slate-500">
                Remaining
              </span>
              <strong className="mt-1 block text-lg font-bold text-[#005DF6] tabular-nums">
                {formatINR(getRemainingCommission(account))}
              </strong>
            </div>
          </div>
        </div>
      </form>
    </AdminModal>
  );
}
