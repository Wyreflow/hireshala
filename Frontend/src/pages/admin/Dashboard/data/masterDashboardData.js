const INR_FORMATTER = new Intl.NumberFormat("en-IN");

export const formatInrCurrency = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "₹0";
  return `₹${INR_FORMATTER.format(Math.round(num))}`;
};

export const buildModelMonthOptions = (availableMonths = []) => {
  const seen = new Set();
  const options = [{ value: "ALL_MONTHS", label: "All Months" }];
  for (const item of availableMonths) {
    if (!item?.value || item.value === "ALL_MONTHS" || seen.has(item.value)) continue;
    seen.add(item.value);
    options.push({
      value: item.value,
      label: item.label || item.value,
    });
  }
  return options;
};

export const createEmptyOverviewCards = () => [
  { id: "total-registered-students", label: "Total Registered Students", value: "0", subtext: "All registered student accounts", subtextTone: "emerald", badge: { label: "Active", tone: "emerald" } },
  { id: "total-selected-students", label: "Total Selected Students", value: "0", subtext: "Selections across platform", subtextTone: "blue" },
  { id: "active-students", label: "Active Students", value: "0", subtext: "Active on portal in last 30 days", subtextTone: "slate" },
  { id: "total-active-recruiters", label: "Total Active Recruiters", value: "0", subtext: "Active employer accounts", subtextTone: "emerald", badge: { label: "Active", tone: "emerald" } },
  { id: "verified-recruiters", label: "Verified Recruiters", value: "0", subtext: "KYC & company verified", subtextTone: "blue" },
  { id: "total-companies", label: "Total Companies", value: "0", subtext: "Companies listed on platform", subtextTone: "slate" },
  { id: "active-jobs", label: "Active Jobs", value: "0", subtext: "Live full-time job openings", subtextTone: "emerald" },
  { id: "active-internships", label: "Active Internships", value: "0", subtext: "Live internship openings", subtextTone: "blue" },
  { id: "active-premium-opportunities", label: "Active Premium Opportunities", value: "0", subtext: "Managed hiring opportunities", subtextTone: "purple" },
  { id: "jobs-internships-under-review", label: "Jobs/Internships Under Review", value: "0", subtext: "Pending admin moderation", subtextTone: "amber" },
  { id: "total-applications", label: "Total Applications", value: "0", subtext: "Applications across all posts", subtextTone: "slate" },
  { id: "active-manager-accounts", label: "Active Manager Accounts", value: "0", subtext: "Managed hiring team managers", subtextTone: "blue" },
  { id: "active-premium-jobs-recruiter-accounts", label: "Active Premium Jobs Recruiter Accounts", value: "0", subtext: "Dedicated managed hiring HRs", subtextTone: "emerald" },
];

