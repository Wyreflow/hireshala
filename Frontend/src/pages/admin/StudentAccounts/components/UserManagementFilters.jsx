import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Search,
  RotateCcw,
  ChevronDown,
  Check,
  X,
  Download,
  SlidersHorizontal,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import DateRangePickerPopover from "../../../../components/admin/common/DateRangePickerPopover";
import { INDIAN_STATES as ALL_INDIAN_STATES } from "../../../../constants/indianStates";
import { RECENT_LOGIN_ALL, RECENT_LOGIN_OPTIONS } from "../utils/studentAccountUtils";

const TOTAL_EXPERIENCE_CATEGORY_OPTIONS = ["Student", "Fresher", "Experienced"];
const TOTAL_EXPERIENCE_DURATION_OPTIONS = [
  "0-1 yrs",
  "1-2 yrs",
  "1+ yrs",
  "2-3 yrs",
  "3+ yrs",
  "3-5 yrs",
  "5-10 yrs",
  "10+ yrs",
];
const EXCLUDED_DYNAMIC_TOTAL_EXPERIENCE = new Set([
  "n/a",
  "student",
  "fresher",
  "experienced",
  "college student",
]);

const canonicalizeDurationKey = (val) =>
  String(val || "")
    .trim()
    .toLowerCase()
    .replace(/[\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s*\+\s*/g, "+")
    .replace(/\s*(?:years?|yrs?)$/i, " yrs")
    .replace(/\s+/g, " ");

const CANONICAL_DURATION_OPTION_SET = new Set(
  TOTAL_EXPERIENCE_DURATION_OPTIONS.map(canonicalizeDurationKey)
);

/**
 * Clean, modern FilterSelect Dropdown matching screenshot
 */
export const FilterSelect = React.memo(function FilterSelect({
  label,
  value,
  onChange,
  options = [],
  placeholder = "Select...",
  className = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Filter options when search is active
  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return options;
    const lower = searchTerm.toLowerCase().trim();
    return options.filter((opt) => String(opt).toLowerCase().includes(lower));
  }, [options, searchTerm]);

  // Show search input if options >= 7
  const showSearch = options.length >= 7;

  const isSelected = Boolean(value && value !== "");

  return (
    <div
      ref={dropdownRef}
      className={`flex flex-col min-w-0 relative ${isOpen ? "z-30" : "z-10"
        } ${className}`}
    >
      {/* Label */}
      {label && (
        <label className="text-[10px] font-normal text-slate-400 mb-1 truncate select-none">
          {label}
        </label>
      )}

      {/* Trigger Button */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={label ? `${label}: ${value || placeholder}` : placeholder}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`w-full h-9 px-3 rounded-lg border text-left text-[11px] font-normal flex items-center justify-between gap-1.5 transition-all cursor-pointer shadow-2xs select-none ${isOpen
            ? "bg-white border-[#0A58D0] ring-1 ring-[#0A58D0]/10 text-slate-700"
            : isSelected
              ? "bg-blue-50/50 border-[#0A58D0] text-[#0A58D0] font-normal"
              : "bg-white border-slate-200 hover:border-slate-300 text-slate-600 font-normal"
            }`}
        >
          <span
            className={`truncate ${isSelected ? "text-slate-700 font-normal" : "text-slate-400"
              }`}
          >
            {value || placeholder}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            {isSelected && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange("");
                  setIsOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange("");
                    setIsOpen(false);
                  }
                }}
                className="w-4 h-4 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors"
                title="Clear"
              >
                <X className="w-3 h-3" />
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-[#94A3B8] transition-transform duration-200 ${isOpen ? "rotate-180 text-[#0A58D0]" : ""
                }`}
            />
          </div>
        </button>

        {/* Dropdown Menu Popup */}
        {isOpen && (
          <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150 min-w-[180px]">
            {/* Search Input for long lists */}
            {showSearch && (
              <div className="px-2 pb-1.5 pt-0.5 border-b border-slate-100">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-2.5 py-1 text-xs text-slate-700 placeholder-slate-400 outline-hidden focus:bg-white focus:border-[#0A58D0] transition-colors"
                  />
                </div>
              </div>
            )}

            {/* Options List */}
            <div className="max-h-52 overflow-y-auto py-1 scrollbar-thin">
              {/* Reset to "All" option */}
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setIsOpen(false);
                  setSearchTerm("");
                }}
                className={`w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${!value
                  ? "bg-blue-50/70 text-[#0A58D0] font-normal"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-700 font-normal"
                  }`}
              >
                <span>{placeholder}</span>
                {!value && <Check className="w-3 h-3 text-[#0A58D0]" />}
              </button>

              {filteredOptions.length === 0 ? (
                <div className="px-3.5 py-3 text-center text-xs text-slate-400">
                  No matching options
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isOptSelected = value === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        onChange(opt);
                        setIsOpen(false);
                        setSearchTerm("");
                      }}
                      className={`w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${isOptSelected
                        ? "bg-blue-50/70 text-[#0A58D0] font-normal"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-800 font-normal"
                        }`}
                    >
                      <span className="truncate">{opt}</span>
                      {isOptSelected && (
                        <Check className="w-3.5 h-3.5 text-[#0A58D0] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

const STANDARD_PASSING_YEARS = [
  "2030",
  "2029",
  "2028",
  "2027",
  "2026",
  "2025",
  "2024",
  "2023",
  "2022",
  "2021",
  "2020",
  "2019",
  "2018",
];

const STANDARD_DEGREES = [
  "B.Tech",
  "B.E.",
  "BCA",
  "MCA",
  "B.Sc.",
  "M.Sc.",
  "BBA",
  "MBA",
  "B.Com",
  "M.Com",
  "B.A.",
  "M.A.",
  "Diploma",
  "M.Tech",
];

const UserManagementFilters = React.memo(function UserManagementFilters({
  searchQuery,
  onSearchChange,
  recentLogin = "",
  onRecentLoginChange,
  filters,
  onFilterChange,
  onResetFilters,
  tableData = [],
  fromDate = "",
  onFromDateChange,
  toDate = "",
  onToDateChange,
  onResetAll,
  onExport,
}) {
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showFilters, setShowFilters] = useState(true);

  const exportMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Comprehensive options: combines standardized domain lists with live table values
  const dynamicOptions = useMemo(() => {
    const data = Array.isArray(tableData) ? tableData : [];

    const getMergedList = (baseList, field) => {
      const set = new Set(baseList);
      data.forEach((row) => {
        const val = row[field];
        if (val && String(val).trim() !== "" && String(val).trim() !== "N/A") {
          set.add(String(val).trim());
        }
      });
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    };

    const getMergedYears = () => {
      const set = new Set(STANDARD_PASSING_YEARS);
      data.forEach((row) => {
        const val = row.passingYear;
        if (val && String(val).trim() !== "" && String(val).trim() !== "N/A") {
          set.add(String(val).trim());
        }
      });
      return Array.from(set).sort((a, b) => Number(b) - Number(a));
    };

    return {
      gender: ["Male", "Female", "Other"],
      passingYear: getMergedYears(),
      currentState: getMergedList(ALL_INDIAN_STATES, "currentState"),
      birthplaceState: getMergedList(ALL_INDIAN_STATES, "birthplaceState"),
      collegeState: getMergedList(ALL_INDIAN_STATES, "collegeState"),
      tenthPercentage: ["Above 60%", "Below 60%"],
      twelfthPercentage: ["Above 60%", "Below 60%"],
      degree: getMergedList(STANDARD_DEGREES, "degree"),
      internshipExp: ["Yes", "No"],
      fullTimeExp: ["Yes", "No"],
      totalExp: (() => {
        const extraSet = new Set();
        data.forEach((row) => {
          const trimmed = row?.totalExp ? String(row.totalExp).trim() : "";
          if (
            trimmed &&
            !EXCLUDED_DYNAMIC_TOTAL_EXPERIENCE.has(trimmed.toLowerCase()) &&
            !CANONICAL_DURATION_OPTION_SET.has(canonicalizeDurationKey(trimmed))
          ) {
            extraSet.add(trimmed);
          }
        });
        const extraSorted = Array.from(extraSet).sort((a, b) => a.localeCompare(b));
        return [
          ...TOTAL_EXPERIENCE_CATEGORY_OPTIONS,
          ...TOTAL_EXPERIENCE_DURATION_OPTIONS,
          ...extraSorted,
        ];
      })(),
      opportunities: (() => {
        const set = new Set([
          "Internship",
          "Internship+Fresher Job",
          "Fresher Job",
          "Exp Job",
        ]);
        data.forEach((row) => {
          const val = row.opportunities || row.opportunity;
          if (val) {
            String(val).split(",").forEach((v) => {
              const trimmed = v.trim();
              if (trimmed && trimmed !== "N/A") set.add(trimmed);
            });
          }
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
      })(),
      openToWork: ["Yes", "No"],
      status: ["Complete Profile", "Incomplete Profile"],
    };
  }, [tableData]);

  // Calculate active filter count
  const activeFilterCount = useMemo(() => {
    return Object.values(filters || {}).filter(
      (v) => Boolean(v && String(v).trim() !== "")
    ).length;
  }, [filters]);

  // All 14 filters structured in balanced layout
  const filterList = useMemo(
    () => [
      // Row 1: Demographics & Geography
      {
        key: "gender",
        label: "Gender",
        placeholder: "Select Gender",
        options: dynamicOptions.gender,
      },
      {
        key: "currentState",
        label: "Current State",
        placeholder: "Select State",
        options: dynamicOptions.currentState,
      },
      {
        key: "birthplaceState",
        label: "Birthplace State",
        placeholder: "Select State",
        options: dynamicOptions.birthplaceState,
      },
      {
        key: "collegeState",
        label: "College State",
        placeholder: "Select State",
        options: dynamicOptions.collegeState,
      },

      // Academics
      {
        key: "degree",
        label: "Degree",
        placeholder: "Select Degree",
        options: dynamicOptions.degree,
      },
      {
        key: "passingYear",
        label: "Passing Year",
        placeholder: "Select Passing Year",
        options: dynamicOptions.passingYear,
      },
      {
        key: "tenthPercentage",
        label: "10th %",
        placeholder: "Select Range",
        options: dynamicOptions.tenthPercentage,
      },
      {
        key: "twelfthPercentage",
        label: "12th %",
        placeholder: "Select Range",
        options: dynamicOptions.twelfthPercentage,
      },

      // Experience & Career Preferences
      {
        key: "totalExp",
        label: "Total Experience",
        placeholder: "Select Range",
        options: dynamicOptions.totalExp,
      },
      {
        key: "internshipExp",
        label: "Internship Experience",
        placeholder: "Select Option",
        options: dynamicOptions.internshipExp,
      },
      {
        key: "fullTimeExp",
        label: "Full Time Experience",
        placeholder: "Select Option",
        options: dynamicOptions.fullTimeExp,
      },
      {
        key: "opportunities",
        label: "Opportunities",
        placeholder: "Select Opportunity",
        options: dynamicOptions.opportunities,
      },
      {
        key: "openToWork",
        label: "Open to Work",
        placeholder: "Select Status",
        options: dynamicOptions.openToWork,
      },
      {
        key: "status",
        label: "Status",
        placeholder: "Select Status",
        options: dynamicOptions.status,
      },
    ],
    [dynamicOptions]
  );

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-5 border-b border-slate-100">
      {/* Master Toolbar Row: Search + Recent Login on Left | Created Date + Filters Toggle + Reset + Export on Right */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 sm:gap-4">
        {/* Search Bar + Recent Login Filter */}
        <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 flex-1 min-w-0">
          <div className="flex-1 min-w-[180px] max-w-full xl:max-w-md">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search by name, unique ID, email, mobile no, college, city..."
                className="w-full h-9 pl-8.5 pr-8 text-[11px] font-normal rounded-lg border border-slate-200 bg-white placeholder:text-slate-400 text-slate-600 outline-none hover:border-slate-300 focus:border-[#0A58D0] focus:ring-1 focus:ring-[#0A58D0]/10 transition-all shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="w-4 h-4 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 absolute right-2.5 transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <FilterSelect
            label="Recent Login"
            value={recentLogin}
            onChange={(val) => onRecentLoginChange?.(val)}
            options={RECENT_LOGIN_OPTIONS}
            placeholder={RECENT_LOGIN_ALL}
            className="w-full sm:w-44 shrink-0"
          />
        </div>

        {/* Action Controls Group: Date + Filters Toggle + Reset + Export */}
        <div className="flex items-end gap-2 sm:gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
          {/* Account Created Date Range Popover */}
          <DateRangePickerPopover
            label="Account Created Date"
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

          {/* Filters Toggle Accordion Button */}
          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-[11px] font-normal transition-all cursor-pointer select-none shadow-2xs ${activeFilterCount > 0
              ? "bg-blue-50/70 border border-[#0A58D0] text-[#0A58D0]"
              : showFilters
                ? "bg-slate-100 border border-slate-300 text-slate-600"
                : "bg-white border border-slate-200 hover:bg-slate-50 text-slate-500"
              }`}
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#0A58D0] text-white text-[9px] font-normal">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown
              className={`w-3 h-3 transition-transform duration-200 ${showFilters ? "rotate-180" : ""
                }`}
            />
          </button>

          {/* Reset All Button */}
          <button
            type="button"
            onClick={onResetAll || onResetFilters}
            className="h-9 inline-flex items-center gap-1 px-3 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-lg text-[11px] font-normal text-slate-500 shadow-2xs transition-all cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3 text-slate-400 shrink-0" />
            <span>Reset</span>
          </button>

          {/* Export Dropdown Button */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setShowExportMenu((prev) => !prev)}
              className="h-9 inline-flex items-center gap-1.5 px-3 bg-[#0A58D0] hover:bg-[#0848AA] text-white rounded-lg text-[11px] font-normal shadow-xs hover:shadow transition-all cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3 h-3 text-white shrink-0" />
              <span>Export</span>
              <ChevronDown
                className={`w-3 h-3 text-white/80 transition-transform duration-200 ${showExportMenu ? "rotate-180" : ""
                  }`}
              />
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40 animate-in fade-in slide-in-from-top-1 duration-150 divide-y divide-slate-100">
                <div className="py-1">
                  <div className="px-3.5 py-1 text-[10px] font-normal text-slate-400">
                    Current Table View
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      if (onExport) onExport("csv");
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-xs font-normal text-slate-700 hover:bg-slate-50 hover:text-[#0A58D0] transition-colors cursor-pointer text-left"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>Export Table (CSV)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      if (onExport) onExport("excel");
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-xs font-normal text-slate-700 hover:bg-slate-50 hover:text-[#0A58D0] transition-colors cursor-pointer text-left"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Export Table (Excel)</span>
                  </button>
                </div>


              </div>
            )}
          </div>
        </div>
      </div>

      {/* Expandable 11 Filters Grid Section */}
      {showFilters && (
        <div className="bg-[#f8fafd] border border-slate-200/80 rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between pb-1 border-b border-slate-200/60">
            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0A58D0]" /> Filter Candidates
            </span>
            {activeFilterCount > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">
                  <span className="font-bold text-[#0A58D0]">{activeFilterCount}</span> filter{activeFilterCount > 1 ? "s" : ""} active
                </span>
                <span className="text-slate-300">•</span>
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          {/* Balanced Grid: 7 cols on xl, 4 cols on lg, 3 cols on md (14 filters total) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 sm:gap-3.5">
            {filterList.map((item) => (
              <FilterSelect
                key={item.key}
                label={item.label}
                value={filters[item.key]}
                onChange={(val) => onFilterChange(item.key, val)}
                options={item.options}
                placeholder={item.placeholder}
              />
            ))}


          </div>
        </div>
      )}
    </div>
  );
});

export default UserManagementFilters;
