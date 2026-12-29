import { useState } from "react";
import { Handshake, Sparkles } from "lucide-react";
import { AdminModal, AdminSelect } from "../../../../components/admin/common";
import {
  BROKER_VOUCHER_TYPE_OPTIONS,
  DISCOUNT_TYPE_OPTIONS,
  PROGRAM_OPTIONS,
  generateBrokerVoucherCode,
  getLocalDateToday,
} from "../utils/brokerVoucherHelpers";

const inputCls =
  "w-full h-10 px-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all";
const labelCls = "block text-xs font-semibold text-slate-700 mb-1";
const helpCls = "text-[11px] text-slate-400 mt-1 leading-relaxed";
const errCls = "text-[11px] font-medium text-rose-600 mt-1";

const buildInitialForm = (editingBroker) => {
  if (editingBroker) {
    return {
      name: editingBroker.name || "",
      email: editingBroker.email || "",
      mobile: editingBroker.mobile || "",
      whatsapp: editingBroker.whatsapp || "",
      instagram: editingBroker.instagram || "",
      linkedin: editingBroker.linkedin || "",
      address: editingBroker.address || "",
      voucherType: editingBroker.voucherType || "Broker Voucher",
      voucherName: editingBroker.voucherName || "",
      code: editingBroker.code || "",
      applicableProgram: editingBroker.applicableProgram || "Both Programs",
      usageType: editingBroker.usageType || "Unlimited",
      usageLimit:
        editingBroker.usageType === "Limited" && editingBroker.usageLimit
          ? String(editingBroker.usageLimit)
          : "",
      expiryType: editingBroker.expiryType || "Lifetime",
      expiryDate: editingBroker.expiryDate || "",
      commissionType: editingBroker.commissionType || "Percentage",
      commissionValue:
        editingBroker.commissionValue !== undefined
          ? String(editingBroker.commissionValue)
          : "",
      studentDiscount: editingBroker.studentDiscount || "Yes",
      studentDiscountType: editingBroker.studentDiscountType || "Percentage",
      studentDiscountValue:
        editingBroker.studentDiscount === "Yes" && editingBroker.studentDiscountValue
          ? String(editingBroker.studentDiscountValue)
          : "",
      accountHolder: editingBroker.accountHolder || "",
      accountNumber: editingBroker.accountNumber || "",
      bankName: editingBroker.bankName || "",
      ifsc: editingBroker.ifsc || "",
      branch: editingBroker.branch || "",
      status: editingBroker.status || "Active",
      note: editingBroker.note || "",
    };
  }

  return {
    name: "",
    email: "",
    mobile: "",
    whatsapp: "",
    instagram: "",
    linkedin: "",
    address: "",
    voucherType: "Broker Voucher",
    voucherName: "",
    code: "",
    applicableProgram: "Both Programs",
    usageType: "Unlimited",
    usageLimit: "",
    expiryType: "Lifetime",
    expiryDate: "",
    commissionType: "Percentage",
    commissionValue: "",
    studentDiscount: "Yes",
    studentDiscountType: "Percentage",
    studentDiscountValue: "",
    accountHolder: "",
    accountNumber: "",
    bankName: "",
    ifsc: "",
    branch: "",
    status: "Active",
    note: "",
  };
};

