import { memo, useCallback, useEffect, useRef, useState } from "react";
import { getMasterAdminDashboard } from "../../../services/admin/admin-dashboard";
import { createEmptyMasterDashboardData } from "./data/masterDashboardData";
import PortalTrafficSection from "./components/PortalTrafficSection";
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
  const [trafficStartDate, setTrafficStartDate] = useState("");
  const [trafficEndDate, setTrafficEndDate] = useState("");
  const requestIdRef = useRef(0);

  const fetchAndApply = useCallback(async ({ month, date, startDate, endDate }) => {
    const reqId = ++requestIdRef.current;
    const params = { month, date };
    if (startDate) params.trafficStartDate = startDate;
    if (endDate) params.trafficEndDate = endDate;
    const res = await getMasterAdminDashboard(params);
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
      fetchAndApply({
        month: nextMonth,
        date: "",
        startDate: trafficStartDate,
        endDate: trafficEndDate,
      });
    },
    [fetchAndApply, trafficStartDate, trafficEndDate]
  );

  const handleModelDateChange = useCallback(
    (nextDate) => {
      setModelDate(nextDate);
      if (nextDate) {
        setModelMonth("ALL_MONTHS");
      }
      fetchAndApply({
        month: nextDate ? "ALL_MONTHS" : modelMonth,
        date: nextDate,
        startDate: trafficStartDate,
        endDate: trafficEndDate,
      });
    },
    [modelMonth, fetchAndApply, trafficStartDate, trafficEndDate]
  );

  const handleResetModelFilters = useCallback(() => {
    setModelMonth("ALL_MONTHS");
    setModelDate("");
    fetchAndApply({
      month: "ALL_MONTHS",
      date: "",
      startDate: trafficStartDate,
      endDate: trafficEndDate,
    });
  }, [fetchAndApply, trafficStartDate, trafficEndDate]);

  const handleTrafficDateChange = useCallback(
    (nextStart, nextEnd) => {
      setTrafficStartDate(nextStart);
      setTrafficEndDate(nextEnd);
      fetchAndApply({
        month: modelMonth,
        date: modelDate,
        startDate: nextStart,
        endDate: nextEnd,
      });
    },
    [fetchAndApply, modelMonth, modelDate]
  );

  const handleResetTrafficDates = useCallback(() => {
    setTrafficStartDate("");
    setTrafficEndDate("");
    fetchAndApply({
      month: modelMonth,
      date: modelDate,
      startDate: "",
      endDate: "",
    });
  }, [fetchAndApply, modelMonth, modelDate]);

  const handleRetry = useCallback(() => {
    fetchAndApply({
      month: modelMonth,
      date: modelDate,
      startDate: trafficStartDate,
      endDate: trafficEndDate,
    });
  }, [modelMonth, modelDate, trafficStartDate, trafficEndDate, fetchAndApply]);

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

      <PortalTrafficSection
        data={data.portalTraffic}
        startDate={trafficStartDate}
        endDate={trafficEndDate}
        onDateRangeChange={handleTrafficDateChange}
        onResetDates={handleResetTrafficDates}
      />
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
