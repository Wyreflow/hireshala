import { useState } from "react";
import { Sparkles, TicketPercent } from "lucide-react";
import { AdminModal, AdminSelect } from "../../../../components/admin/common";
import {
  COUPON_TYPE_OPTIONS,
  DISCOUNT_TYPE_OPTIONS,
  PROGRAM_OPTIONS,
  generateVoucherCode,
  getLocalDateToday,
} from "../utils/couponHelpers";

const inputCls =
  "w-full h-10 px-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all";
const labelCls = "block text-xs font-semibold text-slate-700 mb-1";
const helpCls = "text-[11px] text-slate-400 mt-1 leading-relaxed";
const errCls = "text-[11px] font-medium text-rose-600 mt-1";

const buildInitialForm = (editingVoucher) => {
  if (editingVoucher) {
    return {
      voucherType: editingVoucher.voucherType || "Discount Voucher",
      name: editingVoucher.name || "",
      code: editingVoucher.code || "",
      discountType: editingVoucher.discountType || "Percentage",
      discountValue:
        editingVoucher.discountValue !== undefined
          ? String(editingVoucher.discountValue)
          : "",
      applicableProgram: editingVoucher.applicableProgram || "Both Programs",
      usageType: editingVoucher.usageType || "Unlimited",
      usageLimit:
        editingVoucher.usageType === "Limited" && editingVoucher.usageLimit
          ? String(editingVoucher.usageLimit)
          : "",
      expiryType: editingVoucher.expiryType || "Lifetime",
      expiryDate: editingVoucher.expiryDate || "",
      status: editingVoucher.status || "Active",
      internalNote: editingVoucher.internalNote || "",
    };
  }

  return {
    voucherType: "Discount Voucher",
    name: "",
    code: "",
    discountType: "Percentage",
    discountValue: "",
    applicableProgram: "Both Programs",
    usageType: "Unlimited",
    usageLimit: "",
    expiryType: "Lifetime",
    expiryDate: "",
    status: "Active",
    internalNote: "",
  };
};

