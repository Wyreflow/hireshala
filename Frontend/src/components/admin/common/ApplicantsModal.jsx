import { useState, useMemo, lazy, Suspense } from 'react';
import { X, ChevronsUpDown } from 'lucide-react';
import toast from 'react-hot-toast';
import CommonPagination from './CommonPagination';
import ViewButton from './ViewButton';
import useAdminApplicants from '../../../hooks/useAdminApplicants';
import ApplicantsStateRow from './ApplicantsStateRow';
import { escapeCsvCell } from '../../../utils/helper/exportCsv';
import { canCurrentUserExportCsv } from '../../../utils/helper/roleUtils';

const CandidateViewModal = lazy(() => import('./CandidateViewModal'));

/**
 * Applications popup shared by the admin Posted Jobs and Posted Internships pages.
 * The wrapper passes the entity, how to fetch its applicants and the wording.
 */
export default function ApplicantsModal({
  isOpen,
  onClose,
  entity,
  entityId,
  fetcher,
  title,
  company,
  emptyText,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  // Applicants always come from the backend; nothing is faked on the client.
  const {
    applicants: defaultApplicants,
    counts,
    isLoading,
    error: loadError,
    reload,
  } = useAdminApplicants({ isOpen, id: entityId, fetcher });

  const filteredApplicants = useMemo(() => {
    return defaultApplicants.filter((app) => {
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        app.uniqueId?.toLowerCase().includes(q) ||
        app.name.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.education.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'All' ||
        app.appStatus.toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }, [defaultApplicants, searchTerm, statusFilter]);

  const [prevApplicantFilterKey, setPrevApplicantFilterKey] = useState(`${searchTerm}|${statusFilter}`);
  const applicantFilterKey = `${searchTerm}|${statusFilter}`;
  if (applicantFilterKey !== prevApplicantFilterKey) {
    setPrevApplicantFilterKey(applicantFilterKey);
    setCurrentPage(1);
  }

  // Pagination calculations
  const totalPages = Math.ceil(filteredApplicants.length / rowsPerPage) || 1;
  const paginatedApplicants = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage;
    return filteredApplicants.slice(startIndex, startIndex + rowsPerPage);
  }, [filteredApplicants, currentPage, rowsPerPage]);

  if (!isOpen || !entity) return null;

  const { total: totalCount, selected: selectedCount, rejected: rejectedCount, pending: pendingCount } = counts;

  const handleExportCSV = () => {
    if (!canCurrentUserExportCsv()) return;
    if (filteredApplicants.length === 0) {
      toast.error('No candidate applications to export');
      return;
    }

    const headers = [
      'S.No',
      'Unique ID',
      'Candidate Name',
      'Email ID',
      'Education',
      'Application Status',
      'Interview Status',
    ];

    const rows = filteredApplicants.map((a, i) => [
      i + 1,
      a.uniqueId || '',
      a.name || '',
      a.email || '',
      a.education || '',
      a.appStatus || '',
      a.interviewStatus || '',
    ]);

    const csvContent = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${title.replace(/\s+/g, '_')}_applications.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Applications exported successfully');
  };

  const getAppStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'selected':
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-emerald-50 text-emerald-700 border border-emerald-200/60">
            Selected
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-rose-50 text-rose-700 border border-rose-200/60">
            Rejected
          </span>
        );
      case 'not shortlisted':
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-rose-50 text-rose-700 border border-rose-200/60">
            Not Shortlisted
          </span>
        );
      case 'pending':
      default:
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-amber-50 text-amber-700 border border-amber-200/60">
            Pending
          </span>
        );
    }
  };

  const getInterviewStatusCell = (status) => {
    if (status?.toLowerCase() === 'completed') {
      return (
        <span className="text-xs font-normal text-slate-600">
          Completed
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-amber-50 text-amber-700 border border-amber-200/60">
        Pending
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs font-['Inter',sans-serif] animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-white shrink-0">
          <div>
            <h3 className="text-lg font-medium text-slate-800 tracking-tight">
              Applications · {title}
            </h3>
            <p className="text-xs text-slate-400 font-normal mt-0.5">
              {company} · {totalCount} applications
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* 4 Application Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-4 shadow-2xs">
              <span className="text-[11px] font-normal text-slate-400 block mb-1">
                Total applications
              </span>
              <div className="text-xl sm:text-2xl font-medium text-slate-800">
                {totalCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-4 shadow-2xs">
              <span className="text-[11px] font-normal text-slate-400 block mb-1">
                Selected
              </span>
              <div className="text-xl sm:text-2xl font-medium text-slate-800">
                {selectedCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-4 shadow-2xs">
              <span className="text-[11px] font-normal text-slate-400 block mb-1">
                Rejected
              </span>
              <div className="text-xl sm:text-2xl font-medium text-slate-800">
                {rejectedCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-4 shadow-2xs">
              <span className="text-[11px] font-normal text-slate-400 block mb-1">
                Pending interview
              </span>
              <div className="text-xl sm:text-2xl font-medium text-slate-800">
                {pendingCount}
              </div>
            </div>
          </div>

          {/* Search candidate or email & Status Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="flex-1 w-full">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search candidate, unique ID or email"
                className="w-full h-9.5 px-3.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-all font-normal"
              />
            </div>

            <div className="relative w-full sm:w-auto min-w-[140px]">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full appearance-none h-9.5 pl-3.5 pr-8 text-xs bg-white border border-slate-200 rounded-lg text-slate-600 hover:border-slate-300 focus:outline-none focus:border-blue-500 transition-all cursor-pointer font-normal"
              >
                <option value="All">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="Selected">Selected</option>
                <option value="Not Shortlisted">Not Shortlisted</option>
                <option value="Rejected">Rejected</option>
              </select>
              <ChevronsUpDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Applications Table with Proper Alignment and Light Typography */}
          <div className="overflow-x-auto border border-slate-200/70 rounded-xl bg-white shadow-2xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none">
                  <th className="py-3 px-3 text-center w-14">S.No</th>
                  <th className="py-3 px-3 text-center w-28">Unique ID</th>
                  <th className="py-3 px-3 text-left">Candidate</th>
                  <th className="py-3 px-3 text-left">Email</th>
                  <th className="py-3 px-3 text-left">Education</th>
                  <th className="py-3 px-3 text-center w-36">Application Status</th>
                  <th className="py-3 px-3 text-center w-36">Interview Status</th>
                  <th className="py-3 px-3 text-center w-28 sticky right-0 bg-[#FAFBFD] z-10">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white text-[11px] text-slate-600">
                {isLoading || loadError || paginatedApplicants.length === 0 ? (
                  <ApplicantsStateRow
                    isLoading={isLoading}
                    error={loadError}
                    onRetry={reload}
                    hasApplicants={defaultApplicants.length > 0}
                    emptyText={emptyText}
                  />
                ) : (
                  paginatedApplicants.map((app, idx) => {
                    const serialNumber = (currentPage - 1) * rowsPerPage + idx + 1;
                    return (
                      <tr
                        key={app.id || idx}
                        className="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal text-slate-600"
                      >
                        {/* 1. S.NO. -> text-center */}
                        <td className="px-3 py-2.5 text-center text-slate-400 font-normal whitespace-nowrap">
                          {serialNumber}
                        </td>

                        {/* 2. UNIQUE ID -> text-center */}
                        <td className="px-3 py-2.5 text-center font-normal text-blue-600 whitespace-nowrap">
                          {app.uniqueId}
                        </td>

                        {/* 3. CANDIDATE -> text-left */}
                        <td className="px-3 py-2.5 text-left font-normal text-slate-700 whitespace-nowrap">
                          {app.name}
                        </td>

                        {/* 4. EMAIL -> text-left */}
                        <td className="px-3 py-2.5 text-left text-slate-500 font-normal whitespace-nowrap">
                          {app.email}
                        </td>

                        {/* 5. EDUCATION -> text-left */}
                        <td className="px-3 py-2.5 text-left text-slate-500 font-normal whitespace-nowrap">
                          {app.education}
                        </td>

                        {/* 6. APPLICATION STATUS -> text-center */}
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          {getAppStatusBadge(app.appStatus)}
                        </td>

                        {/* 7. INTERVIEW STATUS -> text-center */}
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          {getInterviewStatusCell(app.interviewStatus)}
                        </td>

                        {/* 8. ACTION -> text-center */}
                        <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
                          <ViewButton
                            onClick={() => setSelectedCandidate(app)}
                            label="View"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {/* Pagination Controls */}
            {filteredApplicants.length > 0 && (
              <CommonPagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredApplicants.length}
                rowsPerPage={rowsPerPage}
                pageSizeOptions={[10, 25, 50, 100, 500, 1000]}
                onPageChange={setCurrentPage}
                onRowsPerPageChange={(size) => {
                  setRowsPerPage(size);
                  setCurrentPage(1);
                }}
              />
            )}
          </div>

        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-normal transition-colors cursor-pointer border border-slate-200/60"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium shadow-2xs transition-colors cursor-pointer"
          >
            Export applications
          </button>
        </div>
      </div>

      {/* 5-Section Candidate Profile View Modal matching User Management screenshot */}
      {selectedCandidate && (
        <Suspense fallback={null}>
          <CandidateViewModal
            user={selectedCandidate}
            requireFullProfile
            onClose={() => setSelectedCandidate(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