export const createEmptyModelWiseCards = () => [
  {
    id: "free-job-posting",
    icon: "briefcase",
    title: "Free Job Posting",
    subtitle: "Recruiter self-service · no posting fee",
    metrics: [
      { label: "Total recruiters using free plan", value: "0" },
      { label: "Free jobs posted", value: "0" },
      { label: "Free internships posted", value: "0" },
      { label: "Applications received", value: "0" },
    ],
    rulesBox: {
      title: "Free-plan rules",
      items: [
        "5 free jobs per recruiter / month",
        "50 applications per job / month",
        "Independent 50-application allowance per job",
        "Active post visibility window: 30 days",
      ],
    },
    chart: {
      type: "bars",
      title: "Free postings vs application volume",
      badge: "Live",
      items: [
        { label: "0", value: 0, color: "#1D63ED" },
        { label: "0", value: 0, color: "#1D63ED" },
        { label: "0", value: 0, color: "#10B981" },
      ],
    },
  },
  {
    id: "paid-job-posting",
    icon: "sparkles",
    title: "Paid Job Posting",
    subtitle: "Additional recruiter posting capacity",
    metrics: [
      { label: "Total recruiters using paid jobs", value: "0" },
      { label: "Total paid jobs posted", value: "0" },
      { label: "Applications received", value: "0" },
      { label: "Paid jobs posted this month", value: "0" },
    ],
    revenue: { label: "Revenue collected", value: "₹0" },
    chart: {
      type: "trend",
      title: "Paid job posting & revenue trend",
      badge: "Starter Plan",
      items: [],
    },
  },
  {
    id: "managed-hiring",
    icon: "users",
    title: "Managed Hiring / Premium Opportunities",
    subtitle: "One model · B2B and B2C naming",
    metrics: [
      { label: "Companies using Managed Hiring", value: "0" },
      { label: "Managed Hiring HR accounts", value: "0" },
      { label: "Active manager accounts", value: "0" },
      { label: "Student applications received", value: "0" },
      { label: "Candidates selected", value: "0" },
      { label: "Application fee revenue", value: "₹0" },
    ],
    chart: {
      type: "funnel",
      title: "Managed hiring selection funnel",
      badge: "Application Fee",
      items: [
        { label: "Applied", valueText: "0", percent: 0, color: "#1D63ED" },
        { label: "Screened", valueText: "0", percent: 0, color: "#1D63ED" },
        { label: "Selected", valueText: "0", percent: 0, color: "#10B981" },
      ],
    },
  },
  {
    id: "career-support",
    title: "Career Support",
    subtitle: "Student career development plans",
    icon: "compass",
    metrics: [
      { label: "Total enrollment", value: "0" },
      { label: "Active enrollment", value: "0" },
      { label: "Expired enrollment", value: "0" },
      { label: "Pending sessions (in line)", value: "0" },
      { label: "Total closed tickets", value: "0" },
      { label: "Revenue collected", value: "₹0" },
    ],
    chart: {
      type: "donut",
      title: "Active / Expired / Pending sessions",
      rightText: "0 queued",
      percent: 0,
      items: [
        { label: "Active", valueText: "(0)", percent: 0, color: "#1D63ED" },
        { label: "Expired", valueText: "(0)", percent: 0, color: "#94A3B8" },
        { label: "Pending Sessions", valueText: "(0)", percent: 0, color: "#F59E0B" },
      ],
    },
  },
  {
    id: "internship-program",
    title: "Internship Program",
    subtitle: "Paid student program",
    icon: "graduationCap",
    metrics: [
      { label: "Total enrollment", value: "0" },
      { label: "Active enrollment", value: "0" },
      { label: "Completed program", value: "0" },
      { label: "In progress", value: "0" },
      { label: "Total enquiries", value: "0" },
      { label: "Revenue collected", value: "₹0" },
    ],
    chart: {
      type: "columns",
      title: "Internship cohort progress",
      badge: "Paid Program",
      items: [
        { label: "Active", valueText: "0", percent: 0, color: "#1D63ED" },
        { label: "In progress", valueText: "0", percent: 0, color: "#F59E0B" },
        { label: "Completed", valueText: "0", percent: 0, color: "#10B981" },
      ],
    },
  },
  {
    id: "corporate-launchpad",
    title: "Corporate Launchpad",
    subtitle: "Corporate placement pathway",
    icon: "rocket",
    metrics: [
      { label: "Total candidates enrolled", value: "0" },
      { label: "Total registrations", value: "0" },
      { label: "Approved candidates", value: "0" },
      { label: "Payment pending (candidates)", value: "0" },
      { label: "Payment completed (candidates)", value: "0" },
      { label: "Total enquiries", value: "0" },
      { label: "Revenue collected", value: "₹0" },
    ],
    chart: {
      type: "columns",
      title: "Registration to full payment stage",
      badge: "60-day deployment",
      items: [
        { label: "Registered", value: 0, valueText: "0", percent: 0, color: "#0B2E7A" },
        { label: "Approved", value: 0, valueText: "0", percent: 0, color: "#1D63ED" },
        { label: "Paid", value: 0, valueText: "0", percent: 0, color: "#10B981" },
      ],
    },
  },
];

