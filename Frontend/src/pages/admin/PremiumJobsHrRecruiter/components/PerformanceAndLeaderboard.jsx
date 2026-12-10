import { memo, useState, useMemo } from "react";
import { Star, Info } from "lucide-react";
import CommonPagination from "../../../../components/admin/common/CommonPagination";

const LEADERBOARD_PAGE_SIZE = 5;

const paginateItems = (items, page) => {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / LEADERBOARD_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * LEADERBOARD_PAGE_SIZE;
  return {
    totalItems,
    totalPages,
    safePage,
    startIndex,
    pageItems: items.slice(startIndex, startIndex + LEADERBOARD_PAGE_SIZE),
  };
};

function LeaderboardPagination({ pagination, onPageChange }) {
  if (pagination.totalItems === 0) return null;
  return (
    <CommonPagination
      currentPage={pagination.safePage}
      totalPages={pagination.totalPages}
      totalItems={pagination.totalItems}
      rowsPerPage={LEADERBOARD_PAGE_SIZE}
      onPageChange={onPageChange}
      showPageSize={false}
      compact
      itemLabel="HRs"
      className="mt-4 !px-0 !pb-0 pt-3 border-t border-slate-100"
    />
  );
}

const PERIOD_OPTIONS = ["Today", "This month", "This year", "All time"];

function PeriodFilterPills({ activePeriod, onSelect }) {
  return (
    <div className="flex items-center gap-1.5 mt-3.5">
      {PERIOD_OPTIONS.map((p) => {
        const isActive = activePeriod === p;
        return (
          <button
            key={p}
            type="button"
            onClick={() => onSelect(p)}
            className={`px-3.5 py-1 rounded-full text-xs transition-all cursor-pointer ${
              isActive
                ? "bg-blue-50/80 text-[#005DF6] font-medium"
                : "text-slate-500 hover:text-slate-700 font-normal"
            }`}
          >
            {p}
          </button>
        );
      })}
    </div>
  );
}

