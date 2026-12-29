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
  if (broker.commissionType === "Percentage") {
    return `${value}%`;
  }
  return formatRupees(value);
};

export const formatStudentAdditionalDiscount = (broker) => {
  if (!broker || broker.studentDiscount !== "Yes") return "No";
  const value = Number(broker.studentDiscountValue || 0);
  if (!value) return "No";
  if (broker.studentDiscountType === "Percentage") {
    return `${value}%`;
  }
  return formatRupees(value);
};

export const generateBrokerVoucherCode = (existingCodes = []) => {
  const codeSet = new Set(existingCodes.map((c) => String(c || "").toUpperCase()));
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 25; attempt += 1) {
    let suffix = "";
    for (let i = 0; i < 7; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `BR${suffix}`;
    if (!codeSet.has(candidate)) {
      return candidate;
    }
  }
  return `BR${Date.now().toString(36).toUpperCase().slice(-7)}`;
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
    "Target Uses": b.usageType === "Unlimited" ? "Unlimited" : b.usageLimit ?? 0,
    "Used Uses": b.usedCount ?? 0,
    "Expiry Type": b.expiryType || "",
    "Expiry Date": b.expiryType === "Lifetime" ? "No Expiry" : b.expiryDate || "",
    "Total Commission Earned":
      Number(b.pendingPaymentCount || 0) > 0 && Number(b.totalCommission || 0) === 0
        ? "Pending Payment"
        : b.totalCommission ?? 0,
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
