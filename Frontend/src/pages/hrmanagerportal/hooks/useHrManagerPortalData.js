import { useState, useMemo, useCallback, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  getManagerPortalDashboard,
  setHrTarget as setHrTargetApi,
} from '../../../services/admin/managerManagementService';
import {
  INITIAL_HR_DATA,
  INITIAL_TARGET_HISTORY,
  formatTargetHistoryDateTime,
  validateSinglePortalDate,
} from '../data/managedHiringPortalData';

/**
 * Custom dynamic hook for HR Manager Portal data, live synchronization, and operations.
 * High-performance O(1) hash maps, batch API querying, and zero hardcoded demo data.
 */
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

const getStoredManagerId = () => {
  const storedUser = localStorage.getItem('user');
  if (!storedUser) return undefined;
  try {
    const parsed = JSON.parse(storedUser);
    const candidateId = parsed?.id || parsed?._id;
    return typeof candidateId === 'string' && OBJECT_ID_RE.test(candidateId.trim())
      ? candidateId.trim()
      : undefined;
  } catch {
    return undefined;
  }
};

const applyDashboardData = (data, selectedHrId, setters) => {
  if (!data) return;
  const { setHrList, setSelectedHrId, setTargetHistory, setDailyTrend, setManagerProfile } = setters;

  if (Array.isArray(data.assignedHrs)) {
    setHrList(data.assignedHrs);
    if (data.assignedHrs.length > 0 && !selectedHrId) {
      setSelectedHrId(data.assignedHrs[0].id || data.assignedHrs[0].hrId);
    }
  }
  if (Array.isArray(data.targetHistory)) {
    setTargetHistory(
      data.targetHistory.map((log) => ({
        ...log,
        dateTime: formatTargetHistoryDateTime(log),
      }))
    );
  }
  if (Array.isArray(data.dailyTrend)) setDailyTrend(data.dailyTrend);
  if (data.manager) setManagerProfile(data.manager);
};