const PerformanceAndLeaderboard = memo(function PerformanceAndLeaderboard({
  hrAccounts = [],
  paidActivity = [],
}) {
  // Independent period states for each card
  const [leaderboardPeriod, setLeaderboardPeriod] = useState("This month");
  const [leaderboardPage, setLeaderboardPage] = useState(1);
  const [summaryPeriod, setSummaryPeriod] = useState("This month");
  const [categoryPeriod, setCategoryPeriod] = useState("This month");
  const [rankingPeriod, setRankingPeriod] = useState("All time");
  const [rankingPage, setRankingPage] = useState(1);

  // Dynamic helper to compute metrics from real hrAccounts and paidActivity
  const getPeriodData = useMemo(() => {
    return (period) => {
      const pLower = String(period || "").toLowerCase();
      const badge =
        period === "This month"
          ? "THIS MONTH"
          : period === "This year"
          ? "THIS YEAR"
          : period === "Today"
          ? "TODAY"
          : "ALL TIME";

      const rankingTitle =
        period === "Today"
          ? "Today's HR Ranking"
          : period === "This month"
          ? "Monthly HR Ranking"
          : period === "This year"
          ? "Yearly HR Ranking"
          : "All-Time HR Ranking";

      // Map HR accounts to period-specific metrics
      const mappedHrs = hrAccounts.map((hr, idx) => {
        const apps =
          pLower === "today"
            ? Number(hr.today) || 0
            : pLower === "this month"
            ? Number(hr.thisMonth) || 0
            : pLower === "this year"
            ? Number(hr.thisYear) || 0
            : Number(hr.allTime) || 0;

        return {
          id: hr.id || hr.recruiterId || hr.hrId || `hr_${idx}`,
          name: hr.name || "HR Recruiter",
          status: hr.status || "Active",
          apps,
          amount: apps * 299,
        };
      });

      // Sort descending by apps
      const sortedHrs = [...mappedHrs].sort((a, b) => b.apps - a.apps);

      // Summary totals
      const totalPaidApps = sortedHrs.reduce((sum, h) => sum + h.apps, 0);
      const activeHrs = sortedHrs.filter((h) => h.status === "Active");
      const activeHrCount = activeHrs.length || sortedHrs.length || 1;
      const avgPerActiveHr = activeHrCount > 0 ? (totalPaidApps / activeHrCount).toFixed(1) : "0.0";

      // Calculate interview metrics from paidActivity
      const interviewCompleted = Array.isArray(paidActivity)
        ? paidActivity.filter((a) => String(a.interviewStatus || "").toLowerCase() === "completed").length
        : 0;
      const interviewPending = Array.isArray(paidActivity)
        ? paidActivity.filter((a) => String(a.interviewStatus || "").toLowerCase() === "pending").length
        : 0;

      // Category breakdown from real postings across hrAccounts filtered by period
      let internshipsCount = 0;
      let fresherCount = 0;
      let experiencedCount = 0;

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const startOfYear = new Date(now.getFullYear(), 0, 1);

      const matchesSelectedPeriod = (jobItem) => {
        if (pLower === "all time") return true;
        const rawDate = jobItem?.createdAt || jobItem?.postedDate || jobItem?.datePosted;
        if (!rawDate) return true;
        const posted = new Date(rawDate);
        if (Number.isNaN(posted.getTime())) return true;
        if (pLower === "today") return posted >= startOfToday;
        if (pLower === "this month") return posted >= startOfMonth;
        if (pLower === "this year") return posted >= startOfYear;
        return true;
      };

      hrAccounts.forEach((hr) => {
        const jobs = Array.isArray(hr.postedJobs) ? hr.postedJobs : [];
        jobs.filter(matchesSelectedPeriod).forEach((j) => {
          const cat = String(j.category || j.title || "").toLowerCase();
          if (cat.includes("intern")) internshipsCount++;
          else if (cat.includes("fresh")) fresherCount++;
          else experiencedCount++;
        });
      });

      const totalCatItems = internshipsCount + fresherCount + experiencedCount;
      const calcPct = (count) =>
        totalCatItems > 0 ? Math.round((count / totalCatItems) * 100) : 0;

      const categories = [
        {
          id: "internships",
          name: "Internships",
          count: internshipsCount,
          percentage: calcPct(internshipsCount),
          amount: `â‚¹${(internshipsCount * 299).toLocaleString("en-IN")}`,
        },
        {
          id: "freshers",
          name: "Fresher jobs",
          count: fresherCount,
          percentage: calcPct(fresherCount),
          amount: `â‚¹${(fresherCount * 299).toLocaleString("en-IN")}`,
        },
        {
          id: "experienced",
          name: "Experienced jobs",
          count: experiencedCount,
          percentage: calcPct(experiencedCount),
          amount: `â‚¹${(experiencedCount * 299).toLocaleString("en-IN")}`,
        },
      ];

      const topHr = sortedHrs[0];
      const topAlert =
        topHr && topHr.apps > 0
          ? `${topHr.name} is leading ${pLower} with ${topHr.apps} paid applications (â‚¹${topHr.amount.toLocaleString("en-IN")}).`
          : `No paid applications recorded for ${pLower} yet.`;

      const leadingCategory = [...categories].sort((a, b) => b.count - a.count)[0];
      const categoryAlert =
        leadingCategory && leadingCategory.count > 0
          ? `${leadingCategory.name} is the most common category for ${pLower}: ${leadingCategory.count} of ${totalCatItems} opportunities.`
          : `No opportunities posted for ${pLower} yet.`;

      return {
        badge,
        periodLabel: pLower,
        rankingTitle,
        rankingSubtitle: `Ranked by paid applications ${pLower}.`,
        summary: {
          paidApplications: totalPaidApps,
          paymentAmount: (totalPaidApps * 299).toLocaleString("en-IN"),
          avgPerActiveHr,
          interviewCompleted,
          interviewPending,
        },
        leaderboardHrs: sortedHrs,
        categories,
        topAlert,
        categoryAlert,
      };
    };
  }, [hrAccounts, paidActivity]);

  const leaderboardData = useMemo(() => getPeriodData(leaderboardPeriod), [getPeriodData, leaderboardPeriod]);
  const summaryData = useMemo(() => getPeriodData(summaryPeriod), [getPeriodData, summaryPeriod]);
  const categoryData = useMemo(() => getPeriodData(categoryPeriod), [getPeriodData, categoryPeriod]);
  const rankingData = useMemo(() => getPeriodData(rankingPeriod), [getPeriodData, rankingPeriod]);

  const maxLeaderboardApps = useMemo(() => {
    return Math.max(...leaderboardData.leaderboardHrs.map((h) => h.apps), 1);
  }, [leaderboardData.leaderboardHrs]);

  const leaderboardPagination = useMemo(
    () => paginateItems(leaderboardData.leaderboardHrs, leaderboardPage),
    [leaderboardData.leaderboardHrs, leaderboardPage]
  );

  const rankingPagination = useMemo(
    () => paginateItems(rankingData.leaderboardHrs, rankingPage),
    [rankingData.leaderboardHrs, rankingPage]
  );

  return (
    <div className="space-y-4 font-['Inter',sans-serif]">
      {/* Row 1: 1 No. pe "HR Performance & Leaderboard" aur Saath me "Selected Period Summary" */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1 (1 No. pe): HR Performance & Leaderboard (Exact Image 4) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-slate-800 tracking-tight">
                  HR Performance & Leaderboard
                </h3>
                <p className="text-xs text-slate-400 font-normal mt-0.5">
                  Who receives the most paid applications?
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold tracking-wider uppercase bg-slate-100 text-slate-600 border border-slate-200/70">
                {leaderboardData.badge}
              </span>
            </div>

            <PeriodFilterPills
              activePeriod={leaderboardPeriod}
              onSelect={(p) => {
                setLeaderboardPeriod(p);
                setLeaderboardPage(1);
              }}
            />

            {/* Leaderboard rows with progress bars */}
            <div className="mt-4 space-y-3">
              {leaderboardPagination.pageItems.map((hr, idx) => {
                const globalRank = leaderboardPagination.startIndex + idx;
                const pct =
                  maxLeaderboardApps > 0
                    ? Math.round((hr.apps / maxLeaderboardApps) * 100)
                    : 0;
                return (
                  <div
                    key={hr.id}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="w-28 shrink-0 flex items-center gap-1.5">
                      <span className="min-w-5 font-medium text-slate-400">
                        {globalRank === 0 ? (
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 inline" />
                        ) : (
                          globalRank + 1
                        )}
                      </span>
                      <div className="min-w-0">
                        <span className="font-medium text-slate-700 block truncate">
                          {hr.name}
                        </span>
                        <span className="text-[10px] text-slate-400 font-normal block">
                          {hr.status}
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#005DF6] rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(pct, hr.apps > 0 ? 5 : 0)}%`,
                        }}
                      />
                    </div>

                    <span className="w-5 text-right font-medium text-slate-700 shrink-0">
                      {hr.apps}
                    </span>
                  </div>
                );
              })}
            </div>
            <LeaderboardPagination
              pagination={leaderboardPagination}
              onPageChange={setLeaderboardPage}
            />
          </div>

          {/* Dynamic Alert Banner */}
          <div className="mt-5 p-3 rounded-xl bg-blue-50/70 border border-blue-100/80 text-xs text-[#0A58D0] font-normal">
            {leaderboardData.topAlert}
          </div>
        </div>

        {/* Card 2: Selected Period Summary (Exact Image 4) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-slate-800 tracking-tight">
                  Selected Period Summary
                </h3>
                <p className="text-xs text-slate-400 font-normal mt-0.5">
                  Calculated from matching transactions
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold tracking-wider uppercase bg-slate-100 text-slate-600 border border-slate-200/70">
                {summaryData.badge}
              </span>
            </div>

            <PeriodFilterPills activePeriod={summaryPeriod} onSelect={setSummaryPeriod} />

            <div className="mt-5 divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 font-normal">
                  Paid applications
                </span>
                <span className="font-medium text-slate-700 text-sm">
                  {summaryData.summary.paidApplications}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 font-normal">
                  Payment amount
                </span>
                <span className="font-medium text-slate-700 text-sm">
                  â‚¹{summaryData.summary.paymentAmount}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 font-normal">
                  Average per active HR
                </span>
                <span className="font-medium text-slate-700 text-sm">
                  {summaryData.summary.avgPerActiveHr}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 font-normal">
                  Interview completed
                </span>
                <span className="font-medium text-slate-700 text-sm">
                  {summaryData.summary.interviewCompleted}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 font-normal">
                  Interview pending
                </span>
                <span className="font-medium text-slate-700 text-sm">
                  {summaryData.summary.interviewPending}
                </span>
              </div>
            </div>
          </div>

          {/* Disclaimer Alert */}
          <div className="mt-5 p-3 rounded-xl bg-blue-50/70 border border-blue-100/80 text-xs text-[#0A58D0] font-normal">
            Payment totals are based on successful paid application records, not interview status.
          </div>
        </div>
      </div>

      {/* Row 2: Performance by Job Category & All-Time HR Ranking */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 3: Performance by Job Category (Exact Image 3) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-slate-800 tracking-tight">
                  Performance by Job Category
                </h3>
                <p className="text-xs text-slate-400 font-normal mt-0.5">
                  Compare internship, fresher and experienced applications.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold tracking-wider uppercase bg-slate-100 text-slate-600 border border-slate-200/70">
                {categoryData.badge}
              </span>
            </div>

            <PeriodFilterPills activePeriod={categoryPeriod} onSelect={setCategoryPeriod} />

            {/* Category progress bars */}
            <div className="mt-5 space-y-4">
              {categoryData.categories.map((cat) => (
                <div key={cat.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-medium text-slate-700 block text-xs">
                        {cat.name}
                      </span>
                      <span className="text-[11px] text-slate-400 font-normal block mt-0.5">
                        {cat.amount} collected
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-medium text-slate-700 text-xs">
                        {cat.count} Â· {cat.percentage}%
                      </span>
                    </div>
                  </div>

                  {/* Progress Track */}
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                    <div
                      className="h-full bg-[#005DF6] rounded-full transition-all duration-500"
                      style={{ width: `${cat.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dynamic Info Callout Banner */}
          <div className="mt-6 p-3 rounded-xl bg-blue-50/70 border border-blue-100/80 text-xs text-[#0A58D0] font-normal flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0 text-[#005DF6]" />
            <span>{categoryData.categoryAlert}</span>
          </div>
        </div>

        {/* Card 4: All-Time HR Ranking (Exact Image 3) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-slate-800 tracking-tight">
                  {rankingPeriod === "All time" ? "All-Time HR Ranking" : rankingData.rankingTitle}
                </h3>
                <p className="text-xs text-slate-400 font-normal mt-0.5">
                  Ranked by paid applications {rankingPeriod.toLowerCase()}.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold tracking-wider uppercase bg-slate-100 text-slate-600 border border-slate-200/70">
                {rankingData.badge}
              </span>
            </div>

            <PeriodFilterPills
              activePeriod={rankingPeriod}
              onSelect={(p) => {
                setRankingPeriod(p);
                setRankingPage(1);
              }}
            />

            {/* Ranked HR List */}
            <div className="mt-5 divide-y divide-slate-100">
              {rankingPagination.pageItems.map((hr, idx) => (
                <div
                  key={hr.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-700">
                        {rankingPagination.startIndex + idx + 1}. {hr.name}
                      </span>
                    </div>
                    <span className="text-[10px] font-normal block mt-0.5 text-slate-400">
                      {hr.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-slate-700">
                      {hr.apps} apps
                    </span>
                    <span className="text-xs font-normal text-slate-500 min-w-[65px] text-right">
                      â‚¹{hr.amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <LeaderboardPagination
              pagination={rankingPagination}
              onPageChange={setRankingPage}
            />
          </div>

          {/* Ranking Footer Alert */}
          <div className="mt-6 p-3 rounded-xl bg-blue-50/70 border border-blue-100/80 text-xs text-[#0A58D0] font-normal">
            {rankingData.topAlert}
          </div>
        </div>
      </div>
    </div>
  );
});

export default PerformanceAndLeaderboard;
