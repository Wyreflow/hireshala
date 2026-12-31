import { useState, useEffect, useCallback } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import PaymentStatsCards from "./components/PaymentStatsCards";
import PaymentTable from "./components/PaymentTable";
import CollectionAnalytics from "./components/CollectionAnalytics";
import { getPaymentStats } from "../../../services/admin/payment-management";
import { EMPTY_KPI_STATS } from "./data/paymentHelpers";
import { useAutoSync } from "../../../hooks/useAutoSync";

const PaymentManagement = () => {
  const [selectedService, setSelectedService] = useState("All");
  const [refreshTick, setRefreshTick] = useState(0);

  const requestKey = `${selectedService}`;
  const [statsState, setStatsState] = useState({
    key: "",
    stats: EMPTY_KPI_STATS,
    error: "",
  });

  useEffect(() => {
    let active = true;
    const run = async () => {
      const res = await getPaymentStats({ service: selectedService });
      if (!active) return;
      const data = res?.data?.data;
      if (res?.success && data) {
        setStatsState({
          key: requestKey,
          stats: {
            totalCollected: data.totalCollected || "₹0",
            successfulPayments: data.successfulPayments ?? "0",
            todaysCollection: data.todaysCollection || "₹0",
            thisMonth: data.thisMonth || "₹0",
          },
          error: "",
        });
      } else {
        setStatsState({
          key: requestKey,
          stats: EMPTY_KPI_STATS,
          error: res?.message || "Failed to load payment statistics.",
        });
      }
    };

    void run();

    return () => {
      active = false;
    };
  }, [selectedService, refreshTick, requestKey]);

  const statsLoading = statsState.key !== requestKey;
  const statsError = statsLoading ? "" : statsState.error;

  const handleRefreshAll = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useAutoSync(handleRefreshAll, { enabled: true, intervalMs: 30000 });

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif]">
      {statsError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statsError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Top 4 KPI Summary Stat Cards with Service Filter Pills on top */}
      <PaymentStatsCards
        stats={statsState.stats}
        isLoading={statsLoading}
        selectedService={selectedService}
        onSelectService={setSelectedService}
      />

      {/* Main Payment Tracker Table (synced with selectedService) */}
      <PaymentTable
        selectedService={selectedService}
        onServiceChange={setSelectedService}
        hidePills={true}
        refreshKey={refreshTick}
      />

      {/* Collection Analytics Section */}
      <CollectionAnalytics
        selectedService={selectedService}
        onServiceChange={setSelectedService}
        refreshKey={refreshTick}
      />
    </div>
  );
};

export default PaymentManagement;
