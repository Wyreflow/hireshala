import { memo, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { AdminDataTable, ApplicationsCountButton } from "../../../../components/admin/common";
import { resolveAdminRecruiterId } from "../../../../utils/helper/adminMapperUtils";
import PremiumOpportunityApplicationsModal from "./PremiumOpportunityApplicationsModal";

const HEADER_CELL = "py-3 px-3.5";

const OpportunityTable = ({
  opportunities = [],
  loading = false,
  hasActiveFilters = false,
  totalItems = 0,
  totalPages: propTotalPages,
  currentPage = 1,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
  onSelectOpportunity,
  onStatusChange,
  onClearFilters,
}) => {
  const [applicationsOpportunity, setApplicationsOpportunity] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const totalPages =
    propTotalPages || Math.max(1, Math.ceil(totalItems / rowsPerPage));

  const columns = useMemo(
    () => [
      {
        key: "sNo",
        label: "S.NO.",
        headerClassName: "py-3 px-3.5 w-14",
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal",
        render: (_, index) => (currentPage - 1) * rowsPerPage + index + 1,
      },
      {
        key: "jobId",
        label: "JOB ID",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs font-semibold text-[#2563EB] whitespace-nowrap hover:underline",
      },
      {
        key: "profile",
        label: "PROFILE",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 min-w-[180px] max-w-[260px] whitespace-normal",
        render: (item) => (
          <>
            <div className="text-xs font-bold text-[#0F172A] leading-snug break-words">
              {item.profile}
            </div>
            <div className="text-[11px] text-[#94A3B8] font-normal mt-0.5">{item.type}</div>
          </>
        ),
      },
      {
        key: "recruiterName",
        label: "RECRUITER NAME",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs font-medium text-[#0F172A] whitespace-nowrap",
      },
      {
        key: "recruiterId",
        label: "RECRUITER ID",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
        render: (item) => resolveAdminRecruiterId(item, { managed: true, fallback: "—" }),
      },
      {
        key: "mobile",
        label: "MOBILE NO.",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
      },
      {
        key: "email",
        label: "EMAIL ID",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
        render: (item) => (
          <span className="truncate block max-w-[180px]" title={item.email}>
            {item.email}
          </span>
        ),
      },
      {
        key: "postedDate",
        label: "POSTED DATE",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
      },
      {
        key: "totalApplications",
        label: "TOTAL APPLICATIONS",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => (
          <ApplicationsCountButton
            total={item.totalApplications || 0}
            onClick={(e) => {
              e.stopPropagation();
              setApplicationsOpportunity(item);
            }}
          />
        ),
      },
      {
        key: "today",
        label: "TODAY",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "thisMonth",
        label: "THIS MONTH",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "pendingInterviews",
        label: "PENDING INTERVIEWS",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "completedInterviews",
        label: "COMPLETED INTERVIEWS",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "status",
        label: "STATUS",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => {
          const isActive = item.status === "Active";
          const isBusy = updatingStatusId === item.id;
          if (!onStatusChange) {
            return (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  isActive
                    ? "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]"
                    : "bg-[#FFF1F2] text-[#E11D48] border-[#FECDD3]"
                }`}
              >
                {item.status}
              </span>
            );
          }

          return (
            <select
              aria-label={`Change status for ${item.profile || item.jobId || item.id}`}
              value={isActive ? "Active" : "Inactive"}
              disabled={isBusy}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={async (e) => {
                e.stopPropagation();
                const nextStatus = e.target.value;
                if (nextStatus === item.status || isBusy) return;
                setUpdatingStatusId(item.id);
                try {
                  await onStatusChange(item, nextStatus);
                } finally {
                  setUpdatingStatusId(null);
                }
              }}
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer outline-none transition disabled:opacity-60 disabled:cursor-not-allowed ${
                isActive
                  ? "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0] hover:bg-emerald-100/70"
                  : "bg-[#FFF1F2] text-[#E11D48] border-[#FECDD3] hover:bg-rose-100/70"
              }`}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          );
        },
      },
      {
        key: "action",
        label: "ACTION",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectOpportunity(item);
            }}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-md border border-[#BFDBFE] text-[#2563EB] hover:bg-blue-50 text-xs font-semibold transition cursor-pointer shadow-2xs"
          >
            <span>View Details</span>
            <ExternalLink className="w-3 h-3 stroke-[2.2]" />
          </button>
        ),
      },
    ],
    [currentPage, rowsPerPage, onSelectOpportunity, onStatusChange, updatingStatusId]
  );

  return (
    <>
      <AdminDataTable
        columns={columns}
        data={opportunities}
        rowKey={(item, index) => item.id || item.jobId || index}
        isLoading={loading}
        loadingText="Loading premium opportunities..."
        emptyContent={
          <div className="flex flex-col items-center gap-2">
            <span>No premium opportunities found matching your filters.</span>
            {hasActiveFilters && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        }
        emptyRowClassName="py-12 text-center text-xs text-[#94A3B8]"
        variant="spacious"
        scrollContainerClassName="overflow-x-auto min-h-[360px]"
        tableClassName="w-full text-left border-collapse min-w-[1750px]"
        onRowClick={onSelectOpportunity}
        paginationProps={{
          currentPage,
          totalPages,
          totalItems,
          rowsPerPage,
          pageSizeOptions: [10, 25, 50, 100],
          onPageChange,
          onRowsPerPageChange,
          itemLabel: "opportunities",
        }}
      />

      <PremiumOpportunityApplicationsModal
        isOpen={Boolean(applicationsOpportunity)}
        onClose={() => setApplicationsOpportunity(null)}
        opportunity={applicationsOpportunity}
      />
    </>
  );
};

export default memo(OpportunityTable);
