import { useState } from "react";
import { Handshake, Sparkles } from "lucide-react";
import { AdminModal, AdminSelect } from "../../../../components/admin/common";
import {
  BROKER_VOUCHER_TYPE_OPTIONS,
  DISCOUNT_TYPE_OPTIONS,
  PROGRAM_OPTIONS,
  buildBrokerPayloadFromRecord,
  generateBrokerVoucherCode,
  getLocalDateToday,
} from "../utils/brokerVoucherHelpers";
import {
  BrokerFormField,
  BrokerNotice,
  BrokerRadioGroup,
  BrokerSectionHeading,
  FIELD_ERR_CLS,
  FIELD_HELP_CLS,
  FIELD_INPUT_CLS,
  FIELD_LABEL_CLS,
} from "./BrokerFormPrimitives";

const MIN_TEXT_RULES = [
  ["name", 2, "Enter broker name (minimum 2 characters)."],
  ["voucherName", 2, "Enter voucher name (minimum 2 characters)."],
  ["accountHolder", 2, "Enter bank account holder name."],
  ["bankName", 2, "Enter bank name."],
  ["accountNumber", 4, "Enter bank account number."],
  ["ifsc", 4, "Enter a valid IFSC code."],
  ["branch", 2, "Enter bank branch name."],
];

const buildInitialForm = (editingBroker) => {
  if (!editingBroker) {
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
  }
  return {
    ...editingBroker,
    voucherType: editingBroker.voucherType || "Broker Voucher",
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
    status: editingBroker.status || "Active",
  };
};

