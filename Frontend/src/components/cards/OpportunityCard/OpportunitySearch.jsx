
import SearchBar from "../../Common_ui/SearchBar/SearchBar";
import FilterTabs from "../../Common_ui/FilterTabs/FilterTabs";
import { WORK_MODE_TABS } from "../../../constants/constants";

export default function OpportunitySearch({
  searchVal,
  onSearchChange,
  workMode,
  onWorkModeChange,
  type = "internship",
  tabs,
  className,
}) {
  return (
    <section className={`relative z-20 max-w-[1440px] mx-auto px-2.5 sm:px-6 lg:px-8 ${className ? className : "-mt-6 sm:-mt-10 lg:-mt-12 mb-5 sm:mb-8"}`}>
      <div className="w-full bg-white/95 backdrop-blur-md rounded-xl sm:rounded-2xl shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12)] border border-slate-200/80 p-2.5 sm:p-4 lg:p-4.5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-4">
        
        {/* Reusable Search Bar */}
        <div className="w-full lg:flex-1">
          <SearchBar
            value={searchVal}
            onChange={onSearchChange}
            placeholder="Search by role, location, company..."
            className="w-full [&_input]:bg-slate-50/90 [&_input]:border-slate-200/90 [&_input]:rounded-lg sm:[&_input]:rounded-xl [&_input]:transition-all [&_input]:focus:bg-white [&_input]:focus:border-[#0046BD]/50 [&_input]:focus:ring-4 [&_input]:focus:ring-[#0046BD]/10 text-sm"
          />
        </div>

        {/* Reusable Filter Tabs */}
        <FilterTabs
          tabs={tabs || WORK_MODE_TABS}
          activeTab={workMode}
          onChange={onWorkModeChange}
          type={type}
        />

      </div>
    </section>
  );
}
