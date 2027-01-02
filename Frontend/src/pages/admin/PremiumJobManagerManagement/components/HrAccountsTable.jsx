import { useState, useMemo } from "react";
import { RotateCcw } from "lucide-react";
import ManagerPagination from "./ManagerPagination";
import { AdminSearchBar, AdminSelect, ExportButton } from "../../../../components/admin/common";
import { formatHrId } from "../../../../utils/helper/adminMapperUtils";

export default function HrAccountsTable({
  hrAccounts = [],
  managers = [],
  onViewHr,
  onChangeManager,
  onAssignManager,
  onRemoveAssignment,
  onExport,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [managerFilter, setManagerFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const filterKey = `${searchTerm}|${statusFilter}|${managerFilter}|${pageSize}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setCurrentPage(1);
  }

  // Filtered HR Accounts with null-safe guards
  const filteredHrs = useMemo(() => {
    return hrAccounts.filter((hr) => {
      const query = searchTerm.trim().toLowerCase();
      const name = (hr.name || "").toLowerCase();
      const id = (hr.id || hr.hrId || "").toLowerCase();
      const email = (hr.email || "").toLowerCase();
      const mobile = String(hr.mobile || "");

      const matchesSearch =
        !query ||
        name.includes(query) ||
        id.includes(query) ||
        email.includes(query) ||
        mobile.includes(query);

      const status = (hr.status || "Active").toLowerCase();
      const matchesStatus =
        statusFilter === "all" || status === statusFilter.toLowerCase();

      let matchesManager = true;
      if (managerFilter === "unassigned") {
        matchesManager = !hr.assignedManagerId;
      } else if (managerFilter !== "all") {
        matchesManager =
          hr.assignedManagerId === managerFilter ||
          hr.assignedManagerMongoId === managerFilter;
      }

      return matchesSearch && matchesStatus && matchesManager;
    });
  }, [hrAccounts, searchTerm, statusFilter, managerFilter]);

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredHrs.length / pageSize));
  const paginatedHrs = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredHrs.slice(startIndex, startIndex + pageSize);
  }, [filteredHrs, currentPage, pageSize]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    statusFilter !== "all" ||
    managerFilter !== "all";

  const handleResetFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setManagerFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="w-full space-y-3 font-['Inter',sans-serif]">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
          HR Accounts
        </h2>
        <span className="text-xs sm:text-sm font-medium text-slate-500">
          {hrAccounts.length} HR accounts
        </span>
      </div>

      {/* Card Table Container */}
      <div className="w-full bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Top Search & Filter Bar */}
        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white">
          <div className="w-full sm:max-w-md">
            <AdminSearchBar
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClear={() => setSearchTerm("")}
              placeholder="Search name, HR ID, email or mobile..."
            />
          </div>

          <div className="w-full sm:w-auto flex flex-wrap items-center gap-2.5 justify-end">
            {/* Status Dropdown */}
            <div className="w-full xs:w-36">
              <AdminSelect
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ]}
              />
            </div>

            {/* Manager Dropdown */}
            <div className="w-full xs:w-44">
              <AdminSelect
                value={managerFilter}
                onChange={setManagerFilter}
                options={[
                  { value: "all", label: "All Managers" },
                  ...managers.map((m) => ({
                    value: m.id || m.managerID || m._id,
                    label: m.name || m.fullName,
                  })),
                  { value: "unassigned", label: "Unassigned" },
                ]}
              />
            </div>

            {onExport && (
              <ExportButton
                onClick={onExport}
                label="Export CSV"
              />
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-2.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                title="Reset all filters"
              >
                <RotateCcw size={12} />
                <span className="hidden xs:inline">Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[10.5px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider select-none">
                <th className="py-3 px-3 sm:px-4">HR / RECRUITER</th>
                <th className="py-3 px-3">UNIQUE ID</th>
                <th className="py-3 px-3">EMAIL</th>
                <th className="py-3 px-3">MOBILE</th>
                <th className="py-3 px-3 text-right">APPLICATIONS TODAY</th>
                <th className="py-3 px-3 text-right">THIS MONTH</th>
                <th className="py-3 px-3 text-right">THIS YEAR</th>
                <th className="py-3 px-3 text-right">ALL TIME</th>
                <th className="py-3 px-3">ASSIGNED MANAGER</th>
                <th className="py-3 px-3 text-center">STATUS</th>
                <th className="py-3 px-3 sm:px-4 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedHrs.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <p className="text-slate-500 text-xs sm:text-sm font-medium">
                        No HR accounts found matching your filters.
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="text-xs text-blue-600 hover:text-blue-800 font-semibold underline cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedHrs.map((hr) => {
                  const isAssigned = Boolean(hr.assignedManagerId);
                  return (
                    <tr
                      key={hr.id || hr.recruiterId || hr._id}
                      className="hover:bg-slate-50/70 transition-colors group text-slate-700"
                    >
                      {/* HR Name + Created Date */}
                      <td className="py-3 px-3 sm:px-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors text-xs sm:text-[13px]">
                            {hr.name}
                          </span>
                          <span className="text-[10px] text-slate-400 mt-0.5">
                            Created {hr.created || "Recently"}
                          </span>
                        </div>
                      </td>

                      {/* Unique ID */}
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] text-slate-600 font-medium">
                        {formatHrId(hr.hrId || hr.id || hr.recruiterId || hr._id, { fallback: "—" })}
                      </td>

                      {/* Email */}
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 text-xs">
                        {hr.email}
                      </td>

                      {/* Mobile */}
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-600 text-xs">
                        {hr.mobile || "—"}
                      </td>

                      {/* Applications Today */}
                      <td className="py-3 px-3 whitespace-nowrap text-right font-mono font-medium text-slate-800">
                        {hr.applicationsToday ?? hr.today ?? 0}
                      </td>

                      {/* This Month */}
                      <td className="py-3 px-3 whitespace-nowrap text-right font-mono font-medium text-slate-800">
                        {hr.thisMonth ?? 0}
                      </td>

                      {/* This Year */}
                      <td className="py-3 px-3 whitespace-nowrap text-right font-mono font-medium text-slate-800">
                        {hr.thisYear ?? 0}
                      </td>

                      {/* All Time */}
                      <td className="py-3 px-3 whitespace-nowrap text-right font-mono font-medium text-slate-800">
                        {hr.allTime ?? 0}
                      </td>

                      {/* Assigned Manager */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isAssigned ? (
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900 text-xs">
                              {hr.assignedManagerName || "Assigned Manager"}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {hr.assignedManagerId}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            Unassigned
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 whitespace-nowrap text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide border ${
                            hr.status === "Active" || hr.status === "active"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          {hr.status || "Active"}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 sm:px-4 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => onViewHr?.(hr)}
                            className="text-blue-600 hover:text-blue-800 font-semibold text-xs transition-colors cursor-pointer"
                          >
                            View
                          </button>

                          {isAssigned ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onChangeManager?.(hr)}
                                className="text-blue-600 hover:text-blue-800 font-semibold text-xs transition-colors cursor-pointer"
                              >
                                Change
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveAssignment?.(hr)}
                                className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-1.5 py-0.5 rounded font-semibold text-xs transition-colors cursor-pointer"
                              >
                                Remove
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAssignManager?.(hr)}
                              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-2xs transition-all active:scale-95 cursor-pointer"
                            >
                              Assign Manager
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <ManagerPagination
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={filteredHrs.length}
          onPageChange={(page) => setCurrentPage(page)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
        />
      </div>
    </div>
  );
}
