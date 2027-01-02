import { useMemo } from "react";
import { AdminDataTable, ViewButton } from "../../../../components/admin/common";

const getSelectionTypeBadge = (type) => {
  switch (type) {
    case "Internship":
      return "bg-sky-50 text-[#0284c7] border-sky-200/60";
    case "Company Job Posting":
      return "bg-purple-50 text-purple-600 border-purple-200/60";
    case "Premium Opportunities":
      return "bg-amber-50 text-amber-700 border-amber-200/60";
    default:
      return "bg-slate-50 text-slate-600 border-slate-200/60";
  }
};

const getJoiningStatusBadge = (status) => {
  switch (status) {
    case "Joined":
      return "bg-emerald-50 text-emerald-600 border-emerald-200/60";
    case "Offer Received":
      return "bg-amber-50 text-amber-700 border-amber-200/60";
    case "Selected":
      return "bg-blue-50 text-[#005DF6] border-blue-200/60";
    case "Not Joined / Declined":
      return "bg-rose-50 text-rose-700 border-rose-200/60";
    default:
      return "bg-slate-50 text-slate-600 border-slate-200/60";
  }
};

export default function SelectionTrackerTable({
  selections = [],
  onViewDetails,
  loading = false,
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
}) {
  const startIndex = (currentPage - 1) * rowsPerPage;

  const columns = useMemo(
    () => [
      {
        key: "sNo",
        label: "S.No",
        headerClassName: "py-3 px-3 whitespace-nowrap text-center w-12",
        cellClassName: "py-2.5 px-3 text-slate-400 font-normal text-center whitespace-nowrap",
        render: (_, index) => startIndex + index + 1,
      },
      {
        key: "studentName",
        label: "Student Name",
        cellClassName: "py-2.5 px-3 font-normal text-slate-700 whitespace-nowrap",
        render: (item) => (
          <button
            type="button"
            onClick={() => onViewDetails && onViewDetails(item)}
            className="font-normal text-slate-700 hover:text-blue-600 transition-colors cursor-pointer text-left"
          >
            {item.studentName}
          </button>
        ),
      },
      {
        key: "studentId",
        label: "Student ID",
        cellClassName: "py-2.5 px-3 font-normal text-blue-600 whitespace-nowrap",
      },
      {
        key: "mobileNo",
        label: "Mobile No.",
        cellClassName: "py-2.5 px-3 text-slate-500 whitespace-nowrap font-normal",
      },
      {
        key: "email",
        label: "Email ID",
        cellClassName: "py-2.5 px-3 text-slate-400 whitespace-nowrap font-normal",
      },
      {
        key: "selectionType",
        label: "Selection Type",
        headerClassName: "py-3 px-3 whitespace-nowrap text-center",
        cellClassName: "py-2.5 px-3 text-center whitespace-nowrap",
        render: (item) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal border ${getSelectionTypeBadge(
              item.selectionType
            )}`}
          >
            {item.selectionType}
          </span>
        ),
      },
      {
        key: "companyName",
        label: "Company Name",
        cellClassName: "py-2.5 px-3 font-normal text-slate-700 whitespace-nowrap",
      },
      {
        key: "recruiterName",
        label: "Recruiter Name",
        cellClassName: "py-2.5 px-3 text-slate-500 whitespace-nowrap font-normal",
      },
      {
        key: "role",
        label: "Role / Profile",
        cellClassName: "py-2.5 px-3 text-slate-600 whitespace-nowrap font-normal",
      },
      {
        key: "selectionDateDisplay",
        label: "Selection Date",
        cellClassName: "py-2.5 px-3 text-slate-500 whitespace-nowrap font-normal",
      },
      {
        key: "offeredCompensation",
        label: "Offered Compensation",
        cellClassName: "py-2.5 px-3 whitespace-nowrap",
        render: (item) => (
          <>
            <div className="font-medium text-slate-700">{item.offeredCompensation}</div>
            <div className="text-[10px] text-slate-400 font-normal mt-0.5">
              {item.compensationType}
            </div>
          </>
        ),
      },
      {
        key: "location",
        label: "Location",
        cellClassName: "py-2.5 px-3 text-slate-500 whitespace-nowrap font-normal",
      },
      {
        key: "workMode",
        label: "Work Mode",
        cellClassName: "py-2.5 px-3 text-slate-500 whitespace-nowrap font-normal",
      },
      {
        key: "joiningStatus",
        label: "Joining Status",
        headerClassName: "py-3 px-3 whitespace-nowrap text-center",
        cellClassName: "py-2.5 px-3 text-center whitespace-nowrap",
        render: (item) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal border ${getJoiningStatusBadge(
              item.joiningStatus
            )}`}
          >
            {item.joiningStatus}
          </span>
        ),
      },
      {
        key: "actions",
        label: "Actions",
        stickyRight: true,
        cellClassName:
          "py-2 px-3 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.05)] z-10 transition-colors",
        render: (item) => (
          <ViewButton onClick={() => onViewDetails && onViewDetails(item)} label="View" />
        ),
      },
    ],
    [startIndex, onViewDetails]
  );

  return (
    <AdminDataTable
      columns={columns}
      data={selections}
      rowKey="id"
      isLoading={loading}
      loadingText="Loading selection records…"
      emptyText="No selection records found matching your filters."
      containerClassName="w-full"
      rowClassName="hover:bg-blue-50/30 transition-colors group"
      paginationProps={{
        currentPage,
        totalPages,
        totalItems,
        rowsPerPage,
        onPageChange,
        onRowsPerPageChange,
      }}
    />
  );
}