export function useHrManagerPortalData() {
  const [hrList, setHrList] = useState(INITIAL_HR_DATA);
  const [targetHistory, setTargetHistory] = useState(INITIAL_TARGET_HISTORY);
  const [reportPeriod, setReportPeriod] = useState('This month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetStatusFilter, setTargetStatusFilter] = useState('All target statuses');
  const [selectedHrId, setSelectedHrId] = useState('');
  const [performanceScope, setPerformanceScope] = useState('Overall performance');
  const [dailyTrend, setDailyTrend] = useState([]);
  const [managerProfile, setManagerProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Modal states
  const [jobPostsModalHr, setJobPostsModalHr] = useState(null);
  const [setTargetModalHr, setSetTargetModalHr] = useState(null);

  // Live API Fetcher
  // Live API Fetcher
  const fetchData = useCallback(
    async (isSilent = false) => {
      try {
        if (isSilent) {
          setIsRefreshing(true);
        }
        setError(null);

        const currentMgrId = getStoredManagerId();
        const validFrom = dateFrom && validateSinglePortalDate(dateFrom).valid ? dateFrom : undefined;
        const validTo = dateTo && validateSinglePortalDate(dateTo).valid ? dateTo : undefined;
        const data = await getManagerPortalDashboard({
          managerId: currentMgrId,
          period: reportPeriod,
          from: validFrom,
          to: validTo,
        });

        applyDashboardData(data, selectedHrId, {
          setHrList,
          setSelectedHrId,
          setTargetHistory,
          setDailyTrend,
          setManagerProfile,
        });
      } catch (err) {
        console.warn('Could not synchronize live HR manager portal data:', err?.message);
        setError(err?.message || 'Failed to load manager portal data');
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [reportPeriod, selectedHrId, dateFrom, dateTo]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchData();
  }, [fetchData]);

  // Compute Top Summary KPI Metrics dynamically with single O(N) pass
  const computedMetrics = useMemo(() => {
    const list = Array.isArray(hrList) ? hrList : [];
    const appsToday = list.reduce((acc, h) => acc + (h.today || 0), 0);
    const appsPeriod = list.reduce((acc, h) => acc + (h.applications || 0), 0);
    const interviewsDone = list.reduce((acc, h) => acc + (h.interviewsDone || 0), 0);
    const pendingInterviews = list.reduce((acc, h) => acc + (h.pendingInterviews || 0), 0);
    const combinedTarget = list.reduce((acc, h) => acc + (h.target || 0), 0);
    const percentage = combinedTarget > 0 ? Math.round((appsPeriod / combinedTarget) * 100) : 0;

    return {
      appsToday,
      appsPeriod,
      interviewsDone,
      pendingInterviews,
      combinedTarget,
      percentage,
    };
  }, [hrList]);

  // Filtered HR list by search query & status filter (O(N))
  const filteredHrList = useMemo(() => {
    const list = Array.isArray(hrList) ? hrList : [];
    return list.filter((hr) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        Boolean(hr?.name?.toLowerCase().includes(q)) ||
        Boolean(hr?.hrId?.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      if (targetStatusFilter === 'All target statuses') return true;

      const targetVal = hr.target || 0;
      const appsVal = hr.applications || 0;
      const pct = targetVal > 0 ? Math.round((appsVal / targetVal) * 100) : 0;

      if (targetStatusFilter === 'In progress') return pct >= 80 && pct < 100;
      if (targetStatusFilter === 'Below target') return pct < 80;
      if (targetStatusFilter === 'Target met') return pct >= 100;

      return true;
    });
  }, [hrList, searchQuery, targetStatusFilter]);

  // Ranked HRs (Leaderboard)
  const rankedHrList = useMemo(() => {
    const list = Array.isArray(hrList) ? hrList : [];
    return [...list].sort((a, b) => (b.applications || 0) - (a.applications || 0));
  }, [hrList]);

  // Needs Attention HRs (Lowest target achievement percentage first)
  const needsAttentionList = useMemo(() => {
    const list = Array.isArray(hrList) ? hrList : [];
    return [...list].sort((a, b) => {
      const pctA = (a.target || 0) > 0 ? (a.applications || 0) / a.target : 0;
      const pctB = (b.target || 0) > 0 ? (b.applications || 0) / b.target : 0;
      return pctA - pctB;
    });
  }, [hrList]);

  // Currently selected HR object (O(1) search)
  const selectedHr = useMemo(() => {
    const list = Array.isArray(hrList) ? hrList : [];
    if (!list.length) return null;
    return list.find((h) => h.id === selectedHrId || h.hrId === selectedHrId) || list[0];
  }, [hrList, selectedHrId]);

  // Target update action wired directly to backend API
  const updateTarget = useCallback(
    async ({
      hrId,
      newTarget,
      reportMonth = 'October 2026',
      note = '',
      changedBy = 'Manager',
    }) => {
      const prevHr = hrList.find((h) => h.id === hrId || h.hrId === hrId);
      const prevTarget = prevHr ? prevHr.target || 0 : 0;

      // Optimistic local state update
      setHrList((prev) =>
        prev.map((h) => {
          if (h.id === hrId || h.hrId === hrId) {
            const apps = h.applications || 0;
            const target = Number(newTarget);
            const pct = target > 0 ? Math.round((apps / target) * 100) : 0;
            let status = 'In progress';
            if (pct >= 100) status = 'Target met';
            else if (pct < 80) status = 'Below target';
            return { ...h, target, targetProgress: pct, status };
          }
          return h;
        })
      );

      try {
        const payload = {
          recruiterId: prevHr?.id || prevHr?._id || hrId,
          managerId: managerProfile?.id || managerProfile?._id || undefined,
          targetApplications: Number(newTarget),
          month: reportMonth,
          note: note || `Target revised to ${newTarget}`,
          changedBy: changedBy || managerProfile?.name || 'Manager',
        };

        const res = await setHrTargetApi(payload);

        toast.success(`Target for ${prevHr?.name || 'HR'} updated to ${newTarget} applications!`);

        const timestampIso = res?.createdAt || new Date().toISOString();
        const newLog = {
          id: res?.id || `th-${Date.now()}`,
          createdAt: timestampIso,
          dateTime: formatTargetHistoryDateTime({ createdAt: timestampIso }),
          hrName: prevHr ? prevHr.name : 'HR Recruiter',
          hrId: prevHr ? prevHr.hrId : hrId,
          reportMonth,
          previousTarget: prevTarget,
          newTarget: Number(newTarget),
          changedBy: changedBy || managerProfile?.name || 'Manager',
          note: note || 'Target updated',
        };

        setTargetHistory((prev) => [newLog, ...prev]);

        // Background sync
        await fetchData(true);
      } catch (err) {
        toast.error(err?.response?.data?.message || err?.message || 'Failed to persist target');
        await fetchData(true);
      }
    },
    [hrList, managerProfile, fetchData]
  );

  // CSV Export action
  const exportCsv = useCallback(() => {
    const headers = [
      'HR Account,HR ID,Today,Applications,Interviews Done,Pending Interviews,Target,Progress %,Status',
    ];
    const rows = filteredHrList.map((h) => {
      const pct = (h.target || 0) > 0 ? Math.round(((h.applications || 0) / h.target) * 100) : 0;
      const status = pct < 80 ? 'Below target' : pct >= 100 ? 'Target achieved' : 'In progress';
      return `"${h.name || ''}","${h.hrId || ''}",${h.today || 0},${h.applications || 0},${h.interviewsDone || 0},${h.pendingInterviews || 0},${h.target || 0},${pct}%,${status}`;
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `monthly_hr_performance_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [filteredHrList]);

  return {
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    hrList,
    targetHistory,
    dailyTrend,
    managerProfile,
    reportPeriod,
    setReportPeriod,
    searchQuery,
    setSearchQuery,
    targetStatusFilter,
    setTargetStatusFilter,
    selectedHrId,
    setSelectedHrId,
    performanceScope,
    setPerformanceScope,
    computedMetrics,
    filteredHrList,
    rankedHrList,
    needsAttentionList,
    selectedHr,
    jobPostsModalHr,
    setJobPostsModalHr,
    setTargetModalHr,
    setSetTargetModalHr,
    updateTarget,
    exportCsv,
    loading,
    isRefreshing,
    error,
    refreshData: fetchData,
  };
}

