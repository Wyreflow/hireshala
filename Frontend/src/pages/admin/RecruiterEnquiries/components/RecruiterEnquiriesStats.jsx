import { memo } from "react";
import AdminStatsGrid from "../../../../components/admin/common/AdminStatsGrid";

const formatCount = (count) => {
  const num = Number(count) || 0;
  return num < 10 ? `0${num}` : `${num}`;
};

const RecruiterEnquiriesStats = ({ stats }) => {
  const statItems = [
    {
      id: "total",
      label: "Total Enquiries",
      value: formatCount(stats?.total),
      valColor: "text-[#0F172A]",
    },
    {
      id: "pending",
      label: "Pending Enquiries",
      value: formatCount(stats?.pending),
      valColor: "text-[#0F172A]",
    },
    {
      id: "resolved",
      label: "Resolved Enquiries",
      value: formatCount(stats?.resolved),
      valColor: "text-[#0F172A]",
    },
  ];

  return (
    <AdminStatsGrid
      stats={statItems}
      columns="grid-cols-1 sm:grid-cols-3"
      className="gap-4"
    />
  );
};

export default memo(RecruiterEnquiriesStats);
