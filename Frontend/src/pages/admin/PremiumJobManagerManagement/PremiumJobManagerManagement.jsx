import { useState, useMemo, useCallback, useEffect, lazy, Suspense } from "react";
import { Plus, RotateCcw, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { AdminPageHeader, exportToCsv } from "../../../components/admin/common";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";

import managerManagementService from "../../../services/admin/managerManagementService";
import ManagerStatsCards from "./components/ManagerStatsCards";
import ManagerAccountsTable from "./components/ManagerAccountsTable";
import HrAccountsTable from "./components/HrAccountsTable";

const AddManagerModal = lazy(() => import("./components/AddManagerModal"));
const EditManagerModal = lazy(() => import("./components/EditManagerModal"));
const ViewManagerModal = lazy(() => import("./components/ViewManagerModal"));
const AssignManagerModal = lazy(() => import("./components/AssignManagerModal"));
const RemoveAssignmentModal = lazy(() => import("./components/RemoveAssignmentModal"));
const ViewHrModal = lazy(() => import("./components/ViewHrModal"));

/**
 * Manager Control Page for Admin Portal
 * Direct pixel-accurate replica of the Manager Accounts & HR Accounts control center
 */
export default function ManagerControl() {
  const [managers, setManagers] = useState([]);
  const [hrAccounts, setHrAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Modals state
  const [isAddManagerOpen, setIsAddManagerOpen] = useState(false);
  const [editingManager, setEditingManager] = useState(null);
  const [viewingManager, setViewingManager] = useState(null);
  const [assigningHr, setAssigningHr] = useState(null);
  const [removingHr, setRemovingHr] = useState(null);
  const [viewingHr, setViewingHr] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId("premium-job-manager-management");

  // Fetch real-time data from APIs
  const fetchData = useCallback(async (isSilent = false) => {
    if (isSilent) { setIsRefreshing(true); }

    try {
      const [managersData, hrData] = await Promise.all([
        managerManagementService.getManagers().catch((err) => {
          console.warn("Could not fetch managers:", err?.message);
          return [];
        }),
        managerManagementService.getManagedHrAccounts().catch((err) => {
          console.warn("Could not fetch HR accounts:", err?.message);
          return [];
        }),
      ]);

      setManagers(Array.isArray(managersData) ? managersData : []);
      setHrAccounts(Array.isArray(hrData) ? hrData : []);
    } catch (err) {
      console.error("Failed to load manager management data:", err);
      toast.error("Failed to load real-time portal data");
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchData();
  }, [fetchData]);

  // Dynamic KPI Counts
  const stats = useMemo(() => {
    const totalManagers = managers.length;
    const activeManagers = managers.filter(
      (m) => m.status === "Active" || m.status === "active"
    ).length;
    const assignedHrs = hrAccounts.filter((h) => Boolean(h.assignedManagerId)).length;
    const unassignedHrs = hrAccounts.filter((h) => !h.assignedManagerId).length;

    return {
      totalManagers,
      activeManagers,
      assignedHrs,
      unassignedHrs,
    };
  }, [managers, hrAccounts]);

  // Handler: Add new manager
  const handleAddManager = useCallback(async (newMgrData) => {
    try {
      const created = await managerManagementService.createManager(newMgrData);
      setManagers((prev) => [created, ...prev]);
      toast.success(
        `Manager account ${created.name || created.fullName || "created"} successfully!`
      );
      await fetchData(true);
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || "Failed to create manager account";
      toast.error(msg);
      throw err;
    }
  }, [fetchData]);

  // Handler: Update manager
  const handleUpdateManager = useCallback(async (updatedMgr) => {
    try {
      const targetId = updatedMgr._id || updatedMgr.id;
      const updated = await managerManagementService.updateManager(targetId, updatedMgr);
      setManagers((prev) =>
        prev.map((m) =>
          m.id === updated.id || m._id === updated._id ? { ...m, ...updated } : m
        )
      );
    // Also sync manager name in HR accounts if name changed
      setHrAccounts((prev) =>
        prev.map((h) =>
          h.assignedManagerId === updated.id || h.assignedManagerId === updated._id
            ? { ...h, assignedManagerName: updated.name || updated.fullName }
            : h
        )
      );
      toast.success(`Manager ${updated.name || updated.fullName} updated successfully!`);
      await fetchData(true);
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || "Failed to update manager";
      toast.error(msg);
      throw err;
    }
  }, [fetchData]);

  // Handler: Block/Unblock manager
  const handleBlockManager = useCallback(async (mgr) => {
    try {
      const targetId = mgr._id || mgr.id;
      const currentActive = mgr.status === "Active" || mgr.status === "active";
      const targetStatus = currentActive ? "inactive" : "active";
      const res = await managerManagementService.toggleManagerStatus(targetId, targetStatus);
      const newStatus =
        res?.status || (targetStatus === "active" ? "Active" : "Inactive");

      setManagers((prev) =>
        prev.map((m) =>
          m.id === mgr.id || m._id === mgr._id ? { ...m, status: newStatus } : m
        )
      );
      setViewingManager((prev) =>
        prev && (prev.id === mgr.id || prev._id === mgr._id)
          ? { ...prev, status: newStatus }
          : prev
      );
      toast.success(`Manager ${mgr.name || mgr.fullName} marked as ${newStatus}!`);
      await fetchData(true);
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || "Failed to update manager status";
      toast.error(msg);
    }
  }, [fetchData]);

  // Handler: Delete manager
  const handleDeleteManager = useCallback(async (mgr) => {
    try {
      const targetId = mgr._id || mgr.id;
      await managerManagementService.deleteManager(targetId);

      setManagers((prev) =>
        prev.filter((m) => m.id !== mgr.id && m._id !== mgr._id)
      );
      setHrAccounts((prev) =>
        prev.map((h) =>
          h.assignedManagerId === mgr.id || h.assignedManagerId === mgr._id
            ? {
                ...h,
                assignedManagerId: null,
                assignedManagerName: null,
                assignedManagerMongoId: null,
              }
            : h
        )
      );
      setViewingManager(null);
      toast.success(`Manager account ${mgr.name || mgr.fullName} deleted permanently.`);
      await fetchData(true);
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || "Failed to delete manager";
      toast.error(msg);
    }
  }, [fetchData]);

  // Handler: Assign or Change Manager
  const handleSaveAssignment = useCallback(async (hrAccount, managerId, managerName) => {
    try {
      const hrTargetId = hrAccount.recruiterId || hrAccount._id || hrAccount.id;
      await managerManagementService.assignManagerToHr(hrTargetId, managerId);

      setHrAccounts((prev) =>
        prev.map((h) =>
          h.recruiterId === hrTargetId || h.id === hrTargetId || h._id === hrTargetId
            ? {
                ...h,
                assignedManagerId: managerId,
                assignedManagerName: managerName,
              }
            : h
        )
      );
      toast.success(`Assigned ${managerName} as manager for this HR account!`);
      await fetchData(true);
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || "Failed to assign manager";
      toast.error(msg);
      throw err;
    }
  }, [fetchData]);

  // Handler: Remove Manager Assignment (moves HR to Unassigned)
  const handleConfirmRemoveAssignment = useCallback(async (hrAccount) => {
    try {
      const hrTargetId = hrAccount.recruiterId || hrAccount._id || hrAccount.id;
      const previousManager = hrAccount.assignedManagerName || "manager";
      await managerManagementService.unassignManagerFromHr(hrTargetId);

      setHrAccounts((prev) =>
        prev.map((h) =>
          h.recruiterId === hrTargetId || h.id === hrTargetId || h._id === hrTargetId
            ? {
                ...h,
                assignedManagerId: null,
                assignedManagerName: null,
                assignedManagerMongoId: null,
              }
            : h
        )
      );
      toast.success(
        `Removed ${hrAccount.name} from ${previousManager}. Now unassigned.`
      );
      await fetchData(true);
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || "Failed to remove assignment";
      toast.error(msg);
      throw err;
    }
  }, [fetchData]);

  const handleExportManagers = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!managers.length) {
      toast.error("No managers to export");
      return;
    }
    const headers = ["S.No", "Manager ID", "Full Name", "Email", "Mobile", "Status", "Assigned HRs", "Created Date"];
    const rows = managers.map((m, idx) => [
      idx + 1,
      m.id || m.managerID || "",
      m.name || m.fullName || "",
      m.email || "",
      m.mobile || m.mobileNumber || "",
      m.status || (m.isActive !== false ? "Active" : "Inactive"),
      m.assignedHrCount ?? (m.assignedHrs ? m.assignedHrs.length : 0),
      m.createdAt || "",
    ]);
    exportToCsv("manager-accounts", headers, rows);
    toast.success("Manager accounts exported successfully");
  }, [managers]);

  const handleExportHrs = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!hrAccounts.length) {
      toast.error("No HR Recruiters to export");
      return;
    }
    const headers = ["S.No", "HR ID", "Recruiter Name", "Company Name", "Email", "Assigned Manager", "Jobs Posted", "Status"];
    const rows = hrAccounts.map((h, idx) => [
      idx + 1,
      h.hrId || h.id || "",
      h.recruiterName || h.name || "",
      h.companyName || "",
      h.email || "",
      h.assignedManagerName || "Unassigned",
      h.totalJobsPosted ?? (Array.isArray(h.postedJobs) ? h.postedJobs.length : 0),
      h.status || "Active",
    ]);
    exportToCsv("hr-recruiter-accounts", headers, rows);
    toast.success("HR accounts exported successfully");
  }, [hrAccounts]);

  return (
    <div className="w-full space-y-6 sm:space-y-8 pb-12 font-['Inter',sans-serif]">
      {/* 1. TOP HEADER & ADD MANAGER ACTION */}
      <AdminPageHeader
        variant="plain"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { void fetchData(true); }}
              disabled={isRefreshing || loading}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm shadow-2xs transition-all cursor-pointer disabled:opacity-50"
              title="Refresh real-time data"
            >
              <RotateCcw
                size={15}
                className={isRefreshing ? "animate-spin text-blue-600" : "text-slate-500"}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddManagerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <Plus size={16} />
              <span>Add Manager Account</span>
            </button>
          </div>
        }
      />

      {/* 2. 4 TOP KPI CARDS */}
      <ManagerStatsCards
        totalManagers={stats.totalManagers}
        activeManagers={stats.activeManagers}
        assignedHrs={stats.assignedHrs}
        unassignedHrs={stats.unassignedHrs}
      />

      {loading ? (
        <div className="w-full bg-white rounded-xl border border-slate-200/90 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 size={28} className="animate-spin text-blue-600" />
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Synchronizing live manager and HR accounts...
          </p>
        </div>
      ) : (
        <>
          {/* 3. MANAGER ACCOUNTS TABLE */}
          <ManagerAccountsTable
            managers={managers}
            hrAccounts={hrAccounts}
            onViewManager={(mgr) => {
              setViewingManager(mgr);
              openRouteId(mgr?.id || mgr?._id || mgr?.managerID);
            }}
            onEditManager={(mgr) => setEditingManager(mgr)}
            onExport={handleExportManagers}
          />

          {/* 4. HR ACCOUNTS SECTION */}
          <HrAccountsTable
            hrAccounts={hrAccounts}
            managers={managers}
            onViewHr={(hr) => {
              setViewingHr(hr);
              openRouteId(hr?.recruiterId || hr?.id || hr?._id);
            }}
            onChangeManager={(hr) => setAssigningHr(hr)}
            onAssignManager={(hr) => setAssigningHr(hr)}
            onRemoveAssignment={(hr) => setRemovingHr(hr)}
            onExport={handleExportHrs}
          />
        </>
      )}

      {/* 5. MODALS MATCHING SCREENSHOTS */}
      {/* Modal 1: Add Manager */}
      {isAddManagerOpen && (
        <Suspense fallback={null}>
          <AddManagerModal
            isOpen={isAddManagerOpen}
            onClose={() => setIsAddManagerOpen(false)}
            onAddManager={handleAddManager}
          />
        </Suspense>
      )}

      {/* Modal 2: Edit Manager Account (Screenshot 2) */}
      {Boolean(editingManager) && (
        <Suspense fallback={null}>
          <EditManagerModal
            isOpen={Boolean(editingManager)}
            manager={editingManager}
            onClose={() => setEditingManager(null)}
            onUpdateManager={handleUpdateManager}
          />
        </Suspense>
      )}

      {/* Modal 3: Manager Account Details (Screenshot 1) */}
      {Boolean(viewingManager) && (
        <Suspense fallback={null}>
          <ViewManagerModal
            isOpen={Boolean(viewingManager)}
            manager={viewingManager}
            hrAccounts={hrAccounts}
            onClose={() => {
              setViewingManager(null);
              closeRouteId();
            }}
            onEditManager={(mgr) => setEditingManager(mgr)}
            onBlockManager={handleBlockManager}
            onDeleteManager={handleDeleteManager}
            onViewHr={(hr) => {
              setViewingManager(null);
              setViewingHr(hr);
              openRouteId(hr?.recruiterId || hr?.id || hr?._id);
            }}
          />
        </Suspense>
      )}

      {/* Modal 4: Manage HR Assignment (Screenshot 5) */}
      {Boolean(assigningHr) && (
        <Suspense fallback={null}>
          <AssignManagerModal
            isOpen={Boolean(assigningHr)}
            hrAccount={assigningHr}
            managers={managers}
            onClose={() => setAssigningHr(null)}
            onSaveAssignment={handleSaveAssignment}
          />
        </Suspense>
      )}

      {/* Modal 5: Remove Manager Assignment (Screenshot 4) */}
      {Boolean(removingHr) && (
        <Suspense fallback={null}>
          <RemoveAssignmentModal
            isOpen={Boolean(removingHr)}
            hrAccount={removingHr}
            onClose={() => setRemovingHr(null)}
            onConfirmRemove={handleConfirmRemoveAssignment}
          />
        </Suspense>
      )}

      {/* Modal 6: Recruiter Details (Screenshot 3) */}
      {Boolean(viewingHr) && (
        <Suspense fallback={null}>
          <ViewHrModal
            isOpen={Boolean(viewingHr)}
            hrAccount={viewingHr}
            onClose={() => {
              setViewingHr(null);
              closeRouteId();
            }}
            onManageAssignment={(hr) => setAssigningHr(hr)}
          />
        </Suspense>
      )}
    </div>
  );
}
