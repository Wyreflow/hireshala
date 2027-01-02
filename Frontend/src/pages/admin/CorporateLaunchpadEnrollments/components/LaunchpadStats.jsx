import { memo } from "react";
import AdminStatsGrid, { AdminStatCard } from "../../../../components/admin/common/AdminStatsGrid";

export const LaunchpadStatCard = memo(function LaunchpadStatCard({
  label,
  sublabel,
  value,
  isActive = false,
  onClick,
}) {
  return (
    <AdminStatCard
      label={label}
      subtext={sublabel}
      value={value}
      isActive={isActive}
      onClick={onClick}
    />
  );
});

export default memo(function LaunchpadStats({
  stats = {},
  activeStatus = "All",
  onSelectStatus,
}) {
  const cards = [
    { id: "All", label: "All", value: stats.all ?? 0 },
    {
      id: "Registration Completed",
      label: "Registration Completed",
      value: stats.registrationCompleted ?? 0,
    },
    {
      id: "Approved / Payment Pending",
      label: "Approved / Payment Pending",
      value: stats.paymentPending ?? 0,
    },
    {
      id: "Payment Completed / Onboarding Pending",
      label: "Payment Completed / Onboarding Pending",
      value: stats.onboardingPending ?? 0,
    },
    { id: "Onboarded", label: "Onboarded", value: stats.onboarded ?? 0 },
    {
      id: "Rejected / Refund Pending",
      label: "Rejected / Refund Pending",
      value: stats.rejected ?? 0,
    },
    { id: "Refunded", label: "Refunded", value: stats.refunded ?? 0 },
  ];

  return (
    <AdminStatsGrid
      stats={cards}
      columns="grid-cols-2 sm:grid-cols-4 xl:grid-cols-7"
      className="mb-6 gap-3"
      activeCardId={activeStatus}
      onCardClick={(item) => onSelectStatus && onSelectStatus(item.id)}
    />
  );
});
