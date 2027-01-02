import { memo, useMemo } from "react";
import { AdminDataTable, ExportButton } from "../../../../components/admin/common";

const HEADER_CELL = "py-3 px-3.5";

const TicketTable = ({
  tickets = [],
  totalItems = 0,
  currentPage = 1,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
  onSelectTicket,
  onExport,
  emptyMessage = "No career support tickets found matching your filters.",
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));

  const columns = useMemo(
    () => [
      {
        key: "sNo",
        label: "S.NO.",
        headerClassName: "py-3 px-3.5 w-14",
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal",
        render: (_, index) =>
          String((currentPage - 1) * rowsPerPage + index + 1).padStart(2, "0"),
      },
      {
        key: "ticketId",
        label: "TICKET ID",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs font-semibold text-[#2563EB] whitespace-nowrap",
        render: (item) => item.ticketId || "—",
      },
      {
        key: "studentName",
        label: "STUDENT NAME",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs font-bold text-[#0F172A] whitespace-nowrap",
      },
      {
        key: "studentId",
        label: "STUDENT ID",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
        render: (item) => item.studentId || "—",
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
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal",
        render: (item) => (
          <span className="truncate block max-w-[170px]" title={item.email}>
            {item.email}
          </span>
        ),
      },
      {
        key: "availability",
        label: "AVAILABILITY",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]/60">
            {item.availability}
          </span>
        ),
      },
      {
        key: "subject",
        label: "SUBJECT",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal",
        render: (item) => (
          <span className="truncate block max-w-[200px]" title={item.subject}>
            {item.subject}
          </span>
        ),
      },
      {
        key: "lookingFor",
        label: "LOOKING FOR",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "passingYear",
        label: "PASSING YEAR",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#64748B] font-normal whitespace-nowrap",
      },
      {
        key: "currentState",
        label: "CURRENT STATE",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "currentCity",
        label: "CURRENT CITY",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "birthplaceState",
        label: "BIRTHPLACE STATE",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
        render: (item) => item.birthplaceState || "—",
      },
      {
        key: "collegeState",
        label: "COLLEGE STATE",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
        render: (item) => item.collegeState || "—",
      },
      {
        key: "degree",
        label: "DEGREE",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
      },
      {
        key: "lookingForRole",
        label: "LOOKING FOR ROLE / PROFILE",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 text-xs text-[#334155] font-normal whitespace-nowrap",
        render: (item) => item.lookingForRole || "—",
      },
      {
        key: "status",
        label: "STATUS",
        headerClassName: HEADER_CELL,
        cellClassName: "py-3.5 px-3.5 whitespace-nowrap",
        render: (item) => {
          const isClosed = item.status === "Closed";
          return (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                isClosed
                  ? "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]"
                  : "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
              }`}
            >
              {item.status}
            </span>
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
              onSelectTicket(item);
            }}
            className="px-3.5 py-1 rounded-md border border-[#BFDBFE] text-[#2563EB] hover:bg-blue-50 text-xs font-semibold transition cursor-pointer"
          >
            View
          </button>
        ),
      },
    ],
    [currentPage, rowsPerPage, onSelectTicket]
  );

  return (
    <AdminDataTable
      columns={columns}
      data={tickets}
      rowKey={(item, index) => item.id || item.uniqueId || index}
      emptyText={emptyMessage}
      headerSlot={
        <div className="flex items-center justify-between pb-3 pt-1 border-b border-[#F1F5F9] mb-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Tickets List ({totalItems})
          </h3>
          {onExport && <ExportButton onClick={onExport} label="Export Tickets" />}
        </div>
      }
      tableClassName="w-full text-left border-collapse min-w-[1700px]"
      theadRowClassName="border-b border-[#F1F5F9] text-[11px] font-semibold text-[#64748B] uppercase tracking-wider select-none"
      tbodyClassName="divide-y divide-[#F8FAFC]"
      rowClassName="hover:bg-slate-50/60 transition-colors cursor-pointer"
      onRowClick={onSelectTicket}
      paginationProps={{
        currentPage,
        totalPages,
        totalItems,
        rowsPerPage,
        onPageChange,
        onRowsPerPageChange,
        pageSizeOptions: [5, 10, 25, 50, 100],
      }}
    />
  );
};

export default memo(TicketTable);
