import { useState, useMemo, useCallback } from "react";
import { RotateCcw } from "lucide-react";
import ManagerPagination from "./ManagerPagination";
import {
  AdminDataTable,
  AdminSearchBar,
  AdminSelect,
  ExportButton,
} from "../../../../components/admin/common";

export default function ManagerAccountsTable({
  managers = [],
  hrAccounts = [],
  onViewManager,
  onEditManager,
  onExport,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const managerAssignedCounts = useMemo(() => {
    const counts = {};
    hrAccounts.forEach((hr) => {
      if (hr.assignedManagerId) {
        counts[hr.assignedManagerId] = (counts[hr.assignedManagerId] || 0) + 1;
      }
      if (hr.assignedManagerMongoId) {
        counts[hr.assignedManagerMongoId] = (counts[hr.assignedManagerMongoId] || 0) + 1;
      }
    });
    return counts;
  }, [hrAccounts]);

  const filterKey = `${searchTerm}|${statusFilter}|${pageSize}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setCurrentPage(1);
  }

  const filteredManagers = useMemo(() => {
    return managers.filter((m) => {
      const query = searchTerm.trim().toLowerCase();
      const name = (m.name || m.fullName || "").toLowerCase();
      const id = (m.id || m.managerID || "").toLowerCase();
      const email = (m.email || "").toLowerCase();
      const mobile = String(m.mobile || m.mobileNumber || "");

      const matchesSearch =
        !query ||
        name.includes(query) ||
        id.includes(query) ||
        email.includes(query) ||
        mobile.includes(query);

      const status = (m.status || "Active").toLowerCase();
      const matchesStatus =
        statusFilter === "all" || status === statusFilter.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }, [managers, searchTerm, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredManagers.length / pageSize));
  const paginatedManagers = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredManagers.slice(startIndex, startIndex + pageSize);
  }, [filteredManagers, currentPage, pageSize]);

  const hasActiveFilters = Boolean(searchTerm.trim()) || statusFilter !== "all";

  const handleResetFilters = useCallback(() => {
    setSearchTerm("");
    setStatusFilter("all");
    setCurrentPage(1);
  }, []);

  const columns = useMemo(
    () => [
      {
        key: "name",
        label: "MANAGER",
        headerClassName: "py-3 px-3 sm:px-4",
        cellClassName: "py-3 px-3 sm:px-4 whitespace-nowrap",
        render: (mgr) => (
          <div className="flex flex-col">
            <span className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors text-xs sm:text-[13px]">
              {mgr.name || mgr.fullName}
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5">
              Last active {mgr.lastActive || "Recently"}
            </span>
          </div>
        ),
      },
      {
        key: "id",
        label: "MANAGER ID",
        headerClassName: "py-3 px-3",
        cellClassName: "py-3 px-3 whitespace-nowrap font-mono text-[11px] text-slate-600 font-medium",
        render: (mgr) => mgr.id || mgr.managerID,
      },
      {
        key: "email",
        label: "EMAIL",
        headerClassName: "py-3 px-3",
        cellClassName: "py-3 px-3 whitespace-nowrap text-slate-600 text-xs",
      },
      {
        key: "mobile",
        label: "MOBILE",
        headerClassName: "py-3 px-3",
        cellClassName: "py-3 px-3 whitespace-nowrap font-mono text-slate-600 text-xs",
        render: (mgr) => mgr.mobile || mgr.mobileNumber,
      },
      {
        key: "accountCreated",
        label: "ACCOUNT CREATED",
        headerClassName: "py-3 px-3",
        cellClassName: "py-3 px-3 whitespace-nowrap text-slate-500 text-xs",
        render: (mgr) => mgr.accountCreated || "Recently",
      },
      {
        key: "status",
        label: "STATUS",
        headerClassName: "py-3 px-3 text-center",
        cellClassName: "py-3 px-3 whitespace-nowrap text-center",
        render: (mgr) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide border ${
              mgr.status === "Active" || mgr.status === "active"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            {mgr.status}
          </span>
        ),
      },
      {
        key: "assignedHrs",
        label: "ASSIGNED HRS",
        headerClassName: "py-3 px-3 text-center",
        cellClassName: "py-3 px-3 whitespace-nowrap text-center font-mono font-medium text-slate-800",
        render: (mgr) =>
          managerAssignedCounts[mgr.id] ??
          managerAssignedCounts[mgr._id] ??
          mgr.assignedHrs ??
          0,
      },
      {
        key: "totalApplications",
        label: "TOTAL APPLICATIONS",
        headerClassName: "py-3 px-3 text-right",
        cellClassName: "py-3 px-3 whitespace-nowrap text-right font-mono font-medium text-slate-800",
        render: (mgr) => mgr.totalApplications ?? 0,
      },
      {
        key: "today",
        label: "TODAY",
        headerClassName: "py-3 px-3 text-right",
        cellClassName: "py-3 px-3 whitespace-nowrap text-right font-mono text-slate-700",
        render: (mgr) => mgr.today ?? 0,
      },
      {
        key: "thisMonth",
        label: "THIS MONTH",
        headerClassName: "py-3 px-3 text-right",
        cellClassName: "py-3 px-3 whitespace-nowrap text-right font-mono text-slate-700",
        render: (mgr) => mgr.thisMonth ?? 0,
      },
      {
        key: "thisYear",
        label: "THIS YEAR",
        headerClassName: "py-3 px-3 text-right",
        cellClassName: "py-3 px-3 whitespace-nowrap text-right font-mono text-slate-700",
        render: (mgr) => mgr.thisYear ?? 0,
      },
      {
        key: "actions",
        label: "ACTIONS",
        headerClassName: "py-3 px-3 sm:px-4 text-center",
        cellClassName: "py-3 px-3 sm:px-4 whitespace-nowrap text-center",
        render: (mgr) => (
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onViewManager?.(mgr)}
              className="text-blue-600 hover:text-blue-800 font-semibold text-xs transition-colors cursor-pointer"
            >
              View
            </button>
            <button
              type="button"
              onClick={() => onEditManager?.(mgr)}
              className="text-slate-500 hover:text-slate-800 font-semibold text-xs transition-colors cursor-pointer"
            >
              Edit
            </button>
          </div>
        ),
      },
    ],
    [managerAssignedCounts, onViewManager, onEditManager]
  );

  return (
    <AdminDataTable
      columns={columns}
      data={paginatedManagers}
      rowKey={(mgr) => mgr.id || mgr._id}
      emptyContent={
        <div className="flex flex-col items-center justify-center gap-2">
          <p className="text-slate-500 text-xs sm:text-sm font-medium">
            No manager accounts found matching your filters.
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
      }
      emptyRowClassName="py-10 text-center"
      containerClassName="w-full bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden font-['Inter',sans-serif]"
      tableClassName="w-full text-left text-xs sm:text-sm border-collapse"
      theadRowClassName="border-b border-slate-200 bg-slate-50/80 text-[10.5px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider select-none"
      tbodyClassName="divide-y divide-slate-100"
      rowClassName="hover:bg-slate-50/70 transition-colors group text-slate-700"
      headerSlot={
        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white">
          <div className="w-full sm:max-w-md">
            <AdminSearchBar
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClear={() => setSearchTerm("")}
              placeholder="Search manager name, ID, email or mobile..."
            />
          </div>

          <div className="w-full sm:w-auto flex items-center justify-end gap-2.5">
            <div className="w-full sm:w-44">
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

            {onExport && <ExportButton onClick={onExport} label="Export CSV" />}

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
      }
      pagination={
        <ManagerPagination
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={filteredManagers.length}
          onPageChange={(page) => setCurrentPage(page)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
        />
      }
    />
  );
}
