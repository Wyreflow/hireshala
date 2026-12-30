export const COUPON_TYPE_OPTIONS = [
  { value: "Discount Voucher", label: "Discount Coupon" },
  { value: "Coupon", label: "Coupon" },
];

export const DISCOUNT_TYPE_OPTIONS = [
  { value: "Percentage", label: "Percentage (%)" },
  { value: "Fixed Amount", label: "Fixed Amount (₹)" },
];

export const PROGRAM_OPTIONS = [
  { value: "Both Programs", label: "Both Programs" },
  { value: "Internship Program", label: "Internship Program" },
  { value: "Corporate Launchpad", label: "Corporate Launchpad" },
];

export const STATUS_FILTER_OPTIONS = [
  { value: "All", label: "All Status" },
  { value: "Active", label: "Active" },
  { value: "Inactive", label: "Inactive" },
  { value: "Expired", label: "Expired" },
  { value: "Exhausted", label: "Exhausted" },
];

export const PROGRAM_FILTER_OPTIONS = [
  { value: "All", label: "All Programs" },
  ...PROGRAM_OPTIONS,
];

export const VALIDITY_FILTER_OPTIONS = [
  { value: "All", label: "All Validity" },
  { value: "Lifetime", label: "Lifetime" },
  { value: "Limited", label: "Limited" },
];

export const STATUS_BADGE_MAP = {
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Inactive: "bg-slate-100 text-slate-600 border-slate-200",
  Expired: "bg-amber-50 text-amber-700 border-amber-200",
  Exhausted: "bg-rose-50 text-rose-700 border-rose-200",
};

export const getLocalDateToday = () => {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const formatCouponDiscount = (voucher) => {
  if (!voucher) return "—";
  const value = Number(voucher.discountValue || 0);
  if (voucher.discountType === "Percentage") {
    return `${value}%`;
  }
  return `₹${value.toLocaleString("en-IN")}`;
};

export const generateVoucherCode = (existingCodes = [], prefix = "HS") => {
  const codeSet = new Set(existingCodes.map((c) => String(c || "").toUpperCase()));
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 25; attempt += 1) {
    let suffix = "";
    for (let i = 0; i < 7; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `${prefix}${suffix}`;
    if (!codeSet.has(candidate)) {
      return candidate;
    }
  }
  return `${prefix}${Date.now().toString(36).toUpperCase().slice(-7)}`;
};

export const buildCouponCsvRows = (vouchers = []) =>
  vouchers.map((v) => ({
    "Coupon ID": v.voucherId || "",
    Code: v.code || "",
    Name: v.name || "",
    Type: v.voucherType === "Coupon" ? "Coupon" : "Discount Coupon",
    "Discount Type": v.discountType || "",
    "Discount Value": v.discountValue ?? "",
    "Applicable Program": v.applicableProgram || "",
    "Usage Type": v.usageType || "",
    "Maximum Uses": v.usageType === "Unlimited" ? "Unlimited" : v.usageLimit ?? 0,
    "Used Uses": v.usedCount ?? 0,
    "Expiry Type": v.expiryType || "",
    "Expiry Date": v.expiryType === "Lifetime" ? "No Expiry" : v.expiryDate || "",
    Status: v.effectiveStatus || v.status || "",
    "Candidates Applied": Array.isArray(v.appliedCandidates) && v.appliedCandidates.length > 0
      ? v.appliedCandidates
          .map((c) => `${c.name}${c.studentId ? ` (${c.studentId})` : ""}`)
          .join("; ")
      : "None",
    "Internal Note": v.internalNote || "",
  }));