export const createEmptyRevenueAnalysis = () => ({
  kpis: [
    { id: "total-revenue", label: "Total Revenue", value: "₹0", numericValue: 0, subtext: "All-time successful revenue", labelClassName: "text-slate-600", valueClassName: "text-slate-900", subtextClassName: "text-slate-500" },
    { id: "todays-revenue", label: "Today's Revenue", value: "₹0", numericValue: 0, subtext: "Successful transactions today", labelClassName: "text-slate-600", valueClassName: "text-slate-900", subtextClassName: "text-slate-500" },
    { id: "this-month-revenue", label: "This Month Revenue", value: "₹0", numericValue: 0, subtext: "Current month collections", labelClassName: "text-slate-600", valueClassName: "text-slate-900", subtextClassName: "text-slate-500" },
    { id: "this-year-revenue", label: "This Year Revenue", value: "₹0", numericValue: 0, subtext: "Calendar year total", labelClassName: "text-slate-600", valueClassName: "text-slate-900", subtextClassName: "text-slate-500" },
  ],
  monthlyGrowth: [],
  monthlyGrowthWindows: [],
  serviceBreakdown: [
    { label: "Corporate Launchpad", amount: "₹0", rawAmount: 0, count: 0, percent: 0, color: "#1E3A8A", amountClassName: "text-slate-900" },
    { label: "Managed Hiring / Premium", amount: "₹0", rawAmount: 0, count: 0, percent: 0, color: "#1D4ED8", amountClassName: "text-[#1D4ED8]" },
    { label: "Internship Program", amount: "₹0", rawAmount: 0, count: 0, percent: 0, color: "#3B82F6", amountClassName: "text-[#2563EB]" },
    { label: "Paid Job Posting", amount: "₹0", rawAmount: 0, count: 0, percent: 0, color: "#059669", amountClassName: "text-[#047857]" },
    { label: "Career Support", amount: "₹0", rawAmount: 0, count: 0, percent: 0, color: "#D97706", amountClassName: "text-[#D97706]" },
  ],
});

export const createEmptyJobsAndInternships = () => ({
  kpis: [
    { id: "total-jobs-posted", label: "Total Jobs Posted", value: "0", subtext: "All-time full-time postings", labelClassName: "text-slate-800", valueClassName: "text-slate-900", subtextClassName: "text-blue-600/80" },
    { id: "total-internships-posted", label: "Total Internships Posted", value: "0", subtext: "All-time internship postings", labelClassName: "text-slate-800", valueClassName: "text-slate-900", subtextClassName: "text-blue-600/80" },
    { id: "active-opportunities", label: "Active Opportunities", value: "0", subtext: "Currently accepting applications", labelClassName: "text-slate-800", valueClassName: "text-slate-900", subtextClassName: "text-emerald-700/80" },
    { id: "expired-opportunities", label: "Expired Opportunities", value: "0", subtext: "Past live visibility window", labelClassName: "text-slate-800", valueClassName: "text-slate-900", subtextClassName: "text-amber-700/80" },
  ],
  statusRows: [
    { type: "Full-Time", total: "0", free: "0", paid: "0", active: "0", applications: "0" },
    { type: "Internships", total: "0", free: "0", paid: "0", active: "0", applications: "0" },
  ],
  freeVsPaidMix: [
    { label: "Full-Time (0)", labelClassName: "text-slate-800", freeText: "0", paidText: "0", freePercent: 0, paidPercent: 0 },
    { label: "Internships (0)", labelClassName: "text-[#1D4ED8]", freeText: "0", paidText: "0", freePercent: 0, paidPercent: 0 },
  ],
});

