import { useMemo, useState } from "react";
import { ExternalLink, Building2, Search, ChevronDown, Plus } from "lucide-react";
import AdminDataTable from "../../../../components/admin/common/AdminDataTable";
import ExportButton from "../../../../components/admin/common/ExportButton";
import ViewButton from "../../../../components/admin/common/ViewButton";
import { useAdminPagination } from "../../../../components/admin/common/useAdminPagination";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";

const isCustomCompanyIcon = (iconUrl) => {
  if (!iconUrl || typeof iconUrl !== "string") return false;
  const trimmed = iconUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("data:image/")) return true;
  return !/hireshala/i.test(trimmed);
};

function CompanyDirectoryIcon({ iconUrl, companyName }) {
  const [hasError, setHasError] = useState(false);
  const showCustomIcon = isCustomCompanyIcon(iconUrl) && !hasError;

  return (
    <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200/90 bg-slate-50/70 p-1 shadow-2xs">
      {showCustomIcon ? (
        <img loading="lazy" decoding="async"
          src={iconUrl}
          alt={companyName}
          onError={() => setHasError(true)}
          className="w-full h-full object-contain"
        />
      ) : (
        <Building2 size={15} className="text-slate-400" aria-label={`${companyName || "Company"} default icon`} />
      )}
    </div>
  );
}

export default function CompanyDirectoryListTable({
  companies = [],
  totalCount = 0,
  searchTerm = "",
  onSearchChange,
  companyTypeFilter = "all",
  onCompanyTypeFilterChange,
  onAddCompany,
  onViewCompany,
  onExport,
}) {
  const { startIndex, currentRecords, paginationProps } = useAdminPagination(
    companies,
    [companies, searchTerm, companyTypeFilter],
  );

  const columns = useMemo(
    () => [
      {
        key: "sNo",
        label: "S.NO",
        headerClassName: "py-3 px-3 text-center w-12 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center font-normal text-slate-400 whitespace-nowrap",
        render: (_, idx) => startIndex + idx + 1,
      },
      {
        key: "companyName",
        label: "COMPANY NAME",
        headerClassName: "py-3 px-3 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 font-normal text-slate-700 whitespace-nowrap",
      },
      {
        key: "companyIcon",
        label: "COMPANY ICON",
        headerClassName: "py-3 px-3 text-center font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center whitespace-nowrap",
        render: (row) => (
          <CompanyDirectoryIcon
            iconUrl={row.companyIcon || row.logoUrl || row.logo}
            companyName={row.companyName}
          />
        ),
      },
      {
        key: "companyWebsite",
        label: "COMPANY WEBSITE",
        headerClassName: "py-3 px-3 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 whitespace-nowrap font-normal",
        render: (row) => {
          const safeWebsiteUrl = safeExternalUrl(row.companyWebsite);
          return safeWebsiteUrl ? (
            <a
              href={safeWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1 font-normal"
            >
              {row.companyWebsite}
              <ExternalLink size={11} className="opacity-70" />
            </a>
          ) : (
            <span className="text-slate-500">{row.companyWebsite || "—"}</span>
          );
        },
      },
      {
        key: "companyType",
        label: "COMPANY TYPE",
        headerClassName: "py-3 px-3 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 whitespace-nowrap font-normal text-slate-600",
      },
      {
        key: "totalRecruiters",
        label: "TOTAL RECRUITERS",
        headerClassName: "py-3 px-3 text-center font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center font-normal text-slate-600 whitespace-nowrap",
      },
      {
        key: "totalPost",
        label: "TOTAL POST",
        headerClassName: "py-3 px-3 text-center font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center font-normal text-slate-600 whitespace-nowrap",
      },
      {
        key: "totalSelections",
        label: "TOTAL SELECTIONS",
        headerClassName: "py-3 px-3 text-center font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center font-medium text-emerald-600 whitespace-nowrap",
      },
      {
        key: "view",
        label: "VIEW",
        stickyRight: true,
        cellClassName:
          "py-2 px-3 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.05)] z-10 transition-colors",
        render: (row) => <ViewButton onClick={() => onViewCompany?.(row)} label="View" />,
      },
    ],
    [startIndex, onViewCompany]
  );

  return (
    <AdminDataTable
      variant="card"
      columns={columns}
      data={currentRecords}
      rowKey={(row, idx) => row.id || idx}
      emptyText="No companies found matching your criteria."
      headerSlot={
        <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm sm:text-base font-medium text-slate-700">
              Company Directory List
            </h2>
            <span className="px-2.5 py-0.5 bg-slate-50 text-slate-400 rounded-full text-[11px] font-normal border border-slate-100">
              Total: {totalCount}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 sm:w-64">
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search company, website..."
                className="w-full h-9 pl-8 pr-3 text-[11px] font-normal bg-white border border-slate-200 rounded-lg text-slate-600 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition shadow-2xs"
              />
            </div>

            <div className="relative">
              <select
                value={companyTypeFilter}
                onChange={(e) => onCompanyTypeFilterChange(e.target.value)}
                className="appearance-none h-9 pl-3 pr-8 text-[11px] font-normal bg-white border border-slate-200 rounded-lg text-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 cursor-pointer transition shadow-2xs"
              >
                <option value="all">All Company Types</option>
                <option value="MNC">MNC</option>
                <option value="Startup">Startup</option>
                <option value="Enterprise">Enterprise</option>
                <option value="Mid-size">Mid-size</option>
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            {onExport && <ExportButton onClick={onExport} label="Export CSV" />}

            {onAddCompany && (
              <button
                type="button"
                onClick={onAddCompany}
                className="h-9 px-3.5 bg-[#0A58D0] hover:bg-[#0848AA] active:scale-95 text-white text-xs font-normal rounded-lg shadow-2xs transition cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <Plus size={14} />
                <span>Add Company</span>
              </button>
            )}
          </div>
        </div>
      }
      paginationProps={paginationProps}
    />
  );
}
