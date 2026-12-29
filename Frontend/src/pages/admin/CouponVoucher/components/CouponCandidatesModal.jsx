import { useState, useMemo } from "react";
import { Users } from "lucide-react";
import { AdminModal, AdminSearchBar } from "../../../../components/admin/common";

export default function CouponCandidatesModal({ isOpen, onClose, voucher }) {
  const [search, setSearch] = useState("");

  const candidates = useMemo(
    () => (Array.isArray(voucher?.appliedCandidates) ? voucher.appliedCandidates : []),
    [voucher]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) =>
      `${c.name || ""} ${c.email || ""} ${c.studentId || ""} ${c.program || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [candidates, search]);

  if (!voucher) return null;

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={Users}
      title={`Candidates Who Applied ${voucher.code}`}
      subtitle={`${voucher.name} • ${candidates.length} redemption${candidates.length === 1 ? "" : "s"}`}
      maxWidth="max-w-3xl"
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
      {candidates.length > 0 && (
        <AdminSearchBar
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search candidate name, email, student ID, or program..."
        />
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 px-4 text-center text-xs text-slate-400">
          {candidates.length === 0
            ? "No candidates have redeemed this coupon or voucher yet."
            : "No matching candidates found."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-3.5">Candidate</th>
                <th className="py-2.5 px-3.5">Program</th>
                <th className="py-2.5 px-3.5">Discount</th>
                <th className="py-2.5 px-3.5">Paid</th>
                <th className="py-2.5 px-3.5">Applied On</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.map((cand) => (
                <tr key={cand.id} className="hover:bg-blue-50/20">
                  <td className="py-2.5 px-3.5">
                    <div className="font-semibold text-slate-800">{cand.name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                      {cand.studentId && (
                        <span className="font-mono text-[10.5px] font-semibold text-[#005DF6]">
                          {cand.studentId}
                        </span>
                      )}
                      {cand.email && <span>{cand.email}</span>}
                    </div>
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600">{cand.program}</td>
                  <td className="py-2.5 px-3.5 font-semibold text-emerald-700">
                    − ₹{Number(cand.discountAmount || 0).toLocaleString("en-IN")}
                  </td>
                  <td className="py-2.5 px-3.5 font-semibold text-slate-800">
                    ₹{Number(cand.paidAmount || 0).toLocaleString("en-IN")}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-500">
                    {cand.appliedAt || "—"}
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
