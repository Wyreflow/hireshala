import {
  ChevronDown,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { useHrManagerPortalData } from './hooks/useHrManagerPortalData';
import {
  MIN_PORTAL_DATE,
  formatLocalYyyyMmDd,
  validateSinglePortalDate,
} from './data/managedHiringPortalData';
import {
  StatsCards,
  MonthlyHRPerformanceTable,
  IndividualHRPerformance,
  HRLeaderboard,
  NeedsAttentionCard,
  TargetSettingHistoryTable,
  JobPostsModal,
  SetTargetModal,
  ManagerAnalyticsCharts,
} from './components';

export default function ManagedHiringDashboard() {
  const {
    hrList,
    targetHistory,
    dailyTrend,
    reportPeriod,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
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
    refreshData,
  } = useHrManagerPortalData();

  return (
    <div className="space-y-6 pb-16 font-['Inter',sans-serif] text-slate-800">
      {/* 1. Header with Title, Refresh Button & Report Period Dropdown */}
      <div
        id="dashboard-overview"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs scroll-mt-20"
      >
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            Job Manager Dashboard
            {isRefreshing && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                <Loader2 size={11} className="animate-spin" /> Syncing...
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Monitor your assigned HR team's applications, interviews, job posts and monthly targets in real-time.
          </p>
        </div>

        {/* Right Controls: Refresh Button & Report Period Selector */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => { void refreshData(true); }}
            disabled={isRefreshing || loading}
            aria-label="Refresh real-time data"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            title="Refresh real-time data"
          >
            <RefreshCw
              size={13}
              className={isRefreshing ? 'animate-spin text-blue-600' : 'text-slate-500'}
            />
            <span className="hidden xs:inline">Refresh</span>
          </button>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider hidden sm:inline">
              REPORT PERIOD
            </span>
            <div className="relative">
              <select
                aria-label="Report period"
                value={reportPeriod}
                onChange={(e) => setReportPeriod(e.target.value)}
                className="appearance-none bg-white border border-slate-200 text-xs font-semibold text-slate-700 py-1.5 pl-3 pr-8 rounded-lg hover:border-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="This month">This month</option>
                <option value="Last month">Last month</option>
                <option value="Last 2 months">Last 2 months</option>
                <option value="Custom date range">Custom date range</option>
                <option value="Today">Today</option>
                <option value="This year">This year</option>
                <option value="All time">Overall</option>
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            {reportPeriod === 'Custom date range' && (() => {
              const todayStr = formatLocalYyyyMmDd();
              const isFromInvalid = Boolean(dateFrom) && !validateSinglePortalDate(dateFrom, todayStr).valid;
              const isToInvalid = Boolean(dateTo) && !validateSinglePortalDate(dateTo, todayStr).valid;
              return (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    aria-label="Report from date"
                    min={MIN_PORTAL_DATE}
                    max={todayStr}
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className={`px-2 py-1 text-xs border rounded-lg bg-white text-slate-700 font-medium ${
                      isFromInvalid ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
                    }`}
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    aria-label="Report to date"
                    min={dateFrom && !isFromInvalid ? dateFrom : MIN_PORTAL_DATE}
                    max={todayStr}
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className={`px-2 py-1 text-xs border rounded-lg bg-white text-slate-700 font-medium ${
                      isToInvalid ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* 2. Top 4 Metric Cards Row */}
      <StatsCards metrics={computedMetrics} reportPeriod={reportPeriod} />

      {/* 3. Executive Performance Analytics & Trends */}
      <ManagerAnalyticsCharts
        hrList={hrList}
        dailyTrend={dailyTrend}
        reportPeriod={reportPeriod}
      />

      {/* 4. Monthly HR Performance Table */}
      <div id="monthly-hr-performance" className="scroll-mt-20">
        <MonthlyHRPerformanceTable
          hrList={filteredHrList}
          reportPeriod={reportPeriod}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          targetStatusFilter={targetStatusFilter}
          onStatusFilterChange={setTargetStatusFilter}
          onResetFilters={() => {
            setSearchQuery('');
            setTargetStatusFilter('All target statuses');
          }}
          onExportCsv={exportCsv}
          onViewPosts={(hr) => setJobPostsModalHr(hr)}
          onSetTarget={(hr) => setSetTargetModalHr(hr)}
        />
      </div>

      {/* 5. Individual HR Performance */}
      <div id="individual-hr-performance" className="scroll-mt-20">
        <IndividualHRPerformance
          hrList={hrList}
          selectedHr={selectedHr}
          selectedHrId={selectedHrId}
          onSelectHr={setSelectedHrId}
          performanceScope={performanceScope}
          onSelectScope={setPerformanceScope}
        />
      </div>

      {/* 6. Two Columns: Leaderboard & Needs Attention */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div id="hr-leaderboard" className="scroll-mt-20">
          <HRLeaderboard rankedHrList={rankedHrList} reportPeriod={reportPeriod} />
        </div>
        <div id="needs-attention" className="scroll-mt-20">
          <NeedsAttentionCard needsAttentionList={needsAttentionList} />
        </div>
      </div>

      {/* 7. Target Setting History Table */}
      <div id="target-setting-history" className="scroll-mt-20">
        <TargetSettingHistoryTable historyList={targetHistory} />
      </div>

      {/* Job Posts Modal */}
      {jobPostsModalHr && (
        <JobPostsModal hr={jobPostsModalHr} onClose={() => setJobPostsModalHr(null)} />
      )}

      {/* Set Target Modal */}
      {setTargetModalHr && (
        <SetTargetModal
          hr={setTargetModalHr}
          reportPeriod={reportPeriod}
          onClose={() => setSetTargetModalHr(null)}
          onSave={updateTarget}
        />
      )}
    </div>
  );
}
