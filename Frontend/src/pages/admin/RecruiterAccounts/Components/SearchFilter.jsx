import { Search, X, RotateCcw, Info } from 'lucide-react';
import DateRangePickerPopover from '../../../../components/admin/common/DateRangePickerPopover';
import CustomFilterSelect from '../../../../components/admin/common/CustomFilterSelect';

const STATUS_TABS = [
  { key: 'All', label: 'All' },
  { key: 'Incomplete profiles', label: 'Incomplete profiles' },
  { key: 'Pending verification', label: 'Pending verification' },
  { key: 'Verified', label: 'Verified' },
  { key: 'Rejected', label: 'Rejected' },
  { key: 'Blacklist', label: 'Blacklist' },
];

export default function SearchFilterBar({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  statusCounts = {},
  locationFilter,
  onLocationFilterChange,
  sizeFilter,
  onSizeFilterChange,
  startDate,
  endDate,
  onDateRangeChange,
  onDateRangeClear,
  lastLoginFilter,
  onLastLoginFilterChange,
  onReset,
  locations = [],
  companySizes = [],
}) {
  const hasActiveFilters = Boolean(
    search.trim() ||
    statusFilter !== 'All' ||
    (locationFilter && locationFilter !== 'All locations') ||
    (sizeFilter && sizeFilter !== 'All company sizes') ||
    startDate ||
    endDate ||
    (lastLoginFilter && lastLoginFilter !== 'Any last login')
  );

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-visible font-['Inter',sans-serif] relative z-20">
      {/* 1. Header Bar: Title, Subtitle, & Clear Filters */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-t-2xl">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-semibold text-slate-900 tracking-tight">
              Recruiter Directory
            </h3>
          </div>
          <p className="text-xs text-slate-500 font-normal mt-0.5">
            Use status tabs and filters to find the right account quickly.
          </p>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100/70 border border-rose-200/70 rounded-lg transition-colors cursor-pointer self-start sm:self-auto font-medium shadow-2xs"
            title="Reset all active filters"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear All Filters</span>
          </button>
        )}
      </div>

      {/* 2. Status Tabs Bar (Horizontal Pill Navigation with Badges) */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-[#FAFBFD] overflow-x-auto scrollbar-hide">
        <div className="flex items-center gap-2 min-w-max">
          {STATUS_TABS.map((tab) => {
            const count = statusCounts[tab.key] ?? 0;
            const isActive = statusFilter === tab.key;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onStatusFilterChange(tab.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs transition-all cursor-pointer select-none shrink-0 ${isActive
                  ? 'bg-[#005DF6] text-white shadow-xs font-medium'
                  : 'bg-white border border-slate-200/90 text-slate-700 hover:bg-slate-50 hover:border-slate-300 font-normal'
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

      {/* 3. Structured Filter Controls */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Row 1: Search Bar (Flex-1) + Reset Button */}
        <div className="flex items-end gap-2.5 sm:gap-3">
          <div className="flex-1 min-w-[200px]">
            <label
              htmlFor="recruiter-directory-search"
              className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none"
            >
              Search Recruiter Directory
            </label>
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                id="recruiter-directory-search"
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search by company, recruiter name, recruiter ID, email, mobile, or location..."
                className="w-full h-9 pl-9 pr-9 text-xs bg-white border border-slate-200/90 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005DF6]/15 focus:border-[#005DF6] transition-all shadow-2xs font-normal"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onReset}
              className={`h-9 px-4 text-xs rounded-xl transition-all cursor-pointer font-normal border inline-flex items-center justify-center gap-1.5 shadow-2xs ${
                hasActiveFilters
                  ? 'bg-blue-50/80 text-[#005DF6] border-[#005DF6]/40 hover:bg-blue-100/80 font-medium'
                  : 'text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border-slate-200/90'
              }`}
              title="Reset all filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Row 2: 4 Custom Filter Dropdowns (Balanced 4-column grid, responsive, sleek popover) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-start">
          {/* 1. Location Selector UI */}
          <CustomFilterSelect
            label="Location"
            value={locationFilter}
            onChange={onLocationFilterChange}
            options={locations}
            allLabel="All locations"
            allValue="All locations"
            placeholder="All locations"
            className="w-full"
          />

          {/* 2. Company Size Selector UI */}
          <CustomFilterSelect
            label="Company Size"
            value={sizeFilter}
            onChange={onSizeFilterChange}
            options={companySizes}
            allLabel="All company sizes"
            allValue="All company sizes"
            placeholder="All company sizes"
            className="w-full"
          />

          {/* 3. Last Login Selector UI */}
          <CustomFilterSelect
            label="Last Login"
            value={lastLoginFilter}
            onChange={onLastLoginFilterChange}
            options={['Today', 'This Week', 'This Month', 'Never']}
            allLabel="Any last login"
            allValue="Any last login"
            placeholder="Any last login"
            align="right"
            className="w-full"
          />

          {/* 4. Creation Date Range Picker (Opens downward with dynamic presets) */}
          <div className="w-full">
            <span className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none truncate">
              Creation Date
            </span>
            <DateRangePickerPopover
              label=""
              startDate={startDate}
              endDate={endDate}
              placeholder="Any creation date"
              onChange={onDateRangeChange}
              onClear={onDateRangeClear}
              placement="bottom"
              align="right"
              className="w-full"
            />
          </div>
        </div>

        {/* Active Filter Tags */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-medium text-slate-400">Active filters:</span>
            {search && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-blue-50 text-[#005DF6] border border-blue-100">
                Search: &ldquo;{search}&rdquo;
                <button type="button" onClick={() => onSearchChange('')} className="hover:text-blue-800">
                  <X size={12} />
                </button>
              </span>
            )}
            {statusFilter !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-blue-50 text-[#005DF6] border border-blue-100">
                Status: {statusFilter}
                <button type="button" onClick={() => onStatusFilterChange('All')} className="hover:text-blue-800">
                  <X size={12} />
                </button>
              </span>
            )}
            {locationFilter !== 'All locations' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-blue-50 text-[#005DF6] border border-blue-100">
                Location: {locationFilter}
                <button type="button" onClick={() => onLocationFilterChange('All locations')} className="hover:text-blue-800">
                  <X size={12} />
                </button>
              </span>
            )}
            {sizeFilter !== 'All company sizes' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-blue-50 text-[#005DF6] border border-blue-100">
                Size: {sizeFilter}
                <button type="button" onClick={() => onSizeFilterChange('All company sizes')} className="hover:text-blue-800">
                  <X size={12} />
                </button>
              </span>
            )}
            {lastLoginFilter !== 'Any last login' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-blue-50 text-[#005DF6] border border-blue-100">
                Last Login: {lastLoginFilter}
                <button type="button" onClick={() => onLastLoginFilterChange('Any last login')} className="hover:text-blue-800">
                  <X size={12} />
                </button>
              </span>
            )}
            {(startDate || endDate) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-blue-50 text-[#005DF6] border border-blue-100">
                Date: {startDate || 'Start'} to {endDate || 'End'}
                <button type="button" onClick={onDateRangeClear} className="hover:text-blue-800">
                  <X size={12} />
                </button>
              </span>
            )}
          </div>
        )}

        {/* Verification Workflow Notice */}
        <div className="pt-1">
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-slate-500 text-xs">
            <Info className="w-4 h-4 text-[#005DF6] shrink-0 mt-0.5" />
            <p className="leading-relaxed text-[11px] font-normal text-slate-500">
              <strong className="font-medium text-slate-700">Verification workflow:</strong> A recruiter becomes eligible for review after completing their details and submitting their first job for approval. Approval makes the job eligible to go live.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}