export default function CouponFormModal({
  isOpen,
  onClose,
  onSubmit,
  editingVoucher = null,
  existingCodes = [],
  isSubmitting = false,
}) {
  const isEdit = Boolean(editingVoucher);
  const [form, setForm] = useState(() => buildInitialForm(editingVoucher));
  const [errors, setErrors] = useState({});
  const [prevModalKey, setPrevModalKey] = useState("");

  const modalKey = isOpen ? `${editingVoucher?._id || "new"}` : "closed";
  if (modalKey !== prevModalKey) {
    setPrevModalKey(modalKey);
    if (isOpen) {
      setForm(buildInitialForm(editingVoucher));
      setErrors({});
    }
  }

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));
  };

  const todayStr = getLocalDateToday();

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) {
      next.name = "Enter a valid discount coupon name (min 2 characters).";
    }
    const normalizedCode = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(normalizedCode)) {
      next.code =
        "Code must be 3-40 characters using letters, numbers, '-' or '_'.";
    } else if (
      existingCodes.some(
        (c) =>
          String(c).toUpperCase() === normalizedCode &&
          (!editingVoucher ||
            String(editingVoucher.code).toUpperCase() !== normalizedCode)
      )
    ) {
      next.code = "This discount coupon code already exists.";
    }

    const numericValue = Number(form.discountValue);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      next.discountValue = "Enter a valid discount value greater than 0.";
    } else if (form.discountType === "Percentage" && numericValue > 100) {
      next.discountValue = "Percentage discount cannot exceed 100%.";
    }

    if (form.usageType === "Limited") {
      const limit = Number(form.usageLimit);
      if (!Number.isInteger(limit) || limit < 1) {
        next.usageLimit = "Enter a valid maximum usage limit (at least 1).";
      } else if (
        editingVoucher &&
        limit < Number(editingVoucher.usedCount || 0)
      ) {
        next.usageLimit =
          "Maximum uses cannot be lower than existing redemptions.";
      }
    }

    if (form.expiryType === "Limited") {
      if (!form.expiryDate) {
        next.expiryDate = "Select an expiry date.";
      } else if (
        form.expiryDate < todayStr &&
        form.expiryDate !== editingVoucher?.expiryDate
      ) {
        next.expiryDate = "Select a valid future expiry date.";
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (isSubmitting || !validate()) return;

    const payload = {
      voucherType: form.voucherType,
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      applicableProgram: form.applicableProgram,
      usageType: form.usageType,
      usageLimit: form.usageType === "Limited" ? Number(form.usageLimit) : 0,
      expiryType: form.expiryType,
      expiryDate: form.expiryType === "Limited" ? form.expiryDate : "",
      status: form.status,
      internalNote: form.internalNote.trim(),
    };

    await onSubmit?.(payload);
  };

  const handleAutoGenerate = () => {
    const code = generateVoucherCode(existingCodes);
    setField("code", code);
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={TicketPercent}
      title={isEdit ? "Edit Discount Coupon" : "Create Discount Coupon"}
      subtitle="Configure your code, applicable program, discount value, usage limit, and validity."
      maxWidth="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="coupon-voucher-form"
            disabled={isSubmitting}
            className="h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            {isSubmitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Discount Coupon"}
          </button>
        </>
      }
    >
      <form
        id="coupon-voucher-form"
        onSubmit={handleSubmit}
        className="space-y-4"
        noValidate
      >
        <div className="rounded-xl border border-blue-100 bg-[#F1F6FF] px-3.5 py-2.5 text-xs text-[#37538C] leading-relaxed">
          Configure your discount coupon code, applicable program, discount value, usage limit, and validity. Candidates can apply active codes during program checkout.
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <AdminSelect
              id="coupon-voucher-type"
              label="Coupon Type *"
              value={form.voucherType}
              onChange={(val) => setField("voucherType", val)}
              options={COUPON_TYPE_OPTIONS}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="coupon-name" className={labelCls}>
              Discount Coupon Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="coupon-name"
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="e.g. New Year Special Offer"
              className={inputCls}
            />
            {errors.name && <p className={errCls}>{errors.name}</p>}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="coupon-code" className={labelCls}>
              Discount Coupon Code <span className="text-rose-500">*</span>
            </label>
            <div className="flex gap-2">
              <input
                id="coupon-code"
                type="text"
                value={form.code}
                onChange={(e) =>
                  setField("code", e.target.value.toUpperCase())
                }
                placeholder="Enter unique code (e.g. NEWYEAR20)"
                className={`${inputCls} font-mono uppercase tracking-wide flex-1`}
              />
              <button
                type="button"
                onClick={handleAutoGenerate}
                className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#005DF6]" />
                Auto Generate
              </button>
            </div>
            <p className={helpCls}>
              Enter your own code or generate a unique code automatically.
            </p>
            {errors.code && <p className={errCls}>{errors.code}</p>}
          </div>

          <div>
            <AdminSelect
              id="coupon-discount-type"
              label="Discount Type *"
              value={form.discountType}
              onChange={(val) => setField("discountType", val)}
              options={DISCOUNT_TYPE_OPTIONS}
            />
          </div>

          <div>
            <label htmlFor="coupon-discount-value" className={labelCls}>
              {form.discountType === "Percentage"
                ? "Discount Percentage (%)"
                : "Discount Amount (₹)"}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <input
              id="coupon-discount-value"
              type="number"
              min="1"
              max={form.discountType === "Percentage" ? "100" : undefined}
              value={form.discountValue}
              onChange={(e) => setField("discountValue", e.target.value)}
              placeholder={
                form.discountType === "Percentage" ? "e.g. 20" : "e.g. 500"
              }
              className={inputCls}
            />
            {errors.discountValue && (
              <p className={errCls}>{errors.discountValue}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <AdminSelect
              id="coupon-applicable-program"
              label="Applicable Program *"
              value={form.applicableProgram}
              onChange={(val) => setField("applicableProgram", val)}
              options={PROGRAM_OPTIONS}
            />
            <p className={helpCls}>
              Select which Hireshala program can accept this code.
            </p>
          </div>

          <div className="sm:col-span-2">
            <span className={labelCls}>
              Valid For Uses <span className="text-rose-500">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {["Unlimited", "Limited"].map((opt) => (
                <label
                  key={opt}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer transition ${
                    form.usageType === opt
                      ? "border-[#005DF6] bg-blue-50/50 text-[#005DF6]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="usageType"
                    value={opt}
                    checked={form.usageType === opt}
                    onChange={() => setField("usageType", opt)}
                    className="accent-[#005DF6]"
                  />
                  {opt === "Unlimited" ? "Unlimited" : "Limited Uses"}
                </label>
              ))}
            </div>
          </div>

          {form.usageType === "Limited" && (
            <div className="sm:col-span-2">
              <label htmlFor="coupon-usage-limit" className={labelCls}>
                Maximum Number of Uses <span className="text-rose-500">*</span>
              </label>
              <input
                id="coupon-usage-limit"
                type="number"
                min="1"
                value={form.usageLimit}
                onChange={(e) => setField("usageLimit", e.target.value)}
                placeholder="e.g. 100"
                className={inputCls}
              />
              <p className={helpCls}>
                Maximum successful candidate redemptions allowed.
              </p>
              {errors.usageLimit && (
                <p className={errCls}>{errors.usageLimit}</p>
              )}
            </div>
          )}

          <div className="sm:col-span-2">
            <span className={labelCls}>
              Expiry Date <span className="text-rose-500">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { value: "Lifetime", label: "Lifetime" },
                { value: "Limited", label: "Set Expiry Date" },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer transition ${
                    form.expiryType === opt.value
                      ? "border-[#005DF6] bg-blue-50/50 text-[#005DF6]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="expiryType"
                    value={opt.value}
                    checked={form.expiryType === opt.value}
                    onChange={() => setField("expiryType", opt.value)}
                    className="accent-[#005DF6]"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          {form.expiryType === "Limited" && (
            <div className="sm:col-span-2">
              <label htmlFor="coupon-expiry-date" className={labelCls}>
                Expiry Date <span className="text-rose-500">*</span>
              </label>
              <input
                id="coupon-expiry-date"
                type="date"
                min={isEdit ? undefined : todayStr}
                value={form.expiryDate}
                onChange={(e) => setField("expiryDate", e.target.value)}
                className={inputCls}
              />
              {errors.expiryDate && (
                <p className={errCls}>{errors.expiryDate}</p>
              )}
            </div>
          )}

          {isEdit && (
            <div className="sm:col-span-2">
              <AdminSelect
                id="coupon-status"
                label="Status"
                value={form.status}
                onChange={(val) => setField("status", val)}
                options={[
                  { value: "Active", label: "Active" },
                  { value: "Inactive", label: "Inactive" },
                ]}
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label htmlFor="coupon-internal-note" className={labelCls}>
              Internal Note
            </label>
            <textarea
              id="coupon-internal-note"
              rows={3}
              value={form.internalNote}
              onChange={(e) => setField("internalNote", e.target.value)}
              placeholder="Add internal admin notes (optional)"
              className="w-full p-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all resize-none"
            />
          </div>
        </div>
      </form>
    </AdminModal>
  );
}
