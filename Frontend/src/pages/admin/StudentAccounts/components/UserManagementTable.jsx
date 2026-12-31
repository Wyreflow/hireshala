import { Suspense, lazy, memo, useMemo } from "react";

import { useRouteModalId } from "../../../../components/admin/common/useRouteModalId";
import CommonPagination from "../../../../components/admin/common/CommonPagination";
import ViewButton from "../../../../components/admin/common/ViewButton";
import {
  formatAccountCreated,
  formatDegreeDisplay,
  resolveProfilePercentage,
} from "../utils/studentAccountUtils";

const CandidateViewModal = lazy(() =>
  import("../../../../components/admin/common/CandidateViewModal")
);

/**
 * Memoized User Table Row for peak rendering performance
 */
const getOpportunityBadgeClass = (oppLower) => {
  if (oppLower.includes("internship+fresher")) return "bg-purple-50 text-purple-600 border border-purple-200/60";
  if (oppLower.includes("fresher")) return "bg-emerald-50 text-emerald-600 border border-emerald-200/60";
  if (oppLower.includes("exp")) return "bg-amber-50 text-amber-600 border border-amber-200/60";
  return "bg-blue-50 text-blue-600 border border-blue-200/60";
};

const getProfilePercentageColor = (pct) => {
  if (pct >= 100) return "text-emerald-600";
  if (pct >= 50) return "text-blue-600";
  return "text-amber-600";
};

const getProfileBarColor = (pct) => {
  if (pct >= 100) return "bg-emerald-500";
  if (pct >= 50) return "bg-[#0A58D0]";
  return "bg-amber-500";
};

export const UserTableRow = memo(function UserTableRow({
  user,
  onView,
}) {
  const isBlocked = Boolean(user.isBlocked || user.status === "Blocked");

  return (
    <tr
      className={`group transition-colors border-b border-slate-100 text-[11px] font-normal ${isBlocked
          ? "bg-rose-50/25 hover:bg-rose-50/40 text-slate-500"
          : "hover:bg-blue-50/30 text-slate-600"
        }`}
    >
      <td className="px-3 py-2.5 text-center font-normal text-slate-400 border-b border-slate-100">
        {user.sNo}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap border-b border-slate-100">
        <button
          type="button"
          onClick={() => onView(user)}
          className="text-left font-semibold text-slate-800 hover:text-blue-600 hover:underline cursor-pointer transition-colors"
          title="Click to view candidate profile"
        >
          {user.name}
        </button>
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap border-b border-slate-100">
        <button
          type="button"
          onClick={() => onView(user)}
          className="text-left font-mono font-medium text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
          title="Click to view candidate profile"
        >
          {user.uniqueId}
        </button>
      </td>
      <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
        {user.email}
      </td>
      <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap font-normal">
        {user.mobileNo}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal ${user.gender === "Female"
            ? "bg-purple-50 text-purple-600 border border-purple-200/60"
            : user.gender === "Male"
              ? "bg-blue-50 text-blue-600 border border-blue-200/60"
              : "bg-slate-50 text-slate-600 border border-slate-200/60"
            }`}
        >
          {user.gender}
        </span>
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap font-normal text-slate-500">
        {user.passingYear}
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap font-normal text-slate-500">
        {user.currentAcademicYear || "N/A"}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500">{user.currentState}</td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500">{user.currentCity}</td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500">{user.birthplaceState}</td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500">{user.collegeState}</td>
      <td className="px-3 py-2.5 text-center font-normal text-slate-600 whitespace-nowrap">
        {user.tenthPercentage}
      </td>
      <td className="px-3 py-2.5 text-center font-normal text-slate-600 whitespace-nowrap">
        {user.twelfthPercentage}
      </td>
      <td className="px-3 py-2.5 font-normal text-slate-600 whitespace-nowrap max-w-[140px] truncate" title={user.collegeName}>
        {user.collegeName}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500 max-w-[140px] truncate" title={user.degree}>
        {formatDegreeDisplay(user.degree)}
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap">
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-normal ${user.internshipExp === "Yes"
            ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60"
            : "bg-slate-100 text-slate-500"
            }`}
        >
          {user.internshipExp}
        </span>
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap">
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-normal ${user.fullTimeExp === "Yes"
            ? "bg-blue-50 text-blue-600 border border-blue-200/60"
            : "bg-slate-100 text-slate-500"
            }`}
        >
          {user.fullTimeExp}
        </span>
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap font-normal text-slate-500">{user.totalExp}</td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-700">
        {user.whichRoleLookingFor || user.role || user.preferredProfile || "N/A"}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">
        {(() => {
          const oppRaw = user.opportunities || user.opportunity || "N/A";
          const oppStr = Array.isArray(oppRaw) ? oppRaw.join(", ") || "N/A" : String(oppRaw || "N/A");
          const oppLower = oppStr.toLowerCase();
          return (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal ${getOpportunityBadgeClass(oppLower)}`}
            >
              {oppStr}
            </span>
          );
        })()}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">
        {(() => {
          if (resolveProfilePercentage(user) < 100) {
            return <span className="font-normal text-slate-500">N/A</span>;
          }
          // openToWork may be boolean true/false OR string "Yes"/"No"/"true"/"false"
          const raw = user.openToWork;
          const isOpen =
            raw === true ||
            String(raw).toLowerCase() === "yes" ||
            String(raw).toLowerCase() === "true";
          return (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-normal border ${
                isOpen
                  ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60"
                  : "bg-slate-100 text-slate-500 border border-slate-200/60"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isOpen ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {isOpen ? "Yes" : "No"}
            </span>
          );
        })()}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500">
        {formatAccountCreated(user.rawCreatedAt)}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap font-normal text-slate-500">
        {user.lastLogin || user.lastActive || "Never"}
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap">
        {(() => {
          const pct = resolveProfilePercentage(user);
          return (
            <div className="inline-flex items-center gap-1.5 justify-center">
              <span
                className={`text-[11px] font-normal min-w-[28px] text-right ${getProfilePercentageColor(pct)}`}
              >
                {pct}%
              </span>
              <div className="w-12 h-1.5 bg-slate-100 rounded-full overflow-hidden inline-block">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${getProfileBarColor(pct)}`}
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
            </div>
          );
        })()}
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap">
        {(() => {
          if (isBlocked) {
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-normal border bg-rose-50 text-rose-600 border-rose-200/70">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                Blocked
              </span>
            );
          }
          const isComplete =
            user.status === "Complete Profile" ||
            user.status === "Completed" ||
            user.status === "Active" ||
            user.profileCompleted === true;
          return (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-normal border ${isComplete
                ? "bg-emerald-50 text-emerald-600 border-emerald-200/70"
                : "bg-amber-50 text-amber-600 border-amber-200/70"
                }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${isComplete ? "bg-emerald-500" : "bg-amber-500"
                  }`}
              />
              {isComplete ? "Complete Profile" : "Incomplete Profile"}
            </span>
          );
        })()}
      </td>
      <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-b border-slate-200/80 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.06)] z-10 transition-colors">
        <ViewButton
          onClick={() => onView(user)}
          label="View"
        />
      </td>
    </tr>
  );
});