const validatePercentageOrPositive = (rawVal, type, label) => {
  const num = Number(rawVal);
  if (!Number.isFinite(num) || num <= 0) {
    return `Enter a valid ${label} greater than 0.`;
  }
  if (type === "Percentage" && num > 100) {
    return `Percentage ${label} cannot exceed 100%.`;
  }
  return "";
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
  const todayStr = getLocalDateToday();

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));
  };

  const validate = () => {
    const next = {};
    MIN_TEXT_RULES.forEach(([key, minLen, msg]) => {
      if (String(form[key] || "").trim().length < minLen) next[key] = msg;
    });

    if (!/^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]+$/.test(String(form.email || "").trim())) {
      next.email = "Enter a valid email address.";
    }
    if (String(form.mobile || "").trim().length < 8) {
      next.mobile = "Enter a valid mobile number.";
    }

    const normalizedCode = String(form.code || "").trim().toUpperCase();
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

    const commErr = validatePercentageOrPositive(
      form.commissionValue,
      form.commissionType,
      "broker commission"
    );
    if (commErr) next.commissionValue = commErr;

    if (form.studentDiscount === "Yes") {
      const discErr = validatePercentageOrPositive(
        form.studentDiscountValue,
        form.studentDiscountType,
        "student discount"
      );
      if (discErr) next.studentDiscountValue = discErr;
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

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (isSubmitting || !validate()) return;
    await onSubmit?.(buildBrokerPayloadFromRecord(form));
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
        <BrokerNotice>
          Add broker information and configure the referral voucher, commission, and optional additional student discount.
        </BrokerNotice>

        <div>
          <BrokerSectionHeading title="01. Broker Information" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <BrokerFormField
              id="broker-name"
              label="Broker Name"
              required
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Enter broker name"
              error={errors.name}
            />
            <BrokerFormField
              id="broker-email"
              label="Email ID"
              required
              type="email"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
              placeholder="broker@email.com"
              error={errors.email}
            />
            <BrokerFormField
              id="broker-mobile"
              label="Mobile Number"
              required
              type="tel"
              value={form.mobile}
              onChange={(e) => setField("mobile", e.target.value)}
              placeholder="Enter mobile number"
              error={errors.mobile}
            />
            <BrokerFormField
              id="broker-whatsapp"
              label="WhatsApp Number"
              type="tel"
              value={form.whatsapp}
              onChange={(e) => setField("whatsapp", e.target.value)}
              placeholder="WhatsApp number"
            />
            <BrokerFormField
              id="broker-instagram"
              label="Instagram URL"
              type="url"
              value={form.instagram}
              onChange={(e) => setField("instagram", e.target.value)}
              placeholder="https://instagram.com/..."
            />
            <BrokerFormField
              id="broker-linkedin"
              label="LinkedIn URL"
              type="url"
              value={form.linkedin}
              onChange={(e) => setField("linkedin", e.target.value)}
              placeholder="https://linkedin.com/..."
            />
            <BrokerFormField
              id="broker-address"
              label="Full Address"
              multiline
              fullWidth
              value={form.address}
              onChange={(e) => setField("address", e.target.value)}
              placeholder="Enter broker address"
            />
          </div>
        </div>

        <div>
          <BrokerSectionHeading title="02. Broker Voucher Details" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-voucher-type" className={FIELD_LABEL_CLS}>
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

            <BrokerFormField
              id="broker-voucher-name"
              label="Voucher Name"
              required
              type="text"
              value={form.voucherName}
              onChange={(e) => setField("voucherName", e.target.value)}
              placeholder="e.g. Partner Referral 2027"
              error={errors.voucherName}
            />

            <div className="sm:col-span-2">
              <label htmlFor="broker-code" className={FIELD_LABEL_CLS}>
                Broker Voucher Code <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="broker-code"
                  type="text"
                  value={form.code}
                  onChange={(e) => setField("code", e.target.value.toUpperCase())}
                  placeholder="Enter unique broker code"
                  className={`${FIELD_INPUT_CLS} font-mono uppercase`}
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
              <p className={FIELD_HELP_CLS}>
                This unique code identifies the broker responsible for the referral.
              </p>
              {errors.code && <p className={FIELD_ERR_CLS}>{errors.code}</p>}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="broker-program" className={FIELD_LABEL_CLS}>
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

            <BrokerRadioGroup
              label="Target Uses"
              name="brokerUsageType"
              value={form.usageType}
              options={[
                { value: "Unlimited", label: "Unlimited" },
                { value: "Limited", label: "Limited Uses" },
              ]}
              onChange={(val) => setField("usageType", val)}
            />

            {form.usageType === "Limited" && (
              <BrokerFormField
                id="broker-usage-limit"
                label="Maximum Number of Uses"
                required
                fullWidth
                type="number"
                min="1"
                step="1"
                value={form.usageLimit}
                onChange={(e) => setField("usageLimit", e.target.value)}
                placeholder="e.g. 1000"
                helpText="Voucher automatically becomes exhausted after reaching the maximum successful uses."
                error={errors.usageLimit}
              />
            )}

            <BrokerRadioGroup
              label="Expiry Date"
              name="brokerExpiryType"
              value={form.expiryType}
              options={[
                { value: "Lifetime", label: "Lifetime" },
                { value: "Limited", label: "Set Expiry Date" },
              ]}
              onChange={(val) => setField("expiryType", val)}
            />

            {form.expiryType === "Limited" && (
              <BrokerFormField
                id="broker-expiry-date"
                label="Voucher Expiry Date"
                required
                fullWidth
                type="date"
                min={todayStr}
                value={form.expiryDate}
                onChange={(e) => setField("expiryDate", e.target.value)}
                error={errors.expiryDate}
              />
            )}
          </div>
        </div>

        <div>
          <BrokerSectionHeading
            title="03. Broker Commission"
            notice="Commission payable to the broker for successful, eligible referrals. This is separate from the student's discount."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-commission-type" className={FIELD_LABEL_CLS}>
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

            <BrokerFormField
              id="broker-commission-value"
              label="Commission Value"
              required
              type="number"
              min="0.01"
              step="0.01"
              value={form.commissionValue}
              onChange={(e) => setField("commissionValue", e.target.value)}
              placeholder={
                form.commissionType === "Percentage" ? "e.g. 10" : "e.g. 500"
              }
              error={errors.commissionValue}
            />
          </div>
        </div>

        <div>
          <BrokerSectionHeading title="04. Student Additional Discount" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <BrokerRadioGroup
              label="Give Additional Discount to Student?"
              name="brokerStudentDiscount"
              value={form.studentDiscount}
              options={[
                { value: "Yes", label: "Yes" },
                { value: "No", label: "No" },
              ]}
              onChange={(val) => setField("studentDiscount", val)}
            />

            {form.studentDiscount === "Yes" && (
              <>
                <div>
                  <label
                    htmlFor="broker-student-discount-type"
                    className={FIELD_LABEL_CLS}
                  >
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

                <BrokerFormField
                  id="broker-student-discount-value"
                  label="Student Discount Value"
                  required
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
                  error={errors.studentDiscountValue}
                />
              </>
            )}
          </div>
        </div>

        <div>
          <BrokerSectionHeading
            title="05. Broker Bank Details"
            notice="Bank information is for authorised admin and finance personnel only. Never expose full bank details on public candidate pages."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <BrokerFormField
              id="broker-account-holder"
              label="Bank Account Holder Name"
              required
              type="text"
              value={form.accountHolder}
              onChange={(e) => setField("accountHolder", e.target.value)}
              placeholder="Account holder name"
              error={errors.accountHolder}
            />
            <BrokerFormField
              id="broker-bank-name"
              label="Bank Name"
              required
              type="text"
              value={form.bankName}
              onChange={(e) => setField("bankName", e.target.value)}
              placeholder="Enter bank name"
              error={errors.bankName}
            />
            <BrokerFormField
              id="broker-account-number"
              label="Account Number"
              required
              type="text"
              inputMode="numeric"
              value={form.accountNumber}
              onChange={(e) => setField("accountNumber", e.target.value)}
              placeholder="Enter account number"
              error={errors.accountNumber}
            />
            <BrokerFormField
              id="broker-ifsc"
              label="IFSC Code"
              required
              type="text"
              value={form.ifsc}
              onChange={(e) => setField("ifsc", e.target.value.toUpperCase())}
              placeholder="e.g. SBIN0001234"
              className="font-mono uppercase"
              error={errors.ifsc}
            />
            <BrokerFormField
              id="broker-branch"
              label="Bank Branch"
              required
              fullWidth
              type="text"
              value={form.branch}
              onChange={(e) => setField("branch", e.target.value)}
              placeholder="Enter branch name"
              error={errors.branch}
            />
          </div>
        </div>

        <div>
          <BrokerSectionHeading title="06. Account Status & Internal Notes" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="broker-status" className={FIELD_LABEL_CLS}>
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

            <BrokerFormField
              id="broker-note"
              label="Internal Notes / Feedback"
              multiline
              value={form.note}
              onChange={(e) => setField("note", e.target.value)}
              placeholder="Admin-only notes"
            />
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
