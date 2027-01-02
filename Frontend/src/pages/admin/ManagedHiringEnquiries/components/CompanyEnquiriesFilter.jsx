import { useRef } from "react";
import { ChevronDown, RotateCcw } from "lucide-react";
import {
  EXPERIENCE_LABELS,
  HIRING_TYPE_LABELS,
  STATUS_OPTIONS,
  TIMELINE_LABELS,
  WORK_LOCATION_LABELS,
} from "../constants";

const DEFAULT_JOB_LOCATION_OPTIONS = Object.entries(WORK_LOCATION_LABELS);

export default function CompanyEnquiriesFilter({
  filters,
  onChangeFilter,
  onResetFilters,
  jobLocationOptions = DEFAULT_JOB_LOCATION_OPTIONS,
}) {
  const dateRef = useRef(null);

  const openCalendar = (ref) => {
    try {
      if (ref?.current) {
        if (typeof ref.current.showPicker === "function") {
          ref.current.showPicker();
        } else {
          ref.current.focus();
        }
      }
    } catch (err) {
      console.debug("Calendar picker unavailable:", err);
      ref?.current?.focus();
    }
  };

  return (
    <div className="bg-white rounded-2xl p-5 md:p-6 border border-slate-200/80 shadow-2xs mb-6">
      <div className="space-y-4">
        {/* ROW 1: 6 FILTERS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {/* Search enquiries */}
          <div>
            <label
              htmlFor="mh-filter-search"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Search enquiries
            </label>
            <input
              id="mh-filter-search"
              type="text"
              value={filters.search}
              onChange={(e) => onChangeFilter("search", e.target.value)}
              placeholder="Company, contact, email, mobile, job role..."
              className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] transition-all"
            />
          </div>

          {/* Hiring type */}
          <div>
            <label
              htmlFor="mh-filter-hiring-type"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Hiring type
            </label>
            <div className="relative">
              <select
                id="mh-filter-hiring-type"
                value={filters.hiringType}
                onChange={(e) => onChangeFilter("hiringType", e.target.value)}
                className="w-full appearance-none text-xs py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="All types">All types</option>
                {Object.entries(HIRING_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Country */}
          <div>
            <label
              htmlFor="mh-filter-country"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Country
            </label>
            <div className="relative">
              <select
                id="mh-filter-country"
                value={filters.country}
                onChange={(e) => onChangeFilter("country", e.target.value)}
                className="w-full appearance-none text-xs py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="All countries">All countries</option>
                <option value="India">India</option>
                <option value="USA">USA</option>
                <option value="UK">UK</option>
                <option value="Singapore">Singapore</option>
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Job location */}
          <div>
            <label
              htmlFor="mh-filter-job-location"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Job location
            </label>
            <div className="relative">
              <select
                id="mh-filter-job-location"
                value={filters.jobLocation}
                onChange={(e) => onChangeFilter("jobLocation", e.target.value)}
                className="w-full appearance-none text-xs py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="All locations">All locations</option>
                {jobLocationOptions.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Experience required */}
          <div>
            <label
              htmlFor="mh-filter-experience"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Experience required
            </label>
            <div className="relative">
              <select
                id="mh-filter-experience"
                value={filters.experience}
                onChange={(e) => onChangeFilter("experience", e.target.value)}
                className="w-full appearance-none text-xs py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="All experience">All experience</option>
                {Object.entries(EXPERIENCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Hiring timeline */}
          <div>
            <label
              htmlFor="mh-filter-timeline"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Hiring timeline
            </label>
            <div className="relative">
              <select
                id="mh-filter-timeline"
                value={filters.timeline}
                onChange={(e) => onChangeFilter("timeline", e.target.value)}
                className="w-full appearance-none text-xs py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="Any timeline">Any timeline</option>
                {Object.entries(TIMELINE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>
        </div>

        {/* ROW 2: SINGLE ENQUIRY DATE, MIN OPENINGS, STATUS, BUTTONS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          {/* Enquiry date */}
          <div className="lg:col-span-3">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="mh-filter-enquiry-date"
                className="block text-xs font-semibold text-[#334155] cursor-pointer select-none"
              >
                Enquiry date
              </label>
              {filters.enquiryDate && (
                <button
                  type="button"
                  onClick={() => onChangeFilter("enquiryDate", "")}
                  className="text-[11px] text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                >
                  Clear date
                </button>
              )}
            </div>
            <div className="relative cursor-pointer">
              <input
                id="mh-filter-enquiry-date"
                ref={dateRef}
                type="date"
                value={filters.enquiryDate || ""}
                onClick={() => openCalendar(dateRef)}
                onChange={(e) => onChangeFilter("enquiryDate", e.target.value)}
                className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB] transition-all cursor-pointer"
              />
            </div>
          </div>

          {/* Minimum openings */}
          <div className="lg:col-span-3">
            <label
              htmlFor="mh-filter-min-openings"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Minimum openings
            </label>
            <div className="relative">
              <select
                id="mh-filter-min-openings"
                value={filters.minOpenings}
                onChange={(e) => onChangeFilter("minOpenings", e.target.value)}
                className="w-full appearance-none text-xs py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="Any number">Any number</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="5">5+</option>
                <option value="10">10+</option>
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Enquiry status */}
          <div className="lg:col-span-3">
            <label
              htmlFor="mh-filter-status"
              className="block text-xs font-semibold text-[#334155] mb-1.5 select-none"
            >
              Enquiry status
            </label>
            <div className="relative">
              <select
                id="mh-filter-status"
                value={filters.status}
                onChange={(e) => onChangeFilter("status", e.target.value)}
                className="w-full appearance-none text-xs py-2.5 pl-3 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:border-[#2563EB] cursor-pointer"
              >
                <option value="All statuses">All statuses</option>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          </div>

          {/* Action Button: Reset Filters */}
          <div className="lg:col-span-3 flex items-center justify-end">
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-all shadow-2xs cursor-pointer"
            >
              <RotateCcw size={13} className="text-slate-500" />
              Reset Filters
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
