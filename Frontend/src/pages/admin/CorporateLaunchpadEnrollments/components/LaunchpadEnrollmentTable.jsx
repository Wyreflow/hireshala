import { memo, useState, useMemo } from "react";
import { Info, ArrowUpDown } from "lucide-react";
import CommonPagination from "../../../../components/admin/common/CommonPagination";
import ViewButton from "../../../../components/admin/common/ViewButton";
import { SortableHeaderCell } from "../../../../components/admin/common/SortableTableHeader";

const LAUNCHPAD_COLUMNS = [
  { key: "uniqueId", label: "Enrollment ID" },
  { key: "name", label: "Name" },
  { key: "studentId", label: "Student ID" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "jobRole", label: "Job Role" },
  { key: "candidateType", label: "Candidate Type" },
  { key: "qualification", label: "Qualification / Course" },
  { key: "joiningAvailability", label: "Joining Availability" },
  { key: "registrationDate", label: "Registration Date" },
  { key: "approvedDate", label: "Approved Date" },
  { label: "Time Cycle" },
  { key: "totalPaid", label: "Payment Details" },
  { label: "Last Payment & Date" },
  { label: "Last Payment Transaction ID" },
  { key: "latestPaymentMode", label: "Payment Mode" },
  { key: "couponCode", label: "Coupon & Discount" },
  { key: "paymentCompleteDate", label: "Payment Complete Date" },
  { key: "currentStatus", label: "Current Status" },
  { key: "rejectionReason", label: "Rejection Reason" },
  { key: "refundedDate", label: "Refunded Date" },
];
import {
  formatINR,
  formatDisplayDate as formatDateShort,
  computeTimeCycleDisplay,
} from "../data/launchpadHelpers";

/**
 * Status Badge Component with soft colored pills matching reference design
 */
export const StatusBadge = memo(function StatusBadge({ status }) {
  switch (status) {
    case "Rejected / Refund Pending":
    case "Rejected":
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FEF2F2] text-[#DC2626] whitespace-nowrap">
          {status === "Rejected" ? "Rejected / Refund Pending" : status}
        </span>
      );
    case "Refunded":
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F3E8FF] text-[#7E22CE] whitespace-nowrap">
          Refunded
        </span>
      );
    case "Registration Completed":
    case "Not Approved":
    case "Approved":
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EEF2FF] text-[#4F46E5] whitespace-nowrap">
          Registration Completed
        </span>
      );
    case "Approved / Payment Pending":
    case "Approved/Payment Due":
    case "Payment Due":
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FFF7ED] text-[#EA580C] whitespace-nowrap">
          Approved / Payment Pending
        </span>
      );
    case "Payment Completed / Onboarding Pending":
    case "Payment Completed":
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#ECFDF5] text-[#059669] whitespace-nowrap">
          Payment Completed / Onboarding Pending
        </span>
      );
    case "Onboarded":
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EFF6FF] text-[#1D4ED8] whitespace-nowrap">
          Onboarded
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 whitespace-nowrap">
          {status}
        </span>
      );
  }
});

/**
 * Table Row Component
 */