export const createEmptyLiveVacancies = () => ({
  kpis: [
    { id: "total-live-vacancies", label: "Total Live Vacancies", value: "0", labelClassName: "text-slate-900", valueClassName: "text-slate-700" },
    { id: "full-time-vacancies", label: "Full-Time Vacancies", value: "0", labelClassName: "text-slate-900", valueClassName: "text-slate-700" },
    { id: "internship-vacancies", label: "Internship Vacancies", value: "0", labelClassName: "text-slate-900", valueClassName: "text-slate-700" },
    { id: "freshers-vacancies", label: "Freshers Vacancies", value: "0", labelClassName: "text-slate-900", valueClassName: "text-slate-700" },
    { id: "experienced-vacancies", label: "Experienced Vacancies", value: "0", labelClassName: "text-slate-900", valueClassName: "text-slate-700" },
    { id: "premium-opps-vacancies", label: "Premium Opps Vacancies", value: "0", labelClassName: "text-slate-900", valueClassName: "text-slate-700" },
  ],
  vacancyTypeBars: [
    { label: "Full-Time", count: 0, display: "0", color: "#1c294e", valueClassName: "text-slate-800", labelClassName: "text-slate-600" },
    { label: "Internship", count: 0, display: "0", color: "#097f4c", valueClassName: "text-[#0284C7]", labelClassName: "text-[#0284C7]" },
    { label: "Fresher", count: 0, display: "0", color: "#4F46E5", valueClassName: "text-[#4F46E5]", labelClassName: "text-[#4F46E5]" },
    { label: "Experienced", count: 0, display: "0", color: "#D97706", valueClassName: "text-[#B45309]", labelClassName: "text-[#B45309]" },
    { label: "Premium", count: 0, display: "0", color: "#4aac8d", valueClassName: "text-[#047857]", labelClassName: "text-[#047857]" },
  ],
  workModeItems: [
    { mode: "On-site", count: 0, countText: "0 (0%)", percent: 0, barClassName: "bg-[#1E3A8A]", modeClassName: "text-slate-800", valueClassName: "text-slate-900" },
    { mode: "Remote", count: 0, countText: "0 (0%)", percent: 0, barClassName: "bg-[#059669]", modeClassName: "text-[#047857]", valueClassName: "text-[#047857]" },
    { mode: "Hybrid", count: 0, countText: "0 (0%)", percent: 0, barClassName: "bg-[#1D4ED8]", modeClassName: "text-[#1D4ED8]", valueClassName: "text-[#1D4ED8]" },
  ],
});

export const createEmptyCandidateActivity = () => ({
  kpis: [
    { id: "new-registrations", label: "New Registrations (This Month)", value: "0", subtext: "Joined this month", valueClassName: "text-slate-900" },
    { id: "completed-profile", label: "Completed Profile", value: "0", subtext: "100% profile completed", valueClassName: "text-slate-900" },
    { id: "open-to-work", label: "Open to Work", value: "0", subtext: "Actively seeking opportunities", valueClassName: "text-slate-900" },
    { id: "job-applications", label: "Job Applications", value: "0", subtext: "Total applications submitted", valueClassName: "text-slate-900" },
  ],
  preferenceRows: [
    { category: "Internship Only", count: 0, display: "0", shortLabel: "Internship", color: "#3B82F6", countClassName: "text-slate-900" },
    { category: "Internship + Fresher Jobs", count: 0, display: "0", shortLabel: "Int + Fresher", color: "#1D4ED8", countClassName: "text-[#1D4ED8]" },
    { category: "Fresher Jobs Only", count: 0, display: "0", shortLabel: "Fresher Only", color: "#1E3A8A", countClassName: "text-slate-900" },
    { category: "Experienced Jobs", count: 0, display: "0", shortLabel: "Experienced", color: "#059669", countClassName: "text-slate-900" },
  ],
  platformActivityRows: [
    { label: "Free Job Applications", value: "0", numericValue: 0, valueClassName: "text-slate-900", isTotal: false },
    { label: "Premium Job Applications", value: "0", numericValue: 0, valueClassName: "text-[#1D4ED8]", isTotal: false },
    { label: "Career Support Enrollment", value: "0", numericValue: 0, valueClassName: "text-slate-900", isTotal: false },
    { label: "Internship Program Enrollment", value: "0", numericValue: 0, valueClassName: "text-slate-900", isTotal: false },
    { label: "Corporate Launchpad", value: "0", numericValue: 0, valueClassName: "text-slate-900", isTotal: false },
    { label: "Total Selected Candidates", value: "0", numericValue: 0, valueClassName: "text-[#059669]", isTotal: true },
  ],
});

