import { memo, useState, useMemo, useEffect } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import CommonPagination from "../../../../components/admin/common/CommonPagination";
import ViewButton from "../../../../components/admin/common/ViewButton";
import { AdminSearchBar, AdminSelect, ExportButton } from "../../../../components/admin/common";
import { formatHrId } from "../../../../utils/helper/adminMapperUtils";
import { HR_STATUS_OPTIONS } from "../data/mockManagedHiringData";

const getDisplayHrId = (hr) =>
  formatHrId(hr.hrId || hr.recruiterId || hr._id, { fallback: "" });

const HrAccountListTable = memo(function HrAccountListTable({
  hrAccounts = [],
  onView,
  onEdit,
  onDelete,
  onExport,
}) {
  // Local isolated table filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");

  // Selection state
  const [selectedIds, setSelectedIds] = useState([]);

  // Local pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter !== "All statuses"
  );

  // Filtering isolated strictly to this table
  const filteredAccounts = useMemo(() => {
    return hrAccounts.filter((hr) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const displayHrId = getDisplayHrId(hr);
        const matches =
          String(hr.name || "").toLowerCase().includes(q) ||
          displayHrId.toLowerCase().includes(q) ||
          String(hr.email || "").toLowerCase().includes(q) ||
          String(hr.mobile || "").replace(/\s+/g, "").includes(q);
        if (!matches) return false;
      }

      if (statusFilter !== "All statuses" && hr.status !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [hrAccounts, searchQuery, statusFilter]);

  // Reset page and selection when filters change
  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [searchQuery, statusFilter]);

  // Clean, proper filter reset
  const handleReset = () => {
    setSearchQuery("");
    setStatusFilter("All statuses");
    setCurrentPage(1);
    setSelectedIds([]);
  };

  // Pagination calculation
  const totalItems = filteredAccounts.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage) || 1;
  const paginatedAccounts = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredAccounts.slice(start, start + rowsPerPage);
  }, [filteredAccounts, currentPage, rowsPerPage]);

  // Selection handlers
  const isAllSelected =
    paginatedAccounts.length > 0 &&
    paginatedAccounts.every((hr) => selectedIds.includes(hr.id));

  const isSomeSelected =
    paginatedAccounts.some((hr) => selectedIds.includes(hr.id)) && !isAllSelected;

  const handleToggleAll = () => {
    if (isAllSelected) {
      const pageIds = new Set(paginatedAccounts.map((hr) => hr.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const pageIds = paginatedAccounts.map((hr) => hr.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleToggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeleteSelected = () => {
    const selectedHrs = hrAccounts.filter((h) => selectedIds.includes(h.id));
    if (onDelete && selectedHrs.length > 0) {
      onDelete(selectedHrs);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden font-['Inter',sans-serif]">
      {/* Table Header Section */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800 tracking-tight">
            HR Account List
          </h2>
          <p className="text-xs text-slate-500 font-normal mt-0.5">
            Review account activity and manage HR access.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0 flex-wrap">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100/80 text-rose-600 border border-rose-200/80 rounded-lg text-xs font-normal shadow-2xs transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({selectedIds.length})</span>
            </button>
          )}

          <ExportButton
            onClick={() => onExport && onExport(filteredAccounts)}
            label="Export Data"
          />
        </div>
      </div>

      {/* Local Search & Filter Toolbar */}
      <div className="p-3.5 sm:p-4 border-b border-slate-100 bg-[#FAFBFD] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search bar */}
        <div className="flex-1 max-w-md">
          <AdminSearchBar
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery("")}
            placeholder="Search name, HR ID, email or mobile..."
          />
        </div>

        {/* Filter controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Status selector */}
          <AdminSelect
            value={statusFilter}
            onChange={setStatusFilter}
            options={HR_STATUS_OPTIONS.map((st) => ({
              value: st,
              label: st === "All statuses" ? "Status: All" : `Status: ${st}`,
            }))}
            selectClassName={statusFilter !== "All statuses" ? "!bg-blue-50/70 !border-[#005DF6]/40 !text-[#005DF6] font-medium" : ""}
          />

          {/* Reset filter button */}
          <button
            type="button"
            onClick={handleReset}
            disabled={!hasActiveFilters}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-normal transition-all shadow-2xs ${hasActiveFilters
                ? "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
                : "bg-slate-50/80 border border-slate-200/60 text-slate-400 cursor-not-allowed opacity-60"
              }`}
          >
            <RotateCcw className="w-3 h-3 text-slate-400" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table aria-label="HR Account List" className="w-full text-left border-collapse min-w-[1060px]">
          <thead>
            <tr className="bg-[#FAFBFD] border-b border-slate-200/70 text-[11px] font-medium text-slate-400 select-none">
              <th className="w-10 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  aria-label="Select all HRs on this page"
                  checked={isAllSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = isSomeSelected;
                  }}
                  onChange={handleToggleAll}
                  className="w-4 h-4 rounded border-slate-300 text-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/20 cursor-pointer accent-[#005DF6]"
                />
              </th>
              <th className="px-3 py-3 whitespace-nowrap">ID</th>
              <th className="px-3 py-3 whitespace-nowrap">HR Name</th>
              <th className="px-3 py-3">Email ID</th>
              <th className="px-3 py-3">Mobile No.</th>
              <th className="px-3 py-3 text-center">Today</th>
              <th className="px-3 py-3 text-center">This Month</th>
              <th className="px-3 py-3 text-center">This Year</th>
              <th className="px-3 py-3 text-center">All Time</th>
              <th className="px-3 py-3 text-center">Status</th>
              <th className="px-3 py-3 text-center sticky right-0 bg-[#FAFBFD] z-10">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[11px] text-slate-600">
            {paginatedAccounts.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-12 text-center text-slate-400 font-normal text-xs">
                  No HR accounts found matching your search.
                </td>
              </tr>
            ) : (
              paginatedAccounts.map((hr) => {
                const isSelected = selectedIds.includes(hr.id);
                return (
                  <tr
                    key={hr.id}
                    className={`group hover:bg-blue-50/30 transition-colors border-b border-slate-100 text-[11px] font-normal text-slate-600 ${
                      isSelected ? "bg-blue-50/25" : ""
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="w-10 px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select ${hr.name}`}
                        checked={isSelected}
                        onChange={() => handleToggleRow(hr.id)}
                        className="w-4 h-4 rounded border-slate-300 text-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/20 cursor-pointer accent-[#005DF6]"
                      />
                    </td>

                    {/* ID */}
                    <td className="px-3 py-2.5 text-blue-600 font-normal whitespace-nowrap">
                      {getDisplayHrId(hr)}
                    </td>

                    {/* HR Name */}
                    <td className="px-3 py-2.5 text-slate-700 font-normal whitespace-nowrap">
                      {hr.name}
                    </td>

                    {/* Email */}
                    <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
                      {hr.email}
                    </td>

                    {/* Mobile */}
                    <td className="px-3 py-2.5 text-slate-500 font-normal whitespace-nowrap">
                      {hr.mobile}
                    </td>

                    {/* Today */}
                    <td className="px-3 py-2.5 text-center font-normal text-slate-700 whitespace-nowrap">
                      {hr.today}
                    </td>

                    {/* This Month */}
                    <td className="px-3 py-2.5 text-center font-normal text-slate-600 whitespace-nowrap">
                      {hr.thisMonth}
                    </td>

                    {/* This Year */}
                    <td className="px-3 py-2.5 text-center font-normal text-slate-600 whitespace-nowrap">
                      {hr.thisYear}
                    </td>

                    {/* All Time */}
                    <td className="px-3 py-2.5 text-center font-normal text-slate-600 whitespace-nowrap">
                      {hr.allTime.toLocaleString()}
                    </td>

                    {/* Status Badge */}
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal border ${hr.status === "Active"
                            ? "bg-emerald-50 text-emerald-600 border-emerald-200/60"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                      >
                        {hr.status}
                      </span>
                    </td>

                    {/* Action buttons */}
                    <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
                      <div className="inline-flex items-center gap-1.5">
                        <ViewButton
                          onClick={() => onView && onView(hr)}
                          label="View"
                        />
                        <button
                          type="button"
                          onClick={() => onEdit && onEdit(hr)}
                          className="px-2 py-1 text-[10px] font-normal text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-all cursor-pointer shadow-2xs"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete && onDelete(hr)}
                          className="px-2 py-1 text-[10px] font-normal text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-rose-200/80 rounded-md transition-all cursor-pointer shadow-2xs"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Common Pagination */}
      <CommonPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        rowsPerPage={rowsPerPage}
        onPageChange={setCurrentPage}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setCurrentPage(1);
        }}
      />
    </div>
  );
});

export default HrAccountListTable;
