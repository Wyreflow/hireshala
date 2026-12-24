import ViewButton from "../../../../components/admin/common/ViewButton";
import CommonPagination from "../../../../components/admin/common/CommonPagination";
import { SortableHeaderCell } from "../../../../components/admin/common/SortableTableHeader";
import { formatStudentIdValue } from "../../StudentAccounts/utils/studentAccountUtils";

const SORTABLE_COLUMNS = [
  { key: "sNo", label: "S.No." },
  { key: "enrollmentId", label: "Enrollment ID" },
  { key: "name", label: "Name" },
  { key: "studentId", label: "Student ID" },
  { key: "email", label: "Email ID" },
  { key: "mobile", label: "Mobile No." },
  { key: "subscriptionPlan", label: "Subscription Plan" },
  { key: "enrollmentDate", label: "Enrollment Date" },
  { key: "expiryDate", label: "Expiry Date" },
  { key: "candidateType", label: "Candidate Type" },
  { key: "preferredDomain", label: "Preferred Domain" },
  { key: "supportNeeded", label: "Support Needed" },
  { key: "preferredContactMethod", label: "Contact Method" },
];

export default function EnrollmentsTable({
  enrollments = [],
  onView,
  onSort,
  currentPage = 1,
  totalItems = 0,
  rowsPerPage = 5,
  onPageChange,
  onRowsPerPageChange,
  emptyMessage = "No enrollments found matching your criteria.",
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));

  return (
    <div className="w-full font-['Inter',sans-serif]">
      {/* TABLE SCROLLER */}
      <div className="w-full overflow-x-auto rounded-xl border border-slate-200/80 shadow-2xs">
        <table className="w-full text-left border-collapse min-w-[1120px]">
          <thead>
            <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none">
              {SORTABLE_COLUMNS.map((col) => (
                <SortableHeaderCell
                  key={col.key}
                  label={col.label}
                  sortKey={col.key}
                  onSort={onSort}
                />
              ))}

              <th className="py-3.5 px-4 whitespace-nowrap">
                <span>Status</span>
              </th>

              {/* FIXED / STICKY ACTION COLUMN */}
              <th className="py-3.5 px-4 text-center whitespace-nowrap sticky right-0 z-20 bg-[#FAFBFD] shadow-[-6px_0_12px_rgba(0,0,0,0.03)]">
                <span>Action</span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 bg-white">
            {enrollments.length === 0 ? (
              <tr>
                <td colSpan={15} className="py-12 text-center text-slate-400 text-xs">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              enrollments.map((row, idx) => {
                const isExpired = row.status === "Expired";
                const displayIndex = (currentPage - 1) * rowsPerPage + idx + 1;

                return (
                  <tr
                    key={row.id || `${row.uniqueId}-${idx}`}
                    className="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal"
                  >
                    {/* S.NO */}
                    <td className="px-3 py-2.5 text-center text-slate-400 font-normal whitespace-nowrap">
                      {displayIndex}
                    </td>

                    {/* ENROLLMENT ID (kept blank when not issued) */}
                    <td className="px-3 py-2.5 text-blue-600 font-normal whitespace-nowrap">
                      {row.enrollmentId || ""}
                    </td>

                    {/* NAME */}
                    <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
                      {row.name}
                    </td>

                    {/* STUDENT ID */}
                    <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
                      {formatStudentIdValue(row.studentId || row.uniqueId) || "—"}
                    </td>

                    {/* EMAIL */}
                    <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
                      {row.email}
                    </td>

                    {/* MOBILE */}
                    <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
                      {row.mobile}
                    </td>

                    {/* SUBSCRIPTION PLAN */}
                    <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
                      {row.subscriptionPlan}
                    </td>

                    {/* ENROLLMENT DATE */}
                    <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
                      {row.enrollmentDate}
                    </td>

                    {/* EXPIRY DATE */}
                    <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
                      {row.expiryDate}
                    </td>

                    {/* CANDIDATE TYPE */}
                    <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
                      {row.candidateType || "—"}
                    </td>

                    {/* PREFERRED DOMAIN */}
                    <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
                      {row.preferredDomain || "—"}
                    </td>

                    {/* SUPPORT NEEDED */}
                    <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
                      {row.supportNeeded || "—"}
                    </td>

                    {/* CONTACT METHOD */}
                    <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
                      {row.preferredContactMethod || "—"}
                    </td>

                    {/* STATUS BADGE */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {isExpired ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-normal bg-rose-50 text-rose-600 border border-rose-200/60">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          Expired
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-normal bg-emerald-50 text-emerald-600 border border-emerald-200/60">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      )}
                    </td>

                    {/* FIXED / STICKY ACTION BUTTON */}
                    <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
                      <ViewButton
                        onClick={() => onView(row)}
                        label="View"
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* BOTTOM PAGINATION FOOTER */}
      <div className="mt-3">
        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          rowsPerPage={rowsPerPage}
          onPageChange={onPageChange}
          onRowsPerPageChange={onRowsPerPageChange}
        />
      </div>
    </div>
  );
}
