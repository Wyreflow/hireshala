import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import { ChevronDown, Search, Check, X } from "lucide-react";

/**
 * CustomFilterSelect
 * Premium, accessible, high-performance Selector UI matching Hireshala design system.
 */
const CustomFilterSelect = ({
  label,
  value = "All",
  onChange,
  options = [],
  placeholder = "Select...",
  allLabel = "All",
  allValue,
  align = "left",
  className = "",
  disabled = false,
}) => {
  const scheduleTimeout = useSafeTimeout();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  const defaultValue = allValue !== undefined ? allValue : (allLabel || "All");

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
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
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

  // Focus search input on open
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      scheduleTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen, scheduleTimeout]);

  // Normalized options supporting both strings and { label, value } objects, filtering out empty items
  const normalizedOptions = useMemo(() => {
    return (options || [])
      .filter((opt) => opt !== null && opt !== undefined && opt !== "")
      .map((opt) => (typeof opt === "object" ? opt : { label: String(opt), value: opt }))
      .filter(
        (opt) =>
          opt.value !== defaultValue &&
          opt.value !== allLabel &&
          opt.value !== "All" &&
          opt.label !== allLabel &&
          opt.label !== "All"
      );
  }, [options, defaultValue, allLabel]);

  // Determine if a non-default value is selected
  const isSelected = Boolean(
    value !== undefined &&
    value !== null &&
    value !== "All" &&
    value !== defaultValue &&
    value !== allLabel &&
    value !== ""
  );

  // Find the selected option object to get its display label
  const selectedOption = useMemo(() => {
    return normalizedOptions.find(
      (opt) =>
        opt.value === value ||
        String(opt.value).toLowerCase() === String(value).toLowerCase()
    );
  }, [normalizedOptions, value]);

  const displayLabel = isSelected
    ? (selectedOption?.label || value)
    : (allLabel || placeholder);

  // Filter options based on search input
  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return normalizedOptions;
    const lower = searchTerm.toLowerCase().trim();
    return normalizedOptions.filter((opt) =>
      String(opt.label || opt.value).toLowerCase().includes(lower)
    );
  }, [normalizedOptions, searchTerm]);

  // Show search bar if options list is >= 6
  const showSearch = normalizedOptions.length >= 6;

  const handleSelect = useCallback(
    (val) => {
      onChange?.(val);
      setIsOpen(false);
      setSearchTerm("");
    },
    [onChange]
  );

  const handleClear = useCallback(
    (e) => {
      e.stopPropagation();
      onChange?.(defaultValue);
      setIsOpen(false);
      setSearchTerm("");
    },
    [onChange, defaultValue]
  );

  return (
    <div
      ref={dropdownRef}
      className={`flex flex-col min-w-0 relative ${isOpen ? "z-50" : "z-10"} ${className}`}
    >
      {/* Label */}
      {label && (
        <label className="block text-[11px] font-semibold text-[#475569] mb-1.5 select-none truncate">
          {label}
        </label>
      )}

      {/* Trigger Button */}
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen((prev) => !prev)}
          className={`w-full h-9 px-3.5 rounded-xl border text-left text-xs flex items-center justify-between gap-1.5 transition-all select-none cursor-pointer shadow-2xs font-['Inter',sans-serif] ${
            disabled
              ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
              : isOpen
              ? "bg-white border-[#005DF6] ring-2 ring-[#005DF6]/15 text-slate-900"
              : isSelected
              ? "bg-blue-50/70 border-[#005DF6]/50 text-[#005DF6] font-medium hover:border-[#005DF6]"
              : "bg-white border-slate-200/90 hover:border-slate-300 text-slate-700"
          }`}
        >
          <span className="truncate">
            {displayLabel}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            {isSelected && !disabled && (
              <span
                role="button"
                tabIndex={0}
                onClick={handleClear}
                className="w-4 h-4 rounded-full hover:bg-blue-100 text-[#005DF6] flex items-center justify-center transition-colors cursor-pointer"
                title="Clear selection"
              >
                <X className="w-3 h-3 stroke-[2.2]" />
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${
                isOpen ? "rotate-180 text-[#005DF6]" : ""
              }`}
            />
          </div>
        </button>

        {/* Dropdown Menu Popup */}
        {isOpen && (
          <div
            className={`absolute ${
              align === "right" ? "right-0" : "left-0"
            } top-[calc(100%+6px)] bg-white border border-slate-200/90 rounded-2xl shadow-xl py-1.5 z-50 min-w-[210px] w-full max-w-[calc(100vw-2rem)] animate-in fade-in zoom-in-95 duration-150 font-['Inter',sans-serif]`}
          >
            {/* Search Input for longer lists */}
            {showSearch && (
              <div className="px-2.5 pb-2 pt-1 border-b border-slate-100">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search options..."
                    className="w-full h-8 bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-2.5 text-xs text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6] transition-colors"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm("")}
                      className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Options List */}
            <div className="max-h-56 overflow-y-auto py-1 px-1 space-y-0.5">
              {/* "All" Default Option */}
              <button
                type="button"
                onClick={() => handleSelect(defaultValue)}
                className={`w-full px-3 py-2 text-xs rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                  !isSelected
                    ? "bg-[#EFF5FF] text-[#005DF6] font-semibold"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>{allLabel}</span>
                {!isSelected && <Check className="w-3.5 h-3.5 text-[#005DF6] shrink-0" />}
              </button>

              {/* Dynamic Options */}
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-slate-400">
                  No matching options
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isCurrent = value === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => handleSelect(opt.value)}
                      className={`w-full px-3 py-2 text-xs rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                        isCurrent
                          ? "bg-[#EFF5FF] text-[#005DF6] font-semibold"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate pr-2">{opt.label}</span>
                      {isCurrent && (
                        <Check className="w-3.5 h-3.5 text-[#005DF6] shrink-0" />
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
};

export default React.memo(CustomFilterSelect);