/**
 * Main UserManagementTable Component
 */
const UserManagementTable = memo(function UserManagementTable({
  users = [],
  totalCount = 0,
  currentPage = 1,
  pageSize = 10,
  createdAtOrder,
  onCreatedAtSort,
  onPageChange,
  onPageSizeChange,
  isLoading = false,
  error = "",
  onBlock,
  onDelete,
  onUpdateUser,
}) {
  const {
    routeId: selectedUserId,
    openRouteId: openUserRouteId,
    closeRouteId: closeUserRouteId,
  } = useRouteModalId("student-accounts");

  // Always derive the live selectedUser from users so status updates stay in sync without effects
  const selectedUser = useMemo(() => {
    if (!selectedUserId) return null;
    return (
      users.find(
        (u) =>
          String(u.id) === String(selectedUserId) ||
          (u.uniqueId && u.uniqueId === selectedUserId) ||
          (u._id && u._id === selectedUserId)
      ) || null
    );
  }, [users, selectedUserId]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <>
      <div className="w-full">
        {/* Responsive Table Scroll Container */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-separate border-spacing-0 min-w-[1800px]">
            <thead>
              <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-500 select-none">
                <th className="px-3 py-3 text-center w-12 border-b border-slate-200">S.No</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Name</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Unique ID</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Email ID</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Mobile No</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Gender</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">Passing Year</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">Current Academic Year</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Current State</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Current City</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Birthplace State</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">College State</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">10th %</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">12th %</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">College Name</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Degree</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">Internship Exp.</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">Full Time Exp.</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">Total Exp.</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Looking For Role</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Opportunities</th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Open to Work</th>
                <th
                  className="px-3 py-3 whitespace-nowrap border-b border-slate-200"
                  aria-sort={createdAtOrder === "desc" ? "descending" : "ascending"}
                >
                  <button type="button" onClick={onCreatedAtSort}>
                    Account Created <span aria-hidden="true">{createdAtOrder === "desc" ? "↓" : "↑"}</span>
                  </button>
                </th>
                <th className="px-3 py-3 whitespace-nowrap border-b border-slate-200">Last Login</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">Profile %</th>
                <th className="px-3 py-3 text-center whitespace-nowrap border-b border-slate-200">Status</th>
                <th className="px-3 py-3 text-center sticky right-0 bg-[#FAFBFD] border-l border-b border-slate-200/80 text-slate-600 font-semibold shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.06)] z-20 whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={27} className="py-12 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2 text-sm">
                      <div className="w-4 h-4 border-2 border-[#0A58D0] border-t-transparent rounded-full animate-spin" />
                      <span>Loading registered users...</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={27} className="py-12 text-center text-rose-600 text-sm">
                    <div role="alert">{error}</div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={27} className="py-12 text-center text-slate-400 text-sm">
                    No users found matching your selected filters.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <UserTableRow
                    key={user.id || user.uniqueId}
                    user={user}
                    onView={(u) => openUserRouteId(u.id ?? u.uniqueId ?? u._id ?? null)}
                    onBlock={onBlock}
                    onDelete={onDelete}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Unified Admin Pagination Footer */}
        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCount}
          rowsPerPage={pageSize}
          pageSizeOptions={[10, 25, 50, 100, 500, 1000]}
          onPageChange={onPageChange}
          onRowsPerPageChange={onPageSizeChange}
        />
      </div>

      {/* Modal on View */}
      {selectedUser && (
        <Suspense fallback={null}>
          <CandidateViewModal
            user={selectedUser}
            onClose={closeUserRouteId}
            onBlock={onBlock}
            onDelete={onDelete}
            onUpdateUser={(updated) => {
              if (onUpdateUser) onUpdateUser(updated);
            }}
          />
        </Suspense>
      )}
    </>
  );
});

export default UserManagementTable;
