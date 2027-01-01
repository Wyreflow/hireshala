import { Trash2 } from "lucide-react";
import {
  ViewButton,
  AdminSearchBar,
  AdminSelect,
  ExportButton,
  CommonPagination,
} from "../../../../components/admin/common";
import { formatSubmittedDate } from "../utils/enquiryDateUtils";
import PendingDaysCell from "../../../../components/admin/enquiry/PendingDaysCell";
import PendingDaysHeader from "../../../../components/admin/enquiry/PendingDaysHeader";
import {
  COLLEGE_TPO_TERMINAL_STATUSES,
  PENDING_DAYS_SORT_VALUES,
} from "../../../../utils/helper/enquiryPendingDays";

const STATUS_OPTIONS = ["New", "In Progress", "Contacted"];

export default function CollegeEnquiriesTable({
  enquiries = [],
  totalItems,
  currentPage = 1,
  rowsPerPage = 5,
  onPageChange,
  onRowsPerPageChange,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  requirementFilter,
  onRequirementFilterChange,
  stateFilter,
  onStateFilterChange,
  pendingDaysSort = PENDING_DAYS_SORT_VALUES.DEFAULT,
  onPendingDaysSortChange,
  states = [],
  requirements = [],
  onViewDetails,
  onDeleteEnquiry,
  onExportCSV,
}) {

  const resolvedTotalItems = totalItems ?? enquiries.length;
  const totalPages = Math.max(1, Math.ceil(resolvedTotalItems / rowsPerPage));

  const paginatedEnquiries =
    enquiries.length > rowsPerPage
      ? enquiries.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage)
      : enquiries;

  const getStatusBadge = (st) => {
    switch (st) {
      case "New":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]/80">
            New
          </span>
        );
      case "In Progress":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]/80">
            In Progress
          </span>
        );
      case "Contacted":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]/80">
            Contacted
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
            {st}
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      {/* SECTION HEADER */}
      <div className="p-5 md:p-6 pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base md:text-lg font-bold text-[#0F172A]">
            TPO & College List
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Review submitted college and placement contact details.
          </p>
        </div>
        <div className="text-xs md:text-sm text-[#64748B] font-medium self-end sm:self-auto">
          {resolvedTotalItems} {resolvedTotalItems === 1 ? "record" : "records"}
        </div>
      </div>

      {/* FILTER TOOLBAR */}
      <div className="p-4 sm:p-5 pt-3">
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5">
          {/* Search Box */}
          <AdminSearchBar
            className="flex-1 min-w-[220px]"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onClear={() => onSearchChange("")}
            placeholder="Search college, TPO, email, phone or city..."
          />

          {/* Status Dropdown */}
          <AdminSelect
            className="min-w-[130px]"
            value={statusFilter}
            onChange={onStatusFilterChange}
            placeholder="All statuses"
            placeholderValue="All"
            options={STATUS_OPTIONS}
          />

          {/* Requirements Dropdown */}
          <AdminSelect
            className="min-w-[150px]"
            value={requirementFilter}
            onChange={onRequirementFilterChange}
            placeholder="All requirements"
            placeholderValue="All"
            options={requirements}
          />

          {/* States Dropdown */}
          <AdminSelect
            className="min-w-[125px]"
            value={stateFilter}
            onChange={onStateFilterChange}
            placeholder="All states"
            placeholderValue="All"
            options={states}
          />

          {/* Export CSV Button */}
          {onExportCSV && (
            <ExportButton
              onClick={onExportCSV}
              label="Export CSV"
              className="ml-auto"
            />
          )}
        </div>
      </div>

      {/* TABLE */}
      <div className="overflow-x-auto border-t border-slate-100">
        <table className="w-full min-w-[3400px] table-fixed border-collapse text-left text-xs sm:text-sm">
          <colgroup>
            <col className="w-[60px]" />   {/* S.No */}
            <col className="w-[225px]" />  {/* College */}
            <col className="w-[150px]" />  {/* State */}
            <col className="w-[205px]" />  {/* College Email */}
            <col className="w-[215px]" />  {/* College Contact */}
            <col className="w-[235px]" />  {/* TPO Name */}
            <col className="w-[205px]" />  {/* TPO Email */}
            <col className="w-[185px]" />  {/* TPO Contact */}
            <col className="w-[185px]" />  {/* Coordinator Name */}
            <col className="w-[200px]" />  {/* Coordinator Email */}
            <col className="w-[240px]" />  {/* Coordinator Contact */}
            <col className="w-[150px]" />  {/* City */}
            <col className="w-[235px]" />  {/* Students Placement */}
            <col className="w-[235px]" />  {/* Students Internship */}
            <col className="w-[190px]" />  {/* Requirements */}
            <col className="w-[185px]" />  {/* Submitted */}
            <col className="w-[130px]" />  {/* Pending Days */}
            <col className="w-[110px]" />  {/* Status */}
            <col className="w-[132px]" />  {/* Action */}
          </colgroup>
                   <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[10.5px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider select-none">
              <th className="px-4 py-3 text-center whitespace-nowrap">
                S.No
              </th>
              <th className="px-4 py-3 whitespace-nowrap">
                College / Institution Name
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                State
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                College Email
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                College Contact Number
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                TPO / Placement Head Name
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                TPO Email
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                TPO Contact Number
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                Coordinator Name
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                Coordinator Email
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                Coordinator Contact Number
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                City
              </th>

              <th className="px-4 py-3 text-center whitespace-nowrap">
                Students Ready for Placement
              </th>

              <th className="px-4 py-3 text-center whitespace-nowrap">
                Students Ready for Internship
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                Requirements
              </th>

              <th className="px-4 py-3 whitespace-nowrap">
                Submitted
              </th>

              <PendingDaysHeader
                sortOrder={pendingDaysSort}
                onSortChange={onPendingDaysSortChange}
              />

              <th className="px-4 py-3 whitespace-nowrap">
                Status
              </th>

              <th className="px-4 py-3 text-center whitespace-nowrap sticky right-0 bg-slate-50 border-l border-slate-200/70 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-20 min-w-[132px]">
                Action
              </th>
            </tr>
          </thead>
         <tbody className="divide-y divide-slate-100 bg-white text-xs sm:text-[13px] text-slate-700">
               {enquiries.length === 0 ? (
           <tr>
       <td
        colSpan={19}
        className="py-12 text-center text-slate-400 text-xs sm:text-sm"
      >
        No college enquiries found matching your criteria.
      </td>
    </tr>
       ) : (
         paginatedEnquiries.map((row, idx) => (
       <tr
        key={row.id ?? row._id ?? idx}
        className="group border-b border-slate-100 hover:bg-blue-50/30 transition-colors text-[11px] font-normal"
      >
        {/* S.NO */}
        <td className="px-3 py-2.5 text-center font-normal text-slate-400 whitespace-nowrap">
          {(currentPage - 1) * rowsPerPage + idx + 1}
        </td>

        {/* COLLEGE NAME */}
        <td
          className="px-3 py-2.5 whitespace-nowrap font-medium text-slate-900 truncate"
          title={row.collegeName}
        >
          {row.collegeName}
        </td>

        {/* STATE */}
        <td
          className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal truncate"
          title={row.state}
        >
          {row.state}
        </td>

        {/* COLLEGE EMAIL */}
        <td className="px-3 py-2.5 text-slate-500 font-normal overflow-hidden">
          <a
            href={`mailto:${row.collegeEmail}`}
            title={row.collegeEmail}
            className="block truncate text-slate-500 hover:text-blue-600 hover:underline"
          >
            {row.collegeEmail}
          </a>
        </td>

        {/* COLLEGE CONTACT NUMBER */}
        <td className="px-3 py-2.5 text-slate-500 font-normal overflow-hidden">
          <a
            href={`tel:${row.collegeContact}`}
            title={row.collegeContact}
            className="block truncate text-slate-500 hover:text-blue-600 hover:underline"
          >
            {row.collegeContact}
          </a>
        </td>

        {/* TPO NAME */}
        <td
          className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap truncate"
          title={row.tpoName}
        >
          {row.tpoName}
        </td>

        {/* TPO EMAIL */}
        <td className="px-3 py-2.5 text-slate-500 font-normal overflow-hidden">
          <a
            href={`mailto:${row.tpoEmail}`}
            title={row.tpoEmail}
            className="block truncate text-slate-500 hover:text-blue-600 hover:underline"
          >
            {row.tpoEmail}
          </a>
        </td>

        {/* TPO CONTACT NUMBER */}
        <td className="px-3 py-2.5 text-slate-500 font-normal overflow-hidden">
          <a
            href={`tel:${row.tpoContact}`}
            title={row.tpoContact}
            className="block truncate text-slate-500 hover:text-blue-600 hover:underline"
          >
            {row.tpoContact}
          </a>
        </td>

        {/* COORDINATOR NAME */}
        <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap overflow-hidden">
          <div
            className="max-w-[150px] truncate"
            title={row.coordinatorName}
          >
            {row.coordinatorName}
          </div>
        </td>

        {/* COORDINATOR EMAIL */}
        <td className="px-3 py-2.5 text-slate-500 font-normal overflow-hidden">
          <a
            href={`mailto:${row.coordinatorEmail}`}
            title={row.coordinatorEmail}
            className="block truncate text-slate-500 hover:text-blue-600 hover:underline"
          >
            {row.coordinatorEmail}
          </a>
        </td>

        {/* COORDINATOR CONTACT NUMBER */}
        <td className="px-3 py-2.5 text-slate-500 font-normal overflow-hidden">
          <a
            href={`tel:${row.coordinatorContact}`}
            title={row.coordinatorContact}
            className="block truncate text-slate-500 hover:text-blue-600 hover:underline"
          >
            {row.coordinatorContact}
          </a>
        </td>

        {/* CITY */}
        <td
          className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal truncate"
          title={row.city}
        >
          {row.city}
        </td>

        {/* STUDENTS READY FOR PLACEMENT */}
        <td className="px-3 py-2.5 text-center whitespace-nowrap">
          <span className="inline-flex items-center justify-center min-w-[48px] px-2.5 py-1 rounded-full text-xs font-semibold bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]/80">
            {row.placementStrength}
          </span>
        </td>

        {/* STUDENTS READY FOR INTERNSHIP */}
        <td className="px-3 py-2.5 text-center whitespace-nowrap">
          <span className="inline-flex items-center justify-center min-w-[48px] px-2.5 py-1 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]/80">
            {row.internshipStrength}
          </span>
        </td>

        {/* REQUIREMENTS */}
        <td className="px-3 py-2.5 whitespace-nowrap">
          <div className="flex items-center gap-1.5 flex-wrap max-w-[220px]">
            {row.requirements.slice(0, 2).map((req) => (
              <span
                key={req}
                className="px-1 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-normal border border-slate-200/60 whitespace-nowrap"
              >
                {req}
              </span>
            ))}
            {row.requirements.length > 2 && (
              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-normal border border-slate-200/60">
                +{row.requirements.length - 2}
              </span>
            )}
          </div>
        </td>

        {/* SUBMITTED DATE */}
        {(() => {
          const submittedText = formatSubmittedDate(row);
          return (
            <td
              className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal truncate"
              title={submittedText}
            >
              {submittedText}
            </td>
          );
        })()}

        {/* PENDING DAYS */}
        <PendingDaysCell
          record={row}
          terminalStatuses={COLLEGE_TPO_TERMINAL_STATUSES}
        />

        {/* STATUS */}
        <td className="px-3 py-2.5 whitespace-nowrap">
          {getStatusBadge(row.status)}
        </td>

        {/* FIXED / STICKY ACTION */}
        <td className="px-3 py-2.5 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
          <div className="inline-flex items-center justify-center gap-1.5">
            <ViewButton
              onClick={() => onViewDetails(row)}
              label="View"
            />
            {onDeleteEnquiry && (() => {
              const canDelete = ["Contacted", "Completed", "Closed"].includes(row.status);
              return (
                <button
                  type="button"
                  disabled={!canDelete}
                  onClick={() => canDelete && onDeleteEnquiry(row)}
                  title={canDelete ? "Delete resolved enquiry" : "Only resolved enquiries can be deleted"}
                  aria-label={`Delete enquiry ${row.collegeName || row.id || ""}`}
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
      {/* ADD THIS PAGINATION FOOTER */}
      {onPageChange && (
        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={resolvedTotalItems}
          rowsPerPage={rowsPerPage}
          onPageChange={onPageChange}
          onRowsPerPageChange={onRowsPerPageChange}
        />
      )}
    </div>
  );
}