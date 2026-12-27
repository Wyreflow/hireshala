import { useState, useMemo } from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import ViewInternshipModal from './ViewInternshipModal';
import { useRouteModalId } from '../../../../components/admin/common/useRouteModalId';
import ApplicationsModal from './ApplicationsModal';
import {
  CommonPagination,
  DateRangePickerPopover,
  ViewButton,
  ApplicationsCountButton,
  AdminSelect,
  AdminSearchBar,
  ExportButton,
  exportToCsv,
} from '../../../../components/admin/common';
import { DECIDED_STATUS_TABS } from '../../../../components/admin/common/opportunityStatusTabs';
import {
  formatOpenings,
  exportOpportunityCsv,
  buildOpportunityCsvHeaders,
  buildOpportunityTableColumns,
  resolveRecruiterDisplay,
} from '../../../../utils/helper/adminMapperUtils';
import EmptyTableRow from '../../../../components/admin/common/EmptyTableRow';
import OpportunityTableHead from '../../../../components/admin/common/OpportunityTableHead';
import { OpportunityPostTypeBadge } from '../../../../components/admin/common/OpportunityStatusPill';

const INTERNSHIP_TABLE_COLUMNS = buildOpportunityTableColumns({
  profileLabel: 'Internship Profile',
  idLabel: 'Internship ID',
  compensationLabel: 'Stipend',
  includePostType: true,
});

const INTERNSHIP_CSV_HEADERS = buildOpportunityCsvHeaders({
  profileHeader: 'INTERNSHIP PROFILE',
  compensationHeader: 'STIPEND',
  includePostType: true,
});

const WORK_MODE_OPTIONS = ["Remote", "Hybrid", "On-site"];
const POST_TYPE_OPTIONS = ["Paid", "Free"];
const STIPEND_OPTIONS = ["Paid", "Unpaid"];

const STATUS_TABS = [
  { key: 'All', label: 'All' },
  { key: 'Under Review', label: 'Under Review' },
  { key: 'Rejected', label: 'Rejected' },
  { key: 'Approved / Live', label: 'Approved / Live' },
  { key: 'Recheck', label: 'Recheck' },
  { key: 'Expired', label: 'Expired' },
  { key: 'Closed', label: 'Closed' },
  { key: 'On Hold', label: 'On Hold' },
];

const parseDate = (dStr) => {
  if (!dStr) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
    return new Date(dStr);
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dStr)) {
    const [d, m, y] = dStr.split('/');
    return new Date(`${y}-${m}-${d}`);
  }
  const d = new Date(dStr);
  return Number.isNaN(d.getTime()) ? null : d;
};

