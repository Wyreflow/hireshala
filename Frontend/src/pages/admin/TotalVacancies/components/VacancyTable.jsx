import { memo, useMemo } from "react";
import { ExternalLink } from "lucide-react";
import AdminDataTable from "../../../../components/admin/common/AdminDataTable";
import ExportButton from "../../../../components/admin/common/ExportButton";
import { resolveRecruiterDisplay } from "../../../../utils/helper/adminMapperUtils";
import { resolvePublicJobUrl } from "../utils/jobUrl";

import {formatLocation} from '../../../../utils/helper/adminMapperUtils'

const HEADER_CELL = "py-3 px-3.5";

const renderCategoryBadge = (category) => {
  switch (category) {
    case "Job":
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]/60 whitespace-nowrap">
          Job
        </span>
      );
    case "Premium Opportunity":
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]/60 whitespace-nowrap">
          Premium Opportunity
        </span>
      );
    case "Internship":
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]/60 whitespace-nowrap">
          Internship
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 whitespace-nowrap">
          {category}
        </span>
      );
  }
};

const VacancyTable = ({
  vacancies = [],
  totalItems = 0,
  currentPage = 1,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
  onSelectVacancy,
  onExportReport,
  isLoading = false,
  loadError = "",
  onRetry,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));

  const columns = useMemo(
    () => [
      {
        key: "sNo",
        label: "S. No.",
        headerClassName: "py-3 px-3.5 w-14",
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal",
        render: (_, index) => (currentPage - 1) * rowsPerPage + index + 1,
      },
      {
        key: "jobId",
        label: "Job ID",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs font-semibold text-[#2563EB] whitespace-nowrap hover:underline",
      },
      {
        key: "companyName",
        label: "Company Name",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs font-bold text-[#0F172A] whitespace-nowrap",
      },
      {
        key: "companyType",
        label: "Company Type",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#475569] font-normal whitespace-nowrap",
      },
      {
        key: "recruiterName",
        label: "Recruiter Name",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs font-medium text-[#0F172A] whitespace-nowrap",
      },
      {
        key: "recruiterId",
        label: "Recruiter ID",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
        render: (item) => resolveRecruiterDisplay(item),
      },
      {
        key: "profile",
        label: "Profile",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-medium whitespace-nowrap",
      },
      {
        key: "freshersOrExperienced",
        label: "Freshers / Experienced",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-medium bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]/70">
            {item.freshersOrExperienced}
          </span>
        ),
      },
      {
        key: "minExperience",
        label: "Min. Experience",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#475569] font-normal whitespace-nowrap",
      },
      {
        key: "ctc",
        label: "CTC (LPA)",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-medium whitespace-nowrap",
      },
      {
        key: "category",
        label: "Category",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => renderCategoryBadge(item.category),
      },
      {
        key: "numberOfOpenings",
        label: "Number of Openings",
        headerClassName: "py-3 px-3.5 text-center",
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-semibold text-center whitespace-nowrap",
      },
      {
        key: "totalApplications",
        label: "Total Applications",
        headerClassName: "py-3 px-3.5 text-center",
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal text-center whitespace-nowrap",
      },
      {
        key: "postedDate",
        label: "Posted Date",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
      },
      {
        key: "closingDate",
        label: "Closing Date",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
      },
      {
        key: "location",
        label: "Location",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
        render: (item) => formatLocation(item.location),
      },
      {
        key: "workMode",
        label: "Work Mode",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "jobUrl",
        label: "Job URL",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => {
          const href = resolvePublicJobUrl(item);
          return href ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
            >
              <span>View Job</span>
              <ExternalLink className="w-3 h-3 stroke-[2.2]" />
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
              Invalid URL
            </span>
          );
        },
      },
      {
        key: "action",
        label: "Action",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectVacancy(item);
            }}
            className="px-3 py-1 rounded-md border border-[#E2E8F0] hover:border-slate-300 hover:bg-slate-50 text-xs font-medium text-[#334155] transition shadow-2xs cursor-pointer"
          >
            View Details
          </button>
        ),
      },
    ],
    [currentPage, rowsPerPage, onSelectVacancy]
  );

  return (
    <AdminDataTable
      columns={columns}
      data={loadError ? [] : vacancies}
      rowKey={(item, index) => item.id || item.jobId || index}
      isLoading={isLoading}
      loadingText="Loading active vacancies..."
      emptyText="No vacancies found matching your filters."
      emptyContent={
        loadError ? (
          <>
            <span>{loadError}</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="ml-2 font-semibold text-[#2563EB] underline cursor-pointer"
              >
                Retry
              </button>
            )}
          </>
        ) : null
      }
      emptyRowClassName={
        loadError
          ? "py-12 text-center text-xs text-red-600"
          : "py-12 text-center text-xs text-[#94A3B8]"
      }
      containerClassName="bg-white border border-[#E2E8F0] rounded-xl shadow-2xs overflow-hidden font-['Inter',sans-serif]"
      scrollContainerClassName="overflow-x-auto min-h-[380px]"
      tableClassName="w-full text-left border-collapse min-w-[1850px]"
      theadRowClassName="border-b border-[#F1F5F9] bg-[#F8FAFC]/50 text-[11px] font-semibold text-[#64748B] uppercase tracking-wider select-none"
      tbodyClassName="divide-y divide-[#F8FAFC]"
      rowClassName="hover:bg-slate-50/70 transition-colors cursor-pointer"
      onRowClick={onSelectVacancy}
      headerSlot={
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#F1F5F9]">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">Total Vacancies List</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {totalItems} matching active records
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#94A3B8] hidden sm:inline">Active vacancies only</span>
            {onExportReport && <ExportButton onClick={onExportReport} label="Export Report" />}
          </div>
        </div>
      }
      paginationProps={{
        currentPage,
        totalPages,
        totalItems,
        rowsPerPage,
        onPageChange,
        onRowsPerPageChange,
        pageSizeOptions: [10, 25, 50, 100, 500, 1000],
        itemLabel: "vacancies",
      }}
    />
  );
};

export default memo(VacancyTable);
