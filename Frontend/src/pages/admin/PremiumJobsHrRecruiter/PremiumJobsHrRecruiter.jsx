import { useState, useMemo, useCallback, useEffect, lazy, Suspense } from "react";
import toast from "react-hot-toast";
import ManagedHiringHeader from "./components/ManagedHiringHeader";
import ManagedHiringKpiCards from "./components/ManagedHiringKpiCards";
import PerformanceAndLeaderboard from "./components/PerformanceAndLeaderboard";
import HrAccountListTable from "./components/HrAccountListTable";
import PaidActivityTable from "./components/PaidActivityTable";
import IndividualHrTracker from "./components/IndividualHrTracker";

const CreateHrAccountView = lazy(() => import("./components/CreateHrAccountView"));
const EditHrModal = lazy(() => import("./components/EditHrModal"));
const ViewHrModal = lazy(() => import("./components/ViewHrModal"));
const DeleteHrModal = lazy(() => import("./components/DeleteHrModal"));
import {
  getStoredHrAccounts,
  saveStoredHrAccounts,
} from "../../../utils/helper/managedHiringAccounts";
import { exportToCsv } from "../../../components/admin/common";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import { formatHrId } from "../../../utils/helper/adminMapperUtils";
import API from "../../../utils/api";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

export default function ManagedHiring() {
  const [hrAccounts, setHrAccounts] = useState(() =>
    getStoredHrAccounts([])
  );
  const [paidActivity, setPaidActivity] = useState([]);

  const [isLoading, setIsLoading] = useState(true);

  const fetchAccounts = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoading(true);
    try {
      const token = tokenStorage.getToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const [accountsRes, activityRes] = await Promise.allSettled([
        API.get("/admin/recruiter-management/managed-hr/accounts", { headers }),
        API.get("/admin/recruiter-management/managed-hr/activity", { headers }),
      ]);

      if (
        accountsRes.status === "fulfilled" &&
        accountsRes.value?.data?.success &&
        Array.isArray(accountsRes.value.data.data)
      ) {
        setHrAccounts(accountsRes.value.data.data);
        saveStoredHrAccounts(accountsRes.value.data.data);
      }

      if (
        activityRes.status === "fulfilled" &&
        activityRes.value?.data?.success &&
        Array.isArray(activityRes.value.data.data)
      ) {
        setPaidActivity(activityRes.value.data.data);
      } else {
        setPaidActivity([]);
      }
    } catch (err) {
      console.warn("Backend managed-hr accounts fetch error:", err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        return fetchAccounts(false);
      }
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAccounts]);

  // View mode: 'list' (main dashboard) or 'create' (Create HR Account page, Screenshot 5)
  const [viewMode, setViewMode] = useState("list");

  // Modal states
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingHr, setEditingHr] = useState(null);
  const [pendingEditHr, setPendingEditHr] = useState(null);

  const [isViewOpen, setIsViewOpen] = useState(false);
  const [viewingHr, setViewingHr] = useState(null);
  const { openRouteId, closeRouteId } = useRouteModalId("premium-jobs-hr-recruiter");

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingHr, setDeletingHr] = useState(null);

  // KPI card metrics matching real live HR accounts data
  const kpiMetrics = useMemo(() => {
    const total = hrAccounts.length;
    const active = hrAccounts.filter((h) => h.status === "Active").length;
    const today = hrAccounts.reduce((acc, h) => acc + (Number(h.today) || 0), 0);
    const month = hrAccounts.reduce((acc, h) => acc + (Number(h.thisMonth) || 0), 0);
    const year = hrAccounts.reduce((acc, h) => acc + (Number(h.thisYear) || 0), 0);
    const monthAmount = (month * 299).toLocaleString("en-IN");
    const yearAmount = (year * 299).toLocaleString("en-IN");

    return {
      totalHr: total,
      activeHr: active,
      paidApplicationsToday: today,
      paidApplicationsMonth: month,
      paidApplicationsYear: year,
      monthCollected: `₹${monthAmount}`,
      yearCollected: `₹${yearAmount}`,
    };
  }, [hrAccounts]);

  // Open Create HR Account Page (Screenshot 5)
  const handleOpenAdd = useCallback(() => {
    setViewMode("create");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // Back to main list from Create HR Account Page
  const handleBackToList = useCallback(() => {
    setViewMode("list");
  }, []);

  // Open Edit modal (Screenshot 4)
  const handleOpenEdit = useCallback((hr) => {
    setPendingEditHr(hr);
  }, []);

  const handleConfirmEditHr = useCallback(() => {
    if (!pendingEditHr) return;
    setEditingHr(pendingEditHr);
    setIsEditOpen(true);
    setPendingEditHr(null);
  }, [pendingEditHr]);

  // Open View modal
  const handleOpenView = useCallback((hr) => {
    setViewingHr(hr);
    setIsViewOpen(true);
    openRouteId(hr?.recruiterId || hr?.id || hr?._id);
  }, [openRouteId]);

  // Open Delete modal
  const handleOpenDelete = useCallback((hr) => {
    setDeletingHr(hr);
    setIsDeleteOpen(true);
  }, []);

  // Save (Create or Update) HR
  const handleSaveHr = useCallback(async (savedRecord) => {
    try {
      const token = tokenStorage.getToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const targetId =
        savedRecord.recruiterId ||
        (savedRecord.id && !savedRecord.id.startsWith("hr_") ? savedRecord.id : null);

      if (targetId) {
        const res = await API.put(
          `/admin/recruiter-management/managed-hr/accounts/${targetId}`,
          savedRecord,
          { headers }
        );
        if (res.data?.success && res.data?.data) {
          const updated = res.data.data;
          setHrAccounts((prev) => {
            const next = prev.map((h) =>
              h.id === savedRecord.id || h.recruiterId === targetId ? updated : h
            );
            saveStoredHrAccounts(next);
            return next;
          });
          toast.success("HR Account updated successfully!");
          fetchAccounts(); // Refresh from DB
          return updated;
        }
      } else {
        const res = await API.post(
          "/admin/recruiter-management/managed-hr/accounts",
          savedRecord,
          { headers }
        );
        if (res.data?.success && res.data?.data) {
          const created = res.data.data;
          setHrAccounts((prev) => {
            const next = [
              created,
              ...prev.filter(
                (h) => h.id !== savedRecord.id && h.email !== savedRecord.email
              ),
            ];
            saveStoredHrAccounts(next);
            return next;
          });
          toast.success("HR Account created and saved to database!");
          fetchAccounts(); // Refresh from DB
          return created;
        }
      }
    } catch (err) {
      const errMsg =
        err?.response?.data?.message || err?.message || "Failed to save HR account to database";
      toast.error(errMsg);
      throw new Error(errMsg, { cause: err });
    }
  }, [fetchAccounts]);

  // Delete HR (supports single id or array of ids)
  const handleDeleteHr = useCallback(async (target) => {
    const idsToDelete = Array.isArray(target)
      ? target.map((item) => (typeof item === "object" ? item.recruiterId || item.id : item))
      : [typeof target === "object" ? target.recruiterId || target.id : target];

    try {
      const token = tokenStorage.getToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const validIds = idsToDelete.filter((id) => id && !id.startsWith("hr_"));
      if (validIds.length > 0) {
        await Promise.all(
          validIds.map((id) =>
            API.delete(`/admin/recruiter-management/managed-hr/accounts/${id}`, { headers })
          )
        );
      }

      setHrAccounts((prev) => {
        const next = prev.filter(
          (h) => !idsToDelete.includes(h.id) && !idsToDelete.includes(h.recruiterId)
        );
        saveStoredHrAccounts(next);
        return next;
      });
      toast.success("HR Account(s) deleted permanently from database!");
      fetchAccounts();
    } catch (err) {
      const errMsg =
        err?.response?.data?.message || err?.message || "Failed to delete HR account";
      toast.error(errMsg);
      console.warn("Managed HR delete API error:", errMsg);
    }
  }, [fetchAccounts]);

  // Export HR Accounts list as CSV
  const handleExportHrData = useCallback(
    (dataToExport = hrAccounts) => {
      try {
        if (!canCurrentUserExportCsv()) {
          toast.error("Export CSV is not permitted for your account");
          return;
        }
        const headers = [
          "ID",
          "HR Name",
          "Email",
          "Mobile",
          "Status",
          "Today",
          "This Month",
          "This Year",
          "All Time",
          "Categories",
        ];

        const rows = dataToExport.map((h) => [
          formatHrId(h.hrId || h.recruiterId || h._id, { fallback: "" }),
          h.name,
          h.email,
          h.mobile,
          h.status,
          h.today,
          h.thisMonth,
          h.thisYear,
          h.allTime,
          h.categories.join(", "),
        ]);

        exportToCsv(
          `hireshala_hr_accounts_${new Date().toISOString().slice(0, 10)}.csv`,
          headers,
          rows
        );
      } catch (err) {
        console.error("Export HR error:", err);
      }
    },
    [hrAccounts]
  );

  // Export Paid Activity as CSV
  const handleExportPaidActivity = useCallback(
    (dataToExport = paidActivity) => {
      try {
        if (!canCurrentUserExportCsv()) {
          toast.error("Export CSV is not permitted for your account");
          return;
        }
        const headers = [
          "S.No",
          "Transaction ID",
          "Student ID",
          "Student Name",
          "Email ID",
          "Mobile No",
          "Job/Role",
          "Category",
          "Assigned HR",
          "Payment",
          "Date & Time",
          "UPI ID",
          "Payment Method",
          "Interview Status",
        ];

        const rows = dataToExport.map((a) => [
          a.sNo,
          a.txnId,
          a.studentId || a.student_id || a.studentID || a.userId || "",
          a.studentName,
          a.email || a.emailId || a.studentEmail || "",
          a.mobile || a.phone || a.mobileNumber || a.phoneNumber || "",
          a.jobRole,
          a.category,
          a.assignedHr,
          a.formattedPayment,
          a.dateTime,
          a.upiId,
          a.paymentMethod,
          a.interviewStatus || "Pending",
        ]);

        exportToCsv(
          `hireshala_paid_activity_${new Date().toISOString().slice(0, 10)}.csv`,
          headers,
          rows
        );
      } catch (err) {
        console.error("Export Activity error:", err);
      }
    },
    [paidActivity]
  );

  if (viewMode === "create") {
    return (
      <Suspense fallback={null}>
        <CreateHrAccountView
          onBack={handleBackToList}
          onCreateHr={handleSaveHr}
        />
      </Suspense>
    );
  }

  if (isLoading && hrAccounts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[420px] gap-3 font-['Inter',sans-serif]">
        <div className="w-8 h-8 border-2 border-[#005DF6] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-slate-500 font-medium tracking-tight">
          Loading live HR recruiter accounts & performance metrics...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif]">
      {/* 1. Page Header */}
      <ManagedHiringHeader
        onAddHr={handleOpenAdd}
        onExport={() => handleExportHrData()}
      />




      {/* 3. Top KPI Stat Cards (Total HR, Active HR, Today, This Month, This Year) */}
      <ManagedHiringKpiCards
        totalHr={kpiMetrics.totalHr}
        activeHr={kpiMetrics.activeHr}
        paidApplicationsToday={kpiMetrics.paidApplicationsToday}
        paidApplicationsMonth={kpiMetrics.paidApplicationsMonth}
        paidApplicationsYear={kpiMetrics.paidApplicationsYear}
        monthCollected={kpiMetrics.monthCollected}
        yearCollected={kpiMetrics.yearCollected}
      />

      {/* 4. Performance by Category & Rankings / Leaderboard (Exact Image 3 & 4) */}
      <PerformanceAndLeaderboard
        hrAccounts={hrAccounts}
        paidActivity={paidActivity}
      />

      {/* 5. HR Account List Table (Exact Image 2) */}
      <HrAccountListTable
        hrAccounts={hrAccounts}
        onView={handleOpenView}
        onEdit={handleOpenEdit}
        onDelete={handleOpenDelete}
        onExport={handleExportHrData}
      />

      {/* 6. Paid Application Activity Table (Exact Image 5) */}
      <PaidActivityTable
        paidActivity={paidActivity}
        hrAccounts={hrAccounts}
        onExport={handleExportPaidActivity}
      />

      {/* 7. Individual HR Tracker (Bottom Section) */}
      <IndividualHrTracker hrAccounts={hrAccounts} />

      {/* Modals */}
      {isEditOpen && (
        <Suspense fallback={null}>
          <EditHrModal
            isOpen={isEditOpen}
            onClose={() => setIsEditOpen(false)}
            onSave={handleSaveHr}
            onDelete={handleOpenDelete}
            hr={editingHr}
          />
        </Suspense>
      )}

      {isViewOpen && (
        <Suspense fallback={null}>
          <ViewHrModal
            isOpen={isViewOpen}
            onClose={() => {
              setIsViewOpen(false);
              closeRouteId();
            }}
            onDelete={handleOpenDelete}
            hr={viewingHr}
          />
        </Suspense>
      )}

      {isDeleteOpen && (
        <Suspense fallback={null}>
          <DeleteHrModal
            isOpen={isDeleteOpen}
            onClose={() => setIsDeleteOpen(false)}
            onConfirm={handleDeleteHr}
            hr={deletingHr}
          />
        </Suspense>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingEditHr)}
        onClose={() => setPendingEditHr(null)}
        onConfirm={handleConfirmEditHr}
        title="Edit HR Account"
        message={`Are you sure you want to edit ${pendingEditHr?.name || "this HR account"}?`}
        confirmLabel="Yes, Edit"
      />
    </div>
  );
}
