import CommonPagination from "../../../../components/admin/common/CommonPagination";
import { SortableHeaderCell } from "../../../../components/admin/common/SortableTableHeader";
import {
  formatDisplayDate,
  resolveEnrolledPaymentInfo,
} from "../utils/enrollmentDateUtils";

const SORTABLE_COLUMNS = [
  { key: "sNo", label: "S. No." },
  { key: "enrollmentId", label: "Enrollment ID" },
  { key: "name", label: "Name" },
  { key: "studentId", label: "Student ID" },
  { key: "email", label: "Email ID" },
  { key: "mobile", label: "Mobile No." },
  { key: "enrollmentDate", label: "Enrolled / Payment" },
  { key: "amountPaid", label: "Amount Paid" },
  { key: "couponCode", label: "Coupon Code Used" },
  { key: "discountAmount", label: "Discount Applied" },
  { key: "timeCycle", label: "Time Cycle" },
  { key: "selectedProfile", label: "Profile Name" },
  { key: "qualification", label: "Qualification" },
  { key: "joiningDate", label: "Joining Date" },
  { key: "internshipStartDate", label: "Internship Start Date" },
  { key: "internshipEndDate", label: "Internship End Date" },
  { key: "internshipDuration", label: "Internship Duration (Days Left)" },
  { key: "status", label: "Status" },
];

const STATUS_BADGE_MAP = {
  SELECTED: {
    label: "Accepted / Onboarding Pending",
    pillClass: "bg-[#EEF4FF] text-[#1D4ED8] border border-[#BFDBFE]",
    dotClass: "bg-[#2563EB]",
  },
  PENDING: {
    label: "Payment Completed / Under Review",
    pillClass: "bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]",
    dotClass: "bg-[#D97706]",
  },
  REJECTED: {
    label: "Rejected / Refund Pending",
    pillClass: "bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]",
    dotClass: "bg-[#E11D48]",
  },
  REFUND: {
    label: "Refunded",
    pillClass: "bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE]",
    dotClass: "bg-[#7C3AED]",
  },
  ONGOING: {
    label: "Ongoing Internship",
    pillClass: "bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]",
    dotClass: "bg-[#059669]",
  },
  RUNNING: {
    label: "Ongoing Internship",
    pillClass: "bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]",
    dotClass: "bg-[#059669]",
  },
  COMPLETED: {
    label: "Internship Closed",
    pillClass: "bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]",
    dotClass: "bg-[#64748B]",
  },
};

const STATUS_ALIASES = {
  "ONGOING INTERNSHIP": "ONGOING",
  "RUNNING INTERNSHIP": "RUNNING",
  "ACCEPTED / ONBOARDING PENDING": "SELECTED",
  "PAYMENT COMPLETED / UNDER REVIEW": "PENDING",
  "REJECTED / REFUND PENDING": "REJECTED",
  "INTERNSHIP CLOSED": "COMPLETED",
  REFUNDED: "REFUND",
};

const resolveStatusConfig = (status) => {
  const normalized = String(status || "").trim().toUpperCase();
  if (!normalized) return null;
  if (STATUS_BADGE_MAP[normalized]) return STATUS_BADGE_MAP[normalized];
  const aliasKey = STATUS_ALIASES[normalized];
  return aliasKey ? STATUS_BADGE_MAP[aliasKey] : null;
};

const parseLocalDateMidnight = (value) => {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
};

const getInternshipDurationDisplay = (row) => {
  if (row.internshipDuration) return row.internshipDuration;
  if (resolveStatusConfig(row.status)?.label === "Internship Closed") {
    return "Completed";
  }

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTs = parseLocalDateMidnight(row.internshipStartDate || row.joiningDate);
  const endTs = parseLocalDateMidnight(row.internshipEndDate || row.endDate);

  if (startTs !== null && startTs > todayMidnight) {
    return "Not started yet";
  }

  if (endTs !== null) {
    const diffDays = Math.round((endTs - todayMidnight) / 86400000);
    if (diffDays < 0) return "Completed";
    if (diffDays === 0) return "Ends today";
    if (diffDays === 1) return "1 day left";
    return `${diffDays} days left`;
  }

  return "—";
};

const formatInrAmount = (value) => {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "boolean" ||
    !Number.isFinite(Number(value))
  ) {
    return "—";
  }
  return `₹${Number(value).toLocaleString("en-IN")}`;
};

const getTimeCycleBadgeClass = (rawTimeCycle) => {
  const days = Number.parseInt(rawTimeCycle, 10);
  if (Number.isNaN(days)) {
    return "text-slate-500 font-normal";
  }
  if (days <= 7) {
    return "px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-normal border border-rose-200/80";
  }
  if (days <= 12) {
    return "px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-normal border border-amber-200/70";
  }
  return "text-slate-600 font-normal";
};

