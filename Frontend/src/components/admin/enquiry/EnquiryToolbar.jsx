import { Search, RotateCcw, Download, X } from 'lucide-react';
import EnquiryStatusDropdown from './EnquiryStatusDropdown.jsx';
import DateRangePickerPopover from '../common/DateRangePickerPopover.jsx';

export default function EnquiryToolbar({
  searchTerm,
  onSearchChange,
  statusValue,
  onStatusChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  onReset,
  onExport,
  placeholder = 'Search by name, ID, email or mobile...',
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 pb-1 font-['Inter']">
      {/* Search Bar */}
      <div className="flex-1 min-w-[200px] max-w-full lg:max-w-[420px] shrink-0 self-end">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={placeholder}
            className="w-full h-9 pl-9 pr-8 text-xs rounded-xl border border-slate-200/90 bg-white placeholder-slate-400 text-slate-700 outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 transition-all shadow-2xs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="w-4 h-4 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 absolute right-2.5 transition-colors cursor-pointer"
              title="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Options & Action Buttons */}
      <div className="flex items-end gap-2 sm:gap-2.5 flex-wrap lg:flex-nowrap shrink-0">
        {/* Status Dropdown */}
        <div className="flex flex-col gap-1 shrink-0">
          <span className="text-[11px] font-normal text-slate-400 select-none">
            Status
          </span>
          <EnquiryStatusDropdown
            value={statusValue}
            onChange={onStatusChange}
            options={['All', 'Pending', 'In Progress', 'Resolved', 'Closed']}
          />
        </div>

        {/* Date Range Popover */}
        <DateRangePickerPopover
          label="Enquiry Date"
          startDate={fromDate}
          endDate={toDate}
          onChange={({ startDate, endDate }) => {
            onFromDateChange(startDate);
            onToDateChange(endDate);
          }}
          onClear={() => {
            onFromDateChange('');
            onToDateChange('');
          }}
        />

        {/* Action Buttons: Reset & Export */}
        <div className="flex items-center gap-2 self-end shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="h-9 inline-flex items-center gap-1.5 px-3 bg-white border border-slate-200/90 hover:bg-slate-50 hover:border-slate-300 rounded-xl text-xs font-normal text-slate-700 shadow-2xs transition-all cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3 text-slate-400 shrink-0" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onExport}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 bg-gradient-to-r from-[#1A56DB] to-[#0E2E75] hover:opacity-95 text-white rounded-xl text-xs font-medium shadow-2xs transition-all cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-white shrink-0" />
            <span>Export</span>
          </button>
        </div>
      </div>
    </div>
  );
}
