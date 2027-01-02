import { ExternalLink } from 'lucide-react';
import StatusBadge from './StatusBadge';
import ViewButton from '../../../../components/admin/common/ViewButton';
import ExportButton from '../../../../components/admin/common/ExportButton';
import { safeExternalUrl } from '../../../../utils/security/safeExternalUrl';

export default function RecruiterTable({
  rows = [],
  onViewRecruiter,
  onExportFiltered,
  pagination,
}) {
  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
      {/* Table Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-bold text-slate-900">Recruiter Account List</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Open a profile to review submitted details and approve, reject, edit, blacklist or block access.
          </p>
        </div>
        <ExportButton
          onClick={onExportFiltered}
          label="Export filtered list"
        />
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1500px] text-left border-collapse">
          <thead>
            <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none">
              <th className="px-3 py-3 text-center w-12">
                S.No
              </th>
              <th className="px-3 py-3">
                Company Name
              </th>
              <th className="px-3 py-3">
                Recruiter Name
              </th>
              <th className="px-3 py-3">
                Recruiter ID
              </th>
              <th className="px-3 py-3">
                Designation
              </th>
              <th className="px-3 py-3">
                Email ID
              </th>
              <th className="px-3 py-3">
                Mobile No.
              </th>
              <th className="px-3 py-3">
                Location
              </th>
              <th className="px-3 py-3">
                Company Website
              </th>
              <th className="px-3 py-3">
                Company Size
              </th>
              <th className="px-3 py-3">
                Headquarters
              </th>
              <th className="px-3 py-3">
                Account Creation Date
              </th>
              <th className="px-3 py-3">
                Profile Completion
              </th>
              <th className="px-3 py-3">
                Account Status
              </th>
              <th className="px-3 py-3">
                Last Login
              </th>
              <th className="px-3 py-3 text-center sticky right-0 bg-[#FAFBFD] z-10">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={16} className="text-center py-12 text-slate-400 text-xs">
                  No recruiter accounts match the selected filters.
                </td>
              </tr>
            ) : (
              rows.map((r, index) => {
                return (
                  <tr
                    key={r.id || r.uniqueId || index}
                    className="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal text-slate-600"
                  >
                    {/* S.NO. */}
                    <td className="px-3 py-2.5 text-center font-normal text-slate-400">{index + 1}</td>

                    {/* COMPANY NAME */}
                    <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                      {r.company}
                    </td>

                    {/* RECRUITER NAME */}
                    <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                      {r.name}
                    </td>

                    {/* UNIQUE ID */}
                    <td className="px-3 py-2.5 font-normal text-blue-600 whitespace-nowrap">
                      {r.uniqueId}
                    </td>

                    {/* DESIGNATION */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.designation}
                    </td>

                    {/* EMAIL ID */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.email || r.companyEmail}
                    </td>

                    {/* MOBILE NO. */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.mobile || r.contact}
                    </td>

                    {/* LOCATION */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.location}
                    </td>

                    {/* COMPANY WEBSITE */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {(() => {
                        const safeWebsite = safeExternalUrl(r.website);
                        if (safeWebsite) {
                          return (
                            <a
                              href={safeWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                            >
                              Visit website
                              <ExternalLink size={11} />
                            </a>
                          );
                        }
                        return r.website ? (
                          <span className="text-slate-500">{r.website}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        );
                      })()}
                    </td>

                    {/* COMPANY SIZE */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.companySize}
                    </td>

                    {/* HEADQUARTERS */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.headquarters || r.location}
                    </td>

                    {/* ACCOUNT CREATION DATE */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.accountCreationDate || r.dateOfJoining}
                    </td>

                    {/* PROFILE COMPLETION */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {(() => {
                        const pct =
                          typeof r.profileCompletionPercentage === 'number'
                            ? r.profileCompletionPercentage
                            : r.profileCompleted
                              ? 100
                              : 0;
                        const barColor =
                          pct >= 100
                            ? 'bg-emerald-500'
                            : pct >= 50
                              ? 'bg-amber-500'
                              : 'bg-rose-500';
                        const textColor =
                          pct >= 100
                            ? 'text-emerald-700'
                            : pct >= 50
                              ? 'text-amber-700'
                              : 'text-rose-700';
                        return (
                          <div className="flex items-center gap-2 min-w-[92px]">
                            <div className="w-14 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${barColor} rounded-full transition-all`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className={`text-[11px] font-semibold tabular-nums ${textColor}`}>
                              {pct}%
                            </span>
                          </div>
                        );
                      })()}
                    </td>

                    {/* ACCOUNT STATUS */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StatusBadge status={r.status} accessBlocked={r.accessBlocked} />
                    </td>

                    {/* LAST LOGIN */}
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                      {r.lastLogin}
                    </td>

                    {/* ACTION */}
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

      {/* Seamless Pagination inside table card */}
      {pagination}
    </div>
  );
}