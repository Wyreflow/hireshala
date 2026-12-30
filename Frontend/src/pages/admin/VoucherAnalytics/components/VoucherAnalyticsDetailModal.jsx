import { BarChart3 } from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import { formatInr } from "../utils/voucherAnalyticsUtils";

export default function VoucherAnalyticsDetailModal({
  isOpen,
  onClose,
  record,
}) {
  if (!record) return null;

  const metrics = [
    ["Voucher ID", record.displayId || record.id],
    ["Voucher Code", record.code],
    ["Owner", record.owner],
    ["Category", record.categoryLabel],
    ["Program", record.program],
    ["Created", record.createdAt || "—"],
    ["Enrollments", Number(record.uses || 0).toLocaleString("en-IN")],
    ["Revenue", formatInr(record.revenue)],
    ["Discount", formatInr(record.discount)],
    ["Commission Earned", formatInr(record.earned)],
    ["Commission Paid", formatInr(record.paid)],
    ["Commission Pending", formatInr(record.pending)],
  ];

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={BarChart3}
      title={`${record.code} – Performance`}
      subtitle={`${record.owner} • ${record.categoryLabel}`}
      maxWidth="max-w-2xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
        >
          Close
        </button>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {metrics.map(([label, val]) => (
          <div
            key={label}
            className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
          >
            <div className="text-[11px] font-medium text-slate-400">{label}</div>
            <div className="mt-1 text-xs font-semibold text-slate-800 break-words">
              {String(val)}
            </div>
          </div>
        ))}
      </div>
    </AdminModal>
  );
}