export const LaunchpadTableRow = memo(function LaunchpadTableRow({
  student,
  onViewStudent,
}) {
  const [showPaymentInfo, setShowPaymentInfo] = useState(false);

  const timeCycleDisplay = useMemo(
    () => computeTimeCycleDisplay(student, student.currentStatus),
    [student]
  );

  const totalFee = student.totalFee ?? student.fee ?? 120000;
  const totalPaid =
    student.totalPaid ??
    (Number.parseInt(String(student.paidAmount || "").replace(/[^0-9]/g, ""), 10) || 1000);
  const remainingDue =
    student.remainingDue ?? Math.max(0, totalFee - totalPaid);
  const lastOfflinePayment = student.lastOfflinePayment || null;
  const latestPaymentMode = student.latestPaymentMode || "Portal Online";
  const isPortalMode = latestPaymentMode === "Portal Online";

  return (
    <tr className="group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11.5px] font-normal text-slate-600">
      {/* S.No */}
      <td className="px-3 py-3 text-center font-normal text-slate-400">
        {student.sNo}
      </td>

      {/* Unique ID */}
      <td className="px-3 py-3 font-semibold text-[#2563EB] whitespace-nowrap">
        {student.uniqueId}
      </td>

      {/* Name */}
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="font-medium text-slate-800 group-hover:text-[#0A58D0] transition-colors">
          {student.name}
        </span>
      </td>

      {/* Student ID */}
      <td className="px-3 py-3 text-slate-600 font-normal whitespace-nowrap">
        {student.studentId || "—"}
      </td>

      {/* Email */}
      <td className="px-3 py-3 text-slate-500 whitespace-nowrap font-normal">
        {student.email}
      </td>

      {/* Phone */}
      <td className="px-3 py-3 text-slate-500 whitespace-nowrap font-normal">
        {student.phone}
      </td>

      {/* Job Role */}
      <td className="px-3 py-3 text-slate-700 whitespace-nowrap font-normal">
        {student.jobRole}
      </td>

      {/* Candidate Type */}
      <td className="px-3 py-3 text-slate-600 whitespace-nowrap font-normal">
        {student.candidateType || "—"}
      </td>

      {/* Qualification / Course */}
      <td className="px-3 py-3 text-slate-600 whitespace-nowrap font-normal">
        {student.qualification && student.qualification !== "—"
          ? student.qualification
          : student.branchQualification || "—"}
      </td>

      {/* Joining Availability */}
      <td className="px-3 py-3 text-slate-600 whitespace-nowrap font-normal">
        {student.joiningAvailability || "—"}
      </td>

      {/* Registration Date */}
      <td className="px-3 py-3 text-slate-500 whitespace-nowrap font-normal">
        {student.registrationDate}
      </td>

      {/* Approved Date */}
      <td className="px-3 py-3 text-slate-500 whitespace-nowrap font-normal">
        {student.approvedDate || "—"}
      </td>

      {/* Time Cycle */}
      <td className="px-3 py-3 whitespace-nowrap">
        <span
          style={{
            ...timeCycleDisplay.style,
            borderWidth: "1px",
            borderStyle: "solid",
          }}
          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold whitespace-nowrap"
        >
          {timeCycleDisplay.label}
        </span>
      </td>

      {/* Payment Details with Info Tooltip */}
      <td className="px-3 py-3 whitespace-nowrap relative">
        <div className="inline-flex items-center gap-1.5">
          <div className="leading-tight whitespace-nowrap">
            <span className="font-bold text-slate-900">{formatINR(totalPaid)}</span>
            <span className="text-slate-500"> / {formatINR(totalFee)}</span>
            <span
              className={`block text-[10.5px] mt-0.5 ${
                remainingDue > 0 ? "text-slate-500" : "text-[#059669] font-semibold"
              }`}
            >
              {remainingDue > 0 ? `Due: ${formatINR(remainingDue)}` : "Completed"}
            </span>
          </div>
          <div className="relative">
            <button
              type="button"
              onMouseEnter={() => setShowPaymentInfo(true)}
              onMouseLeave={() => setShowPaymentInfo(false)}
              aria-label="Payment details breakdown"
              className="text-slate-400 hover:text-[#0A58D0] transition-colors p-0.5 rounded cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
            {showPaymentInfo && (
              <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 w-48 bg-slate-900 text-white rounded-lg p-2.5 text-[11px] z-50 shadow-xl pointer-events-none">
                <div className="flex justify-between py-0.5 border-b border-slate-700">
                  <span className="text-slate-400">Paid:</span>
                  <span className="font-medium text-emerald-400">{formatINR(totalPaid)}</span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-700">
                  <span className="text-slate-400">Total Fee:</span>
                  <span className="font-medium">{formatINR(totalFee)}</span>
                </div>
                <div className="flex justify-between py-0.5 border-b border-slate-700">
                  <span className="text-slate-400">Remaining Due:</span>
                  <span className="font-medium text-amber-300">{formatINR(remainingDue)}</span>
                </div>
                <div className="flex justify-between py-0.5 pt-1">
                  <span className="text-slate-400">Mode:</span>
                  <span className="font-medium text-sky-400">{latestPaymentMode}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </td>

      {/* Last Payment & Date */}
      <td className="px-3 py-3 whitespace-nowrap">
        {lastOfflinePayment ? (
          <div className="leading-tight whitespace-nowrap">
            <span className="font-bold text-[#059669]">
              + {formatINR(lastOfflinePayment.amount)}
            </span>
            <span className="block text-[10.5px] text-slate-500 mt-0.5">
              {formatDateShort(lastOfflinePayment.date)}
            </span>
          </div>
        ) : (
          <span className="text-slate-400 font-medium">—</span>
        )}
      </td>

      {/* Last Payment Transaction ID */}
      <td className="px-3 py-3 whitespace-nowrap">
        {lastOfflinePayment?.reference && lastOfflinePayment.reference !== "—" ? (
          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-medium">
            {lastOfflinePayment.reference}
          </span>
        ) : (
          <span className="text-slate-400 font-medium">—</span>
        )}
      </td>

      {/* Payment Mode */}
      <td className="px-3 py-3 whitespace-nowrap">
        <span
          className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
            isPortalMode
              ? "bg-slate-100 text-slate-600"
              : "bg-blue-50 text-[#1D4ED8]"
          }`}
        >
          {latestPaymentMode}
        </span>
      </td>

      {/* Coupon & Discount */}
      <td className="px-3 py-3 whitespace-nowrap">
        {student.couponCode || student.discountAmount > 0 ? (
          <div className="leading-tight whitespace-nowrap">
            {student.couponCode && (
              <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] font-mono text-[11px] font-semibold">
                {student.couponCode}
              </span>
            )}
            {student.discountAmount > 0 && (
              <span className="block text-[10.5px] font-semibold text-[#059669] mt-0.5">
                {formatINR(student.discountAmount)} off
              </span>
            )}
          </div>
        ) : (
          <span className="text-slate-400 font-medium">—</span>
        )}
      </td>

      {/* Payment Complete Date */}
      <td className="px-3 py-3 whitespace-nowrap">
        {student.paymentCompleteDate && student.paymentCompleteDate !== "—" ? (
          <span className="font-semibold text-[#059669]">
            {student.paymentCompleteDate}
          </span>
        ) : (
          <span className="text-slate-400 font-medium">—</span>
        )}
      </td>

      {/* Current Status */}
      <td className="px-3 py-3 whitespace-nowrap">
        <StatusBadge status={student.currentStatus} />
      </td>

      {/* Rejection Reason */}
      <td className="px-3 py-3 max-w-[200px]">
        {student.rejectionReason ? (
          <span
            title={student.rejectionReason}
            className="block truncate text-[12px] text-[#DC2626] font-medium"
          >
            {student.rejectionReason}
          </span>
        ) : (
          <span className="text-slate-400 font-medium">—</span>
        )}
      </td>

      {/* Refunded Date */}
      <td className="px-3 py-3 whitespace-nowrap">
        {student.refundedDate && student.refundedDate !== "—" ? (
          <span className="font-semibold text-[#7E22CE]">
            {student.refundedDate}
          </span>
        ) : (
          <span className="text-slate-400 font-medium">—</span>
        )}
      </td>

      {/* Sticky View Action */}
      <td className="px-3 py-2.5 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
        <ViewButton
          onClick={() => onViewStudent(student)}
          label="View"
        />
      </td>
    </tr>
  );
});

/**
 * Main Table Component
 */
export default memo(function LaunchpadEnrollmentTable({
  students = [],
  totalCount = 0,
  currentPage = 1,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  onViewStudent,
  onSort,
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="w-full flex flex-col">
      {/* Responsive Table Scroll Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1920px]">
          <thead>
            <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-semibold text-slate-500 select-none">
              <th className="px-3 py-3 text-center w-12">S.No</th>
              {LAUNCHPAD_COLUMNS.map((col) =>
                col.key ? (
                  <SortableHeaderCell
                    key={col.key}
                    label={col.label}
                    sortKey={col.key}
                    onSort={onSort}
                    className="px-3 py-3 cursor-pointer hover:text-slate-700 whitespace-nowrap"
                    icon={<ArrowUpDown className="w-3 h-3 text-slate-400" />}
                  />
                ) : (
                  <th key={col.label} className="px-3 py-3 whitespace-nowrap">
                    <span>{col.label}</span>
                  </th>
                )
              )}
              <th className="px-3.5 py-3 text-center sticky right-0 bg-[#FAFBFD] border-l border-slate-200/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 w-24">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={17} className="py-12 text-center text-slate-400 text-sm">
                  No students found matching your selected filters.
                </td>
              </tr>
            ) : (
              students.map((student) => (
                <LaunchpadTableRow
                  key={student.id}
                  student={student}
                  onViewStudent={onViewStudent}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Shared Common Pagination with [10, 25, 50, 100, 500, 1000] */}
      <CommonPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalCount}
        rowsPerPage={pageSize}
        onPageChange={onPageChange}
        onRowsPerPageChange={onPageSizeChange}
      />
    </div>
  );
});
