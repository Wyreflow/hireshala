import { memo } from "react";
import { ChevronDown, Search, Briefcase, Filter, X } from "lucide-react";

/**
 * Reusable Filters bar for recruiter candidate lists
 */
const RecruiterFilters = ({
  searchTerm = "",
  onSearchChange,
  searchPlaceholder = "Search by candidate name, role or skills...",
  opportunityType = "All",
  onOpportunityChange,
  position = "All",
  onPositionChange,
  positionOptions = [],
  status,
  onStatusChange,
  statusOptions = [],
  allStatusLabel = "All Status",
}) => {
  return (
    <div className="w-full bg-white rounded-lg border border-slate-200/80 p-2.5 sm:p-3 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5">
      {/* 1. Search Input */}
      <div className="relative flex-1 min-w-[200px]">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => onSearchChange?.(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full h-8.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200/90 rounded-md pl-8.5 pr-8 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => onSearchChange?.("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5 rounded-full hover:bg-slate-200/60"
            title="Clear search"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {/* 2. Dropdown Filters Container */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
        {/* Opportunity Type Dropdown */}
        <div className="relative flex-1 sm:flex-initial">
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
            <Briefcase size={13} />
          </div>
          <select
            value={opportunityType}
            onChange={(e) => onOpportunityChange?.(e.target.value)}
            className="w-full sm:w-auto h-8.5 appearance-none bg-slate-50/70 hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-medium rounded-md pl-7.5 pr-7.5 transition-all cursor-pointer focus:outline-none focus:border-blue-500"
          >
            <option value="All">All Opportunities</option>
            <option value="Jobs">Jobs (full time)</option>
            <option value="Internships">Internships</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Position Dropdown */}
        <div className="relative flex-1 sm:flex-initial">
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
            <Filter size={13} />
          </div>
          <select
            value={position || "All"}
            onChange={(e) => onPositionChange?.(e.target.value)}
            className="w-full sm:w-auto h-8.5 appearance-none bg-slate-50/70 hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-medium rounded-md pl-7.5 pr-7.5 transition-all cursor-pointer focus:outline-none focus:border-blue-500"
          >
            <option value="All">All Positions</option>
            {positionOptions.map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Optional Status Dropdown */}
        {onStatusChange && (
          <div className="relative flex-1 sm:flex-initial">
            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <Filter size={13} />
            </div>
            <select
              aria-label="Status"
              value={status || "All"}
              onChange={(e) => onStatusChange?.(e.target.value)}
              className="w-full sm:w-auto h-8.5 appearance-none bg-slate-50/70 hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-medium rounded-md pl-7.5 pr-7.5 transition-all cursor-pointer focus:outline-none focus:border-blue-500"
            >
              <option value="All">{allStatusLabel}</option>
              {statusOptions.length > 0
                ? statusOptions.map((opt) => (
                    <option key={opt.value || opt} value={opt.value || opt}>
                      {opt.label || opt}
                    </option>
                  ))
                : (
                  <>
                    <option value="Applied">Applied</option>
                    <option value="Pending Interview">Pending Interview</option>
                    <option value="Interview Scheduled">Interview Scheduled</option>
                    <option value="Shortlisted">Shortlisted</option>
                    <option value="Selected">Selected</option>
                    <option value="Joining Pending">Joining Pending</option>
                    <option value="Offer Accepted">Offer Accepted</option>
                    <option value="Joined">Joined</option>
                    <option value="Not Joined">Not Joined</option>
                    <option value="Offer Declined">Offer Declined</option>
                    <option value="Under Review">Under Review</option>
                    <option value="Not Shortlisted">Not Shortlisted</option>
                    <option value="Rejected">Rejected</option>
                  </>
                )}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        )}
      </div>
    </div>
  );
};

export default memo(RecruiterFilters);