export default function EnrollInternshipTable({
  candidates = [],
  onView,
  onSort,
  currentPage = 1,
  totalItems = 0,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
  isLoading = false,
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));

  const getStatusBadge = (status) => {
    const config = resolveStatusConfig(status);
    if (!config) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200/60">
          {status || "—"}
        </span>
      );
    }

    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium ${config.pillClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${config.dotClass}`} />
        <span>{config.label}</span>
      </span>
    );
  };

  const renderTableBody = () => {
    if (isLoading) {
      return (
        <tr>
          <td colSpan={SORTABLE_COLUMNS.length + 1} className="py-12 text-center text-slate-400 text-xs">
            <div className="flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
              <span>Loading enrollments...</span>
            </div>
          </td>
        </tr>
      );
    }

    if (candidates.length === 0) {
      return (
        <tr>
          <td colSpan={SORTABLE_COLUMNS.length + 1} className="py-12 text-center text-slate-400 text-xs">
            No enrolled candidates found matching your criteria.
          </td>
        </tr>
      );
    }

    return candidates.map((row, idx) => {
      const displayIndex = (currentPage - 1) * rowsPerPage + idx + 1;
      const isClosed = ["SELECTED", "REFUND", "COMPLETED"].includes(
        String(row.status || "").toUpperCase()
      );

      return (
        <tr
          key={row.uniqueId || row.id || idx}
          className="hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal"
        >
          {/* S.NO */}
          <td className="px-3 py-2.5 text-center text-slate-400 font-normal whitespace-nowrap">
            {displayIndex}
          </td>

          {/* ENROLLMENT ID */}
          <td className="px-3 py-2.5 whitespace-nowrap">
            {row.enrollmentId ? (
              <button
                type="button"
                onClick={() => onView(row)}
                className="text-[#165DF5] hover:underline font-semibold cursor-pointer"
              >
                {row.enrollmentId}
              </button>
            ) : (
              "—"
            )}
          </td>

          {/* NAME */}
          <td className="px-3 py-2.5 font-normal text-slate-700 whitespace-nowrap">
            {row.name || "—"}
          </td>

          {/* STUDENT ID */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {row.studentId || row.uniqueId || "—"}
          </td>

          {/* EMAIL */}
          <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
            {row.email || "—"}
          </td>

          {/* MOBILE */}
          <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
            {row.mobile || row.phone || "—"}
          </td>

          {/* ENROLLED / PAYMENT */}
          <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
            {resolveEnrolledPaymentInfo(row).timestamp}
          </td>

          {/* AMOUNT PAID */}
          <td className="px-3 py-2.5 text-slate-700 font-medium whitespace-nowrap">
            {formatInrAmount(row.amountPaid)}
          </td>

          {/* COUPON CODE USED */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {row.couponCode ? String(row.couponCode).trim() : "—"}
          </td>

          {/* DISCOUNT APPLIED */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {formatInrAmount(row.discountAmount)}
          </td>

          {/* TIME CYCLE */}
          <td className="px-3 py-2.5 whitespace-nowrap">
            {isClosed ? (
              <span className="text-slate-600 font-normal text-[11px]">
                Closed
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 text-[11px] ${getTimeCycleBadgeClass(
                  row.timeCycle
                )}`}
              >
                {row.timeCycle || "—"}
              </span>
            )}
          </td>

          {/* PROFILE NAME */}
          <td
            className="px-3 py-2.5 text-slate-700 font-normal whitespace-nowrap truncate max-w-[220px]"
            title={row.selectedProfile || undefined}
          >
            {row.selectedProfile || "—"}
          </td>

          {/* QUALIFICATION */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {row.qualification || row.course || "—"}
          </td>

          {/* JOINING DATE (ONBOARDING DATE) */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {formatDisplayDate(row.startedAt || row.joiningDate)}
          </td>

          {/* INTERNSHIP START DATE */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {formatDisplayDate(row.internshipStartDate)}
          </td>

          {/* INTERNSHIP END DATE */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {formatDisplayDate(row.internshipEndDate || row.endDate)}
          </td>

          {/* INTERNSHIP DURATION (DAYS LEFT) */}
          <td className="px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
            {getInternshipDurationDisplay(row)}
          </td>

          {/* STATUS BADGE */}
          <td className="px-3 py-2.5 whitespace-nowrap">
            {getStatusBadge(row.status)}
          </td>

          {/* FIXED / STICKY ACTION BUTTON */}
          <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
            <button
              type="button"
              onClick={() => onView(row)}
              className="rounded-lg bg-[#EEF4FF] hover:bg-[#DCEAFE] text-[#165DF5] px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              View details
            </button>
          </td>
        </tr>
      );
    });
  };

  return (
    <div className="w-full font-['Inter',sans-serif]">
      {/* TABLE SCROLLER */}
      <div className="w-full overflow-x-auto rounded-xl border border-slate-200/80 shadow-2xs">
        <table className="w-full text-left border-collapse min-w-[1300px]">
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

              {/* FIXED / STICKY ACTION COLUMN */}
              <th className="py-3.5 px-4 text-center whitespace-nowrap sticky right-0 z-20 bg-[#FAFBFD] shadow-[-6px_0_12px_rgba(0,0,0,0.03)]">
                <span>Action</span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 bg-white">
            {renderTableBody()}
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
