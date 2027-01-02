import { useMemo } from "react";
import { Search, Pencil, Plus } from "lucide-react";
import AdminDataTable from "../../../../components/admin/common/AdminDataTable";
import ExportButton from "../../../../components/admin/common/ExportButton";
import CompanyLogoBadge from "./CompanyLogoBadge";

export default function CompanyLogoTable({
  companies = [],
  totalCount = 10,
  isLoading = false,
  searchTerm = "",
  onSearchChange,
  visibilityFilter = "all",
  onVisibilityFilterChange,
  sortBy = "recently",
  onSortByChange,
  onToggleVisibility,
  onEdit,
  onDelete,
  onAddCompany,
  onExport,
}) {
  const columns = useMemo(
    () => [
      {
        key: "sNo",
        label: "S.No",
        headerClassName: "py-3 px-3 text-[11px] font-medium text-slate-400 w-[12%] text-center",
        cellClassName: "px-3 py-2.5 font-normal text-slate-400 text-center whitespace-nowrap",
        render: (_, index) => index + 1,
      },
      {
        key: "logo",
        label: "Logo",
        headerClassName: "py-3 px-3 text-[11px] font-medium text-slate-400 w-[18%]",
        cellClassName: "px-3 py-2.5",
        render: (company) => <CompanyLogoBadge company={company} />,
      },
      {
        key: "name",
        label: "Company",
        headerClassName: "py-3 px-3 text-[11px] font-medium text-slate-400 w-[30%]",
        cellClassName: "px-3 py-2.5",
        render: (company) => (
          <div>
            <div className="font-normal text-slate-700">{company.name}</div>
            <div className="text-[10px] text-slate-400">Company profile</div>
          </div>
        ),
      },
      {
        key: "visible",
        label: "Website Display",
        headerClassName: "py-3 px-3 text-[11px] font-medium text-slate-400 w-[22%]",
        cellClassName: "px-3 py-2.5",
        render: (company) => (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleVisibility(company.id)}
              aria-label={`Toggle visibility for ${company.name}`}
              className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                company.visible ? "bg-emerald-500" : "bg-slate-300"
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200 ${
                  company.visible ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
            <span
              className={`text-[10px] font-normal ${
                company.visible ? "text-emerald-600" : "text-slate-500"
              }`}
            >
              {company.visible ? "Visible" : "Hidden"}
            </span>
          </div>
        ),
      },
      {
        key: "actions",
        label: "Actions",
        headerClassName:
          "py-3 px-3 text-[11px] font-medium text-slate-400 w-[18%] text-center sticky right-0 bg-[#FAFBFD] z-10",
        cellClassName:
          "px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors",
        render: (company) => (
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => onEdit(company)}
              className="border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[10px] font-normal px-2 py-1 rounded-md flex items-center gap-1 shadow-2xs transition cursor-pointer"
            >
              <Pencil size={11} className="text-slate-500" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() => onDelete(company)}
              className="border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-[10px] font-normal px-2 py-1 rounded-md shadow-2xs transition cursor-pointer"
            >
              <span>Delete</span>
            </button>
          </div>
        ),
      },
    ],
    [onToggleVisibility, onEdit, onDelete]
  );

  return (
    <AdminDataTable
      columns={columns}
      data={companies}
      rowKey={(company, index) => company.id || index}
      isLoading={isLoading}
      emptyContent={
        isLoading ? (
          <div className="flex items-center justify-center gap-2">
            <div className="w-4 h-4 border-2 border-blue-500/30 border-t-[#165DF5] rounded-full animate-spin" />
            <span>Loading website logos...</span>
          </div>
        ) : (
          "No companies found matching your criteria."
        )
      }
      emptyRowClassName="py-12 text-center text-slate-400 text-xs"
      containerClassName="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden"
      tableClassName="w-full text-left border-collapse table-fixed min-w-[720px]"
      theadRowClassName="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none"
      tbodyClassName="divide-y divide-slate-100 bg-white"
      rowClassName="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal text-slate-600"
      headerSlot={
        <div className="p-4 md:p-5 border-b border-slate-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search company name..."
              className="w-full pl-10 pr-4 py-2 text-xs md:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
            />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <select
              value={visibilityFilter}
              onChange={(e) => onVisibilityFilterChange(e.target.value)}
              className="px-3.5 py-2 text-xs md:text-sm bg-white border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer transition"
            >
              <option value="all">All Visibility</option>
              <option value="visible">Visible</option>
              <option value="hidden">Hidden</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => onSortByChange(e.target.value)}
              className="px-3.5 py-2 text-xs md:text-sm bg-white border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer transition"
            >
              <option value="recently">Sort: Recently added</option>
              <option value="name-asc">Sort: Name A-Z</option>
              <option value="name-desc">Sort: Name Z-A</option>
              <option value="visible-first">Sort: Visibility</option>
            </select>

            {onExport && <ExportButton onClick={onExport} label="Export CSV" />}

            {onAddCompany && (
              <button
                type="button"
                onClick={onAddCompany}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#165DF5] hover:bg-blue-700 active:scale-95 text-white text-xs md:text-sm font-semibold rounded-xl shadow-xs transition cursor-pointer whitespace-nowrap"
              >
                <Plus size={15} />
                <span>Add Company</span>
              </button>
            )}
          </div>
        </div>
      }
      pagination={
        <div className="p-4 md:px-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>
            Showing {companies.length} of {totalCount} companies
          </span>
          <span className="text-[#94A3B8]">
            Company list visibility is controlled by the toggle.
          </span>
        </div>
      }
    />
  );
}
