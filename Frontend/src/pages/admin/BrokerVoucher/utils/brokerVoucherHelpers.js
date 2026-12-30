import { Handshake, Megaphone } from "lucide-react";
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

export const AFFILIATE_VOUCHER_TYPE_OPTIONS = [
  { value: "Affiliate Voucher", label: "Affiliate Voucher" },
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

export const generatePartnerVoucherCode = (existingCodes = [], prefix = "BR") =>
  generateVoucherCode(existingCodes, prefix);

export const generateBrokerVoucherCode = (existingCodes = []) =>
  generatePartnerVoucherCode(existingCodes, "BR");

export const buildPartnerPayloadFromRecord = (
  record,
  overrides = {},
  defaultVoucherType = "Broker Voucher"
) => {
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
    voucherType: merged.voucherType || defaultVoucherType,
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

export const buildBrokerPayloadFromRecord = (record, overrides = {}) =>
  buildPartnerPayloadFromRecord(record, overrides, "Broker Voucher");

export const buildPartnerCsvRows = (
  records = [],
  partnerNameColumn = "Broker Name"
) =>
  records.map((b) => ({
    [partnerNameColumn]: b.name || "",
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

export const buildBrokerCsvRows = (brokers = []) =>
  buildPartnerCsvRows(brokers, "Broker Name");

const createPartnerConfig = ({
  isAffiliate = false,
  icon,
  pageTitle,
  voucherNamePlaceholder,
}) => {
  const partnerLabel = isAffiliate ? "Affiliate" : "Broker";
  const partnerLower = partnerLabel.toLowerCase();
  const partnerPlural = `${partnerLabel}s`;
  const voucherType = `${partnerLabel} Voucher`;
  const voucherTypePlural = `${voucherType}s`;
  const voucherLower = `${partnerLower} voucher`;
  const partnerAccounts = isAffiliate ? "affiliate marketers" : "broker accounts";
  const partnerPerson = isAffiliate ? "affiliate marketer" : "broker";
  const trackingSubject = isAffiliate ? "affiliate" : "partner";

  return {
    moduleId: isAffiliate ? "affiliate_marketing" : "broker_voucher",
    idPrefix: partnerLower,
    icon,
    pageTitle,
    pageSubtitle: `Manage ${partnerAccounts}, referral vouchers, commissions, payouts, and student discounts.`,
    createButtonLabel: `Create ${voucherType}`,
    tableHeading: `All ${voucherTypePlural}`,
    tableSubtext: `Track ${trackingSubject} referral codes, earned commissions, payouts, and student usage.`,
    searchPlaceholder: `Search ${partnerLower} name, code, email or mobile...`,
    loadingText: `Loading ${voucherLower}s...`,
    emptyText: `No ${voucherLower}s found. Create your first ${voucherLower}.`,
    loadErrorText: `Unable to load ${voucherLower}s.`,
    listKey: `${partnerLower}s`,
    totalStatKey: `total${partnerPlural}`,
    totalStatTitle: `Total ${partnerPlural}`,
    totalStatSubtext: `Registered ${voucherLower}s`,
    activeStatKey: `active${partnerPlural}`,
    activeStatTitle: `Active ${partnerPlural}`,
    activeStatSubtext: "Currently active vouchers",
    nameColumnLabel: `${partnerLabel} Name`,
    csvFileName: `hireshala-${partnerLower}-vouchers.csv`,
    emptyExportText: `No ${partnerLower} records to export.`,
    voucherType,
    voucherTypeOptions: isAffiliate
      ? AFFILIATE_VOUCHER_TYPE_OPTIONS
      : BROKER_VOUCHER_TYPE_OPTIONS,
    codePrefix: isAffiliate ? "AF" : "BR",
    partnerLower,
    partnerLabel,
    voucherLabel: voucherType,
    deleteGuardText: `This ${partnerLower} has referral or payout history. Deactivate the ${isAffiliate ? voucherLower : partnerLower} instead of deleting it.`,
    deleteModalTitle: `Delete ${voucherType}`,
    deleteModalMessage: (code) =>
      `Are you sure you want to delete ${voucherLower} "${code}"? This action cannot be undone.`,
    formCreateTitle: `Create ${voucherType}`,
    formEditTitle: `Edit ${voucherType}`,
    formSubtitle: `Add ${partnerPerson} details, referral voucher code, commission, and payout bank details.`,
    formNotice: `Add ${partnerPerson} information and configure the referral voucher, commission, and optional additional student discount.`,
    section1Title: `01. ${partnerLabel} Information`,
    section2Title: `02. ${voucherType} Details`,
    section3Title: `03. ${partnerLabel} Commission`,
    section3Notice: `Commission payable to the ${partnerPerson} for successful, eligible referrals. This is separate from the student's discount.`,
    section5Title: `05. ${partnerLabel} Bank Details`,
    emailPlaceholder: `${partnerLower}@email.com`,
    codeLabel: `${voucherType} Code`,
    codePlaceholder: `Enter unique ${partnerLower} code`,
    codeHelpText: `This unique code identifies the ${partnerPerson} responsible for the referral.`,
    codeExistsError: `${voucherType} code already exists.`,
    voucherNamePlaceholder,
    addressPlaceholder: `Enter ${partnerLower} address`,
    statusLabel: `${voucherType} Status`,
    viewTitle: `${voucherType} Details`,
    viewCommissionLabel: `${partnerLabel} Commission`,
    viewEditLabel: `Edit ${partnerLabel}`,
    usersEmptyText: `No students have redeemed this ${voucherLower} yet.`,
    transferNotice: `Record each payment made to the ${partnerPerson}. Pending commission is calculated automatically from total earned minus all recorded transfers.`,
    transferHolderPlaceholder: `${partnerLabel} account holder`,
    transferDuplicateTxnError: `This transaction ID / UTR is already recorded for this ${partnerLower}.`,
  };
};

export const BROKER_PARTNER_CONFIG = createPartnerConfig({
  icon: Handshake,
  pageTitle: "Broker Vouchers",
  voucherNamePlaceholder: "e.g. Partner Referral 2027",
});

export const AFFILIATE_PARTNER_CONFIG = createPartnerConfig({
  isAffiliate: true,
  icon: Megaphone,
  pageTitle: "Affiliate Marketing",
  voucherNamePlaceholder: "e.g. Creator Affiliate 2027",
});
