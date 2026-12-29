export const INITIAL_COMMISSION_DEFAULTS = {
  type: "Fixed",
  value: 1000,
};

export const REFERRAL_STATUS_FILTER_OPTIONS = [
  { value: "All", label: "All Status" },
  { value: "Active", label: "Active" },
  { value: "Inactive", label: "Inactive" },
];

export const REFERRAL_PROGRAM_FILTER_OPTIONS = [
  { value: "All", label: "All Programs" },
  { value: "Internship Program", label: "Internship Program" },
  { value: "Corporate Launchpad", label: "Corporate Launchpad" },
];

export const BANK_VERIFICATION_STATUSES = [
  "Not Submitted",
  "Not Verified",
  "Verified",
  "Rejected",
];

export const formatINR = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

export const getApprovedReferralCount = (account) =>
  (account?.referrals || []).filter((r) => r.status === "Approved").length;

export const getEarnedCommission = (account) =>
  (account?.referrals || [])
    .filter((r) => r.status === "Approved")
    .reduce((sum, r) => sum + Number(r.commission || 0), 0);

export const getPaidCommission = (account) =>
  (account?.payouts || []).reduce((sum, p) => sum + Number(p.amount || 0), 0);

export const getRemainingCommission = (account) =>
  Math.max(0, getEarnedCommission(account) - getPaidCommission(account));

export const formatCommissionLabel = (type, value) =>
  type === "Fixed" ? `${formatINR(value)} / referral` : `${Number(value || 0)}%`;
