import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { AdminModal, AdminSearchBar } from "../../../../components/admin/common";
import {
  BROKER_PARTNER_CONFIG,
  formatRupees,
} from "../utils/brokerVoucherHelpers";

export default function BrokerUsersModal({
  isOpen,
  onClose,
  broker,
  partnerConfig = BROKER_PARTNER_CONFIG,
}) {
  const [search, setSearch] = useState("");

  const users = useMemo(
    () => (Array.isArray(broker?.appliedUsers) ? broker.appliedUsers : []),
    [broker]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.studentId || ""} ${u.name || ""} ${u.mobile || ""} ${u.email || ""} ${u.program || ""} ${u.transactionId || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [users, search]);

  if (!broker) return null;

  const pendingPaymentUsers = users.filter(
    (u) => u?.commissionStatus === "Pending Payment"
  ).length;
  const confirmedCommission =
    users.length > 0
      ? users.reduce(
          (sum, u) =>
            sum +
            (u?.commissionStatus === "Pending Payment"
              ? 0
              : Number(u?.commissionEarned || 0)),
          0
        )
      : Number(broker.totalCommission || 0);

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={Users}
      title={`Students Using ${broker.code}`}
      subtitle={`${broker.name} • ${broker.applicableProgram}`}
      maxWidth="max-w-4xl"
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
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-blue-100 bg-[#F7F9FD] px-4 py-3 text-xs text-slate-600">
        <span>
          Total users:{" "}
          <strong className="text-[#005DF6] font-bold">{users.length}</strong>
        </span>
        <span>
          Voucher code:{" "}
          <strong className="text-[#005DF6] font-mono">{broker.code}</strong>
        </span>
        <span>
          Commission Earned:{" "}
          <strong className="text-slate-900 font-bold">
            {formatRupees(confirmedCommission)}
          </strong>
        </span>
        {pendingPaymentUsers > 0 && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-amber-50 text-amber-700 border-amber-200">
            Pending Payment: {pendingPaymentUsers}
          </span>
        )}
      </div>

      {users.length > 0 && (
        <AdminSearchBar
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student ID, name, mobile, email, or program..."
        />
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 px-4 text-center text-xs text-slate-400">
          {users.length === 0
            ? partnerConfig.usersEmptyText
            : "No matching student referrals found."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-3.5">Student ID</th>
                <th className="py-2.5 px-3.5">Name</th>
                <th className="py-2.5 px-3.5">Mobile</th>
                <th className="py-2.5 px-3.5">Email</th>
                <th className="py-2.5 px-3.5">Program Used</th>
                <th className="py-2.5 px-3.5">Discount</th>
                <th className="py-2.5 px-3.5">Paid</th>
                <th className="py-2.5 px-3.5">Commission</th>
                <th className="py-2.5 px-3.5">Applied Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-blue-50/20">
                  <td className="py-2.5 px-3.5 font-mono text-[11px] font-semibold text-[#005DF6]">
                    {u.studentId || "—"}
                  </td>
                  <td className="py-2.5 px-3.5 font-semibold text-slate-800">
                    {u.name || "—"}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600">
                    {u.mobile || "—"}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600">
                    {u.email || "—"}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600">
                    {u.program || "—"}
                  </td>
                  <td className="py-2.5 px-3.5 font-semibold text-emerald-700">
                    {Number(u.discountAmount || 0) > 0
                      ? `− ${formatRupees(u.discountAmount)}`
                      : "—"}
                  </td>
                  <td className="py-2.5 px-3.5 font-semibold text-slate-800">
                    <div>{formatRupees(u.paidAmount)}</div>
                    {Number(u.remainingAmount || 0) > 0 && (
                      <div className="text-[10px] font-medium text-amber-700 mt-0.5">
                        of {formatRupees(u.totalFee)} (Due {formatRupees(u.remainingAmount)})
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 font-semibold text-indigo-700">
                    {u.commissionStatus === "Pending Payment" ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-amber-50 text-amber-700 border-amber-200">
                        Pending Payment
                      </span>
                    ) : (
                      formatRupees(u.commissionEarned)
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-500">
                    {u.appliedAt || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminModal>
  );
}
