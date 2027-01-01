import {
  ArrowDownToLine,
  Loader2,
  Trash2,
} from "lucide-react";
import ViewButton from "../../../../components/admin/common/ViewButton";
import { CommonPagination } from "../../../../components/admin/common";
import { STATUS_BADGE_CLASSES, STATUS_OPTIONS } from "../constants";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";
import PendingDaysCell from "../../../../components/admin/enquiry/PendingDaysCell";
import PendingDaysHeader from "../../../../components/admin/enquiry/PendingDaysHeader";
import { PENDING_DAYS_SORT_VALUES } from "../../../../utils/helper/enquiryPendingDays";

const getHiringTypes = (row) => {
  if (Array.isArray(row.hiringTypes) && row.hiringTypes.length) {
    return row.hiringTypes;
  }

  if (row.hiringType && row.hiringType !== "—") {
    return [row.hiringType];
  }

  return [];
};

export default function CompanyEnquiriesTable({
  enquiries = [],
  totalCount = 0,
  onViewDetails,
  onStatusChange,
  onDeleteEnquiry,
  updatingStatusId,
  onExportCSV,
  isExporting = false,
  isLoading = false,
  error = "",
  onRetry,
  currentPage = 1,
  totalPages = 1,
  rowsPerPage,
  pageSize = 5,
  onPageChange,
  onRowsPerPageChange,
  pendingDaysSort = PENDING_DAYS_SORT_VALUES.DEFAULT,
  onPendingDaysSortChange,
  emptyMessage = "No managed hiring enquiries to display.",
}) {
  const activePageSize = rowsPerPage ?? pageSize;
  const getHiringTypeBadge = (type) => {
    switch (type) {
      case "Full-time":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
            Full-time
          </span>
        );
      case "Internship":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal bg-[#F3E8FF] text-[#9333EA] border border-[#E9D5FF]">
            Internship
          </span>
        );
      case "Part-time":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]">
            Part-time
          </span>
        );
      case "Contract":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal bg-[#FFF7ED] text-[#EA580C] border border-[#FFEDD5]">
            Contract
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal bg-slate-100 text-slate-600">
            {type}
          </span>
        );
    }
  };

  const renderHiringTypes = (row) => {
    const types = getHiringTypes(row);

    if (!types.length) {
      return <span className="text-slate-400">—</span>;
    }

    return (
      <div className="flex flex-wrap gap-1">
        {types.map((type, index) => (
          <span key={`${type}-${index}`}>{getHiringTypeBadge(type)}</span>
        ))}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      {/* SECTION HEADER */}
      <div className="p-5 md:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <h2 className="text-base md:text-lg font-bold text-[#0F172A]">
            Managed Hiring Enquiries
          </h2>
          <span className="text-sm font-semibold text-slate-400">
            ({totalCount})
          </span>
        </div>

        {/* Export CSV Button */}
        <button
          type="button"
          onClick={onExportCSV}
          disabled={isExporting}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200/90 rounded-xl hover:bg-slate-50 transition-all shadow-2xs cursor-pointer self-start sm:self-auto disabled:opacity-50 disabled:cursor-wait"
        >
          {isExporting ? (
            <Loader2 size={13} className="text-slate-500 animate-spin" />
          ) : (
            <ArrowDownToLine size={13} className="text-slate-500" />
          )}
          {isExporting ? "Exporting..." : "Export CSV"}
        </button>
      </div>

      {/* HORIZONTAL SCROLLABLE TABLE */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[10.5px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider select-none">
              <th className="py-3 px-3 text-center w-12 whitespace-nowrap">
                S.No
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Company Name
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Contact Person
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Work Email
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Phone / WhatsApp
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Company Website
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Country
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Enquiry Date
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Hiring Type
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Hiring Model
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Candidate Type
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Job Role
              </th>
              <th className="py-3 px-3 whitespace-nowrap text-center">
                No. of Openings
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Job Location
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Experience Required
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Salary / Stipend Range
              </th>
              <th className="py-3 px-3 whitespace-nowrap">
                Expected Hiring Timeline
              </th>
              <PendingDaysHeader
                sortOrder={pendingDaysSort}
                onSortChange={onPendingDaysSortChange}
                className="py-3 px-3 whitespace-nowrap text-center"
              />
              <th className="py-3 px-3 whitespace-nowrap text-center">
                Status
              </th>
              <th className="py-3 px-3 text-center whitespace-nowrap sticky right-0 bg-slate-50 border-l border-slate-200/70 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-20 min-w-[132px]">
                Action
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 bg-white">
            {isLoading ? (
              <tr>
                <td
                  colSpan={20}
                  className="py-12 text-center text-slate-500 text-xs sm:text-sm"
                >
                  <span className="inline-flex items-center gap-2">
                    <Loader2
                      size={16}
                      className="animate-spin text-[#2563EB]"
                    />
                    Loading managed hiring enquiries…
                  </span>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td
                  colSpan={20}
                  className="py-12 text-center text-xs sm:text-sm"
                >
                  <p className="text-rose-600 font-medium">{error}</p>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="mt-3 inline-flex items-center px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition-colors cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </td>
              </tr>
            ) : enquiries.length === 0 ? (
              <tr>
                <td
                  colSpan={20}
                  className="py-12 text-center text-slate-400 text-xs sm:text-sm"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              enquiries.map((row, idx) => (
                <tr
                  key={row.id}
                  className="group hover:bg-slate-50/70 transition-colors border-b border-slate-100 text-xs sm:text-[13px] text-slate-700"
                >
                  {/* S. NO. */}
                  <td className="px-3 py-3 text-center font-normal text-slate-400 whitespace-nowrap">
                    {row.sNo || idx + 1}
                  </td>

                  {/* COMPANY NAME */}
                  <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-900">
                    {row.companyName}
                  </td>

                  {/* CONTACT PERSON */}
                  <td className="px-3 py-3 font-normal text-slate-700 whitespace-nowrap">
                    <div>{row.contactPerson}</div>
                    {row.designation && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {row.designation}
                      </div>
                    )}
                  </td>

                  {/* WORK EMAIL */}
                  <td className="px-3 py-3 text-slate-500 whitespace-nowrap font-normal">
                    {row.workEmail && row.workEmail !== "—" ? (
                      <a
                        href={`mailto:${row.workEmail}`}
                        className="text-slate-600 hover:text-blue-600 hover:underline"
                      >
                        {row.workEmail}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>

                  {/* MOBILE NO. */}
                  <td className="px-3 py-3 text-slate-600 whitespace-nowrap font-normal">
                    {row.mobileNo}
                  </td>

                  {/* COMPANY WEBSITE */}
                  <td className="px-3 py-3 text-slate-500 whitespace-nowrap font-normal">
                    {(() => {
                      const safeWebsite = safeExternalUrl(row.companyWebsite);
                      return safeWebsite ? (
                        <a
                          href={safeWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          {row.companyWebsite}
                        </a>
                      ) : (
                        <span>{row.companyWebsite || "—"}</span>
                      );
                    })()}
                  </td>

                  {/* COUNTRY */}
                  <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                    {row.country}
                  </td>

                  {/* ENQUIRY DATE */}
                  <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                    {row.enquiryDate}
                  </td>

                  {/* HIRING TYPE */}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {renderHiringTypes(row)}
                  </td>

                  {/* HIRING MODEL */}
                  <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap font-normal">
                    {row.hiringModel || "—"}
                  </td>

                  {/* CANDIDATE TYPE */}
                  <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap font-normal">
                    {row.candidateType || "—"}
                  </td>

                  {/* JOB ROLE */}
                  <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                    {row.jobRole}
                  </td>

                  {/* NO. OF OPENINGS */}
                  <td className="px-3 py-2.5 text-center font-normal text-slate-600 whitespace-nowrap">
                    {row.openings}
                  </td>

                  {/* JOB LOCATION */}
                  <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                    {row.jobLocation}
                  </td>

                  {/* EXPERIENCE REQUIRED */}
                  <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                    {row.experienceRequired}
                  </td>

                  {/* SALARY / STIPEND RANGE */}
                  <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                    {row.salaryRange}
                  </td>

                  {/* EXPECTED HIRING TIMELINE */}
                  <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
                    {row.timeline}
                  </td>

                  {/* PENDING DAYS */}
                  <PendingDaysCell record={row} />

                  {/* STATUS */}
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <select
                      value={row.status || "NEW"}
                      onChange={(event) =>
                        void onStatusChange?.(row.id, event.target.value)
                      }
                      disabled={
                        String(updatingStatusId) === String(row.id)
                      }
                      title="Update enquiry status"
                      aria-label={`Update status for ${row.companyName}`}
                      className={`text-[11px] font-semibold px-2 py-1 rounded-full border outline-none cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-wait ${
                        STATUS_BADGE_CLASSES[row.status] ||
                        "bg-slate-50 text-slate-600 border-slate-200"
                      }`}
                    >
                      {STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* ACTION - VIEW BUTTON */}
                  <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors min-w-[132px]">
                    <div className="inline-flex items-center justify-center gap-1.5">
                      <ViewButton
                        onClick={() => void onViewDetails(row)}
                        label="View"
                      />
                      {onDeleteEnquiry && (() => {
                        const canDelete = ["COMPLETED", "CANCELLED"].includes(
                          String(row.status || "").toUpperCase()
                        );
                        return (
                          <button
                            type="button"
                            disabled={!canDelete}
                            onClick={() => canDelete && onDeleteEnquiry(row)}
                            title={
                              canDelete
                                ? "Delete resolved enquiry"
                                : "Only resolved enquiries can be deleted"
                            }
                            aria-label={`Delete enquiry ${row.companyName || row.id || ""}`}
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
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER PAGINATION */}
      {/* <div className="p-4 md:px-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
        <span>
          Showing {start}–{end} of {totalCount} enquiries
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous page"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            aria-label={`Page ${currentPage}`}
            className="w-8 h-8 rounded-lg bg-[#165DF5] text-white font-semibold flex items-center justify-center shadow-xs"
          >
            {currentPage}
          </button>
          <button
            type="button"
            aria-label="Next page"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition"
          >
            <ChevronRight size={14} />
          </button> */}
          {/* FOOTER PAGINATION */}
      {onPageChange && (
        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCount}
          rowsPerPage={activePageSize}
          onPageChange={onPageChange}
          onRowsPerPageChange={onRowsPerPageChange}
          itemLabel="enquiries"
        />
      )}

          </div>
      // </div>
    // </div>
  );
}
