import { Search, X } from "lucide-react";

export default function SearchFilter({
  search = "",
  onSearchChange,
  filters = [],
  activeFilter = "all",
  onFilterChange,
}) {
  return (
    <div className="w-full">
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/90 p-2 sm:p-2.5 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        {/* Search Input Box */}
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder="Search by role, location, company..."
            className="w-full h-11 pl-10 pr-9 rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-800 placeholder-slate-400 text-xs sm:text-sm font-medium outline-none focus:border-[#0046BD] focus:bg-white focus:ring-3 focus:ring-[#0046BD]/10 transition-all"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange?.("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        {filters && filters.length > 0 && (
          <div className="flex flex-wrap md:flex-nowrap items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0 py-0.5">
            {filters.map((f) => {
              const filterKey = f.key ?? f.value ?? f.id;
              const isActive = activeFilter === filterKey;
              const label = f.label || (filterKey === "all" ? "All" : filterKey);

              return (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => onFilterChange?.(filterKey)}
                  className={`h-9 sm:h-11 px-3.5 sm:px-6 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                    isActive
                      ? "bg-[#0046BD] text-white shadow-xs"
                      : "bg-white hover:bg-slate-50 text-slate-600 border border-slate-200/80 hover:border-slate-300"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}