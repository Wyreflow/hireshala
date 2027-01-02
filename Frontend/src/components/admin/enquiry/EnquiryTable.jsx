import { ChevronsUpDown, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import ViewButton from '../common/ViewButton';
import PendingDaysCell from './PendingDaysCell';

const toneByStatus = {
  'In Progress': {
    bg: 'bg-blue-50 text-blue-600 border-blue-200/60',
    dot: 'bg-blue-500',
  },
  Resolved: {
    bg: 'bg-emerald-50 text-emerald-600 border-emerald-200/60',
    dot: 'bg-emerald-500',
  },
  Pending: {
    bg: 'bg-amber-50 text-amber-600 border-amber-200/60',
    dot: 'bg-amber-500',
  },
  Closed: {
    bg: 'bg-slate-100 text-slate-600 border-slate-200/60',
    dot: 'bg-slate-500',
  },
};

export default function EnquiryTable({
  columns = [],
  enquiries = [],
  onViewProfile,
  onDeleteEnquiry,
  sortConfig,
  onSort,
}) {
  const renderSortIcon = (key) => {
    if (!sortConfig || sortConfig.key !== key) {
      return <ChevronsUpDown className="w-3 h-3 text-slate-400 opacity-80" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#0A58D0]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#0A58D0]" />
    );
  };

  return (
    <div className="w-full overflow-x-auto no-scrollbar border border-slate-100 rounded-xl font-['Inter',sans-serif]">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-bold text-slate-500 uppercase tracking-wide select-none">
            {columns.map((col) => (
              <th
                key={col.key}
                onClick={() => onSort && onSort(col.key)}
                className="px-2 py-2.5 select-none cursor-pointer hover:text-slate-800 transition-colors leading-tight"
              >
                <div className="flex items-center gap-1">
                  <span>{col.label}</span>
                  {renderSortIcon(col.key)}
                </div>
              </th>
            ))}
            <th className="px-3 py-2.5 text-center whitespace-nowrap sticky right-0 bg-slate-50 border-l border-slate-200/70 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-20 min-w-[132px]">
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white text-xs sm:text-[13px] text-slate-700">
          {enquiries.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length + 1}
                className="py-12 px-6 text-center text-xs text-slate-400"
              >
                No enquiries match your search or filters.
              </td>
            </tr>
          ) : (
            enquiries.map((enquiry) => (
              <tr
                key={enquiry.id}
                className="group border-b border-slate-100 hover:bg-blue-50/30 transition-colors text-[11px] font-normal"
              >
                {columns.map((col) => {
                  if (col.key === 'status') {
                    const statusConfig = toneByStatus[enquiry.status] || {
                      bg: 'bg-slate-50 text-slate-600 border-slate-200',
                      dot: 'bg-slate-400',
                    };
                    return (
                      <td key={col.key} className="px-2 py-2 text-[11px] whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-normal tracking-normal whitespace-nowrap shadow-2xs ${statusConfig.bg}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusConfig.dot}`} />
                          <span>{enquiry.status}</span>
                        </span>
                      </td>
                    );
                  }

                  if (col.key === 'pendingDays') {
                    return (
                      <PendingDaysCell
                        key={col.key}
                        record={enquiry}
                        className="px-2 py-2 text-[11px] whitespace-nowrap"
                      />
                    );
                  }

                  let cellVal = enquiry[col.key];
                  if (col.key === 'mobile' && !cellVal) {
                    cellVal = enquiry.whatsapp;
                  }

                  return (
                    <td
                      key={col.key}
                      className={`px-2 py-2 text-[11px] leading-snug break-words max-w-[140px] font-normal ${
                        col.key === 'uniqueId'
                          ? 'text-blue-600'
                          : col.key === 'studentId'
                          ? 'text-indigo-600'
                          : col.key === 'name'
                          ? 'text-slate-700'
                          : col.key === 'sNo'
                          ? 'text-slate-400 text-center'
                          : 'text-slate-500'
                      }`}
                    >
                      {cellVal !== undefined && cellVal !== null && cellVal !== ''
                        ? cellVal
                        : '—'}
                    </td>
                  );
                })}

                {/* Sticky Action Column with ViewButton and Delete (disabled until Resolved) */}
                <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors min-w-[132px]">
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <ViewButton
                      onClick={() => onViewProfile(enquiry)}
                      label="View"
                    />
                    {onDeleteEnquiry && (() => {
                      const canDelete = ['Resolved', 'Closed'].includes(enquiry.status);
                      return (
                        <button
                          type="button"
                          disabled={!canDelete}
                          onClick={() => canDelete && onDeleteEnquiry(enquiry)}
                          title={canDelete ? 'Delete resolved enquiry' : 'Only resolved enquiries can be deleted'}
                          aria-label={`Delete enquiry ${enquiry.uniqueId || enquiry.name || ''}`}
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
                            canDelete
                              ? 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white hover:border-rose-600 cursor-pointer'
                              : 'border-slate-200 bg-slate-100 text-slate-400 opacity-50 cursor-not-allowed'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      );
                    })()}
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