export const createEmptyEnquiryManagement = () => ({
  kpis: [
    { id: "total-enquiries", label: "Total Enquiries", value: "0", valueClassName: "text-slate-900" },
    { id: "new-pending-enquiries", label: "New / Pending Enquiries", value: "0", valueClassName: "text-[#EA580C]" },
    { id: "resolved-enquiries", label: "Resolved Enquiries", value: "0", valueClassName: "text-[#059669]" },
  ],
  sources: [],
});

export const createEmptyPendingActions = () => [
  {
    id: "pending-verifications",
    badge: "Pending Verifications",
    badgeClassName: "bg-amber-50 text-[#B45309]",
    count: 0,
    title: "0 Recruiter Accounts & 0 Postings Under Review",
    description: "Company KYC checks and recruiter job/internship postings awaiting moderation.",
    actionLabel: "Verify",
    actionVariant: "primary",
    route: "/admin/under-review",
  },
  {
    id: "payment-approvals",
    badge: "Payment Approvals",
    badgeClassName: "bg-blue-50 text-[#1D4ED8]",
    count: 0,
    title: "0 Corporate Launchpad Enrollments Awaiting Approval",
    description: "Portal registration applications awaiting admin review and offline fee ledger activation.",
    actionLabel: "Review",
    actionVariant: "primary",
    route: "/admin/corporate-launchpad-enrollments",
  },
  {
    id: "career-support-sessions",
    badge: "Career Support Sessions",
    badgeClassName: "bg-amber-50 text-[#B45309]",
    count: 0,
    title: "0 Students Pending Mentorship Sessions",
    description: "Active Career Support enrollees waiting in queue for mentorship session resolution.",
    actionLabel: "Schedule",
    actionVariant: "secondary",
    route: "/admin/career-support-tickets",
  },
  {
    id: "unassigned-enquiries",
    badge: "Unassigned Enquiries",
    badgeClassName: "bg-rose-50 text-[#E11D48]",
    count: 0,
    title: "0 New / Pending Enquiries Across Channels",
    description: "Student, College/TPO, Company, and Program enquiries awaiting counselor assignment.",
    actionLabel: "Assign",
    actionVariant: "secondary",
    route: "/admin/college-tpo-enquiries",
  },
];

const EMPTY_PORTAL_LOGIN_WINDOW = () => ({
  student: { unique: 0, total: 0 },
  recruiter: { unique: 0, total: 0 },
  combined: { unique: 0, total: 0 },
});

const EMPTY_DEFAULT_DAY_TREND = () =>
  ["Morning", "Afternoon", "Evening", "Night"].map((label) => ({
    label,
    loginsTotal: 0,
    loginsUnique: 0,
    studentTotal: 0,
    studentUnique: 0,
    recruiterTotal: 0,
    recruiterUnique: 0,
    visitsTotal: 0,
    visitsUnique: 0,
  }));

export const createEmptyPortalTraffic = () => ({
  logins: {
    today: EMPTY_PORTAL_LOGIN_WINDOW(),
    thisMonth: EMPTY_PORTAL_LOGIN_WINDOW(),
    thisYear: EMPTY_PORTAL_LOGIN_WINDOW(),
  },
  preLoginVisits: {
    today: { uniqueVisitors: 0, overallViews: 0 },
    thisMonth: { uniqueVisitors: 0, overallViews: 0 },
    thisYear: { uniqueVisitors: 0, overallViews: 0 },
  },
  trends: {
    today: EMPTY_DEFAULT_DAY_TREND(),
    thisMonth: [],
    thisYear: [],
  },
  custom: null,
});

export const createEmptyMasterDashboardData = () => ({
  generatedAt: null,
  appliedFilter: { mode: "all", month: "ALL_MONTHS", date: "", label: "All Months" },
  availableMonths: [],
  portalTraffic: createEmptyPortalTraffic(),
  overview: createEmptyOverviewCards(),
  modelWiseBusiness: createEmptyModelWiseCards(),
  revenueAnalysis: createEmptyRevenueAnalysis(),
  jobsAndInternships: createEmptyJobsAndInternships(),
  liveVacancies: createEmptyLiveVacancies(),
  candidateActivity: createEmptyCandidateActivity(),
  enquiryManagement: createEmptyEnquiryManagement(),
  pendingActions: createEmptyPendingActions(),
});
