import { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import toast from 'react-hot-toast';
import StatsOverview from './Components/StatsOverview';
import SearchFilterBar from './Components/SearchFilter';
import RecruiterTable from './Components/RecruiterTable';
import CommonPagination from '../../../components/admin/common/CommonPagination';
import { useRouteModalId } from '../../../components/admin/common/useRouteModalId';

const ViewRecruiterModal = lazy(() => import('./Components/ViewRecruiterModal'));
const RecruiterAccountDetails = lazy(() => import('./Components/RecruiterAccountDetails'));
import { exportToCsv } from '../../../utils/helper/exportCsv';
import { canCurrentUserExportCsv } from '../../../utils/helper/roleUtils';
import {
  getAdminRecruiters,
  getAdminRecruiterById,
  getAdminRecruiterOverview,
  updateAdminRecruiterStatus,
  updateAdminRecruiterAccess,
  updateAdminRecruiterCompany,
  updateAdminRecruiterProfile,
} from '../../../services/admin/admin-recruiters';
import { updateAdminRecruiterPlan } from '../../../services/admin/admin-recruiter-plans';
import { announceProgramPricingChange } from '../../../hooks/useProgramPricing';
import {
  mapBackendRecruiters,
  mergeRecruiterDetails,
  mergeRecruiterOverview,
  mergeRecruiterPlan,
  toUiAccessFields,
  toBackendRecruiterStatus,
  toUiRecruiterStatus,
} from './utils/recruiterMapper';
import { filterRecruiters, formatDate } from './utils/recruiterFilters';

const PAGE_SIZE = 100; // backend maximum per request

const ACCESS_ACTION_MESSAGES = {
  block: 'Recruiter blocked. Their live posts are hidden.',
  unblock: 'Recruiter unblocked. Their hidden posts are live again.',
  blacklist: 'Recruiter blacklisted. Their live posts are hidden.',
  unblacklist: 'Recruiter removed from the blacklist.',
  delete: 'Recruiter account deleted.',
};

// Walks every backend page (the API caps a page at PAGE_SIZE) and returns all recruiters.
const fetchAllRecruiters = async () => {
  const recruiters = [];
  let currentPage = 1;
  let totalPages = 1;

  while (currentPage <= totalPages) {
    const res = await getAdminRecruiters({ page: currentPage, limit: PAGE_SIZE });
    if (!res.success) {
      return { recruiters: [], error: res.message || 'Failed to load recruiters' };
    }
    const payload = res.data?.data;
    recruiters.push(...mapBackendRecruiters(payload?.recruiters));
    totalPages = payload?.pagination?.totalPages || 1;
    currentPage += 1;
  }

  return { recruiters, error: '' };
};

export default function RecruiterAccountStatus() {
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All locations');
  const [sizeFilter, setSizeFilter] = useState('All company sizes');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [lastLoginFilter, setLastLoginFilter] = useState('Any last login');

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Modal / View State
  const [selectedRecruiter, setSelectedRecruiter] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'details'
  const { openRouteId, closeRouteId } = useRouteModalId('recruiter-accounts');

  // Load every recruiter page from the backend; filtering/pagination stay client-side.
  useEffect(() => {
    let isActive = true;

    const load = async () => {
      const result = await fetchAllRecruiters();
      if (!isActive) return;
      setData(result.recruiters);
      setLoadError(result.error);
      setIsLoading(false);
    };
    void load();

    let lastSyncAt = Date.now();
    const handleListSync = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const now = Date.now();
      if (now - lastSyncAt < 5000) return;
      lastSyncAt = now;
      setReloadKey((key) => key + 1);
    };

    window.addEventListener('focus', handleListSync);
    document.addEventListener('visibilitychange', handleListSync);

    return () => {
      isActive = false;
      window.removeEventListener('focus', handleListSync);
      document.removeEventListener('visibilitychange', handleListSync);
    };
  }, [reloadKey]);

  const handleRetry = () => {
    setIsLoading(true);
    setLoadError('');
    setReloadKey((key) => key + 1);
  };

  // Extract unique locations and company sizes
  const locations = useMemo(() => {
    return Array.from(new Set(data.map((r) => r.location).filter(Boolean)));
  }, [data]);

  const companySizes = useMemo(() => {
    return [
      '1–10 employees',
      '11–50 employees',
      '51–200 employees',
      '201–500 employees',
      '500+ employees',
    ];
  }, []);

  // Compute status counts for the tabs
  const statusCounts = useMemo(() => {
    return {
      All: data.length,
      'Incomplete profiles': data.filter((r) =>
        r.status?.toLowerCase().includes('incomplete')
      ).length,
      'Pending verification': data.filter((r) =>
        r.status?.toLowerCase().includes('pending')
      ).length,
      Verified: data.filter(
        (r) =>
          r.status?.toLowerCase().includes('verified') ||
          r.status?.toLowerCase().includes('approved')
      ).length,
      Rejected: data.filter((r) => r.status?.toLowerCase().includes('rejected'))
        .length,
      Blacklist: data.filter((r) =>
        r.status?.toLowerCase().includes('blacklist')
      ).length,
    };
  }, [data]);

  // Filtered dataset
  const filtered = useMemo(
    () =>
      filterRecruiters(data, {
        statusFilter,
        locationFilter,
        sizeFilter,
        startDate,
        endDate,
        lastLoginFilter,
        search,
      }),
    [
      data,
      statusFilter,
      locationFilter,
      sizeFilter,
      startDate,
      endDate,
      lastLoginFilter,
      search,
    ]
  );

  // Pagination
  const pageCount = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const start = (page - 1) * rowsPerPage;
  const pageRows = filtered.slice(start, start + rowsPerPage);

  // Reset Filters
  const handleReset = () => {
    setSearch('');
    setStatusFilter('All');
    setLocationFilter('All locations');
    setSizeFilter('All company sizes');
    setStartDate('');
    setEndDate('');
    setLastLoginFilter('Any last login');
    setPage(1);
  };

  // Shows an updated row in the list and, if it is open, on the details page.
  const showUpdatedRow = (updated) => {
    setData((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setSelectedRecruiter((current) => (current && current.id === updated.id ? updated : current));
  };

  // Persists the verification status through the API and resolves to true on success.
  // A reason is sent with a rejection so the recruiter is told why.
  const handleUpdateStatus = async (id, newStatus, _unusedAccess, reason) => {
    const current = data.find((r) => r.id === id);
    const backendStatus = toBackendRecruiterStatus(newStatus);

    if (current && newStatus === current.status) {
      return false;
    }
    if (!backendStatus) {
      toast.error("Invalid recruiter status selected.");
      return false;
    }

    const res = await updateAdminRecruiterStatus(id, backendStatus, reason);
    if (!res.success) {
      toast.error(res.message || 'Failed to update recruiter status');
      return false;
    }

    const savedStatus = res.data?.data?.accountStatus || backendStatus;
    const uiStatus = toUiRecruiterStatus(savedStatus, current?.profileCompleted);
    if (current) {
      showUpdatedRow({ ...current, status: uiStatus, accountStatus: savedStatus });
    }
    toast.success(`Recruiter status updated to "${uiStatus}"`);
    return true;
  };

  // Block, unblock, blacklist, remove from blacklist and delete. Resolves to true on success.
  const handleAccessAction = async (id, action, reason) => {
    const current = data.find((r) => r.id === id);

    const res = await updateAdminRecruiterAccess(id, action, reason);
    if (!res.success) {
      toast.error(res.message || `Failed to ${action} the recruiter`);
      return false;
    }

    if (action === 'delete') {
      setData((prev) => prev.filter((r) => r.id !== id));
    } else if (current) {
      const saved = res.data?.data || {};
      showUpdatedRow({
        ...current,
        ...toUiAccessFields(
          saved.accessStatus,
          saved.accessReason,
          current.accountStatus,
          current.profileCompleted
        ),
      });
    }

    toast.success(ACCESS_ACTION_MESSAGES[action] || 'Recruiter access updated');
    return true;
  };

  const handleUpdateRecruiter = (updatedRecruiter) => {
    setData((prev) =>
      prev.map((r) => (r.id === updatedRecruiter.id ? updatedRecruiter : r))
    );
    setSelectedRecruiter(updatedRecruiter);
  };

  const handleUpdateProfile = async (recruiterId, payload) => {
    const res = await updateAdminRecruiterProfile(recruiterId, payload);
    if (!res?.success) {
      const message =
        res?.fieldErrors?.[0]?.message ||
        res?.message ||
        'Failed to update recruiter details';
      toast.error(message);
      return { success: false, message };
    }

    const saved = res.data?.data?.profile || res.data?.profile || {};
    const applyProfile = (rec) => {
      const nextFirst = saved.firstName ?? rec.firstName;
      const nextLast = saved.lastName ?? rec.lastName;
      const nextName = `${nextFirst || ''} ${nextLast || ''}`.trim() || rec.name;
      return {
        ...rec,
        firstName: nextFirst,
        lastName: nextLast,
        name: nextName,
        email: saved.personalEmail ?? rec.email,
        mobile: saved.contactNumber ?? rec.mobile,
        whatsappNo: saved.whatsappNumber ?? rec.whatsappNo,
        designation: saved.designation ?? rec.designation,
        employeeId: saved.employeeId ?? rec.employeeId,
        workLocation: saved.workLocation ?? rec.workLocation,
        location: saved.workLocation ?? rec.location,
        linkedinUrl: saved.linkedinUrl ?? rec.linkedinUrl,
      };
    };

    setData((prev) =>
      prev.map((r) => (r.id === recruiterId ? applyProfile(r) : r))
    );
    setSelectedRecruiter((prev) =>
      prev && prev.id === recruiterId ? applyProfile(prev) : prev
    );
    toast.success('Recruiter details updated successfully');
    return { success: true, profile: saved };
  };

  const handleUpdateCompany = async (recruiterId, payload) => {
    const res = await updateAdminRecruiterCompany(recruiterId, payload);
    if (!res?.success) {
      const message =
        res?.fieldErrors?.[0]?.message ||
        res?.message ||
        'Failed to update company details';
      toast.error(message);
      return { success: false, message };
    }

    const saved = res.data?.data?.company || res.data?.company || {};
    const applyCompany = (rec) => ({
      ...rec,
      company: saved.name ?? rec.company,
      isCompanyListed:
        typeof saved.isListed === 'boolean'
          ? saved.isListed
          : (rec.isCompanyListed ?? null),
      officialEmail: saved.officialEmail ?? rec.officialEmail,
      companyContactNumber: saved.contactNumber ?? rec.companyContactNumber,
      companyWhatsapp: saved.whatsappNumber ?? rec.companyWhatsapp,
      website: saved.website ?? rec.website,
      websiteUrl: saved.website ?? rec.websiteUrl,
      linkedinCompanyPage: saved.linkedin ?? rec.linkedinCompanyPage,
      instagramProfile: saved.instagram ?? rec.instagramProfile,
      registrationNumber:
        saved.registrationNumber ??
        saved.cinNumber ??
        rec.registrationNumber ??
        rec.cinNumber ??
        "",
      cinNumber: saved.cinNumber ?? rec.cinNumber,
      yearFounded: saved.yearFounded ?? rec.yearFounded,
      companySize: saved.companySize ?? rec.companySize,
      industry: saved.industry ?? rec.industry,
      headquarters: saved.headquarters ?? rec.headquarters,
      fullAddress: saved.fullAddress ?? rec.fullAddress,
    });

    setData((prev) =>
      prev.map((r) => (r.id === recruiterId ? applyCompany(r) : r))
    );
    setSelectedRecruiter((prev) =>
      prev && prev.id === recruiterId ? applyCompany(prev) : prev
    );
    toast.success('Company details updated successfully');
    return { success: true, company: saved };
  };

  const handleDeleteRecruiter = (id, reason) => handleAccessAction(id, 'delete', reason);

  const handleUpdatePlan = async (recruiterId, payload) => {
    const res = await updateAdminRecruiterPlan(recruiterId, payload);
    if (!res?.success) {
      const message =
        res?.fieldErrors?.[0]?.message ||
        res?.message ||
        'Failed to update recruiter plan';
      toast.error(message);
      return { success: false, message };
    }

    const savedPlan = res.data?.data || res.data;
    setData((prev) =>
      prev.map((r) => (r.id === recruiterId ? mergeRecruiterPlan(r, savedPlan) : r))
    );
    setSelectedRecruiter((current) =>
      current && current.id === recruiterId ? mergeRecruiterPlan(current, savedPlan) : current
    );

    announceProgramPricingChange();
    toast.success(
      savedPlan?.planType === 'Custom'
        ? 'Custom Credit Plan saved'
        : 'Switched to Free Plan'
    );
    return { success: true, data: savedPlan };
  };

  const refreshRecruiterDetails = async (recruiter) => {
    if (!recruiter?.id) return;
    const [detailsRes, overviewRes] = await Promise.all([
      getAdminRecruiterById(recruiter.id),
      getAdminRecruiterOverview(recruiter.id),
    ]);

    let enriched = detailsRes.success
      ? mergeRecruiterDetails(recruiter, detailsRes.data?.data)
      : recruiter;
    enriched = overviewRes.success
      ? mergeRecruiterOverview(enriched, overviewRes.data?.data)
      : { ...enriched, overviewFailed: true };

    setData((prev) => prev.map((r) => (r.id === enriched.id ? enriched : r)));
    setSelectedRecruiter((current) =>
      current && current.id === enriched.id ? { ...current, ...enriched, status: current.status } : current
    );
  };

  const handleView = async (recruiter) => {
    setSelectedRecruiter(recruiter);
    setViewMode('details');
    openRouteId(recruiter.id);
    await refreshRecruiterDetails(recruiter);
  };

  const selectedRecruiterRef = useRef(selectedRecruiter);
  useEffect(() => {
    selectedRecruiterRef.current = selectedRecruiter;
  }, [selectedRecruiter]);

  useEffect(() => {
    if (viewMode !== 'details' || !selectedRecruiter?.id) return undefined;

    let lastSyncAt = Date.now();
    const handleSync = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const now = Date.now();
      if (now - lastSyncAt < 5000) return;
      lastSyncAt = now;
      if (selectedRecruiterRef.current) {
        void refreshRecruiterDetails(selectedRecruiterRef.current);
      }
    };

    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleSync);
    return () => {
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleSync);
    };
  }, [viewMode, selectedRecruiter?.id]);

  // CSV Export handler
  const handleExportCSV = (recordsToExport) => {
    if (!canCurrentUserExportCsv()) return;
    const list = recordsToExport || filtered;
    if (list.length === 0) {
      alert('No records to export');
      return;
    }

    const headers = [
      'S.No',
      'Company Name',
      'Recruiter Name',
      'Unique ID',
      'Designation',
      'Email ID',
      'Mobile No',
      'Location',
      'Company Website',
      'Company Size',
      'Headquarters',
      'Account Creation Date',
      'Account Status',
      'Last Login',
    ];

    const csvRows = list.map((r, i) => [
      i + 1,
      r.company || '',
      r.name || '',
      r.uniqueId || '',
      r.designation || '',
      r.email || '',
      r.mobile || '',
      r.location || '',
      r.website || '',
      r.companySize || '',
      r.headquarters || r.location || '',
      r.accountCreationDate || '',
      r.status || '',
      r.lastLogin || '',
    ]);

    exportToCsv(
      `recruiter_accounts_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      csvRows,
    );
  };

  const kpiStats = useMemo(() => {
    const todayStr = formatDate(new Date());
    const monthPrefix = todayStr.slice(0, 7);
    const yearPrefix = String(new Date().getFullYear());
    let createdToday = 0;
    let createdThisMonth = 0;
    let createdThisYear = 0;
    for (const r of data) {
      const d = r.accountCreationDate || '';
      if (d === todayStr) createdToday += 1;
      if (d.startsWith(monthPrefix)) createdThisMonth += 1;
      if (d.startsWith(yearPrefix)) createdThisYear += 1;
    }
    return {
      total: data.length,
      createdToday,
      createdThisMonth,
      createdThisYear,
    };
  }, [data]);

  if (viewMode === 'details' && selectedRecruiter) {
    return (
      <Suspense fallback={null}>
        <RecruiterAccountDetails
          recruiter={selectedRecruiter}
          onBack={() => {
            setViewMode('list');
            setSelectedRecruiter(null);
            closeRouteId();
          }}
          onUpdateStatus={handleUpdateStatus}
          onAccessAction={handleAccessAction}
          onUpdateRecruiter={handleUpdateRecruiter}
          onUpdateProfile={handleUpdateProfile}
          onUpdateCompany={handleUpdateCompany}
          onUpdatePlan={handleUpdatePlan}
          onDelete={handleDeleteRecruiter}
        />
      </Suspense>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb & Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>

          <p className="text-xs text-slate-500 mt-0.5">
            Review company recruiters, verify submitted profiles and manage account access.
          </p>
        </div>

        {/* Export Data Button */}

      </div>

      {loadError ? (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="font-medium underline underline-offset-2"
          >
            Retry
          </button>
        </div>
      ) : null}
      {isLoading ? (
        <p className="text-xs text-slate-500">Loading recruiter accounts...</p>
      ) : null}

      {/* 4 KPI Cards */}
      <StatsOverview stats={kpiStats} />

      {/* Recruiter Directory (Filters & Status Tabs) */}
      <SearchFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        statusFilter={statusFilter}
        onStatusFilterChange={(tab) => {
          setStatusFilter(tab);
          setPage(1);
        }}
        statusCounts={statusCounts}
        locationFilter={locationFilter}
        onLocationFilterChange={(loc) => {
          setLocationFilter(loc);
          setPage(1);
        }}
        sizeFilter={sizeFilter}
        onSizeFilterChange={(sz) => {
          setSizeFilter(sz);
          setPage(1);
        }}
        startDate={startDate}
        endDate={endDate}
        onDateRangeChange={({ startDate, endDate }) => {
          setStartDate(startDate || '');
          setEndDate(endDate || '');
          setPage(1);
        }}
        onDateRangeClear={() => {
          setStartDate('');
          setEndDate('');
          setPage(1);
        }}
        lastLoginFilter={lastLoginFilter}
        onLastLoginFilterChange={(l) => {
          setLastLoginFilter(l);
          setPage(1);
        }}
        onReset={handleReset}
        locations={locations}
        companySizes={companySizes}
      />

      {/* Recruiter Account List Table with attached Pagination */}
      <RecruiterTable
        rows={pageRows}
        onViewRecruiter={handleView}
        onExportFiltered={() => handleExportCSV(filtered)}
        pagination={
          <CommonPagination
            currentPage={page}
            totalPages={pageCount}
            totalItems={filtered.length}
            rowsPerPage={rowsPerPage}
            onPageChange={setPage}
            onRowsPerPageChange={(n) => {
              setRowsPerPage(n);
              setPage(1);
            }}
          />
        }
      />

      {/* View & Review Modal */}
      {isModalOpen && (
        <Suspense fallback={null}>
          <ViewRecruiterModal
            isOpen={isModalOpen}
            recruiter={selectedRecruiter}
            onClose={() => setIsModalOpen(false)}
            onUpdateStatus={handleUpdateStatus}
            onUpdateRecruiter={handleUpdateRecruiter}
            onDelete={handleDeleteRecruiter}
          />
        </Suspense>
      )}
    </div>
  );
}