import AdminStatsGrid from "../../../../components/admin/common/AdminStatsGrid";

export default function CompanyLogoStatsCards({
  totalCompanies = 0,
  visibleCompanies = 0,
  hiddenCompanies = 0,
}) {
  const cards = [
    {
      id: "total",
      label: "Total Companies",
      value: totalCompanies,
      valColor: "text-blue-600",
    },
    {
      id: "visible",
      label: "Visible on Website",
      value: visibleCompanies,
      valColor: "text-emerald-600",
    },
    {
      id: "hidden",
      label: "Hidden Companies",
      value: hiddenCompanies,
      valColor: "text-amber-500",
    },
  ];

  return (
    <AdminStatsGrid
      stats={cards}
      columns="grid-cols-1 md:grid-cols-3"
      className="mb-6 sm:gap-5"
    />
  );
}
