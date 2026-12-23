import { memo, useCallback, useEffect, useRef, useState } from "react";
import { getMasterAdminDashboard } from "../../../services/admin/admin-dashboard";
import { createEmptyMasterDashboardData } from "./data/masterDashboardData";
import OverviewAndRevenueSection from "./components/OverviewAndRevenueSection";
import JobsVacanciesUsersSection from "./components/JobsVacanciesUsersSection";
import LiveVacanciesSection from "./components/LiveVacanciesSection";
import CandidateActivitySection from "./components/CandidateActivitySection";
import EnquiryManagementSection from "./components/EnquiryManagementSection";
import PendingActionsSection from "./components/PendingActionsSection";
import OperationsMonitoringSection from "./components/OperationsMonitoringSection";

const Dashboard = () => {
  const [dashboardData, setDashboardData] = useState(null);
  const [error, setError] = useState("");
  const [modelMonth, setModelMonth] = useState("ALL_MONTHS");
  const [modelDate, setModelDate] = useState("");
  const requestIdRef = useRef(0);

  const fetchAndApply = useCallback(async ({ month, date }) => {
    const reqId = ++requestIdRef.current;
    const res = await getMasterAdminDashboard({ month, date });
    if (reqId !== requestIdRef.current) return;

    if (res?.success && res.data) {
      setDashboardData(res.data);
      setError("");
    } else {
      setError(res?.message || "Failed to load dashboard data.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    const reqId = ++requestIdRef.current;
    getMasterAdminDashboard({ month: "ALL_MONTHS", date: "" })
      .then((res) => {
        if (!active || reqId !== requestIdRef.current) return;
        if (res?.success && res.data) {
          setDashboardData(res.data);
          setError("");
        } else {
          setError(res?.message || "Failed to load dashboard data.");
        }
      })
      .catch(() => {
        if (!active || reqId !== requestIdRef.current) return;
        setError("Failed to load dashboard data.");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleModelMonthChange = useCallback(
    (nextMonth) => {
      setModelMonth(nextMonth);
      setModelDate("");
      fetchAndApply({ month: nextMonth, date: "" });
    },
    [fetchAndApply]
  );

  const handleModelDateChange = useCallback(
    (nextDate) => {
      setModelDate(nextDate);
      if (nextDate) {
        setModelMonth("ALL_MONTHS");
      }
      fetchAndApply({ month: nextDate ? "ALL_MONTHS" : modelMonth, date: nextDate });
    },
    [modelMonth, fetchAndApply]
  );

  const handleResetModelFilters = useCallback(() => {
    setModelMonth("ALL_MONTHS");
    setModelDate("");
    fetchAndApply({ month: "ALL_MONTHS", date: "" });
  }, [fetchAndApply]);

  const handleRetry = useCallback(() => {
    fetchAndApply({ month: modelMonth, date: modelDate });
  }, [modelMonth, modelDate, fetchAndApply]);

  const data = dashboardData || createEmptyMasterDashboardData();

  return (
    <div className="space-y-8 pb-4 text-slate-800 font-['Inter',sans-serif] antialiased">
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 transition cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <OverviewAndRevenueSection
        overview={data.overview}
        enquirySection={<EnquiryManagementSection data={data.enquiryManagement} />}
        modelWiseBusiness={data.modelWiseBusiness}
        revenueAnalysis={data.revenueAnalysis}
        availableMonths={data.availableMonths}
        modelMonth={modelMonth}
        modelDate={modelDate}
        onModelMonthChange={handleModelMonthChange}
        onModelDateChange={handleModelDateChange}
        onResetModelFilters={handleResetModelFilters}
      />
      <JobsVacanciesUsersSection data={data.jobsAndInternships} />
      <LiveVacanciesSection data={data.liveVacancies} />
      <CandidateActivitySection data={data.candidateActivity} />
      <PendingActionsSection data={data.pendingActions} />
      <OperationsMonitoringSection />
    </div>
  );
};

export default memo(Dashboard);