function BrokerFormModalContent({
  onClose,
  onSubmit,
  editingBroker = null,
  existingCodes = [],
  isSubmitting = false,
}) {
  const isEdit = Boolean(editingBroker);
  const [form, setForm] = useState(() => buildInitialForm(editingBroker));
  const [errors, setErrors] = useState({});

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));
  };

  const todayStr = getLocalDateToday();

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) {
      next.name = "Enter broker name (minimum 2 characters).";
    }
    if (!/^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]+$/.test(form.email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (form.mobile.trim().length < 8) {
      next.mobile = "Enter a valid mobile number.";
    }
    if (form.voucherName.trim().length < 2) {
      next.voucherName = "Enter voucher name (minimum 2 characters).";
    }
    const normalizedCode = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(normalizedCode)) {
      next.code =
        "Code must be 3-40 characters using letters, numbers, '-' or '_'.";
    } else if (
      existingCodes.some(
        (c) =>
          String(c).toUpperCase() === normalizedCode &&
          (!editingBroker ||
            String(editingBroker.code).toUpperCase() !== normalizedCode)
      )
    ) {
      next.code = "Broker voucher code already exists.";
    }

    const commission = Number(form.commissionValue);
    if (!Number.isFinite(commission) || commission <= 0) {
      next.commissionValue = "Enter a valid broker commission greater than 0.";
    } else if (form.commissionType === "Percentage" && commission > 100) {
      next.commissionValue = "Percentage commission cannot exceed 100%.";
    }

    if (form.studentDiscount === "Yes") {
      const sVal = Number(form.studentDiscountValue);
      if (!Number.isFinite(sVal) || sVal <= 0) {
        next.studentDiscountValue =
          "Enter a valid student discount greater than 0.";
      } else if (form.studentDiscountType === "Percentage" && sVal > 100) {
        next.studentDiscountValue =
          "Student percentage discount cannot exceed 100%.";
      }
    }

    if (form.usageType === "Limited") {
      const limit = Number(form.usageLimit);
      if (!Number.isInteger(limit) || limit < 1) {
        next.usageLimit = "Enter a valid maximum number of uses.";
      } else if (
        editingBroker &&
        limit < Number(editingBroker.usedCount || 0)
      ) {
        next.usageLimit =
          "Maximum uses cannot be lower than existing referrals.";
      }
    }

    if (form.expiryType === "Limited") {
      if (!form.expiryDate) {
        next.expiryDate = "Select an expiry date.";
      } else if (
        form.expiryDate < todayStr &&
        form.expiryDate !== editingBroker?.expiryDate
      ) {
        next.expiryDate = "Select a valid future expiry date.";
      }
    }

    if (form.accountHolder.trim().length < 2) {
      next.accountHolder = "Enter bank account holder name.";
    }
    if (form.bankName.trim().length < 2) {
      next.bankName = "Enter bank name.";
    }
    if (form.accountNumber.trim().length < 4) {
      next.accountNumber = "Enter bank account number.";
    }
    if (form.ifsc.trim().length < 4) {
      next.ifsc = "Enter a valid IFSC code.";
    }
    if (form.branch.trim().length < 2) {
      next.branch = "Enter bank branch name.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (isSubmitting || !validate()) return;

    const studentYes = form.studentDiscount === "Yes";
    const payload = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      mobile: form.mobile.trim(),
      whatsapp: form.whatsapp.trim(),
      instagram: form.instagram.trim(),
      linkedin: form.linkedin.trim(),
      address: form.address.trim(),
      voucherType: form.voucherType || "Broker Voucher",
      voucherName: form.voucherName.trim(),
      code: form.code.trim().toUpperCase(),
      applicableProgram: form.applicableProgram,
      usageType: form.usageType,
      usageLimit: form.usageType === "Limited" ? Number(form.usageLimit) : 0,
      expiryType: form.expiryType,
      expiryDate: form.expiryType === "Limited" ? form.expiryDate : "",
      commissionType: form.commissionType,
      commissionValue: Number(form.commissionValue),
      studentDiscount: studentYes ? "Yes" : "No",
      studentDiscountType: studentYes ? form.studentDiscountType : "",
      studentDiscountValue: studentYes ? Number(form.studentDiscountValue) : 0,
      accountHolder: form.accountHolder.trim(),
      accountNumber: form.accountNumber.trim(),
      bankName: form.bankName.trim(),
      ifsc: form.ifsc.trim().toUpperCase(),
      branch: form.branch.trim(),
      status: form.status,
      note: form.note.trim(),
    };

    await onSubmit?.(payload);
  };

  return (
    <AdminModal
      isOpen
      onClose={onClose}
      icon={Handshake}
      title={isEdit ? "Edit Broker Voucher" : "Create Broker Voucher"}
      subtitle="Add broker details, referral voucher code, commission, and payout bank details."
      maxWidth="max-w-3xl"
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
            form="broker-voucher-form"
            disabled={isSubmitting}
            className="h-9 px-5 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            {isSubmitting
              ? isEdit
                ? "Saving..."
                : "Creating..."
              : isEdit
                ? "Save Changes"
                : "Create Broker Voucher"}
          </button>
        </>
      }
    >
      <form
        id="broker-voucher-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5"
      >
        <div className="rounded-xl bg-[#EFF6FF] border border-blue-200/70 px-3.5 py-2.5 text-xs text-[#1E40AF] leading-relaxed">
          Add broker information and configure the referral voucher, commission, and optional additional student discount.
        </div>

        {/* 01. Broker Information */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3.5">
            01. Broker Information
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-name" className={labelCls}>
                Broker Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-name"
                type="text"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="Enter broker name"
                className={inputCls}
              />
              {errors.name && <p className={errCls}>{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="broker-email" className={labelCls}>
                Email ID <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-email"
                type="email"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                placeholder="broker@email.com"
                className={inputCls}
              />
              {errors.email && <p className={errCls}>{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="broker-mobile" className={labelCls}>
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-mobile"
                type="tel"
                value={form.mobile}
                onChange={(e) => setField("mobile", e.target.value)}
                placeholder="Enter mobile number"
                className={inputCls}
              />
              {errors.mobile && <p className={errCls}>{errors.mobile}</p>}
            </div>

            <div>
              <label htmlFor="broker-whatsapp" className={labelCls}>
                WhatsApp Number
              </label>
              <input
                id="broker-whatsapp"
                type="tel"
                value={form.whatsapp}
                onChange={(e) => setField("whatsapp", e.target.value)}
                placeholder="WhatsApp number"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="broker-instagram" className={labelCls}>
                Instagram URL
              </label>
              <input
                id="broker-instagram"
                type="url"
                value={form.instagram}
                onChange={(e) => setField("instagram", e.target.value)}
                placeholder="https://instagram.com/..."
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="broker-linkedin" className={labelCls}>
                LinkedIn URL
              </label>
              <input
                id="broker-linkedin"
                type="url"
                value={form.linkedin}
                onChange={(e) => setField("linkedin", e.target.value)}
                placeholder="https://linkedin.com/..."
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="broker-address" className={labelCls}>
                Full Address
              </label>
              <textarea
                id="broker-address"
                rows={2}
                value={form.address}
                onChange={(e) => setField("address", e.target.value)}
                placeholder="Enter broker address"
                className="w-full p-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all resize-y"
              />
            </div>
          </div>
        </div>

        {/* 02. Broker Voucher Details */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3.5">
            02. Broker Voucher Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-voucher-type" className={labelCls}>
                Voucher Type <span className="text-rose-500">*</span>
              </label>
              <AdminSelect
                id="broker-voucher-type"
                ariaLabel="Voucher Type"
                value={form.voucherType}
                onChange={(val) => setField("voucherType", val)}
                options={BROKER_VOUCHER_TYPE_OPTIONS}
                className="h-10 rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="broker-voucher-name" className={labelCls}>
                Voucher Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-voucher-name"
                type="text"
                value={form.voucherName}
                onChange={(e) => setField("voucherName", e.target.value)}
                placeholder="e.g. Partner Referral 2027"
                className={inputCls}
              />
              {errors.voucherName && (
                <p className={errCls}>{errors.voucherName}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="broker-code" className={labelCls}>
                Broker Voucher Code <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="broker-code"
                  type="text"
                  value={form.code}
                  onChange={(e) => setField("code", e.target.value.toUpperCase())}
                  placeholder="Enter unique broker code"
                  className={`${inputCls} font-mono uppercase`}
                />
                <button
                  type="button"
                  onClick={() =>
                    setField("code", generateBrokerVoucherCode(existingCodes))
                  }
                  className="h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#005DF6]" />
                  Auto Generate
                </button>
              </div>
              <p className={helpCls}>
                This unique code identifies the broker responsible for the referral.
              </p>
              {errors.code && <p className={errCls}>{errors.code}</p>}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="broker-program" className={labelCls}>
                Applicable Program <span className="text-rose-500">*</span>
              </label>
              <AdminSelect
                id="broker-program"
                ariaLabel="Applicable Program"
                value={form.applicableProgram}
                onChange={(val) => setField("applicableProgram", val)}
                options={PROGRAM_OPTIONS}
                className="h-10 rounded-xl"
              />
            </div>

            <div className="sm:col-span-2">
              <span className={labelCls}>
                Target Uses <span className="text-rose-500">*</span>
              </span>
              <div className="grid grid-cols-2 gap-3">
                {["Unlimited", "Limited"].map((opt) => (
                  <label
                    key={opt}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium cursor-pointer transition ${
                      form.usageType === opt
                        ? "border-[#005DF6] bg-blue-50/70 text-[#012C95]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="brokerUsageType"
                      value={opt}
                      checked={form.usageType === opt}
                      onChange={() => setField("usageType", opt)}
                      className="accent-[#005DF6]"
                    />
                    {opt === "Limited" ? "Limited Uses" : "Unlimited"}
                  </label>
                ))}
              </div>
            </div>

            {form.usageType === "Limited" && (
              <div className="sm:col-span-2">
                <label htmlFor="broker-usage-limit" className={labelCls}>
                  Maximum Number of Uses <span className="text-rose-500">*</span>
                </label>
                <input
                  id="broker-usage-limit"
                  type="number"
                  min="1"
                  step="1"
                  value={form.usageLimit}
                  onChange={(e) => setField("usageLimit", e.target.value)}
                  placeholder="e.g. 1000"
                  className={inputCls}
                />
                <p className={helpCls}>
                  Voucher automatically becomes exhausted after reaching the maximum successful uses.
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
              <div className="grid grid-cols-2 gap-3">
                {[
                  { value: "Lifetime", label: "Lifetime" },
                  { value: "Limited", label: "Set Expiry Date" },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium cursor-pointer transition ${
                      form.expiryType === opt.value
                        ? "border-[#005DF6] bg-blue-50/70 text-[#012C95]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="brokerExpiryType"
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
                <label htmlFor="broker-expiry-date" className={labelCls}>
                  Voucher Expiry Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="broker-expiry-date"
                  type="date"
                  min={todayStr}
                  value={form.expiryDate}
                  onChange={(e) => setField("expiryDate", e.target.value)}
                  className={inputCls}
                />
                {errors.expiryDate && (
                  <p className={errCls}>{errors.expiryDate}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 03. Broker Commission */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3.5">
            03. Broker Commission
          </h3>
          <div className="rounded-xl bg-[#EFF6FF] border border-blue-200/70 px-3.5 py-2.5 text-xs text-[#1E40AF] leading-relaxed mb-3.5">
            Commission payable to the broker for successful, eligible referrals. This is separate from the student&apos;s discount.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-commission-type" className={labelCls}>
                Commission Type <span className="text-rose-500">*</span>
              </label>
              <AdminSelect
                id="broker-commission-type"
                ariaLabel="Commission Type"
                value={form.commissionType}
                onChange={(val) => setField("commissionType", val)}
                options={DISCOUNT_TYPE_OPTIONS}
                className="h-10 rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="broker-commission-value" className={labelCls}>
                Commission Value <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-commission-value"
                type="number"
                min="0.01"
                step="0.01"
                value={form.commissionValue}
                onChange={(e) => setField("commissionValue", e.target.value)}
                placeholder={
                  form.commissionType === "Percentage" ? "e.g. 10" : "e.g. 500"
                }
                className={inputCls}
              />
              {errors.commissionValue && (
                <p className={errCls}>{errors.commissionValue}</p>
              )}
            </div>
          </div>
        </div>

        {/* 04. Student Additional Discount */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3.5">
            04. Student Additional Discount
          </h3>
          <div className="space-y-4">
            <div>
              <span className={labelCls}>
                Give Additional Discount to Student?{" "}
                <span className="text-rose-500">*</span>
              </span>
              <div className="grid grid-cols-2 gap-3">
                {["Yes", "No"].map((opt) => (
                  <label
                    key={opt}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium cursor-pointer transition ${
                      form.studentDiscount === opt
                        ? "border-[#005DF6] bg-blue-50/70 text-[#012C95]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="brokerStudentDiscount"
                      value={opt}
                      checked={form.studentDiscount === opt}
                      onChange={() => setField("studentDiscount", opt)}
                      className="accent-[#005DF6]"
                    />
                    {opt}
                  </label>
                ))}
              </div>
            </div>

            {form.studentDiscount === "Yes" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="broker-student-discount-type" className={labelCls}>
                    Student Discount Type <span className="text-rose-500">*</span>
                  </label>
                  <AdminSelect
                    id="broker-student-discount-type"
                    ariaLabel="Student Discount Type"
                    value={form.studentDiscountType}
                    onChange={(val) => setField("studentDiscountType", val)}
                    options={DISCOUNT_TYPE_OPTIONS}
                    className="h-10 rounded-xl"
                  />
                </div>

                <div>
                  <label htmlFor="broker-student-discount-value" className={labelCls}>
                    Student Discount Value <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="broker-student-discount-value"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.studentDiscountValue}
                    onChange={(e) =>
                      setField("studentDiscountValue", e.target.value)
                    }
                    placeholder={
                      form.studentDiscountType === "Percentage"
                        ? "e.g. 5"
                        : "e.g. 500"
                    }
                    className={inputCls}
                  />
                  {errors.studentDiscountValue && (
                    <p className={errCls}>{errors.studentDiscountValue}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 05. Broker Bank Details */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3.5">
            05. Broker Bank Details
          </h3>
          <div className="rounded-xl bg-[#EFF6FF] border border-blue-200/70 px-3.5 py-2.5 text-xs text-[#1E40AF] leading-relaxed mb-3.5">
            Bank information is for authorised admin and finance personnel only. Never expose full bank details on public candidate pages.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-account-holder" className={labelCls}>
                Bank Account Holder Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-account-holder"
                type="text"
                value={form.accountHolder}
                onChange={(e) => setField("accountHolder", e.target.value)}
                placeholder="Account holder name"
                className={inputCls}
              />
              {errors.accountHolder && (
                <p className={errCls}>{errors.accountHolder}</p>
              )}
            </div>

            <div>
              <label htmlFor="broker-bank-name" className={labelCls}>
                Bank Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-bank-name"
                type="text"
                value={form.bankName}
                onChange={(e) => setField("bankName", e.target.value)}
                placeholder="Enter bank name"
                className={inputCls}
              />
              {errors.bankName && <p className={errCls}>{errors.bankName}</p>}
            </div>

            <div>
              <label htmlFor="broker-account-number" className={labelCls}>
                Account Number <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-account-number"
                type="text"
                inputMode="numeric"
                value={form.accountNumber}
                onChange={(e) => setField("accountNumber", e.target.value)}
                placeholder="Enter account number"
                className={inputCls}
              />
              {errors.accountNumber && (
                <p className={errCls}>{errors.accountNumber}</p>
              )}
            </div>

            <div>
              <label htmlFor="broker-ifsc" className={labelCls}>
                IFSC Code <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-ifsc"
                type="text"
                value={form.ifsc}
                onChange={(e) => setField("ifsc", e.target.value.toUpperCase())}
                placeholder="e.g. SBIN0001234"
                className={`${inputCls} font-mono uppercase`}
              />
              {errors.ifsc && <p className={errCls}>{errors.ifsc}</p>}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="broker-branch" className={labelCls}>
                Bank Branch <span className="text-rose-500">*</span>
              </label>
              <input
                id="broker-branch"
                type="text"
                value={form.branch}
                onChange={(e) => setField("branch", e.target.value)}
                placeholder="Enter branch name"
                className={inputCls}
              />
              {errors.branch && <p className={errCls}>{errors.branch}</p>}
            </div>
          </div>
        </div>

        {/* 06. Account Status & Internal Notes */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3.5">
            06. Account Status &amp; Internal Notes
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-status" className={labelCls}>
                Broker Voucher Status <span className="text-rose-500">*</span>
              </label>
              <AdminSelect
                id="broker-status"
                ariaLabel="Broker Voucher Status"
                value={form.status}
                onChange={(val) => setField("status", val)}
                options={[
                  { value: "Active", label: "Active" },
                  { value: "Inactive", label: "Inactive" },
                ]}
                className="h-10 rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="broker-note" className={labelCls}>
                Internal Notes / Feedback
              </label>
              <textarea
                id="broker-note"
                rows={2}
                value={form.note}
                onChange={(e) => setField("note", e.target.value)}
                placeholder="Admin-only notes"
                className="w-full p-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all resize-y"
              />
            </div>
          </div>
        </div>
      </form>
    </AdminModal>
  );
}

export default function BrokerFormModal({
  isOpen,
  editingBroker = null,
  ...rest
}) {
  if (!isOpen) return null;
  return (
    <BrokerFormModalContent
      key={editingBroker?.id || "create"}
      editingBroker={editingBroker}
      {...rest}
    />
  );
}
