import AdminStatsGrid from '../../../../components/admin/common/AdminStatsGrid';

export default function StatsOverview({ stats }) {
  const cards = [
    {
      title: 'Total Recruiter Accounts',
      value: stats?.total ?? 10,
      tone: 'primary',
    },
    {
      title: 'Created Today',
      value: stats?.createdToday ?? 2,
      tone: 'warning',
    },
    {
      title: 'Created This Month',
      value: stats?.createdThisMonth ?? 6,
      tone: 'success',
    },
    {
      title: 'Created This Year',
      value: stats?.createdThisYear ?? 10,
      tone: 'indigo',
    },
  ];

  return (
    <AdminStatsGrid
      stats={cards}
      columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      className="mb-6 sm:gap-5"
    />
  );
}
