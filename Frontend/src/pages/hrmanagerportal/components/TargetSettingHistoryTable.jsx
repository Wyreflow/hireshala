import { useState } from 'react';
import CommonPagination from '../../../components/admin/common/CommonPagination';
import { formatTargetHistoryDateTime } from '../data/managedHiringPortalData';

export default function TargetSettingHistoryTable({ historyList = [] }) {
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  const totalItems = historyList.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage) || 1;
  const paginatedList = historyList.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  return (
    <div
      id="target-setting-history"
      className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-4 scroll-mt-20"
    >
      <div>
        <h3 className="text-base font-bold text-slate-900">Target Setting History</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Track every target update made for your assigned HR accounts.
        </p>
      </div>

      <div className="border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-3.5">Date & Time</th>
                <th className="py-2.5 px-3">HR Account</th>
                <th className="py-2.5 px-3">Report Month</th>
                <th className="py-2.5 px-3">Previous Target</th>
                <th className="py-2.5 px-3">New Target</th>
                <th className="py-2.5 px-3">Changed By</th>
                <th className="py-2.5 px-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {paginatedList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    No target update records yet.
                  </td>
                </tr>
              ) : (
                paginatedList.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-3.5 font-medium text-slate-800 whitespace-nowrap">
                      {formatTargetHistoryDateTime(log)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <p className="font-bold text-slate-900 leading-tight">{log.hrName}</p>
                      <p className="text-[10px] text-slate-400">{log.hrId}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{log.reportMonth}</td>
                    <td className="py-3 px-3 text-slate-600 font-medium">{log.previousTarget}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">{log.newTarget}</td>
                    <td className="py-3 px-3 text-slate-700 font-medium whitespace-nowrap">
                      {log.changedBy}
                    </td>
                    <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{log.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Integrated Clean Pagination */}
        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={(size) => {
            setRowsPerPage(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={[5, 10, 25]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-400 gap-2 pt-0.5">
        <p>{historyList.length} total target change records</p>
        <p>Each update is recorded for audit and review.</p>
      </div>
    </div>
  );
}
