import { TicketPercent } from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import {
  STATUS_BADGE_MAP,
  formatCouponDiscount,
} from "../utils/couponHelpers";

export default function CouponViewModal({
  isOpen,
  onClose,
  voucher,
  canEdit = false,
  onEdit,
  onViewCandidates,
}) {
  if (!voucher) return null;

  const appliedCandidates = Array.isArray(voucher.appliedCandidates)
    ? voucher.appliedCandidates
    : [];

  const remaining =
    voucher.usageType === "Unlimited"
      ? "Unlimited"
      : Math.max(0, Number(voucher.usageLimit || 0) - Number(voucher.usedCount || 0));

  const details = [
    ["Discount Coupon Name", voucher.name],
    ["Code", voucher.code],
    ["Type", voucher.voucherType === "Coupon" ? "Coupon" : "Discount Coupon"],
    ["Discount Type", voucher.discountType],
    ["Discount Value", formatCouponDiscount(voucher)],
    ["Applicable Program", voucher.applicableProgram],
    ["Valid For Uses", voucher.usageType],
    [
      "Maximum Uses",
      voucher.usageType === "Unlimited" ? "Unlimited" : voucher.usageLimit,
    ],
    ["Used Uses", voucher.usedCount ?? 0],
    ["Remaining Uses", remaining],
    ["Expiry", voucher.expiryType],
    [
      "Expiry Date",
      voucher.expiryType === "Lifetime" ? "Lifetime" : voucher.expiryDate || "—",
    ],
    ["Created On", voucher.createdAt || "—"],
    ["Current Status", voucher.effectiveStatus || voucher.status],
    [
      "Candidates Applied",
      appliedCandidates.length > 0
        ? `${appliedCandidates.length} candidate${appliedCandidates.length === 1 ? "" : "s"}`
        : "No redemptions yet",
    ],
    ["Internal Note", voucher.internalNote || "—"],
  ];

  const badgeTone =
    STATUS_BADGE_MAP[voucher.effectiveStatus || voucher.status] ||
    STATUS_BADGE_MAP.Active;

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={TicketPercent}
      title="Discount Coupon Details"
      subtitle={`${voucher.voucherId || ""} • ${voucher.code}`}
      maxWidth="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Close
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit?.(voucher)}
              className="h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              Edit Discount Coupon
            </button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {details.map(([label, val]) => (
          <div
            key={label}
            className={`rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 ${
              label === "Internal Note" ? "sm:col-span-2" : ""
            }`}
          >
            <div className="text-[11px] font-medium text-slate-400">
              {label}
            </div>
            {label === "Current Status" ? (
              <span
                className={`mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeTone}`}
              >
                {val}
              </span>
            ) : label === "Candidates Applied" && appliedCandidates.length > 0 && onViewCandidates ? (
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">{val}</span>
                <button
                  type="button"
                  onClick={() => onViewCandidates(voucher)}
                  className="text-[11px] font-semibold text-[#005DF6] hover:underline cursor-pointer"
                >
                  View list
                </button>
              </div>
            ) : (
              <div className="mt-1 text-xs font-semibold text-slate-800 break-words">
                {String(val)}
              </div>
            )}
          </div>
        ))}
      </div>
    </AdminModal>
  );
}
