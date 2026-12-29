import { useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { AdminModal, AdminSelect } from "../../../../components/admin/common";
import {
  TRANSFER_MODE_OPTIONS,
  formatRupees,
  getLocalDateToday,
} from "../utils/brokerVoucherHelpers";

const inputCls =
  "w-full h-10 px-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-400";
const labelCls = "block text-xs font-semibold text-slate-700 mb-1";
const errCls = "text-[11px] font-medium text-rose-600 mt-1";

const buildTransferForm = (broker) => ({
  amount: "",
  date: getLocalDateToday(),
  bank: broker?.bankName || "",
  holder: broker?.accountHolder || "",
  account: broker?.accountNumber || "",
  ifsc: broker?.ifsc || "",
  mode: "NEFT",
  txn: "",
  remarks: "",
});

function BrokerTransferModalContent({
  onClose,
  broker,
  canEdit = false,
  onSubmitTransfer,
  isSubmitting = false,
}) {
  const [form, setForm] = useState(() => buildTransferForm(broker));
  const [errors, setErrors] = useState({});

  const earned = Number(broker.totalCommission || 0);
  const paid = Number(broker.transferredAmount || 0);
  const pending = Math.max(0, earned - paid);
  const transfers = Array.isArray(broker.transfers)
    ? [...broker.transfers].reverse()
    : [];

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));
  };

  const validate = () => {
    const next = {};
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > pending) {
      next.amount = `Enter a valid amount not exceeding pending commission of ${formatRupees(pending)}.`;
    }
    if (!form.date) {
      next.date = "Select transfer date.";
    }
    if (form.bank.trim().length < 2) {
      next.bank = "Enter bank name.";
    }
    if (form.holder.trim().length < 2) {
      next.holder = "Enter beneficiary / account holder name.";
    }
    const normalizedTxn = form.txn.trim().toLowerCase();
    if (!normalizedTxn) {
      next.txn = "Enter transaction ID / UTR.";
    } else if (
      (broker.transfers || []).some(
        (t) => String(t?.txn || "").trim().toLowerCase() === normalizedTxn
      )
    ) {
      next.txn =
        "This transaction ID / UTR is already recorded for this broker.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!canEdit || isSubmitting || pending <= 0 || !validate()) return;

    await onSubmitTransfer?.(broker.id, {
      amount: Number(form.amount),
      date: form.date,
      bank: form.bank.trim(),
      holder: form.holder.trim(),
      account: form.account.trim(),
      ifsc: form.ifsc.trim().toUpperCase(),
      mode: form.mode,
      txn: form.txn.trim(),
      remarks: form.remarks.trim(),
    });
  };

  return (
    <AdminModal
      isOpen
      onClose={onClose}
      icon={ArrowRightLeft}
      title="Transfer History & Payments"
      subtitle={`${broker.name} • ${broker.code} • Earned ${formatRupees(earned)} • Paid ${formatRupees(paid)} • Pending ${formatRupees(pending)}`}
      maxWidth="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            {canEdit ? "Cancel" : "Close"}
          </button>
          {canEdit && (
            <button
              type="submit"
              form="broker-transfer-form"
              disabled={isSubmitting || pending <= 0}
              className="h-9 px-5 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Saving..." : "Save Transfer"}
            </button>
          )}
        </>
      }
    >
      {canEdit && (
        <form
          id="broker-transfer-form"
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4"
        >
          <div className="rounded-xl bg-[#EFF6FF] border border-blue-200/70 px-3.5 py-2.5 text-xs text-[#1E40AF] leading-relaxed">
            Record each payment made to the broker. Pending commission is calculated automatically from total earned minus all recorded transfers.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="transfer-amount" className={labelCls}>
                Transfer Amount (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                id="transfer-amount"
                type="number"
                min="0.01"
                step="0.01"
                max={pending}
                disabled={pending <= 0}
                value={form.amount}
                onChange={(e) => setField("amount", e.target.value)}
                placeholder={
                  pending > 0
                    ? `Maximum ${formatRupees(pending)}`
                    : "No pending commission"
                }
                className={inputCls}
              />
              {errors.amount && <p className={errCls}>{errors.amount}</p>}
            </div>

            <div>
              <label htmlFor="transfer-date" className={labelCls}>
                Transfer Date <span className="text-rose-500">*</span>
              </label>
              <input
                id="transfer-date"
                type="date"
                disabled={pending <= 0}
                value={form.date}
                onChange={(e) => setField("date", e.target.value)}
                className={inputCls}
              />
              {errors.date && <p className={errCls}>{errors.date}</p>}
            </div>

            <div>
              <label htmlFor="transfer-bank" className={labelCls}>
                Bank Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="transfer-bank"
                type="text"
                disabled={pending <= 0}
                value={form.bank}
                onChange={(e) => setField("bank", e.target.value)}
                placeholder="Bank used for transfer"
                className={inputCls}
              />
              {errors.bank && <p className={errCls}>{errors.bank}</p>}
            </div>

            <div>
              <label htmlFor="transfer-holder" className={labelCls}>
                Beneficiary / Account Holder{" "}
                <span className="text-rose-500">*</span>
              </label>
              <input
                id="transfer-holder"
                type="text"
                disabled={pending <= 0}
                value={form.holder}
                onChange={(e) => setField("holder", e.target.value)}
                placeholder="Broker account holder"
                className={inputCls}
              />
              {errors.holder && <p className={errCls}>{errors.holder}</p>}
            </div>

            <div>
              <label htmlFor="transfer-account" className={labelCls}>
                Beneficiary Account Number
              </label>
              <input
                id="transfer-account"
                type="text"
                disabled={pending <= 0}
                value={form.account}
                onChange={(e) => setField("account", e.target.value)}
                placeholder="Account number"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="transfer-ifsc" className={labelCls}>
                IFSC Code
              </label>
              <input
                id="transfer-ifsc"
                type="text"
                disabled={pending <= 0}
                value={form.ifsc}
                onChange={(e) => setField("ifsc", e.target.value.toUpperCase())}
                placeholder="IFSC code"
                className={`${inputCls} font-mono uppercase`}
              />
            </div>

            <div>
              <label htmlFor="transfer-mode" className={labelCls}>
                Transfer Mode
              </label>
              <AdminSelect
                id="transfer-mode"
                ariaLabel="Transfer Mode"
                value={form.mode}
                onChange={(val) => setField("mode", val)}
                options={TRANSFER_MODE_OPTIONS}
                className="h-10 rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="transfer-txn" className={labelCls}>
                Transaction ID / UTR <span className="text-rose-500">*</span>
              </label>
              <input
                id="transfer-txn"
                type="text"
                disabled={pending <= 0}
                value={form.txn}
                onChange={(e) => setField("txn", e.target.value)}
                placeholder="Enter transaction reference"
                className={inputCls}
              />
              {errors.txn && <p className={errCls}>{errors.txn}</p>}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="transfer-remarks" className={labelCls}>
                Remarks
              </label>
              <textarea
                id="transfer-remarks"
                rows={2}
                disabled={pending <= 0}
                value={form.remarks}
                onChange={(e) => setField("remarks", e.target.value)}
                placeholder="Optional admin note"
                className="w-full p-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all resize-y disabled:bg-slate-50"
              />
            </div>
          </div>
        </form>
      )}

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3">
          Previous Transfer History
        </h3>
        {transfers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 px-4 text-center text-xs text-slate-400">
            No transfers recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-3.5">Date</th>
                  <th className="py-2.5 px-3.5">Amount</th>
                  <th className="py-2.5 px-3.5">Bank</th>
                  <th className="py-2.5 px-3.5">Mode</th>
                  <th className="py-2.5 px-3.5">Transaction ID / UTR</th>
                  <th className="py-2.5 px-3.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {transfers.map((t, idx) => (
                  <tr key={t.id || `${t.txn}-${idx}`} className="hover:bg-blue-50/20">
                    <td className="py-2.5 px-3.5 text-slate-600">{t.date}</td>
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                      {formatRupees(t.amount)}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-600">{t.bank}</td>
                    <td className="py-2.5 px-3.5 text-slate-600">{t.mode}</td>
                    <td className="py-2.5 px-3.5 font-mono text-[11px] font-semibold text-[#005DF6]">
                      {t.txn}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-500">
                      {t.remarks || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminModal>
  );
}

export default function BrokerTransferModal({ isOpen, broker, ...rest }) {
  if (!isOpen || !broker) return null;
  return (
    <BrokerTransferModalContent
      key={`${broker.id}-${(broker.transfers || []).length}`}
      broker={broker}
      {...rest}
    />
  );
}
