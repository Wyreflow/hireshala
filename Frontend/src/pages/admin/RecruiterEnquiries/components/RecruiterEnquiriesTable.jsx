import { memo } from "react";
import { Trash2 } from "lucide-react";
import CommonPagination from "../../../../components/admin/common/CommonPagination";
import ExportButton from "../../../../components/admin/common/ExportButton";
import PendingDaysCell from "../../../../components/admin/enquiry/PendingDaysCell";
import PendingDaysHeader from "../../../../components/admin/enquiry/PendingDaysHeader";
import { PENDING_DAYS_SORT_VALUES } from "../../../../utils/helper/enquiryPendingDays";

const TABLE_HEADERS = [
  { label: "S.No.", className: "py-3 px-3.5 w-14" },
  { label: "Ticket ID" },
  { label: "Recruiter Name" },
  { label: "Recruiter ID" },
  { label: "Company Name" },
  { label: "Email ID" },
  { label: "Mobile No." },
  { label: "Designation" },
  { label: "Enquiry Date" },
  { label: "Category" },
  { label: "Subject" },
  { label: "Pending Days", className: "py-3 px-3.5 text-center" },
  { label: "Status" },
  { label: "Action", className: "py-3 px-3.5 text-right pr-5 min-w-[136px]" },
];

const getLeadCells = (item, displayIndex) => [
  { key: "sNo", value: displayIndex, className: "text-[#334155] font-normal" },
  { key: "ticketId", value: item.ticketId || "—", className: "font-bold text-[#2563EB] whitespace-nowrap" },
  { key: "recruiterName", value: item.recruiterName, className: "font-normal text-[#0F172A]" },
  { key: "recruiterId", value: item.recruiterId || item.uniqueId || "—", className: "font-normal text-[#0F172A] whitespace-nowrap" },
  { key: "companyName", value: item.companyName, className: "font-normal text-[#334155]" },
];

const RecruiterEnquiriesTable = ({
  enquiries = [],
  totalItems = 0,
  currentPage = 1,
  rowsPerPage = 10,
  isLoading = false,
  onPageChange,
  onRowsPerPageChange,
  pendingDaysSort = PENDING_DAYS_SORT_VALUES.DEFAULT,
  onPendingDaysSortChange,
  onViewDetails,
  onDeleteEnquiry,
  onExport,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));

  const getCategoryBadgeClass = (category) => {
    switch (category) {
      case "Job Posting":
      case "Job Posting Issue":
      case "Managed Hiring":
        return "bg-[#EFF6FF] text-[#2563EB]";
      default:
        return "bg-[#F1F5F9] text-[#475569]";
    }
  };

  const renderRows = () => {
    if (isLoading) {
      return (
        <tr>
          <td colSpan={14} className="py-12 text-center text-xs text-[#94A3B8]">
            <div className="flex items-center justify-center gap-2">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
              <span>Loading recruiter enquiries...</span>
            </div>
          </td>
        </tr>
      );
    }

    if (enquiries.length === 0) {
      return (
        <tr>
          <td colSpan={14} className="py-12 text-center text-xs text-[#94A3B8]">
            No recruiter enquiries found matching your criteria.
          </td>
        </tr>
      );
    }

    return (
      <>
        {enquiries.map((item, index) => {
          const isPending = item.status === "Pending";
          const displayIndex = (currentPage - 1) * rowsPerPage + index + 1;

          return (
            <tr
              key={item.id || item.uniqueId || index}
              className="hover:bg-slate-50/50 transition-colors"
            >
              {getLeadCells(item, displayIndex).map((cell) => (
                <td key={cell.key} className={`py-3 px-3.5 text-xs ${cell.className}`}>
                  {cell.value}
                </td>
              ))}

              {/* Email ID */}
              <td className="py-3 px-3.5 text-xs font-normal text-[#64748B]">
                <span className="truncate block max-w-[150px]" title={item.email}>
                  {item.email}
                </span>
              </td>

              {/* Mobile No */}
              <td className="py-3 px-3.5 text-xs font-normal text-[#64748B] whitespace-nowrap">
                {item.mobile}
              </td>

              {/* Designation */}
              <td className="py-3 px-3.5 text-xs font-normal text-[#334155]">
                {item.designation}
              </td>

              {/* Enquiry Date */}
              <td className="py-3 px-3.5 text-xs font-normal text-[#64748B] whitespace-nowrap">
                {item.enquiryDate}
              </td>

              {/* Category */}
              <td className="py-3 px-3.5 whitespace-nowrap">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${getCategoryBadgeClass(
                    item.category
                  )}`}
                >
                  {item.category}
                </span>
              </td>

              {/* Subject */}
              <td className="py-3 px-3.5 text-xs font-normal text-[#334155]">
                <span className="truncate block max-w-[200px]" title={item.subject}>
                  {item.subject}
                </span>
              </td>

              {/* Pending Days */}
              <PendingDaysCell
                record={item}
                className="py-3 px-3.5 text-xs text-center whitespace-nowrap"
              />

              {/* Status */}
              <td className="py-3 px-3.5 whitespace-nowrap">
                <span
                  className={`inline-flex items-center text-xs font-medium ${
                    isPending ? "text-[#B45309]" : "text-[#059669]"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                      isPending ? "bg-[#F59E0B]" : "bg-[#10B981]"
                    }`}
                  />
                  {item.status}
                </span>
              </td>

              {/* Action */}
              <td className="py-3 px-3.5 text-right pr-5 whitespace-nowrap">
                <div className="inline-flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onViewDetails(item)}
                    className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline transition cursor-pointer"
                  >
                    View Details
                  </button>
                  {onDeleteEnquiry && (() => {
                    const canDelete = item.status === "Resolved";
                    return (
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => canDelete && onDeleteEnquiry(item)}
                        title={
                          canDelete
                            ? "Delete resolved enquiry"
                            : "Only resolved enquiries can be deleted"
                        }
                        aria-label={`Delete enquiry ${item.ticketId || item.recruiterName || ""}`}
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
                          canDelete
                            ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white hover:border-rose-600 cursor-pointer"
                            : "border-slate-200 bg-slate-100 text-slate-400 opacity-50 cursor-not-allowed"
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    );
                  })()}
                </div>
              </td>
            </tr>
          );
        })}
      </>
    );
  };

  return (
    <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden font-['Inter',sans-serif]">
      {/* Top Header of the Table */}
      <div className="px-5 py-3.5 border-b border-[#F1F5F9] flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A] select-none">
            All Enquiries
          </h3>
          <span className="text-[11px] text-[#64748B] font-normal select-none">
            Showing {totalItems} {totalItems === 1 ? "enquiry" : "enquiries"}
          </span>
        </div>
        {onExport && (
          <ExportButton
            onClick={onExport}
            label="Export CSV"
          />
        )}
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1250px]">
          <thead>
            <tr className="bg-white border-b border-[#F1F5F9] text-[11px] font-semibold text-[#475569] uppercase tracking-wider select-none">
              {TABLE_HEADERS.map((col) =>
                col.label === "Pending Days" ? (
                  <PendingDaysHeader
                    key={col.label}
                    sortOrder={pendingDaysSort}
                    onSortChange={onPendingDaysSortChange}
                    className={col.className}
                  />
                ) : (
                  <th key={col.label} className={col.className || "py-3 px-3.5"}>
                    {col.label}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {renderRows()}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <CommonPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        rowsPerPage={rowsPerPage}
        onPageChange={onPageChange}
        onRowsPerPageChange={onRowsPerPageChange}
      />
    </div>
  );
};

export default memo(RecruiterEnquiriesTable);
