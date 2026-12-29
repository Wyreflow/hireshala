import { Handshake } from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import {
  STATUS_BADGE_MAP,
  formatBrokerCommission,
  formatRupees,
  formatStudentAdditionalDiscount,
} from "../utils/brokerVoucherHelpers";

export default function BrokerViewModal({
  isOpen,
  onClose,
  broker,
  canEdit = false,
  onEdit,
  onViewUsers,
  onViewTransfers,
}) {
  if (!broker) return null;

  const appliedUsers = Array.isArray(broker.appliedUsers)
    ? broker.appliedUsers
    : [];

  const details = [
    ["Broker Name", broker.name],
    ["Email ID", broker.email],
    ["Mobile Number", broker.mobile],
    ["WhatsApp Number", broker.whatsapp || "—"],
    ["Instagram", broker.instagram || "—"],
    ["LinkedIn", broker.linkedin || "—"],
    ["Address", broker.address || "—"],
    ["Voucher Name", broker.voucherName],
    ["Voucher Code", broker.code],
    ["Applicable Program", broker.applicableProgram],
    [
      "Target Uses",
      broker.usageType === "Unlimited" ? "Unlimited" : broker.usageLimit,
    ],
    ["Successful Referrals", broker.usedCount ?? 0],
    [
      "Expiry",
      broker.expiryType === "Lifetime" ? "Lifetime" : broker.expiryDate || "—",
    ],
    ["Broker Commission", formatBrokerCommission(broker)],
    ["Student Additional Discount", formatStudentAdditionalDiscount(broker)],
    [
      "Total Commission Earned",
      Number(broker.pendingPaymentCount || 0) > 0 &&
      Number(broker.totalCommission || 0) === 0
        ? "Pending Payment"
        : Number(broker.pendingPaymentCount || 0) > 0
          ? `${formatRupees(broker.totalCommission)} (${broker.pendingPaymentCount} Pending Payment)`
          : formatRupees(broker.totalCommission),
    ],
    ["Amount Transferred", formatRupees(broker.transferredAmount)],
    ["Pending Commission", formatRupees(broker.pendingCommission)],
    ["Account Holder", broker.accountHolder || "—"],
    ["Account Number", broker.accountNumber || "—"],
    ["Bank Name", broker.bankName || "—"],
    ["IFSC Code", broker.ifsc || "—"],
    ["Branch", broker.branch || "—"],
    ["Status", broker.effectiveStatus || broker.status],
    [
      "Students Using Voucher",
      appliedUsers.length > 0
        ? `${appliedUsers.length} student${appliedUsers.length === 1 ? "" : "s"}`
        : "No referrals yet",
    ],
    ["Internal Notes", broker.note || "—"],
  ];

  const badgeTone =
    STATUS_BADGE_MAP[broker.effectiveStatus || broker.status] ||
    STATUS_BADGE_MAP.Active;

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={Handshake}
      title="Broker Voucher Details"
      subtitle={`${broker.name} • ${broker.code}`}
      maxWidth="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Close
          </button>
          {onViewTransfers && (
            <button
              type="button"
              onClick={() => onViewTransfers(broker)}
              className="h-9 px-4 rounded-xl border border-blue-200 bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-semibold text-[#005DF6] transition cursor-pointer"
            >
              Transfers ({(broker.transfers || []).length})
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit?.(broker)}
              className="h-9 px-4 rounded-xl bg-[#005DF6] hover:bg-[#0048C0] text-white text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              Edit Broker
            </button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {details.map(([label, val]) => (
          <div
            key={label}
            className={`rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 ${
              label === "Internal Notes" || label === "Address"
                ? "sm:col-span-2"
                : ""
            }`}
          >
            <div className="text-[11px] font-medium text-slate-400">
              {label}
            </div>
            {label === "Status" ? (
              <span
                className={`mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeTone}`}
              >
                {val}
              </span>
            ) : label === "Students Using Voucher" &&
              appliedUsers.length > 0 &&
              onViewUsers ? (
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">{val}</span>
                <button
                  type="button"
                  onClick={() => onViewUsers(broker)}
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
