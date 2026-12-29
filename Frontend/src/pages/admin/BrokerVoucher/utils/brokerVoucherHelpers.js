import { generateVoucherCode } from "../../CouponVoucher/utils/couponHelpers";

export {
  DISCOUNT_TYPE_OPTIONS,
  PROGRAM_FILTER_OPTIONS,
  PROGRAM_OPTIONS,
  STATUS_BADGE_MAP,
  STATUS_FILTER_OPTIONS,
  getLocalDateToday,
} from "../../CouponVoucher/utils/couponHelpers";

export const BROKER_VOUCHER_TYPE_OPTIONS = [
  { value: "Broker Voucher", label: "Broker Voucher" },
];

export const TRANSFER_MODE_OPTIONS = [
  { value: "NEFT", label: "NEFT" },
  { value: "RTGS", label: "RTGS" },
  { value: "IMPS", label: "IMPS" },
  { value: "UPI", label: "UPI" },
  { value: "Bank Transfer", label: "Bank Transfer" },
  { value: "Other", label: "Other" },
];

export const formatRupees = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN")}`;

export const formatBrokerCommission = (broker) => {
  if (!broker) return "—";
  const value = Number(broker.commissionValue || 0);
  return broker.commissionType === "Percentage"
    ? `${value}%`
    : formatRupees(value);
};

export const formatStudentAdditionalDiscount = (broker) => {
  if (!broker || broker.studentDiscount !== "Yes") return "No";
  const value = Number(broker.studentDiscountValue || 0);
  if (!value) return "No";
  return broker.studentDiscountType === "Percentage"
    ? `${value}%`
    : formatRupees(value);
};

export const generateBrokerVoucherCode = (existingCodes = []) =>
  generateVoucherCode(existingCodes, "BR");

export const buildBrokerPayloadFromRecord = (record, overrides = {}) => {
  const merged = { ...record, ...overrides };
  const studentYes = merged.studentDiscount === "Yes";
  return {
    name: String(merged.name || "").trim(),
    email: String(merged.email || "").trim().toLowerCase(),
    mobile: String(merged.mobile || "").trim(),
    whatsapp: String(merged.whatsapp || "").trim(),
    instagram: String(merged.instagram || "").trim(),
    linkedin: String(merged.linkedin || "").trim(),
    address: String(merged.address || "").trim(),
    voucherType: merged.voucherType || "Broker Voucher",
    voucherName: String(merged.voucherName || "").trim(),
    code: String(merged.code || "").trim().toUpperCase(),
    applicableProgram: merged.applicableProgram || "Both Programs",
    usageType: merged.usageType || "Unlimited",
    usageLimit:
      merged.usageType === "Limited" ? Number(merged.usageLimit || 0) : 0,
    expiryType: merged.expiryType || "Lifetime",
    expiryDate:
      merged.expiryType === "Limited" ? String(merged.expiryDate || "") : "",
    commissionType: merged.commissionType || "Percentage",
    commissionValue: Number(merged.commissionValue || 0),
    studentDiscount: studentYes ? "Yes" : "No",
    studentDiscountType: studentYes ? merged.studentDiscountType || "Percentage" : "",
    studentDiscountValue: studentYes
      ? Number(merged.studentDiscountValue || 0)
      : 0,
    accountHolder: String(merged.accountHolder || "").trim(),
    accountNumber: String(merged.accountNumber || "").trim(),
    bankName: String(merged.bankName || "").trim(),
    ifsc: String(merged.ifsc || "").trim().toUpperCase(),
    branch: String(merged.branch || "").trim(),
    status: merged.status || "Active",
    note: String(merged.note || "").trim(),
  };
};

export const buildBrokerCsvRows = (brokers = []) =>
  brokers.map((b) => ({
    "Broker Name": b.name || "",
    Email: b.email || "",
    Mobile: b.mobile || "",
    WhatsApp: b.whatsapp || "",
    "Voucher Name": b.voucherName || "",
    "Voucher Code": b.code || "",
    Program: b.applicableProgram || "",
    "Commission Type": b.commissionType || "",
    "Commission Value": b.commissionValue ?? "",
    "Student Discount": b.studentDiscount || "No",
    "Student Discount Type": b.studentDiscountType || "",
    "Student Discount Value": b.studentDiscountValue ?? 0,
    "Target Uses":
      b.usageType === "Unlimited" ? "Unlimited" : (b.usageLimit ?? 0),
    "Used Uses": b.usedCount ?? 0,
    "Expiry Type": b.expiryType || "",
    "Expiry Date":
      b.expiryType === "Lifetime" ? "No Expiry" : b.expiryDate || "",
    "Total Commission Earned":
      Number(b.pendingPaymentCount || 0) > 0 &&
      Number(b.totalCommission || 0) === 0
        ? "Pending Payment"
        : (b.totalCommission ?? 0),
    "Pending Payment Count": b.pendingPaymentCount ?? 0,
    "Amount Transferred": b.transferredAmount ?? 0,
    "Pending Commission": b.pendingCommission ?? 0,
    Status: b.effectiveStatus || b.status || "",
    "Bank Holder": b.accountHolder || "",
    "Bank Name": b.bankName || "",
    "Account Number": b.accountNumber || "",
    IFSC: b.ifsc || "",
    Branch: b.branch || "",
  }));
