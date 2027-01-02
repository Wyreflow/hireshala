import { memo } from "react";
import AdminStatsGrid from "../../../../components/admin/common/AdminStatsGrid";

const TicketStatsCards = ({ stats, activeStatus = "All", onSelectStatus }) => {
  const handleToggle = (statusValue) => {
    if (!onSelectStatus) return;
    if (activeStatus === statusValue && statusValue !== "All") {
      onSelectStatus("All");
    } else {
      onSelectStatus(statusValue);
    }
  };

  const statItems = [
    {
      id: "total",
      label: "Total Tickets",
      value: stats?.totalTickets ?? 0,
      valueColor: "text-[#2563EB]",
      isActive: !activeStatus || activeStatus === "All",
      onClick: () => handleToggle("All"),
    },
    {
      id: "today",
      label: "Today",
      value: stats?.today ?? 0,
      valueColor: "text-[#0F172A]",
    },
    {
      id: "month",
      label: "This Month",
      value: stats?.thisMonth ?? 0,
      valueColor: "text-[#0F172A]",
    },
    {
      id: "year",
      label: "This Year",
      value: stats?.thisYear ?? 0,
      valueColor: "text-[#0F172A]",
    },
    {
      id: "closed",
      label: "Closed",
      value: stats?.closed ?? 0,
      valueColor: "text-[#059669]",
      isActive: activeStatus === "Closed",
      onClick: () => handleToggle("Closed"),
    },
    {
      id: "pending",
      label: "Pending",
      value: stats?.pending ?? 0,
      valueColor: "text-[#D97706]",
      isActive: activeStatus === "Pending",
      onClick: () => handleToggle("Pending"),
    },
  ];

  return (
    <AdminStatsGrid
      stats={statItems}
      columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
      className="gap-3 sm:gap-4"
    />
  );
};

export default memo(TicketStatsCards);
