import { memo } from "react";
import { ExternalLink } from "lucide-react";
import StatusBadge from "../../RecruiterAccounts/Components/StatusBadge";
import ViewButton from "../../../../components/admin/common/ViewButton";
import ExportButton from "../../../../components/admin/common/ExportButton";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";

const AdminCreatedRecruiterTable = memo(function AdminCreatedRecruiterTable({
  rows = [],
  startIndex = 0,
  onViewRecruiter,
  onExportFiltered,
  pagination,
}) {
  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden font-['Inter',sans-serif]">
      {/* Table Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Admin Created Recruiter List
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            All accounts created here are pre-verified. Open a recruiter to view or update profile, company, plan, or access.
          </p>
        </div>
        <ExportButton
          onClick={onExportFiltered}
          label="Export filtered list"
        />
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1400px] text-left border-collapse">
          <thead>
            <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none">
              <th className="px-3 py-3 text-center w-12">S.No</th>
              <th className="px-3 py-3">Company Name</th>
              <th className="px-3 py-3">Recruiter Name</th>
              <th className="px-3 py-3">Recruiter ID</th>
              <th className="px-3 py-3">Designation</th>
              <th className="px-3 py-3">Email ID</th>
              <th className="px-3 py-3">Mobile No.</th>
              <th className="px-3 py-3">Location</th>
              <th className="px-3 py-3">Company Website</th>
              <th className="px-3 py-3">Company Size</th>
              <th className="px-3 py-3">Account Creation Date</th>
              <th className="px-3 py-3">Profile Completion</th>
              <th className="px-3 py-3">Verification Status</th>
              <th className="px-3 py-3">Last Login</th>
              <th className="px-3 py-3 text-center sticky right-0 bg-[#FAFBFD] z-10">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={15}
                  className="text-center py-12 text-slate-400 text-xs"
                >
                  No admin-created recruiter accounts match the selected filters.
                </td>
              </tr>
            ) : (
              rows.map((r, index) => {
                const pct =
                  typeof r.profileCompletionPercentage === "number"
                    ? r.profileCompletionPercentage
                    : r.profileCompleted
                      ? 100
                      : 0;
                const barColor =
                  pct >= 100
                    ? "bg-emerald-500"
                    : pct >= 50
                      ? "bg-amber-500"
                      : "bg-rose-500";
                const textColor =
                  pct >= 100
                    ? "text-emerald-700"
                    : pct >= 50
                      ? "text-amber-700"
                      : "text-rose-700";
                const safeWebsite = safeExternalUrl(r.website);

                return (
                  <tr
                    key={r.id || r.uniqueId || index}
                    className="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal text-slate-600"
                  >
                    <td className="px-3 py-2.5 text-center font-normal text-slate-400 tabular-nums">
                      {startIndex + index + 1}
                    </td>

                    <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                      {r.company || "—"}
                    </td>

                    <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                      {r.name || "—"}
                    </td>

                    <td className="px-3 py-2.5 font-normal text-blue-600 whitespace-nowrap">
                      {r.uniqueId || "—"}
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.designation || "—"}
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.email || r.companyEmail || "—"}
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.mobile || r.contactNo || "—"}
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.location || "—"}
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {safeWebsite ? (
                        <a
                          href={safeWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                        >
                          Visit website
                          <ExternalLink size={11} />
                        </a>
                      ) : r.website ? (
                        <span className="text-slate-500">{r.website}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.companySize || "—"}
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal tabular-nums">
                      {r.accountCreationDate || "—"}
                    </td>

                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2 min-w-[92px]">
                        <div className="w-14 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${barColor} rounded-full transition-all`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-semibold tabular-nums ${textColor}`}
                        >
                          {pct}%
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StatusBadge
                        status={r.status}
                        accessBlocked={r.accessBlocked}
                      />
                    </td>

                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.lastLogin || "Never"}
                    </td>

                    <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
                      <ViewButton
                        onClick={() => onViewRecruiter?.(r)}
                        label="View"
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pagination}
    </div>
  );
});

export default AdminCreatedRecruiterTable;
