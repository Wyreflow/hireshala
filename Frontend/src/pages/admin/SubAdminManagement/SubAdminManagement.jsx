import { memo, useState, useCallback } from "react";
import { Plus, User, Check, Ban } from "lucide-react";
import toast from "react-hot-toast";
import {
  AdminPageHeader,
  AdminSearchBar,
  AdminStatusBadge,
  CommonPagination,
  ExportButton,
} from "../../../components/admin/common";
import CreateSubAdminModal from "./components/CreateSubAdminModal";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { countGrantedPages } from "./subAdminModules";
import { useSubAdmins } from "./hooks/useSubAdmins";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import { exportSubAdminsCsv } from "../../../services/admin/sub-admin.service";

const TABLE_HEADERS = [
  "S.No",
  "Name",
  "Email",
  "Role",
  "Access Given",
  "Account Creation Date",
  "Entry Date",
  "Status",
  "Action",
];

const StatCard = memo(function StatCard({
  label,
  value,
  icon: Icon,
  isSelected,
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left bg-white rounded-2xl px-5 py-4 border shadow-2xs flex items-center justify-between gap-4 font-['Inter',sans-serif] transition cursor-pointer ${isSelected
        ? "border-[#1565D8]/60 ring-2 ring-[#1565D8]/10"
        : "border-slate-200/80 hover:border-slate-300"
        }`}
    >
      <div className="min-w-0">
        <span className="text-[13px] font-medium text-slate-500 block truncate">
          {label}
        </span>
        <span className="text-2xl font-semibold text-slate-900 tracking-tight mt-1 block tabular-nums">
          {typeof value === "number" ? value.toLocaleString() : value}
        </span>
      </div>
      <div className="w-10 h-10 rounded-xl bg-[#EFF5FF] text-[#1565D8] flex items-center justify-center shrink-0">
        <Icon size={18} strokeWidth={1.9} />
      </div>
    </button>
  );
});

const SubAdminRow = memo(function SubAdminRow({
  admin,
  serialNo,
  onView,
}) {
  const pagesCount = countGrantedPages(admin.permissions);

  return (
    <tr className="hover:bg-slate-50/70 transition-colors">
      <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap tabular-nums">
        {serialNo}
      </td>

      <td className="px-4 py-3.5">
        <div className="font-medium text-slate-800 leading-snug">
          {admin.name}
        </div>
      </td>

      <td className="px-4 py-3.5 text-slate-600">
        {admin.email}
      </td>

      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
        {admin.role}
      </td>

      <td className="px-4 py-3.5 whitespace-nowrap">
        <span className="inline-flex items-center rounded-full bg-[#EFF5FF] text-[#1565D8] px-2.5 py-0.5 text-[12px] font-medium">
          {pagesCount} {pagesCount === 1 ? "page" : "pages"}
        </span>
      </td>

      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 tabular-nums">
        {admin.createdAt || "-"}
      </td>

      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 tabular-nums">
        {admin.date || "-"}
      </td>

      <td className="px-4 py-3.5 whitespace-nowrap">
        <AdminStatusBadge status={admin.status} />
      </td>

      <td className="px-4 py-3.5 text-right pr-5 whitespace-nowrap">
        <button
          type="button"
          onClick={() => onView(admin)}
          className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 text-[12.5px] font-medium transition cursor-pointer shadow-2xs"
        >
          View
        </button>
      </td>
    </tr>
  );
});

export default function SubAdminManagement() {
  const {
    admins = [],
    stats,
    roles = [],
    rolesLoading = false,
    loading = false,
    error = "",
    totalItems,
    totalPages,
    currentPage,
    rowsPerPage,
    searchTerm,
    statusFilter,
    setCurrentPage,
    handleSearchChange,
    handleStatusFilterChange,
    handleRowsPerPageChange,
    saveSubAdmin,
    removeSubAdmin,
    retryFetch,
  } = useSubAdmins();

  const [modalState, setModalState] = useState({
    open: false,
    mode: "create",
    selectedAdmin: null,
  });

  const { openRouteId, closeRouteId } = useRouteModalId("sub-admin-management");

  const openCreateModal = useCallback(() => {
    setModalState({ open: true, mode: "create", selectedAdmin: null });
  }, []);

  const [pendingEditAdmin, setPendingEditAdmin] = useState(null);
  const [pendingDeleteAdmin, setPendingDeleteAdmin] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openViewModal = useCallback((admin) => {
    setModalState({ open: true, mode: "view", selectedAdmin: admin });
  }, []);

  const openEditModal = useCallback((admin) => {
    setPendingEditAdmin(admin);
  }, []);

  const handleConfirmEditAdmin = useCallback(() => {
    if (!pendingEditAdmin) return;
    setModalState({ open: true, mode: "edit", selectedAdmin: pendingEditAdmin });
    setPendingEditAdmin(null);
  }, [pendingEditAdmin]);

  const handleCancelEdit = useCallback(() => {
    setModalState((prev) => ({ ...prev, mode: "view" }));
  }, []);

  const closeModal = useCallback(() => {
    setModalState({ open: false, mode: "create", selectedAdmin: null });
  }, []);

  const handleConfirmDeleteAdmin = useCallback(async () => {
    if (!pendingDeleteAdmin?.id) return;
    setIsDeleting(true);
    try {
      const ok = await removeSubAdmin(pendingDeleteAdmin.id);
      if (ok) {
        if (modalState.selectedAdmin?.id === pendingDeleteAdmin.id) {
          closeModal();
          closeRouteId();
        }
        setPendingDeleteAdmin(null);
      }
    } finally {
      setIsDeleting(false);
    }
  }, [pendingDeleteAdmin, removeSubAdmin, modalState.selectedAdmin, closeModal, closeRouteId]);

  const handleSave = useCallback(
    (savedData) => saveSubAdmin(savedData, modalState.mode),
    [saveSubAdmin, modalState.mode]
  );

  const handleExportCsv = useCallback(async () => {
    if (!canCurrentUserExportCsv()) return;
    try {
      const statusParam =
        statusFilter === "Active"
          ? true
          : statusFilter === "Inactive"
            ? false
            : undefined;
      const res = await exportSubAdminsCsv({
        search: searchTerm,
        status: statusParam,
      });
      if (!res?.success || !(res?.data instanceof Blob)) {
        toast.error(res?.message || "Failed to export sub admin accounts");
        return;
      }
      const url = window.URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `sub-admin-accounts-${new Date().toISOString().split("T")[0]}.csv`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Sub admin accounts exported successfully");
    } catch (err) {
      toast.error(err?.message || "Failed to export sub admin accounts");
    }
  }, [searchTerm, statusFilter]);

  return (
    <div className="min-h-screen space-y-5 font-['Inter',sans-serif]">
      {/* PAGE HEADER */}
      <AdminPageHeader
        variant="plain"
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#012C95] hover:bg-[#002068] px-4 py-2.5 text-[13.5px] font-medium text-white shadow-xs transition cursor-pointer"
          >
            <Plus size={16} strokeWidth={2.2} />
            <span>Create Sub Admin Account</span>
          </button>
        }
      />

      {/* 3 STAT CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Sub Admin Accounts"
          value={stats.total}
          icon={User}
          isSelected={statusFilter === "all"}
          onClick={() => handleStatusFilterChange("all")}
        />
        <StatCard
          label="Active Sub Admins"
          value={stats.active}
          icon={Check}
          isSelected={statusFilter === "Active"}
          onClick={() =>
            handleStatusFilterChange(statusFilter === "Active" ? "all" : "Active")
          }
        />
        <StatCard
          label="Inactive Sub Admins"
          value={stats.inactive}
          icon={Ban}
          isSelected={statusFilter === "Inactive"}
          onClick={() =>
            handleStatusFilterChange(
              statusFilter === "Inactive" ? "all" : "Inactive"
            )
          }
        />
      </div>

      {/* SUB ADMIN ACCOUNTS TABLE CARD */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white">
          <h2 className="text-[15px] font-semibold text-slate-800">
            Sub Admin Accounts
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <AdminSearchBar
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              onClear={() => handleSearchChange("")}
              placeholder="Search name, email, or role..."
              className="w-full sm:w-64"
            />

            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value)}
              aria-label="Filter by status"
              className="h-9 px-3.5 text-[13px] bg-white border border-slate-200/90 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1565D8]/15 focus:border-[#1565D8] cursor-pointer transition shadow-2xs"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>

            <ExportButton
              onClick={handleExportCsv}
              label="Export CSV"
            />
          </div>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200/70 select-none">
                {TABLE_HEADERS.map((header) => (
                  <th
                    key={header}
                    className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap ${header === "ACTION" ? "text-right pr-5" : ""
                      }`}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-[13px] text-slate-700">
              {loading ? (
                <tr>
                  <td
                    colSpan={TABLE_HEADERS.length}
                    className="py-12 text-center text-slate-500 text-[13.5px]"
                  >
                    Loading sub-admin accounts...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td
                    colSpan={TABLE_HEADERS.length}
                    className="py-12 text-center text-[13.5px]"
                  >
                    <p className="text-rose-600 mb-3">{error}</p>
                    <button
                      type="button"
                      onClick={retryFetch}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium transition cursor-pointer"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : admins.length === 0 ? (
                <tr>
                  <td
                    colSpan={TABLE_HEADERS.length}
                    className="py-12 text-center text-slate-400 text-[13.5px]"
                  >
                    No sub-admins found matching your filters.
                  </td>
                </tr>
              ) : (
                admins.map((admin, index) => (
                  <SubAdminRow
                    key={admin.id}
                    admin={admin}
                    serialNo={(currentPage - 1) * rowsPerPage + index + 1}
                    onView={(row) => {
                      openViewModal(row);
                      openRouteId(row?.id);
                    }}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-[#FAFBFD] text-[12.5px] text-slate-500">
          Use the View action to edit account details, account status and page
          permissions.
        </div>

        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          rowsPerPage={rowsPerPage}
          pageSizeOptions={[10, 25, 50, 100]}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={handleRowsPerPageChange}
        />
      </div>

      {/* CREATE / VIEW & EDIT SUB ADMIN MODAL */}
      {modalState.open && (
        <CreateSubAdminModal
          key={
            modalState.selectedAdmin
              ? `edit-${modalState.selectedAdmin.id}`
              : "create"
          }
          isOpen={modalState.open}
          mode={modalState.mode}
          initialData={modalState.selectedAdmin}
          roles={roles}
          rolesLoading={rolesLoading}
          onClose={() => {
            closeModal();
            closeRouteId();
          }}
          onSave={handleSave}
          onDelete={(row) => setPendingDeleteAdmin(row)}
          onRequestEdit={openEditModal}
          onCancelEdit={handleCancelEdit}
        />
      )}
      <ConfirmModal
        isOpen={Boolean(pendingEditAdmin)}
        onClose={() => setPendingEditAdmin(null)}
        onConfirm={handleConfirmEditAdmin}
        variant="primary"
        title="Edit Sub Admin Account"
        message={
          pendingEditAdmin
            ? `Are you sure you want to edit ${pendingEditAdmin.name || pendingEditAdmin.email || "this sub-admin"}?`
            : ""
        }
        confirmLabel="Yes, Edit"
      />
      <ConfirmModal
        isOpen={Boolean(pendingDeleteAdmin)}
        onClose={() => setPendingDeleteAdmin(null)}
        onConfirm={handleConfirmDeleteAdmin}
        isLoading={isDeleting}
        variant="danger"
        title="Delete Sub Admin Account"
        message={
          pendingDeleteAdmin
            ? `Are you sure you want to delete ${pendingDeleteAdmin.name || pendingDeleteAdmin.email || "this sub-admin"}? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
      />
    </div>
  );
}
