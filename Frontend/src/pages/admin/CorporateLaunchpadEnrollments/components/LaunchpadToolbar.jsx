import { memo, useState, useRef, useEffect } from "react";
import { Search, ChevronDown, RotateCcw, X, Check } from "lucide-react";
import { JOB_ROLES } from "../data/launchpadEnrollmentsData";
import DateRangePickerPopover from "../../../../components/admin/common/DateRangePickerPopover";
import ExportButton from "../../../../components/admin/common/ExportButton";

/**
 * Status Pill Tabs (rendered outside the white card on page background)
 */
export const LaunchpadStatusTabs = memo(function LaunchpadStatusTabs({
  activeStatus = "All",
  onSelectStatus,
  stats = {},
}) {
  const tabs = [
    { id: "All", label: "All", count: stats.all ?? 0 },
    {
      id: "Registration Completed",
      label: "Registration Completed",
      count: stats.registrationCompleted ?? 0,
    },
    {
      id: "Approved / Payment Pending",
      label: "Approved / Payment Pending",
      count: stats.paymentPending ?? 0,
    },
    {
      id: "Payment Completed / Onboarding Pending",
      label: "Payment Completed / Onboarding Pending",
      count: stats.onboardingPending ?? 0,
    },
    { id: "Onboarded", label: "Onboarded", count: stats.onboarded ?? 0 },
    { id: "Closed", label: "Closed", count: stats.closed ?? 0 },
    {
      id: "Rejected / Refund Pending",
      label: "Rejected / Refund Pending",
      count: stats.rejected ?? 0,
    },
    { id: "Refunded", label: "Refunded", count: stats.refunded ?? 0 },
  ];

  return (
    <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto pb-1 scrollbar-none select-none">
      {tabs.map((tab) => {
        const isActive = activeStatus === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectStatus(tab.id)}
            className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-[12px] font-medium whitespace-nowrap transition-all cursor-pointer ${isActive
              ? "bg-[#0A58D0] text-white shadow-2xs"
              : "bg-white hover:bg-slate-50 text-slate-600 border border-slate-200/90 shadow-2xs"
              }`}
          >
            <span>{tab.label}</span>
            <span className="ml-1.5 opacity-90 font-normal">({tab.count})</span>
          </button>
        );
      })}
    </div>
  );
});

const STATUS_OPTIONS = [
  "All",
  "Registration Completed",
  "Approved / Payment Pending",
  "Payment Completed / Onboarding Pending",
  "Onboarded",
  "Closed",
  "Rejected / Refund Pending",
  "Refunded",
];

/**
 * Filter Toolbar (Search + Current Status + Job Role + Date Range Popover + Clear Filters) inside the white card
 */
export default memo(function LaunchpadToolbar({
  searchQuery = "",
  onSearchChange,
  activeStatus = "All",
  onSelectStatus,
  selectedRole = "All Roles",
  onRoleChange,
  roles = JOB_ROLES,
  fromDate = "",
  onFromDateChange,
  toDate = "",
  onToDateChange,
  onClearFilters,
  onExport,
}) {
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const roleMenuRef = useRef(null);
  const statusMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target)) {
        setShowRoleMenu(false);
      }
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target)) {
        setShowStatusMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4">
      {/* Search Bar */}
      <div className="flex-1 min-w-[240px] max-w-full xl:max-w-md">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name, email, phone or Unique ID..."
            className="w-full h-10 pl-10 pr-9 text-xs sm:text-[13px] rounded-xl border border-slate-200 bg-white placeholder-[#94A3B8] text-slate-700 outline-none hover:border-slate-300 focus:border-[#0A58D0] focus:ring-2 focus:ring-[#0A58D0]/10 transition-all shadow-2xs font-normal"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="w-5 h-5 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 absolute right-3 transition-colors cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right Actions: Current Status + Job Role + Date Range Popover + Clear Filters */}
      <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap xl:flex-nowrap shrink-0">
        {/* Current Status Dropdown */}
        <div className="relative" ref={statusMenuRef}>
          <button
            type="button"
            onClick={() => setShowStatusMenu((prev) => !prev)}
            className={`h-10 inline-flex items-center justify-between gap-2 px-3.5 rounded-xl border text-left text-xs sm:text-[13px] transition-all cursor-pointer select-none bg-white min-w-[155px] shadow-2xs ${
              showStatusMenu
                ? "border-[#0A58D0] ring-2 ring-[#0A58D0]/10"
                : activeStatus !== "All"
                ? "border-[#0A58D0] bg-blue-50/40 text-[#0A58D0] font-medium"
                : "border-slate-200 hover:border-slate-300 text-slate-600"
            }`}
          >
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-[10px] text-slate-400 font-normal">
                Current Status
              </span>
              <span className="truncate font-medium text-slate-700">
                {activeStatus === "All" ? "All Statuses" : activeStatus}
              </span>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                showStatusMenu ? "rotate-180 text-[#0A58D0]" : ""
              }`}
            />
          </button>

          {showStatusMenu && (
            <div className="absolute left-0 xl:left-auto xl:right-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-40 animate-in fade-in slide-in-from-top-1 duration-150">
              {STATUS_OPTIONS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    onSelectStatus && onSelectStatus(st);
                    setShowStatusMenu(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs sm:text-[13px] flex items-center justify-between transition-colors cursor-pointer ${
                    activeStatus === st
                      ? "bg-blue-50/70 text-[#0A58D0] font-medium"
                      : "text-slate-600 hover:bg-slate-50 font-normal"
                  }`}
                >
                  <span>{st === "All" ? "All Statuses" : st}</span>
                  {activeStatus === st && (
                    <Check className="w-3.5 h-3.5 text-[#0A58D0]" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Job Role Dropdown */}
        <div className="relative" ref={roleMenuRef}>
          <button
            type="button"
            onClick={() => setShowRoleMenu((prev) => !prev)}
            className={`h-10 inline-flex items-center justify-between gap-2 px-3.5 rounded-xl border text-left text-xs sm:text-[13px] transition-all cursor-pointer select-none bg-white min-w-[155px] shadow-2xs ${showRoleMenu
              ? "border-[#0A58D0] ring-2 ring-[#0A58D0]/10"
              : selectedRole !== "All Roles"
                ? "border-[#0A58D0] bg-blue-50/40 text-[#0A58D0] font-medium"
                : "border-slate-200 hover:border-slate-300 text-slate-600"
              }`}
          >
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-[10px] text-slate-400 font-normal">Job Role</span>
              <span className="truncate font-medium text-slate-700">
                {selectedRole}
              </span>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${showRoleMenu ? "rotate-180 text-[#0A58D0]" : ""
                }`}
            />
          </button>

          {showRoleMenu && (
            <div className="absolute left-0 xl:left-auto xl:right-0 mt-1.5 w-52 max-h-64 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-40 animate-in fade-in slide-in-from-top-1 duration-150">
              {roles.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => {
                    onRoleChange(role);
                    setShowRoleMenu(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs sm:text-[13px] flex items-center justify-between transition-colors cursor-pointer ${selectedRole === role
                    ? "bg-blue-50/70 text-[#0A58D0] font-medium"
                    : "text-slate-600 hover:bg-slate-50 font-normal"
                    }`}
                >
                  <span>{role}</span>
                  {selectedRole === role && (
                    <Check className="w-3.5 h-3.5 text-[#0A58D0]" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Date Range Popover (Image 2 - Select Date Range Popover) */}
        <DateRangePickerPopover
          label="Registration Date"
          startDate={fromDate}
          endDate={toDate}
          onChange={({ startDate, endDate }) => {
            onFromDateChange(startDate);
            onToDateChange(endDate);
          }}
          onClear={() => {
            onFromDateChange("");
            onToDateChange("");
          }}
        />

        {/* Clear Filters Button */}
        <button
          type="button"
          onClick={onClearFilters}
          className="h-10 inline-flex items-center gap-1.5 px-3.5 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] rounded-xl text-xs sm:text-[13px] font-normal text-slate-600 shadow-2xs transition-all cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
          <span>Clear Filters</span>
        </button>

        {/* Export Button */}
        {onExport && (
          <ExportButton
            onClick={onExport}
            label="Export CSV"
          />
        )}
      </div>
    </div>
  );
});
