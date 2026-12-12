import { memo, useRef } from "react";
import { Search, RotateCcw, Calendar, Filter, Sparkles } from "lucide-react";
import { useVacancyFilterOptions } from "../../../../hooks/filterOption";
import CustomFilterSelect from "./CustomFilterSelect";

const VacancyFilters = ({
  search,
  setSearch,
  profileFilter,
  setProfileFilter,
  experienceYears,
  setExperienceYears,
  minCtc,
  setMinCtc,
  companyTypeFilter,
  setCompanyTypeFilter,
  companyFilter,
  setCompanyFilter,
  recruiterFilter,
  setRecruiterFilter,
  categoryFilter,
  setCategoryFilter,
  eligibilityFilter,
  setEligibilityFilter,
  locationFilter,
  setLocationFilter,
  workModeFilter,
  setWorkModeFilter,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  onClearFilters,
  vacancies = [],
}) => {
  const startDateRef = useRef(null);
  const endDateRef = useRef(null);

  const MIN_FILTER_DATE = "1900-01-01";
  const MAX_FILTER_DATE = "9999-12-31";
  const isValidFourDigitDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const year = Number(value.slice(0, 4));
    return year >= 1900 && year <= 9999;
  };
  const handleDateChange = (setter) => (e) => {
    const val = e.target.value;
    if (val === "" || isValidFourDigitDate(val)) {
      setter(val);
    }
  };

  // Dynamic filter options extracted straight from the vacancies table
  const {
    profiles: profileOptions,
    companyTypes: companyTypeOptions,
    companies: companyOptions,
    recruiters: recruiterOptions,
    categories: categoryOptions,
    eligibilities: eligibilityOptions,
    locations: locationOptions,
    workModes: workModeOptions,
  } = useVacancyFilterOptions(vacancies);

  const isFilterActive = (val, allLabel) => {
    if (!val) return false;
    const normalized = String(val).trim();
    return normalized !== "" && normalized !== "All" && normalized !== allLabel;
  };

  // Calculate active filter count
  const activeFiltersCount = [
    Boolean(search?.trim()),
    isFilterActive(profileFilter, "All Profiles"),
    Boolean(experienceYears?.trim()),
    Boolean(minCtc?.trim()),
    isFilterActive(companyTypeFilter, "All Company Types"),
    isFilterActive(companyFilter, "All Companies"),
    isFilterActive(recruiterFilter, "All Recruiters"),
    isFilterActive(categoryFilter, "All Categories"),
    isFilterActive(eligibilityFilter, "All Eligibility"),
    isFilterActive(locationFilter, "All Locations"),
    isFilterActive(workModeFilter, "All Work Modes"),
    Boolean(startDate),
    Boolean(endDate),
  ].filter(Boolean).length;

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-2xs font-['Inter',sans-serif] space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-1 border-b border-[#F8FAFC]">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Filter className="w-3.5 h-3.5 stroke-[2.2]" />
          </div>
          <h2 className="text-sm font-bold text-[#0F172A] tracking-tight">
            Filter Vacancies
          </h2>
          {activeFiltersCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              {activeFiltersCount} active {activeFiltersCount === 1 ? "filter" : "filters"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-[#94A3B8] select-none">
          <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>Filters update results instantly</span>
        </div>
      </div>

      {/* Row 1: Search, Profile, Experience, Min CTC, Company Type */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* 1. Search */}
        <div>
          <label htmlFor="vacancy-filter-search" className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none">
            Search
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input
              id="vacancy-filter-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Job ID, company, recruiter..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder-[#94A3B8] outline-none transition shadow-2xs focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>
        </div>

        {/* 2. Profile Selector UI */}
        <CustomFilterSelect
          label="Profile"
          value={profileFilter}
          onChange={setProfileFilter}
          options={profileOptions}
          allLabel="All Profiles" allValue="All"
        />

        {/* 3. Experience (Years) */}
        <div>
          <label htmlFor="vacancy-filter-experience" className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none">
            Experience (Years)
          </label>
          <input
            id="vacancy-filter-experience"
            type="number"
            min="0"
            max="30"
            step="0.5"
            value={experienceYears}
            onChange={(e) => setExperienceYears(e.target.value)}
            placeholder="e.g. 2"
            className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder-[#94A3B8] outline-none transition shadow-2xs focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          />
        </div>

        {/* 4. Minimum CTC (LPA) */}
        <div>
          <label htmlFor="vacancy-filter-min-ctc" className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none">
            Minimum CTC (LPA)
          </label>
          <input
            id="vacancy-filter-min-ctc"
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={minCtc}
            onChange={(e) => setMinCtc(e.target.value)}
            placeholder="e.g. 12"
            className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder-[#94A3B8] outline-none transition shadow-2xs focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
          />
        </div>

        {/* 5. Company Type Selector UI */}
        <CustomFilterSelect
          label="Company Type"
          value={companyTypeFilter}
          onChange={setCompanyTypeFilter}
          options={companyTypeOptions}
          allLabel="All Company Types" allValue="All"
        />
      </div>

      {/* Row 2: Company, Recruiter, Category, Experience Eligibility, Location */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* 6. Company Name Selector UI */}
        <CustomFilterSelect
          label="Company"
          value={companyFilter}
          onChange={setCompanyFilter}
          options={companyOptions}
          allLabel="All Companies" allValue="All"
        />

        {/* 7. Recruiter Selector UI */}
        <CustomFilterSelect
          label="Recruiter"
          value={recruiterFilter || "All"}
          onChange={setRecruiterFilter}
          options={recruiterOptions}
          allLabel="All Recruiters" allValue="All"
        />

        {/* 8. Category Selector UI */}
        <CustomFilterSelect
          label="Category"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={categoryOptions}
          allLabel="All Categories" allValue="All"
        />

        {/* 9. Experience Eligibility Selector UI */}
        <CustomFilterSelect
          label="Experience Eligibility"
          value={eligibilityFilter}
          onChange={setEligibilityFilter}
          options={eligibilityOptions}
          allLabel="All Eligibility" allValue="All"
        />

        {/* 10. Location Selector UI */}
        <CustomFilterSelect
          label="Location"
          value={locationFilter}
          onChange={setLocationFilter}
          options={locationOptions}
          allLabel="All Locations" allValue="All"
        />
      </div>

      {/* Row 3: Work Mode & Posted Date Range */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-0.5">
        {/* 11. Work Mode Selector UI */}
        <CustomFilterSelect
          label="Work Mode"
          value={workModeFilter}
          onChange={setWorkModeFilter}
          options={workModeOptions}
          allLabel="All Work Modes" allValue="All"
        />

        {/* 12. Posted Date Range (Span 2 columns on lg screens) */}
        <div className="sm:col-span-2 lg:col-span-2">
          <span className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none">
            Posted Date Range
          </span>
          <div className="grid grid-cols-2 gap-2">
            {/* From Date */}
            <div className="relative">
              <input
                ref={startDateRef}
                type="date"
                min={MIN_FILTER_DATE}
                max={isValidFourDigitDate(endDate) ? endDate : MAX_FILTER_DATE}
                value={startDate}
                onChange={handleDateChange(setStartDate)}
                placeholder="From date"
                className="w-full h-9 rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] bg-white px-3 pr-8 text-xs text-[#0F172A] outline-none transition shadow-2xs focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => startDateRef.current?.showPicker?.()}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer pointer-events-auto"
                title="Select from date"
              >
                <Calendar className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* To Date */}
            <div className="relative">
              <input
                ref={endDateRef}
                type="date"
                min={isValidFourDigitDate(startDate) ? startDate : MIN_FILTER_DATE}
                max={MAX_FILTER_DATE}
                value={endDate}
                onChange={handleDateChange(setEndDate)}
                placeholder="To date"
                className="w-full h-9 rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] bg-white px-3 pr-8 text-xs text-[#0F172A] outline-none transition shadow-2xs focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => endDateRef.current?.showPicker?.()}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer pointer-events-auto"
                title="Select to date"
              >
                <Calendar className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Helper text & Clear Filters Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-[#F1F5F9]">
        <p className="text-[11px] text-[#64748B] leading-relaxed select-none">
          <span className="font-semibold text-[#475569]">Note:</span> Experience checks whether the entered value falls within the vacancy range. Internships are excluded from CTC filtering.
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          className={`self-start sm:self-auto px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition active:scale-[0.98] cursor-pointer shadow-2xs ${
            activeFiltersCount > 0
              ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#2563EB] hover:bg-[#DBEAFE]"
              : "bg-white border-[#CBD5E1] text-[#475569] hover:bg-slate-50"
          }`}
        >
          <RotateCcw className={`w-3.5 h-3.5 ${activeFiltersCount > 0 ? "text-[#2563EB]" : "text-[#64748B]"}`} />
          <span>Clear Filters</span>
          {activeFiltersCount > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-[#2563EB] text-white">
              {activeFiltersCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};

export default memo(VacancyFilters);