export default function InternshipTable({
  internships = [],
  onStatusChange,
  onDeletePost,
  isLoading = false,
  statusTabs = DECIDED_STATUS_TABS,
  allowRecheck = true,
  showApplications = true,
}) {
  const visibleColumns = showApplications
    ? INTERNSHIP_TABLE_COLUMNS
    : INTERNSHIP_TABLE_COLUMNS.filter((col) => col.key !== 'applications' && col.key !== 'views');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusTab, setStatusTab] = useState('All');
  const [workModeFilter, setWorkModeFilter] = useState('All work modes');
  const [postTypeFilter, setPostTypeFilter] = useState('All post types');
  const [locationFilter, setLocationFilter] = useState('All locations');
  const [stipendFilter, setStipendFilter] = useState('All stipends');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Modals state
  const [selectedInternship, setSelectedInternship] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId();
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [applicationsInternship, setApplicationsInternship] = useState(null);
  const [isApplicationsModalOpen, setIsApplicationsModalOpen] = useState(false);

  // Status Counts
  const statusCounts = useMemo(() => {
    const counts = {
      All: internships.length,
      'Under Review': 0,
      Rejected: 0,
      'Approved / Live': 0,
      Recheck: 0,
      Expired: 0,
      Closed: 0,
      'On Hold': 0,
    };

    internships.forEach((item) => {
      const s = (item.status || '').toLowerCase();
      if (s === 'under review') counts['Under Review'] += 1;
      else if (s === 'rejected') counts.Rejected += 1;
      else if (s === 'live' || s === 'approved') counts['Approved / Live'] += 1;
      else if (s === 'recheck') counts.Recheck += 1;
      else if (s === 'expired') counts.Expired += 1;
      else if (s === 'closed') counts.Closed += 1;
      else if (s === 'on hold') counts['On Hold'] += 1;
    });

    return counts;
  }, [internships]);

  // Unique locations for dropdown
  const locations = useMemo(() => {
    const set = new Set();
    internships.forEach((i) => {
      if (i.location) set.add(i.location);
    });
    return Array.from(set);
  }, [internships]);

  // Filtered List
  const filteredInternships = useMemo(() => {
    return internships.filter((item) => {
      // 1. Search filter
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matches =
          (item.title || '').toLowerCase().includes(q) ||
          (item.company || '').toLowerCase().includes(q) ||
          (item.recruiterName || '').toLowerCase().includes(q) ||
          (item.email || '').toLowerCase().includes(q) ||
          (item.uniqueId || '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      // 2. Status Tab Filter
      if (statusTab !== 'All') {
        const s = (item.status || '').toLowerCase();
        if (statusTab === 'Under Review' && s !== 'under review') return false;
        if (statusTab === 'Rejected' && s !== 'rejected') return false;
        if (
          statusTab === 'Approved / Live' &&
          s !== 'live' &&
          s !== 'approved'
        )
          return false;
        if (statusTab === 'Recheck' && s !== 'recheck') return false;
        if (statusTab === 'Expired' && s !== 'expired') return false;
        if (statusTab === 'Closed' && s !== 'closed') return false;
        if (statusTab === 'On Hold' && s !== 'on hold') return false;
      }

      // 3. Work Mode Filter
      if (
        workModeFilter !== 'All work modes' &&
        item.mode?.toLowerCase() !== workModeFilter.toLowerCase()
      ) {
        return false;
      }

      // 4. Post Type Filter
      if (
        postTypeFilter !== 'All post types' &&
        item.postType?.toLowerCase() !== postTypeFilter.toLowerCase()
      ) {
        return false;
      }

      // 5. Location Filter
      if (
        locationFilter !== 'All locations' &&
        item.location !== locationFilter
      ) {
        return false;
      }

      // 6. Stipend Filter (ONLY Paid / Unpaid)
      if (stipendFilter !== 'All stipends' && stipendFilter !== 'Any stipend') {
        const st = (item.stipend || '').toLowerCase();
        const isUnpaid = st.includes('unpaid') || st === '0' || st.includes('free');
        if (stipendFilter === 'Unpaid' && !isUnpaid) return false;
        if (stipendFilter === 'Paid' && isUnpaid) return false;
      }

      // 7. Date Filter (Start Date / End Date Range)
      if (startDate) {
        const itemDate = parseDate(item.postedDate);
        const start = parseDate(startDate);
        if (itemDate && start) {
          start.setHours(0, 0, 0, 0);
          if (itemDate < start) return false;
        }
      }
      if (endDate) {
        const itemDate = parseDate(item.postedDate);
        const end = parseDate(endDate);
        if (itemDate && end) {
          end.setHours(23, 59, 59, 999);
          if (itemDate > end) return false;
        }
      }

      return true;
    });
  }, [
    internships,
    searchTerm,
    statusTab,
    workModeFilter,
    postTypeFilter,
    locationFilter,
    stipendFilter,
    startDate,
    endDate,
  ]);

  // Pagination calculation
  const totalItems = filteredInternships.length;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / rowsPerPage);
  const paginatedInternships = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredInternships.slice(start, start + rowsPerPage);
  }, [filteredInternships, currentPage, rowsPerPage]);

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusTab('All');
    setWorkModeFilter('All work modes');
    setPostTypeFilter('All post types');
    setLocationFilter('All locations');
    setStipendFilter('All stipends');
    setStartDate('');
    setEndDate('');
    setCurrentPage(1);
    toast.success('Filters reset to default');
  };

  const handleExportCSV = (isDateRangeOnly = false) => {
    exportOpportunityCsv({
      records: filteredInternships,
      emptyMessage: 'No internship records found to export',
      isDateRangeOnly,
      startDate,
      endDate,
      headers: INTERNSHIP_CSV_HEADERS,
      filePrefix: 'internship_posts',
      recordLabel: 'internship post',
      toast,
      exportToCsv,
      mapRow: (item, idx) => {
        const recruiterID = resolveRecruiterDisplay(item, idx + 1);

        return [
          idx + 1,
          item.title || '',
          item.uniqueId || '',
          item.company || '',
          item.recruiterName || '',
          recruiterID,
          item.email || '',
          item.mobile || '',
          item.stipend || '',
          formatOpenings(item),
          item.mode || '',
          item.location || '',
          item.postType || '',
          item.postedDate || '',
          item.status || '',
          item.application ?? item.activity?.totalApplications ?? 0,
          item.activity?.selected ?? 0,
          item.activity?.rejected ?? 0,
          item.activity?.pendingInterview ?? 0,
        ];
      },
    });
  };

  const handleOpenViewModal = (item) => {
    setSelectedInternship(item);
    setIsViewModalOpen(true);
    openRouteId(item?.id || item?.internshipId);
  };

  const handleOpenApplicationsModal = (item) => {
    setApplicationsInternship(item);
    setIsApplicationsModalOpen(true);
  };

  const getStatusBadge = (status) => {
    const s = (status || '').toLowerCase();
    switch (s) {
      case 'live':
      case 'approved':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-emerald-50 text-emerald-700 border border-emerald-200/60">
            Live
          </span>
        );
      case 'under review':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-amber-50 text-amber-700 border border-amber-200/60">
            Under Review
          </span>
        );
      case 'recheck':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-purple-50 text-purple-700 border border-purple-200/60">
            Recheck
          </span>
        );
      case 'rejected':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-rose-50 text-rose-700 border border-rose-200/60">
            Rejected
          </span>
        );
      case 'on hold':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-sky-50 text-sky-700 border border-sky-200/60">
            On Hold
          </span>
        );
      case 'closed':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-slate-100 text-slate-600 border border-slate-200">
            Closed
          </span>
        );
      case 'expired':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-slate-100 text-slate-600 border border-slate-200">
            Expired
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-normal bg-slate-100 text-slate-600 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  const getPostTypeBadge = (postType) => <OpportunityPostTypeBadge postType={postType} />;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs font-['Inter',sans-serif] overflow-hidden">
      {/* 1. Header: Title, Subtitle, Reset & Export Data */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
        <div>
          <h2 className="text-base font-semibold text-slate-800 tracking-tight">
            Internship posts
          </h2>
          <p className="text-xs text-slate-400 font-normal mt-0.5">
            Choose a status or filter to find a listing.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleResetFilters}
            className="h-9 px-3.5 text-xs rounded-xl bg-white border border-slate-200/90 text-slate-600 hover:bg-slate-50 font-normal inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="Reset all filters"
          >
            <RotateCcw size={13} />
            <span>Reset filters</span>
          </button>

          <ExportButton
            onClick={() => handleExportCSV(false)}
            label="Export Data"
            variant="primary"
            size={14}
          />
        </div>
      </div>

      {/* 2. Status Tabs Bar (Horizontal scrolling pills) */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-[#FAFBFD] overflow-x-auto scrollbar-hide">
        <div className="flex items-center gap-2 min-w-max">
          {STATUS_TABS.filter((tab) => statusTabs.includes(tab.key)).map((tab) => {
            const count = statusCounts[tab.key] ?? 0;
            const isActive = statusTab === tab.key;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusTab(tab.key);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs transition-all cursor-pointer select-none shrink-0 ${isActive
                  ? 'bg-[#005DF6] text-white shadow-xs font-medium'
                  : 'bg-white border border-slate-200/90 text-slate-600 hover:bg-slate-50 hover:border-slate-300 font-normal'
                  }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${isActive
                    ? 'bg-white/20 text-white font-medium'
                    : 'bg-slate-100 text-slate-500 font-normal'
                    }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Filter Controls Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 bg-white">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <AdminSearchBar
            className="flex-1 min-w-[220px]"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            onClear={() => {
              setSearchTerm('');
              setCurrentPage(1);
            }}
            placeholder="Search internship, company, recruiter, email..."
          />

          {/* Work Mode Dropdown */}
          <AdminSelect
            className="min-w-[130px]"
            value={workModeFilter}
            onChange={(val) => {
              setWorkModeFilter(val);
              setCurrentPage(1);
            }}
            placeholder="All work modes"
            placeholderValue="All work modes"
            options={WORK_MODE_OPTIONS}
          />

          {/* Post Type Dropdown */}
          <AdminSelect
            className="min-w-[120px]"
            value={postTypeFilter}
            onChange={(val) => {
              setPostTypeFilter(val);
              setCurrentPage(1);
            }}
            placeholder="All post types"
            placeholderValue="All post types"
            options={POST_TYPE_OPTIONS}
          />

          {/* Location Dropdown */}
          <AdminSelect
            className="min-w-[125px]"
            value={locationFilter}
            onChange={(val) => {
              setLocationFilter(val);
              setCurrentPage(1);
            }}
            placeholder="All locations"
            placeholderValue="All locations"
            options={locations}
          />

          {/* Stipend Dropdown (ONLY Paid / Unpaid) */}
          <AdminSelect
            className="min-w-[125px]"
            value={stipendFilter}
            onChange={(val) => {
              setStipendFilter(val);
              setCurrentPage(1);
            }}
            placeholder="All stipends"
            placeholderValue="All stipends"
            options={STIPEND_OPTIONS}
          />

          {/* Creation Date Range Picker with Presets & Clear */}
          <div className="w-[190px] sm:w-[210px]">
            <DateRangePickerPopover
              startDate={startDate}
              endDate={endDate}
              onChange={({ startDate: s, endDate: e }) => {
                setStartDate(s);
                setEndDate(e);
                setCurrentPage(1);
              }}
              onClear={() => {
                setStartDate('');
                setEndDate('');
                setCurrentPage(1);
              }}
              placeholder="Any date range"
              className="w-full"
            />
          </div>

          {/* Dedicated Export Date Range Button */}

        </div>
      </div>

      {/* 4. Table Area with Crisp Clean Alignment and Light Typography */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1790px] text-left border-collapse text-[11px]">
          <OpportunityTableHead columns={visibleColumns} />
          <tbody className="divide-y divide-slate-100 bg-white text-[11px] font-normal">
            {paginatedInternships.length === 0 ? (
              <EmptyTableRow
                colSpan={visibleColumns.length + 1}
                isLoading={isLoading}
                loadingText="Loading internship posts..."
                emptyText="No internship posts found matching your search and filter criteria."
              />
            ) : (
              paginatedInternships.map((item, idx) => {
                const serialNum = (currentPage - 1) * rowsPerPage + idx + 1;
                const recruiterID = resolveRecruiterDisplay(item, serialNum);

                return (
                  <tr
                    key={item.id || item.uniqueId}
                    className="hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal"
                  >
                    {/* 1. S.NO. */}
                    <td className="px-3 py-2.5 text-center text-slate-400 font-normal">
                      {serialNum}
                    </td>

                    {/* 2. INTERNSHIP PROFILE */}
                    <td className="px-3 py-2.5 text-left font-normal text-slate-700 whitespace-nowrap">
                      {item.title}
                    </td>

                    {/* 3. INTERNSHIP ID */}
                    <td className="px-3 py-2.5 text-left text-blue-600 font-normal whitespace-nowrap">
                      {item.uniqueId || "-"}
                    </td>

                    {/* 3. RECRUITER NAME */}
                    <td className="px-3 py-2.5 text-left text-slate-600 font-normal whitespace-nowrap">
                      {item.recruiterName}
                    </td>

                    {/* 4. RECRUITER ID */}
                    <td className="px-3 py-2.5 text-left text-blue-600 font-normal whitespace-nowrap">
                      {recruiterID}
                    </td>

                    {/* 5. COMPANY NAME */}
                    <td className="px-3 py-2.5 text-left font-normal text-slate-600 whitespace-nowrap">
                      {item.company}
                    </td>

                    {/* 6. MOBILE NO. */}
                    <td className="px-3 py-2.5 text-left text-slate-500 font-normal whitespace-nowrap">
                      {item.mobile}
                    </td>

                    {/* 7. EMAIL ID */}
                    <td className="px-3 py-2.5 text-left text-slate-500 font-normal whitespace-nowrap">
                      {item.email}
                    </td>

                    {/* 8. STIPEND */}
                    <td className="px-3 py-2.5 text-left text-slate-700 font-normal whitespace-nowrap">
                      {item.stipend}
                    </td>

                    {/* 9. NO. OF OPENINGS */}
                    <td className="px-3 py-2.5 text-center text-slate-600 font-normal whitespace-nowrap">
                      {formatOpenings(item)}
                    </td>

                    {/* 10. WORK MODE */}
                    <td className="px-3 py-2.5 text-left text-slate-600 font-normal whitespace-nowrap">
                      {item.mode}
                    </td>

                    {/* 10. LOCATION */}
                    <td className="px-3 py-2.5 text-left text-slate-600 font-normal whitespace-nowrap">
                      {typeof item.location === 'object'
                        ? ([item.location?.city, item.location?.state, item.location?.country].filter(Boolean).join(', ') || 'Remote')
                        : (item.location || 'Remote')}
                    </td>

                    {/* 11. POST TYPE */}
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      {getPostTypeBadge(item.postType)}
                    </td>

                    {/* 12. DATE POSTED */}
                    <td className="px-3 py-2.5 text-left text-slate-500 font-normal whitespace-nowrap">
                      {item.postedDate}
                    </td>

                    {/* 13. STATUS */}
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      {getStatusBadge(item.status)}
                    </td>

                    {/* 14. APPLICATIONS / ACTIVITY */}
                    {showApplications && (
                      <>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <ApplicationsCountButton
                            total={item.application ?? item.activity?.totalApplications ?? 0}
                            onClick={() => handleOpenApplicationsModal(item)}
                          />
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span
                            title="Total Views"
                            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[12px] font-medium text-slate-700 tabular-nums"
                          >
                            <Eye className="size-3.5 text-[#2563EB]/80 shrink-0" />
                            <span>{item.views ?? 0}</span>
                          </span>
                        </td>
                      </>
                    )}

                    {/* 15. ACTION */}
                    <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
                      <ViewButton
                        onClick={() => handleOpenViewModal(item)}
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

      {/* 5. Pagination Bar (CommonPagination component with custom page sizes) */}
      <CommonPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        rowsPerPage={rowsPerPage}
        pageSizeOptions={[10, 25, 50, 100, 500, 1000]}
        onPageChange={(page) => setCurrentPage(page)}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setCurrentPage(1);
        }}
      />

      {/* View Internship Details Modal (Screenshot 2) */}
      <ViewInternshipModal
        isOpen={isViewModalOpen}
        onClose={() => {
          setIsViewModalOpen(false);
          closeRouteId();
        }}
        internship={
          selectedInternship
            ? internships.find((item) => item.id === selectedInternship.id) || selectedInternship
            : null
        }
        onStatusChange={onStatusChange}
        onDeletePost={onDeletePost}
        allowRecheck={allowRecheck}
        onOpenApplications={(item) => {
          setIsViewModalOpen(false);
          handleOpenApplicationsModal(item);
        }}
      />

      {/* Applications Modal (Screenshot 1) */}
      <ApplicationsModal
        isOpen={isApplicationsModalOpen}
        onClose={() => setIsApplicationsModalOpen(false)}
        internship={applicationsInternship}
      />
    </div>
  );
}
