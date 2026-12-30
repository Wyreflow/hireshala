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

export const BROKER_PARTNER_CONFIG = {
  moduleId: "broker_voucher",
  idPrefix: "broker",
  icon: Handshake,
  pageTitle: "Broker Vouchers",
  pageSubtitle:
    "Manage broker accounts, referral vouchers, commissions, payouts, and student discounts.",
  createButtonLabel: "Create Broker Voucher",
  tableHeading: "All Broker Vouchers",
  tableSubtext:
    "Track partner referral codes, earned commissions, payouts, and student usage.",
  searchPlaceholder: "Search broker name, code, email or mobile...",
  loadingText: "Loading broker vouchers...",
  emptyText: "No broker vouchers found. Create your first broker voucher.",
  loadErrorText: "Unable to load broker vouchers.",
  listKey: "brokers",
  totalStatKey: "totalBrokers",
  totalStatTitle: "Total Brokers",
  totalStatSubtext: "Registered broker vouchers",
  activeStatKey: "activeBrokers",
  activeStatTitle: "Active Brokers",
  activeStatSubtext: "Currently active vouchers",
  nameColumnLabel: "Broker Name",
  csvFileName: "hireshala-broker-vouchers.csv",
  emptyExportText: "No broker records to export.",
  voucherType: "Broker Voucher",
  voucherTypeOptions: BROKER_VOUCHER_TYPE_OPTIONS,
  codePrefix: "BR",
  partnerLower: "broker",
  partnerLabel: "Broker",
  voucherLabel: "Broker voucher",
  deleteGuardText:
    "This broker has referral or payout history. Deactivate the broker instead of deleting it.",
  deleteModalTitle: "Delete Broker Voucher",
  deleteModalMessage: (code) =>
    `Are you sure you want to delete broker voucher "${code}"? This action cannot be undone.`,
  formCreateTitle: "Create Broker Voucher",
  formEditTitle: "Edit Broker Voucher",
  formSubtitle:
    "Add broker details, referral voucher code, commission, and payout bank details.",
  formNotice:
    "Add broker information and configure the referral voucher, commission, and optional additional student discount.",
  section1Title: "01. Broker Information",
  section2Title: "02. Broker Voucher Details",
  section3Title: "03. Broker Commission",
  section3Notice:
    "Commission payable to the broker for successful, eligible referrals. This is separate from the student's discount.",
  section5Title: "05. Broker Bank Details",
  emailPlaceholder: "broker@email.com",
  codeLabel: "Broker Voucher Code",
  codePlaceholder: "Enter unique broker code",
  codeHelpText:
    "This unique code identifies the broker responsible for the referral.",
  codeExistsError: "Broker voucher code already exists.",
  voucherNamePlaceholder: "e.g. Partner Referral 2027",
  addressPlaceholder: "Enter broker address",
  statusLabel: "Broker Voucher Status",
  viewTitle: "Broker Voucher Details",
  viewCommissionLabel: "Broker Commission",
  viewEditLabel: "Edit Broker",
  usersEmptyText: "No students have redeemed this broker voucher yet.",
  transferNotice:
    "Record each payment made to the broker. Pending commission is calculated automatically from total earned minus all recorded transfers.",
  transferHolderPlaceholder: "Broker account holder",
  transferDuplicateTxnError:
    "This transaction ID / UTR is already recorded for this broker.",
};

export const AFFILIATE_PARTNER_CONFIG = {
  moduleId: "affiliate_marketing",
  idPrefix: "affiliate",
  icon: Megaphone,
  pageTitle: "Affiliate Marketing",
  pageSubtitle:
    "Manage affiliate marketers, referral vouchers, commissions, payouts, and student discounts.",
  createButtonLabel: "Create Affiliate Voucher",
  tableHeading: "All Affiliate Vouchers",
  tableSubtext:
    "Track affiliate referral codes, earned commissions, payouts, and student usage.",
  searchPlaceholder: "Search affiliate name, code, email or mobile...",
  loadingText: "Loading affiliate vouchers...",
  emptyText:
    "No affiliate vouchers found. Create your first affiliate voucher.",
  loadErrorText: "Unable to load affiliate vouchers.",
  listKey: "affiliates",
  totalStatKey: "totalAffiliates",
  totalStatTitle: "Total Affiliates",
  totalStatSubtext: "Registered affiliate vouchers",
  activeStatKey: "activeAffiliates",
  activeStatTitle: "Active Affiliates",
  activeStatSubtext: "Currently active vouchers",
  nameColumnLabel: "Affiliate Name",
  csvFileName: "hireshala-affiliate-vouchers.csv",
  emptyExportText: "No affiliate records to export.",
  voucherType: "Affiliate Voucher",
  voucherTypeOptions: AFFILIATE_VOUCHER_TYPE_OPTIONS,
  codePrefix: "AF",
  partnerLower: "affiliate",
  partnerLabel: "Affiliate",
  voucherLabel: "Affiliate voucher",
  deleteGuardText:
    "This affiliate has referral or payout history. Deactivate the affiliate voucher instead of deleting it.",
  deleteModalTitle: "Delete Affiliate Voucher",
  deleteModalMessage: (code) =>
    `Are you sure you want to delete affiliate voucher "${code}"? This action cannot be undone.`,
  formCreateTitle: "Create Affiliate Voucher",
  formEditTitle: "Edit Affiliate Voucher",
  formSubtitle:
    "Add affiliate marketer details, referral voucher code, commission, and payout bank details.",
  formNotice:
    "Add affiliate marketer information and configure the referral voucher, commission, and optional additional student discount.",
  section1Title: "01. Affiliate Information",
  section2Title: "02. Affiliate Voucher Details",
  section3Title: "03. Affiliate Commission",
  section3Notice:
    "Commission payable to the affiliate marketer for successful, eligible referrals. This is separate from the student's discount.",
  section5Title: "05. Affiliate Bank Details",
  emailPlaceholder: "affiliate@email.com",
  codeLabel: "Affiliate Voucher Code",
  codePlaceholder: "Enter unique affiliate code",
  codeHelpText:
    "This unique code identifies the affiliate marketer responsible for the referral.",
  codeExistsError: "Affiliate voucher code already exists.",
  voucherNamePlaceholder: "e.g. Creator Affiliate 2027",
  addressPlaceholder: "Enter affiliate address",
  statusLabel: "Affiliate Voucher Status",
  viewTitle: "Affiliate Voucher Details",
  viewCommissionLabel: "Affiliate Commission",
  viewEditLabel: "Edit Affiliate",
  usersEmptyText: "No students have redeemed this affiliate voucher yet.",
  transferNotice:
    "Record each payment made to the affiliate marketer. Pending commission is calculated automatically from total earned minus all recorded transfers.",
  transferHolderPlaceholder: "Affiliate account holder",
  transferDuplicateTxnError:
    "This transaction ID / UTR is already recorded for this affiliate.",
};
