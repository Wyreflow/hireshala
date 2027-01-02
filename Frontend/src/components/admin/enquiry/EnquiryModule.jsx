import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import EnquiryStats from './EnquiryStats.jsx';
import EnquiryToolbar from './EnquiryToolbar.jsx';
import EnquiryTable from './EnquiryTable.jsx';
import { AdminPageHeader, CommonPagination, exportToCsv } from '../common';
import { useRouteModalId } from '../common/useRouteModalId';
import { canCurrentUserExportCsv } from '../../../utils/helper/roleUtils';
import {
  applyEnquiryStatusChange,
  calculatePendingDays,
  formatPendingDays,
  sortByPendingDays,
} from '../../../utils/helper/enquiryPendingDays';
import EnquiryModal from './EnquiryModal.jsx';
import ConfirmModal from '../../Common_ui/Modal/ConfirmModal.jsx';

export default function EnquiryModule({
  title,
  subtitle,
  initialData = [],
  categoryColumn = { key: 'internshipProfile', label: 'Internship Profile' },
  extraColumns = [],
  uniqueIdLabel = 'Unique ID',
  exportFilename = 'enquiries',
  searchPlaceholder = 'Search by name, ID, email or mobile...',
  onStatusChange,
  onDeleteEnquiry,
}) {
  const [enquiries, setEnquiries] = useState(initialData);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusValue, setStatusValue] = useState('All');
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [pendingDeleteEnquiry, setPendingDeleteEnquiry] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId();
  const [sortConfig, setSortConfig] = useState({ key: 'sNo', direction: 'asc' });

  // Dynamic live stats calculation
  const stats = useMemo(() => {
    const total = enquiries.length;
    const pending = enquiries.filter((e) => ['Pending', 'In Progress'].includes(e.status)).length;
    const resolved = enquiries.filter((e) => ['Resolved', 'Closed'].includes(e.status)).length;
    return { total, pending, resolved };
  }, [enquiries]);

  // Column definitions including dynamic category column
  const columns = useMemo(() => {
    return [
      { key: 'sNo', label: 'S.No.' },
      { key: 'studentId', label: 'Student ID' },
      { key: 'uniqueId', label: uniqueIdLabel },
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email ID' },
      { key: 'mobile', label: 'Mobile No.' },
      categoryColumn,
      ...extraColumns,
      { key: 'enquiryDate', label: 'Enquiry Date' },
      { key: 'pendingDays', label: 'Pending Days' },
      { key: 'status', label: 'Status' },
    ];
  }, [categoryColumn, extraColumns, uniqueIdLabel]);

  // Handle column sorting toggle
  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
    setCurrentPage(1);
  };

  // Filter and sort enquiries
  const filteredAndSortedEnquiries = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    const filtered = enquiries.filter((item) => {
      if (statusValue !== 'All' && item.status !== statusValue) {
        return false;
      }

      if (term.length > 0) {
        const matchesName = item.name?.toLowerCase().includes(term);
        const matchesId = item.uniqueId?.toLowerCase().includes(term);
        const matchesStudentId = item.studentId?.toLowerCase().includes(term);
        const matchesEmail = item.email?.toLowerCase().includes(term);
        const matchesMobile = (item.mobile || item.whatsapp)?.toLowerCase().includes(term);
        const categoryVal = item[categoryColumn.key]?.toLowerCase();
        const matchesCategory = categoryVal?.includes(term);
        const matchesExtra = extraColumns.some((col) =>
          String(item[col.key] || '').toLowerCase().includes(term),
        );

        if (!matchesName && !matchesId && !matchesStudentId && !matchesEmail && !matchesMobile && !matchesCategory && !matchesExtra) {
          return false;
        }
      }

      if (fromDate && item.rawDate && item.rawDate < fromDate) {
        return false;
      }
      if (toDate && item.rawDate && item.rawDate > toDate) {
        return false;
      }

      return true;
    });

    if (sortConfig.key === 'pendingDays') {
      return sortByPendingDays(filtered, sortConfig.direction);
    }

    if (sortConfig.key) {
      filtered.sort((a, b) => {
        let valA = a[sortConfig.key];
        let valB = b[sortConfig.key];

        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();

        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [enquiries, searchTerm, statusValue, fromDate, toDate, sortConfig, categoryColumn.key, extraColumns]);

  const totalItems = filteredAndSortedEnquiries.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);

  const pageEnquiries = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredAndSortedEnquiries.slice(start, start + rowsPerPage);
  }, [filteredAndSortedEnquiries, safePage, rowsPerPage]);

  const handleReset = () => {
    setSearchTerm('');
    setStatusValue('All');
    setFromDate('');
    setToDate('');
    setSortConfig({ key: 'sNo', direction: 'asc' });
    setCurrentPage(1);
  };

  const handleExport = () => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    const headers = [
      'S.No.',
      'Student ID',
      uniqueIdLabel,
      'Name',
      'Email ID',
      'Mobile No.',
      categoryColumn.label,
      ...extraColumns.map((col) => col.label),
      'Enquiry Date',
      'Pending Days',
      'Status',
    ];

    const rows = filteredAndSortedEnquiries.map((e) => [
      e.sNo,
      e.studentId || '',
      e.uniqueId,
      e.name,
      e.email,
      e.mobile || e.whatsapp,
      e[categoryColumn.key] || '',
      ...extraColumns.map((col) => e[col.key] || ''),
      e.enquiryDate,
      formatPendingDays(calculatePendingDays(e)),
      e.status,
    ]);

    exportToCsv(
      `${exportFilename}_${new Date().toISOString().split('T')[0]}.csv`,
      headers,
      rows
    );
  };

  const executeStatusUpdate = async (id, newStatus) => {
    if (onStatusChange) {
      try {
        const serverRecord = await onStatusChange(id, newStatus);
        const syncItem = (e) =>
          applyEnquiryStatusChange(e, newStatus, serverRecord);
        setEnquiries((prev) => prev.map((e) => (e.id === id ? syncItem(e) : e)));
        setSelectedEnquiry((prev) =>
          prev && prev.id === id ? syncItem(prev) : prev
        );
      } catch (err) {
        console.error("Status update error in EnquiryModule:", err);
      }
      return;
    }

    const syncItem = (e) => applyEnquiryStatusChange(e, newStatus);
    setEnquiries((prev) => prev.map((e) => (e.id === id ? syncItem(e) : e)));
    setSelectedEnquiry((prev) =>
      prev && prev.id === id ? syncItem(prev) : prev
    );
  };

  const handleStatusUpdate = (id, newStatus) => {
    const target = enquiries.find((e) => e.id === id) || selectedEnquiry;
    if (target?.status === newStatus) return;
    setPendingStatusChange({ id, newStatus, target });
  };

  const handleConfirmStatusUpdate = async () => {
    if (!pendingStatusChange) return;
    await executeStatusUpdate(pendingStatusChange.id, pendingStatusChange.newStatus);
    setPendingStatusChange(null);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteEnquiry || !onDeleteEnquiry) return;
    setIsDeleting(true);
    try {
      await onDeleteEnquiry(pendingDeleteEnquiry);
      setEnquiries((prev) => prev.filter((item) => item.id !== pendingDeleteEnquiry.id));
      if (selectedEnquiry?.id === pendingDeleteEnquiry.id) {
        setSelectedEnquiry(null);
        closeRouteId();
      }
      setPendingDeleteEnquiry(null);
    } catch {
      // Caller handles error toast
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header (Title & Subtitle) */}
      {(title || subtitle) && (
        <AdminPageHeader
          variant="plain"
          title={title}
          subtitle={subtitle}
        />
      )}

      {/* Top 3 Metric Stat Cards */}
      <EnquiryStats stats={stats} />

      {/* Main Content Panel: Toolbar + Table + Pagination */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-3 sm:p-4 shadow-2xs min-w-0">
        <EnquiryToolbar
          searchTerm={searchTerm}
          onSearchChange={(val) => {
            setSearchTerm(val);
            setCurrentPage(1);
          }}
          statusValue={statusValue}
          onStatusChange={(val) => {
            setStatusValue(val);
            setCurrentPage(1);
          }}
          fromDate={fromDate}
          onFromDateChange={(val) => {
            setFromDate(val);
            setCurrentPage(1);
          }}
          toDate={toDate}
          onToDateChange={(val) => {
            setToDate(val);
            setCurrentPage(1);
          }}
          onReset={handleReset}
          onExport={handleExport}
          placeholder={searchPlaceholder}
        />

        <EnquiryTable
          columns={columns}
          enquiries={pageEnquiries}
          onViewProfile={(item) => {
            setSelectedEnquiry(item);
            openRouteId(item?.id || item?.uniqueId);
          }}
          onDeleteEnquiry={
            onDeleteEnquiry ? (item) => setPendingDeleteEnquiry(item) : undefined
          }
          sortConfig={sortConfig}
          onSort={handleSort}
        />

        <CommonPagination
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={totalItems}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={(size) => {
            setRowsPerPage(size);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Interactive Details Modal */}
      {selectedEnquiry && (
        <EnquiryModal
          enquiry={selectedEnquiry}
          onClose={() => {
            setSelectedEnquiry(null);
            closeRouteId();
          }}
          onStatusChange={handleStatusUpdate}
          categoryLabel={categoryColumn.label}
          categoryKey={categoryColumn.key}
          extraColumns={extraColumns}
          uniqueIdLabel={uniqueIdLabel}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(pendingStatusChange)}
        onClose={() => setPendingStatusChange(null)}
        onConfirm={handleConfirmStatusUpdate}
        variant={pendingStatusChange?.newStatus === 'Closed' ? 'warning' : 'primary'}
        title="Confirm Status Change"
        message={
          pendingStatusChange
            ? `Are you sure you want to change the enquiry status to "${pendingStatusChange.newStatus}"?`
            : ''
        }
        confirmLabel="Update Status"
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteEnquiry)}
        onClose={() => !isDeleting && setPendingDeleteEnquiry(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        title="Delete Resolved Enquiry"
        message={
          pendingDeleteEnquiry
            ? `Are you sure you want to permanently delete "${pendingDeleteEnquiry.name || pendingDeleteEnquiry.uniqueId}"? This action cannot be undone.`
            : ''
        }
        confirmLabel={isDeleting ? 'Deleting...' : 'Delete Permanently'}
      />
    </div>
  );
}
