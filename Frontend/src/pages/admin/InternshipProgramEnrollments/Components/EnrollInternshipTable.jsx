import ViewButton from "../../../../components/admin/common/ViewButton";
import CommonPagination from "../../../../components/admin/common/CommonPagination";
import { SortableHeaderCell } from "../../../../components/admin/common/SortableTableHeader";

const SORTABLE_COLUMNS = [
  { key: "sNo", label: "S.No." },
  { key: "enrollmentId", label: "Enrollment ID" },
  { key: "name", label: "Name" },
  { key: "studentId", label: "Student ID" },
  { key: "email", label: "Email ID" },
  { key: "mobile", label: "Mobile No." },
  { key: "enrollmentDate", label: "Enrollment Date" },
  { key: "timeCycle", label: "Time Cycle" },
  { key: "selectedProfile", label: "Role" },
  { key: "qualification", label: "Qualification" },
  { key: "joiningAvailability", label: "Joining" },
  { key: "status", label: "Status" },
];

const STATUS_BADGE_MAP = {
  SELECTED: {
    label: "Selected",
    pillClass: "bg-emerald-50 text-emerald-600 border border-emerald-200/60",
    dotClass: "bg-emerald-500",
  },
  PENDING: {
    label: "Pending",
    pillClass: "bg-amber-50 text-amber-700 border border-amber-200/60",
    dotClass: "bg-amber-500",
  },
  REFUND: {
    label: "Refund",
    pillClass: "bg-rose-50 text-rose-600 border border-rose-200/60",
    dotClass: "bg-rose-500",
  },
  ONGOING: {
    label: "Ongoing",
    pillClass: "bg-blue-50 text-blue-600 border border-blue-200/60",
    dotClass: "bg-blue-500",
  },
  RUNNING: {
    label: "Running",
    pillClass: "bg-indigo-50 text-indigo-600 border border-indigo-200/60",
    dotClass: "bg-indigo-500",
  },
  COMPLETED: {
    label: "Completed",
    pillClass: "bg-teal-50 text-teal-600 border border-teal-200/60",
    dotClass: "bg-teal-500",
  },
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
    const key = String(status || "").toUpperCase();
    const config = STATUS_BADGE_MAP[key];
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

          {/* ENROLLMENT ID (left blank when not yet issued) */}
          <td className="px-3 py-2.5 text-blue-600 font-normal whitespace-nowrap">
            {row.enrollmentId || ""}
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

          {/* ENROLLMENT DATE */}
          <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
            {row.enrollmentDate || "—"}
          </td>

          {/* TIME CYCLE */}
          <td className="px-3 py-2.5 whitespace-nowrap">
            {isClosed ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-normal text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                <span>Close</span>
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

          {/* ROLE: the profile the student picked when enrolling */}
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

          {/* JOINING AVAILABILITY */}
          <td className="px-3 py-2.5 text-slate-600 font-normal whitespace-nowrap">
            {row.joiningAvailability || row.joining || "—"}
          </td>

          {/* STATUS BADGE */}
          <td className="px-3 py-2.5 whitespace-nowrap">
            {getStatusBadge(row.status)}
          </td>

          {/* FIXED / STICKY ACTION BUTTON */}
          <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
            <ViewButton onClick={() => onView(row)} label="View" />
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
