import {
  formatInrCurrency,
  validDateOrNull,
} from "../../payment-management/utils/payment-management.utils.js";
import { SELECTION_STATUSES } from "../../selected-students/selected-students.constants.js";
import {
  addCalendarMonths,
  getPlanDurationMonths,
} from "../../../career-guidance/career-guidance-plans.util.js";
import { resolvePortalForRole } from "../../../analytics/services/loginTracking.service.js";
import { resolveEffectiveProgramPricing } from "../../content-management/helpers/program-pricing.util.js";

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const GROWTH_BAR_STYLES = [
  { color: "#344164", valueClassName: "text-[#1D4ED8]" },
  { color: "#77d1a5", valueClassName: "text-[#1D4ED8]" },
  { color: "#a9d41a", valueClassName: "text-[#1D4ED8]" },
  { color: "#8a8810", valueClassName: "text-[#1D4ED8]" },
  { color: "#2f1a2a", valueClassName: "text-slate-900" },
  { color: "#3B82F6", valueClassName: "text-[#2563EB]" },
];

const SERVICE_META = [
  {
    name: "Corporate Launchpad",
    displayLabel: "Corporate Launchpad",
    color: "#1E3A8A",
    amountClassName: "text-slate-900",
  },
  {
    name: "Premium Opportunities",
    displayLabel: "Managed Hiring / Premium",
    color: "#1D4ED8",
    amountClassName: "text-[#1D4ED8]",
  },
  {
    name: "Internship Program",
    displayLabel: "Internship Program",
    color: "#3B82F6",
    amountClassName: "text-[#2563EB]",
  },
  {
    name: "Recruiter Job Post",
    displayLabel: "Paid Job Posting",
    color: "#059669",
    amountClassName: "text-[#047857]",
  },
  {
    name: "Career Support",
    displayLabel: "Career Support",
    color: "#D97706",
    amountClassName: "text-[#D97706]",
  },
];

const SELECTION_STATUS_SET = new Set(SELECTION_STATUSES);
const SCREENED_STATUS_SET = new Set([
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "SELECTED",
  "ACCEPTED",
  "JOINING_PENDING",
  "OFFER_ACCEPTED",
  "JOINED",
]);

const pad2 = (n) => String(n).padStart(2, "0");

export const toDate = (value) => {
  if (typeof value === "number" && value > 0) {
    const dt = new Date(value);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  return validDateOrNull(value);
};

export const getIstDateParts = (value) => {
  const dt = toDate(value);
  if (!dt) return null;
  const shifted = new Date(dt.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const monthIndex = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  return {
    year,
    monthIndex,
    day,
    monthKey: `${year}-${pad2(monthIndex + 1)}`,
    dateKey: `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`,
  };
};

export const makeIstRange = (startYear, startMonthIndex, startDay, endYear, endMonthIndex, endDay) => ({
  start: new Date(Date.UTC(startYear, startMonthIndex, startDay, 0, 0, 0, 0) - IST_OFFSET_MS),
  end: new Date(Date.UTC(endYear, endMonthIndex, endDay, 23, 59, 59, 999) - IST_OFFSET_MS),
});

export const getIstDayBounds = (now = new Date()) => {
  const p = getIstDateParts(now);
  return makeIstRange(p.year, p.monthIndex, p.day, p.year, p.monthIndex, p.day);
};

export const getIstMonthBounds = (monthKey) => {
  const [yStr, mStr] = String(monthKey || "").split("-");
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return null;
  }
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return makeIstRange(year, monthIndex, 1, year, monthIndex, lastDay);
};

export const getIstYearBounds = (now = new Date()) => {
  const { year } = getIstDateParts(now);
  return makeIstRange(year, 0, 1, year, 11, 31);
};

export const getIstDateKeyBounds = (dateKey) => {
  const [yStr, mStr, dStr] = String(dateKey || "").split("-");
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const day = Number(dStr);
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) {
    return null;
  }
  return makeIstRange(year, monthIndex, day, year, monthIndex, day);
};

export const isInRange = (value, range) => {
  if (!range) return true;
  const dt = toDate(value);
  if (!dt) return false;
  const ts = dt.getTime();
  return ts >= range.start.getTime() && ts <= range.end.getTime();
};

export const resolvePeriodFilter = ({ month = "ALL_MONTHS", date = "" } = {}, now = new Date()) => {
  const cleanDate = String(date || "").trim();
  if (cleanDate) {
    const bounds = getIstDateKeyBounds(cleanDate);
    if (bounds) {
      return { mode: "date", month, date: cleanDate, range: bounds, label: `Date: ${cleanDate}` };
    }
  }

  const cleanMonth = String(month || "ALL_MONTHS").trim();
  if (cleanMonth && cleanMonth !== "ALL_MONTHS") {
    const bounds = getIstMonthBounds(cleanMonth);
    if (bounds) {
      const [y, m] = cleanMonth.split("-");
      const label = `${MONTH_FULL[Number(m) - 1] || m} ${y}`;
      return { mode: "month", month: cleanMonth, date: "", range: bounds, label };
    }
  }

  return {
    mode: "all",
    month: "ALL_MONTHS",
    date: "",
    range: null,
    label: "All Months",
  };
};

export const getLastNMonthsIst = (n, now = new Date(), endOffsetMonths = 0) => {
  const current = getIstDateParts(now);
  const months = [];
  for (let offset = n - 1 + endOffsetMonths; offset >= endOffsetMonths; offset -= 1) {
    const ref = new Date(Date.UTC(current.year, current.monthIndex - offset, 1));
    const y = ref.getUTCFullYear();
    const m = ref.getUTCMonth();
    const key = `${y}-${pad2(m + 1)}`;
    months.push({
      key,
      label: MONTH_SHORT[m],
      fullLabel: `${MONTH_SHORT[m]} ${y}`,
      year: y,
      range: getIstMonthBounds(key),
    });
  }
  return months;
};

export const buildAvailableMonths = (timestamps, now = new Date()) => {
  const keys = new Set([getIstDateParts(now).monthKey]);
  for (const ts of timestamps) {
    const parts = getIstDateParts(ts);
    if (parts) keys.add(parts.monthKey);
  }
  return [...keys]
    .sort((a, b) => b.localeCompare(a))
    .map((key) => {
      const [y, m] = key.split("-");
      return {
        value: key,
        label: `${MONTH_FULL[Number(m) - 1] || m} ${y}`,
      };
    });
};

export const computePercentages = (counts, decimals = 1) => {
  const nums = counts.map((v) => Math.max(0, Number(v) || 0));
  const total = nums.reduce((acc, n) => acc + n, 0);
  if (total <= 0) return nums.map(() => 0);

  const factor = 10 ** decimals;
  const targetScaled = 100 * factor;
  const scaled = nums.map((n) => Math.round((n / total) * targetScaled));
  const diff = targetScaled - scaled.reduce((acc, n) => acc + n, 0);
  if (diff !== 0 && scaled.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < scaled.length; i += 1) {
      if (scaled[i] > scaled[maxIdx]) maxIdx = i;
    }
    scaled[maxIdx] += diff;
  }
  return scaled.map((s) => s / factor);
};

const formatLakhsShort = (amount) => {
  const num = Number(amount) || 0;
  if (num <= 0) return "₹0";
  if (num >= 100000) {
    const lakhs = num / 100000;
    const str = lakhs >= 10 ? lakhs.toFixed(1) : lakhs.toFixed(2).replace(/0$/, "");
    return `₹${str}L`;
  }
  if (num >= 1000) {
    return `₹${(num / 1000).toFixed(1)}K`;
  }
  return formatInrCurrency(num);
};

export const toIdStr = (value) => (value ? String(value._id || value) : "");
export const isPaidPost = (doc) => {
  const plan = String(doc?.plan || "").toUpperCase();
  const postingPlan = String(doc?.postingPlan || "").toUpperCase();
  return Boolean(doc?.isPaid) || plan === "PREMIUM" || postingPlan === "PREMIUM";
};
export const isManagedPost = (doc) =>
  Boolean(doc?.isManaged) || doc?.postedByType === "MANAGED_BY_HIRESHALA";
export const isDraftOrPendingPost = (doc) =>
  doc?.status === "DRAFT" || doc?.status === "PENDING_PAYMENT";
export const isLiveJob = (job, now = new Date()) =>
  job?.status === "PUBLISHED" &&
  (!job.applicationEndDate || new Date(job.applicationEndDate) >= now);
export const isLiveInternship = (intern, now = new Date()) =>
  intern?.status === "PUBLISHED" &&
  intern?.isActive === true &&
  Boolean(intern.applicationDeadline) &&
  new Date(intern.applicationDeadline) >= now;
export const isExpiredJob = (job, now = new Date()) =>
  job?.status === "EXPIRED" ||
  (job?.status === "PUBLISHED" &&
    Boolean(job.applicationEndDate) &&
    new Date(job.applicationEndDate) < now);
export const isExpiredInternship = (intern, now = new Date()) =>
  intern?.status === "EXPIRED" ||
  (intern?.status === "PUBLISHED" &&
    Boolean(intern.applicationDeadline) &&
    new Date(intern.applicationDeadline) < now);

export const normalizeWorkModeLabel = (mode) => {
  const upper = String(mode || "").toUpperCase();
  if (upper === "REMOTE") return "Remote";
  if (upper === "HYBRID") return "Hybrid";
  return "On-site";
};

export const isFresherRole = (doc, isInternship = false) => {
  if (isInternship || !doc?.experience) return true;
  if (typeof doc.experience === "object") {
    if (String(doc.experience.type || "").toUpperCase() === "FRESHER") return true;
    return Number(doc.experience.min || 0) <= 0;
  }
  const expText = String(doc.experience).trim().toLowerCase();
  if (!expText || expText.includes("fresher")) return true;
  const numMatch = expText.match(/\d+(?:\.\d+)?/);
  if (numMatch) return Number(numMatch[0]) <= 0;
  return !expText.includes("experience") && !expText.includes("senior") && !expText.includes("mid");
};

const isSuccessPayment = (row) =>
  row?.rawStatus === "SUCCESS" ||
  String(row?.paymentStatus || "").toUpperCase() === "SUCCESS";

const sumConfirmedRevenue = (payments, range = null, serviceName = null) => {
  let total = 0;
  let count = 0;
  for (const row of payments) {
    if (serviceName && row.serviceName !== serviceName) continue;
    if (range && !isInRange(row.paidAtMs, range)) continue;
    total += Number(row.amount) || 0;
    count += 1;
  }
  return { total, count };
};

const classifyStandardStatus = (doc, pendingValues, inProgressValues) => {
  const status = String(doc?.status || "").trim().toUpperCase();
  if (inProgressValues.includes(status)) return "inProgress";
  if (pendingValues.includes(status) || !status) return "pending";
  return "resolved";
};

const sumWeightedDocs = (docs = []) => {
  let total = 0;
  for (const doc of docs) {
    total += Number(doc?.count ?? 1);
  }
  return total;
};

const buildEnquiryChannelStats = ({
  id,
  category,
  route,
  docs = [],
  todayBounds,
  monthBounds,
  classifier,
}) => {
  let today = 0;
  let thisMonth = 0;
  let pending = 0;
  let inProgress = 0;
  let resolved = 0;
  let total = 0;

  for (const doc of docs) {
    const weight = Number(doc?.count ?? 1);
    total += weight;
    if (isInRange(doc.createdAt, todayBounds)) today += weight;
    if (isInRange(doc.createdAt, monthBounds)) thisMonth += weight;
    const bucket = classifier(doc);
    if (bucket === "inProgress") inProgress += weight;
    else if (bucket === "resolved") resolved += weight;
    else pending += weight;
  }

  let status = "Active";
  if (pending > 0) status = "Pending";
  else if (inProgress > 0) status = "In Progress";

  return {
    id,
    category,
    route,
    today,
    thisMonth,
    total,
    pending,
    inProgress,
    resolved,
    status,
  };
};

const buildContext = (raw, filter, now) => {
  const istParts = getIstDateParts(now);
  const todayBounds = getIstDayBounds(now);
  const currentMonthBounds = getIstMonthBounds(istParts.monthKey);
  const yearBounds = getIstYearBounds(now);
  const thirtyDaysAgoMs = now.getTime() - 30 * DAY_MS;

  const users = raw.users || [];
  const candidates = raw.candidates || [];
  const allRecruiters = raw.recruiters || [];
  const companies = raw.companies || [];
  const jobs = raw.jobs || [];
  const internships = raw.internships || [];
  const applications = raw.applications || [];
  const managers = raw.managers || [];
  const pricingModels = raw.pricingModels || [];
  const careerGuidances = raw.careerGuidances || [];
  const internshipEnrollments = raw.internshipEnrollments || [];
  const launchpadEnrollments = raw.launchpadEnrollments || [];
  const launchpadApplications = raw.launchpadApplications || [];
  const refunds = raw.refunds || [];

  const deletedRecruiterIds = new Set((raw.deletedRecruiterIds || []).map(toIdStr));
  const nonDeletedRecruiters = allRecruiters.filter(
    (rec) => !deletedRecruiterIds.has(toIdStr(rec._id))
  );
  const recruiters = nonDeletedRecruiters.filter((rec) => !rec.isManagedHiringHr);
  const managedHiringHrs = nonDeletedRecruiters.filter((rec) => rec.isManagedHiringHr === true);

  const userById = new Map(users.map((u) => [toIdStr(u._id), u]));
  const companyById = new Map(companies.map((c) => [toIdStr(c._id), c]));
  const pricingByKey = new Map(pricingModels.map((p) => [p.key, p]));

  const activeRecruiters = recruiters.filter((rec) => {
    const u = userById.get(toIdStr(rec.userId));
    return (!u || u.isActive !== false) && rec.accountStatus !== "rejected";
  });

  const verifiedRecruiters = activeRecruiters.filter(
    (rec) => rec.accountStatus === "approved" || rec.isCompanyVerified === true
  );

  const activeManagedHrCount = managedHiringHrs.filter((rec) => {
    const u = userById.get(toIdStr(rec.userId));
    return (!u || u.isActive !== false) && rec.accountStatus !== "rejected";
  }).length;

  const activeManagerCount = managers.filter((m) => {
    const u = userById.get(toIdStr(m.userId));
    const userOk = !u || u.isActive !== false;
    const notExpired = !m.expiryDate || new Date(m.expiryDate) > now;
    return userOk && notExpired;
  }).length;

  const confirmedPayments = (raw.payments || []).filter(isSuccessPayment);
  const selectedApplications = applications.filter((app) =>
    SELECTION_STATUS_SET.has(app.status)
  );

  const allPremiumEnquiries = raw.premiumEnquiries || [];
  const generalStudentEnquiries = allPremiumEnquiries.filter(
    (d) => !d?.program || String(d.program).toUpperCase() === "GENERAL"
  );
  const internshipPremiumEnquiries = allPremiumEnquiries.filter(
    (d) => String(d?.program || "").toUpperCase() === "PREMIUM_INTERNSHIP"
  );
  const launchpadPremiumEnquiries = allPremiumEnquiries.filter(
    (d) => String(d?.program || "").toUpperCase() === "CORPORATE_LAUNCHPAD"
  );

  const enquiryChannels = [
    buildEnquiryChannelStats({
      id: "student-general",
      category: "Student Contact Us",
      route: "/admin/student-enquiries",
      docs: generalStudentEnquiries,
      todayBounds,
      monthBounds: currentMonthBounds,
      classifier: (d) => classifyStandardStatus(d, ["PENDING", "NEW"], ["IN_PROGRESS"]),
    }),
    buildEnquiryChannelStats({
      id: "college-tpo",
      category: "College & TPO",
      route: "/admin/college-tpo-enquiries",
      docs: raw.collegeEnquiries,
      todayBounds,
      monthBounds: currentMonthBounds,
      classifier: (d) => classifyStandardStatus(d, ["NEW"], ["CONTACTED", "IN_PROGRESS"]),
    }),
    buildEnquiryChannelStats({
      id: "managed-hiring",
      category: "Company Enquiries",
      route: "/admin/managed-hiring-enquiries",
      docs: raw.managedHiringRequests,
      todayBounds,
      monthBounds: currentMonthBounds,
      classifier: (d) => classifyStandardStatus(d, ["NEW"], ["CONTACTED", "IN_PROGRESS"]),
    }),
    buildEnquiryChannelStats({
      id: "recruiter-enquiry",
      category: "Recruiter Enquiries",
      route: "/admin/recruiter-enquiries",
      docs: raw.tickets || [],
      todayBounds,
      monthBounds: currentMonthBounds,
      classifier: (d) => classifyStandardStatus(d, ["OPEN", "PENDING", "NEW"], ["IN_PROGRESS", "CONTACTED"]),
    }),
    buildEnquiryChannelStats({
      id: "internship-program",
      category: "Internship Program Enquiry",
      route: "/admin/internship-program-enquiries",
      docs: [...internshipPremiumEnquiries, ...(raw.internshipProgramQueries || [])],
      todayBounds,
      monthBounds: currentMonthBounds,
      classifier: (d) => classifyStandardStatus(d, ["PENDING", "NEW"], ["IN_PROGRESS"]),
    }),
    buildEnquiryChannelStats({
      id: "corporate-launchpad",
      category: "Corporate Launchpad",
      route: "/admin/corporate-launchpad-enquiries",
      docs: [...launchpadPremiumEnquiries, ...(raw.launchpadHelpEnquiries || [])],
      todayBounds,
      monthBounds: currentMonthBounds,
      classifier: (d) => classifyStandardStatus(d, ["NEW", "PENDING"], ["IN_PROGRESS"]),
    }),
  ];

  const timestamps = [
    ...jobs.map((d) => d.createdAt),
    ...internships.map((d) => d.createdAt),
    ...applications.map((d) => d.appliedAt || d.createdAt),
    ...careerGuidances.map((d) => d.paymentDate || d.createdAt),
    ...confirmedPayments.map((d) => d.paidAtMs),
  ];

  return {
    now,
    istParts,
    filter,
    todayBounds,
    currentMonthBounds,
    yearBounds,
    thirtyDaysAgoMs,
    users,
    candidates,
    candidateStats: raw.candidateStats || null,
    recruiters,
    activeRecruiters,
    verifiedRecruiters,
    activeManagedHrCount,
    activeManagerCount,
    companies,
    jobs,
    internships,
    applications,
    selectedApplications,
    totalApplicationsCount: sumWeightedDocs(applications),
    selectedApplicationsCount: sumWeightedDocs(selectedApplications),
    pricingByKey,
    careerGuidances,
    internshipEnrollments,
    launchpadEnrollments,
    launchpadApplications,
    refunds,
    managedHiringRequests: raw.managedHiringRequests || [],
    userById,
    companyById,
    confirmedPayments,
    enquiryChannels,
    availableMonths: buildAvailableMonths(timestamps, now),
    loginEvents: raw.loginEvents || [],
    publicVisits: raw.publicVisits || [],
    trafficAggregates: raw.trafficAggregates || null,
    nonDeletedRecruiters,
  };
};

const getApplicationTargetId = (app) => toIdStr(app?.jobId || app?.internshipId);

const buildOverviewCards = (ctx) => {
  const activeStudents30d =
    ctx.candidateStats?.activeStudents30d ??
    ctx.candidates.filter((c) => {
      const u = ctx.userById.get(toIdStr(c.userId));
      if (u && u.isActive === false) return false;
      const lastLogin = toDate(u?.lastLogin);
      return lastLogin && lastLogin.getTime() >= ctx.thirtyDaysAgoMs;
    }).length;
  const totalCandidatesCount = ctx.candidateStats?.total ?? ctx.candidates.length;

  const liveJobs = ctx.jobs.filter((j) => isLiveJob(j, ctx.now));
  const liveInternships = ctx.internships.filter((i) => isLiveInternship(i, ctx.now));
  const activePremiumOpps = [...liveJobs, ...liveInternships].filter(
    (p) => isManagedPost(p) || isPaidPost(p)
  ).length;
  const underReviewPosts = [...ctx.jobs, ...ctx.internships].filter(
    (p) => p.status === "UNDER_REVIEW"
  ).length;

  return [
    {
      id: "total-registered-students",
      label: "Total Registered Students",
      value: totalCandidatesCount,
      formattedValue: totalCandidatesCount.toLocaleString("en-IN"),
      subtext: "All registered student accounts",
      subtextTone: "emerald",
      badge: { label: "Active", tone: "emerald" },
    },
    {
      id: "total-selected-students",
      label: "Total Selected Students",
      value: ctx.selectedApplicationsCount,
      formattedValue: ctx.selectedApplicationsCount.toLocaleString("en-IN"),
      subtext: "Selections across platform",
      subtextTone: "blue",
    },
    {
      id: "active-students",
      label: "Active Students",
      value: activeStudents30d,
      formattedValue: activeStudents30d.toLocaleString("en-IN"),
      subtext: "Active on portal in last 30 days",
      subtextTone: "slate",
    },
    {
      id: "total-active-recruiters",
      label: "Total Active Recruiters",
      value: ctx.activeRecruiters.length,
      formattedValue: ctx.activeRecruiters.length.toLocaleString("en-IN"),
      subtext: "Active employer accounts",
      subtextTone: "emerald",
      badge: { label: "Active", tone: "emerald" },
    },
    {
      id: "verified-recruiters",
      label: "Verified Recruiters",
      value: ctx.verifiedRecruiters.length,
      formattedValue: ctx.verifiedRecruiters.length.toLocaleString("en-IN"),
      subtext: "KYC & company verified",
      subtextTone: "blue",
    },
    {
      id: "total-companies",
      label: "Total Companies",
      value: ctx.companies.length,
      formattedValue: ctx.companies.length.toLocaleString("en-IN"),
      subtext: "Companies listed on platform",
      subtextTone: "slate",
    },
    {
      id: "active-jobs",
      label: "Active Jobs",
      value: liveJobs.length,
      formattedValue: liveJobs.length.toLocaleString("en-IN"),
      subtext: "Live full-time job openings",
      subtextTone: "emerald",
    },
    {
      id: "active-internships",
      label: "Active Internships",
      value: liveInternships.length,
      formattedValue: liveInternships.length.toLocaleString("en-IN"),
      subtext: "Live internship openings",
      subtextTone: "blue",
    },
    {
      id: "active-premium-opportunities",
      label: "Active Premium Opportunities",
      value: activePremiumOpps,
      formattedValue: activePremiumOpps.toLocaleString("en-IN"),
      subtext: "Managed hiring opportunities",
      subtextTone: "purple",
    },
    {
      id: "jobs-internships-under-review",
      label: "Jobs/Internships Under Review",
      value: underReviewPosts,
      formattedValue: underReviewPosts.toLocaleString("en-IN"),
      subtext: "Pending admin moderation",
      subtextTone: "amber",
    },
    {
      id: "total-applications",
      label: "Total Applications",
      value: ctx.totalApplicationsCount,
      formattedValue: ctx.totalApplicationsCount.toLocaleString("en-IN"),
      subtext: "Applications across all posts",
      subtextTone: "slate",
    },
    {
      id: "active-manager-accounts",
      label: "Active Manager Accounts",
      value: ctx.activeManagerCount,
      formattedValue: ctx.activeManagerCount.toLocaleString("en-IN"),
      subtext: "Managed hiring team managers",
      subtextTone: "blue",
    },
    {
      id: "active-premium-jobs-recruiter-accounts",
      label: "Active Premium Jobs Recruiter Accounts",
      value: ctx.activeManagedHrCount,
      formattedValue: ctx.activeManagedHrCount.toLocaleString("en-IN"),
      subtext: "Dedicated managed hiring HRs",
      subtextTone: "emerald",
    },
  ];
};

const countByMonths = (docs, dateExtractor, months) =>
  months.map((m, idx) => ({
    label: m.label,
    value: docs.filter((d) => isInRange(dateExtractor(d), m.range)).length,
    color: idx === months.length - 1 ? "#10B981" : "#1D63ED",
  }));

const buildModelWiseCards = (ctx) => {
  const { range } = ctx.filter;
  const last5 = getLastNMonthsIst(5, ctx.now);
  const allPosts = [
    ...ctx.jobs.map((j) => ({ ...j, _kind: "JOB" })),
    ...ctx.internships.map((i) => ({ ...i, _kind: "INTERNSHIP" })),
  ].filter((p) => !isDraftOrPendingPost(p));

  // 1. Free Job Posting
  const freePricing = ctx.pricingByKey.get("FREE_JOB_POST");
  const periodFreePosts = allPosts.filter(
    (p) => !isPaidPost(p) && !isManagedPost(p) && isInRange(p.createdAt, range)
  );
  const freeJobsCount = periodFreePosts.filter((p) => p._kind === "JOB").length;
  const freeInternshipsCount = periodFreePosts.filter((p) => p._kind === "INTERNSHIP").length;
  const freeRecruitersUsed = new Set(
    periodFreePosts.map((p) => toIdStr(p.recruiterId)).filter(Boolean)
  ).size;
  const eligibleFreeRecruiters =
    freeRecruitersUsed ||
    ctx.activeRecruiters.filter((r) => r?.planConfig?.planType !== "Disabled").length;
  const freePostIdSet = new Set(periodFreePosts.map((p) => toIdStr(p._id)));
  const periodFreeApps = sumWeightedDocs(
    ctx.applications.filter(
      (app) => freePostIdSet.has(getApplicationTargetId(app)) && isInRange(app.appliedAt || app.createdAt, range)
    )
  );

  const postsLimit = freePricing?.jobPostsPerMonth ?? 5;
  const appsLimit = freePricing?.applicationsPerJob ?? 50;
  const liveDays = freePricing?.postLiveDuration ?? 30;

  // 2. Paid Job Posting
  const paidPricing =
    ctx.pricingByKey.get("JOB_POSTING") ||
    ctx.pricingByKey.get("PAID_JOB_POST");
  const allPaidPosts = allPosts.filter((p) => isPaidPost(p) && !isManagedPost(p));
  const periodPaidPosts = allPaidPosts.filter((p) => isInRange(p.createdAt, range));
  const thisMonthPaidPosts = allPaidPosts.filter((p) =>
    isInRange(p.createdAt, ctx.currentMonthBounds)
  ).length;
  const paidPostIdSet = new Set(periodPaidPosts.map((p) => toIdStr(p._id)));
  const periodPaidApps = sumWeightedDocs(
    ctx.applications.filter(
      (app) => paidPostIdSet.has(getApplicationTargetId(app)) && isInRange(app.appliedAt || app.createdAt, range)
    )
  );
  const paidRecruiterBuyers = new Set(
    periodPaidPosts.map((p) => toIdStr(p.recruiterId)).filter(Boolean)
  ).size;
  const paidRev = sumConfirmedRevenue(ctx.confirmedPayments, range, "Recruiter Job Post");
  const paidPriceBadge = paidPricing?.price
    ? `${formatInrCurrency(paidPricing.price)} / job`
    : "Starter Plan";

  // 3. Managed Hiring / Premium Opportunities
  const managedPosts = allPosts.filter(isManagedPost).filter((p) => isInRange(p.createdAt, range));
  const periodManagedIds = new Set(managedPosts.map((p) => toIdStr(p._id)));
  const managedCompaniesCount = new Set(
    managedPosts.map((p) => toIdStr(p.companyId)).filter(Boolean)
  ).size || ctx.managedHiringRequests.filter((r) => isInRange(r.createdAt, range)).length;
  const managedApps = ctx.applications.filter(
    (app) => periodManagedIds.has(getApplicationTargetId(app)) && isInRange(app.appliedAt || app.createdAt, range)
  );
  const managedAppsCount = sumWeightedDocs(managedApps);
  const managedScreened = sumWeightedDocs(managedApps.filter((a) => SCREENED_STATUS_SET.has(a.status)));
  const managedSelected = sumWeightedDocs(managedApps.filter((a) => SELECTION_STATUS_SET.has(a.status)));
  const managedRev = sumConfirmedRevenue(ctx.confirmedPayments, range, "Premium Opportunities");
  const premPricing = ctx.pricingByKey.get("PREMIUM_OPPORTUNITY");
  const managedPriceBadge = premPricing?.price
    ? `${formatInrCurrency(premPricing.price)} / app`
    : "Application Fee";

  // 4. Career Support
  const paidCareerDocs = ctx.careerGuidances.filter(
    (d) =>
      String(d.paymentStatus || "").toUpperCase() === "SUCCESS" &&
      isInRange(d.paymentDate || d.createdAt, range)
  );
  let activeCareer = 0;
  let expiredCareer = 0;
  let openCareerTickets = 0;
  let closedCareerTickets = 0;

  for (const doc of paidCareerDocs) {
    const durationMonths = getPlanDurationMonths(doc.planId, doc.planDuration);
    const enrolledAt = toDate(doc.paymentDate) || toDate(doc.createdAt);
    const expiresAt = enrolledAt ? addCalendarMonths(enrolledAt, durationMonths) : null;
    if (expiresAt && expiresAt > ctx.now) activeCareer += 1;
    else expiredCareer += 1;

    const ticketList = Array.isArray(doc.tickets) ? doc.tickets : [];
    for (const t of ticketList) {
      if (t.status === "Completed") closedCareerTickets += 1;
      else openCareerTickets += 1;
    }
  }
  const careerRev = sumConfirmedRevenue(ctx.confirmedPayments, range, "Career Support");
  const careerActivePct =
    paidCareerDocs.length > 0 ? Math.round((activeCareer / paidCareerDocs.length) * 100) : 0;
  const maxCareerSlice = Math.max(activeCareer, expiredCareer, openCareerTickets, 1);

  // 5. Internship Program
  const internPricing = ctx.pricingByKey.get("INTERNSHIP_PROGRAM");
  const periodInternEnrolls = ctx.internshipEnrollments.filter((e) =>
    isInRange(e.enrolledDate || e.createdAt, range)
  );
  const activeInternEnrolls = periodInternEnrolls.filter((e) =>
    ["PENDING", "SELECTED", "ONGOING", "RUNNING"].includes(e.status)
  ).length;
  const inProgressInternEnrolls = periodInternEnrolls.filter((e) =>
    ["ONGOING", "RUNNING"].includes(e.status)
  ).length;
  const completedInternEnrolls = periodInternEnrolls.filter(
    (e) => e.status === "COMPLETED"
  ).length;
  const internEnquiriesCount =
    ctx.enquiryChannels.find((c) => c.id === "internship-program")?.total || 0;
  const internRev = sumConfirmedRevenue(ctx.confirmedPayments, range, "Internship Program");
  const internEffectivePrice = resolveEffectiveProgramPricing(internPricing)?.effectivePrice;
  const internPriceBadge = internEffectivePrice
    ? `${formatInrCurrency(internEffectivePrice)} / seat`
    : "Paid Program";
  const maxInternStage = Math.max(
    activeInternEnrolls,
    inProgressInternEnrolls,
    completedInternEnrolls,
    1
  );

  // 6. Corporate Launchpad
  const lpPricing = ctx.pricingByKey.get("CAREER_LAUNCHPAD");
  const periodLpApps = ctx.launchpadApplications.filter(
    (a) => a.applicationStatus === "SUBMITTED" && isInRange(a.submittedAt || a.createdAt, range)
  );
  const approvedLpApps = periodLpApps.filter((a) => a.reviewStatus === "ACCEPTED").length;
  const periodLpEnrolls = ctx.launchpadEnrollments.filter((e) => isInRange(e.createdAt, range));
  const lpPaidCount = periodLpEnrolls.filter((e) =>
    Array.isArray(e.payments) &&
    e.payments.some((p) => String(p.verification || "").toLowerCase().startsWith("verified"))
  ).length;
  const lpRev = sumConfirmedRevenue(ctx.confirmedPayments, range, "Corporate Launchpad");
  const lpCompletedCandidates = Math.min(approvedLpApps, Math.max(lpPaidCount, lpRev.count));
  const lpPendingCandidates = Math.max(0, approvedLpApps - lpCompletedCandidates);
  const lpEnquiriesCount =
    ctx.enquiryChannels.find((c) => c.id === "corporate-launchpad")?.total || 0;
  const deployDays = lpPricing?.deploymentCommitment ?? 60;
  const lpTotalCount = periodLpApps.length;
  const lpChartMax = Math.max(lpTotalCount, approvedLpApps, lpCompletedCandidates, 0);
  const toLpPercent = (val) => (lpChartMax > 0 ? Math.round((val / lpChartMax) * 100) : 0);

  return [
    {
      id: "free-job-posting",
      icon: "briefcase",
      title: "Free Job Posting",
      subtitle: "Recruiter self-service · no posting fee",
      metrics: [
        { label: "Total recruiters using free plan", value: eligibleFreeRecruiters.toLocaleString("en-IN") },
        { label: "Free jobs posted", value: freeJobsCount.toLocaleString("en-IN") },
        { label: "Free internships posted", value: freeInternshipsCount.toLocaleString("en-IN") },
        { label: "Applications received", value: periodFreeApps.toLocaleString("en-IN") },
      ],
      rulesBox: {
        title: "Free-plan rules",
        items: [
          `${postsLimit} free jobs per recruiter / month`,
          `${appsLimit} applications per job / month`,
          `Independent ${appsLimit}-application allowance per job`,
          `Active post visibility window: ${liveDays} days`,
        ],
      },
      chart: {
        type: "bars",
        title: "Free postings vs application volume",
        badge: "Live",
        items: [
          {
            label: freeJobsCount.toLocaleString("en-IN"),
            value: freeJobsCount,
            color: "#1D63ED",
          },
          {
            label: freeInternshipsCount.toLocaleString("en-IN"),
            value: freeInternshipsCount,
            color: "#1D63ED",
          },
          {
            label: periodFreeApps.toLocaleString("en-IN"),
            value: periodFreeApps,
            color: "#10B981",
          },
        ],
      },
    },
    {
      id: "paid-job-posting",
      icon: "sparkles",
      title: "Paid Job Posting",
      subtitle: "Additional recruiter posting capacity",
      metrics: [
        { label: "Total recruiters using paid jobs", value: paidRecruiterBuyers.toLocaleString("en-IN") },
        { label: "Total paid jobs posted", value: periodPaidPosts.length.toLocaleString("en-IN") },
        { label: "Applications received", value: periodPaidApps.toLocaleString("en-IN") },
        { label: "Paid jobs posted this month", value: thisMonthPaidPosts.toLocaleString("en-IN") },
      ],
      revenue: {
        label: "Revenue collected",
        value: formatInrCurrency(paidRev.total),
      },
      chart: {
        type: "trend",
        title: "Paid job posting & revenue trend",
        badge: paidPriceBadge,
        items: countByMonths(allPaidPosts, (d) => d.createdAt, last5),
      },
    },
    {
      id: "managed-hiring",
      icon: "users",
      title: "Managed Hiring / Premium Opportunities",
      subtitle: "One model · B2B and B2C naming",
      metrics: [
        { label: "Companies using Managed Hiring", value: managedCompaniesCount.toLocaleString("en-IN") },
        { label: "Managed Hiring HR accounts", value: ctx.activeManagedHrCount.toLocaleString("en-IN") },
        { label: "Active manager accounts", value: ctx.activeManagerCount.toLocaleString("en-IN") },
        { label: "Student applications received", value: managedAppsCount.toLocaleString("en-IN") },
        { label: "Candidates selected", value: managedSelected.toLocaleString("en-IN") },
        { label: "Application fee revenue", value: formatInrCurrency(managedRev.total) },
      ],
      chart: {
        type: "funnel",
        title: "Managed hiring selection funnel",
        badge: managedPriceBadge,
        items: [
          {
            label: "Applied",
            valueText: managedAppsCount.toLocaleString("en-IN"),
            percent: managedAppsCount > 0 ? 100 : 0,
            color: "#1D63ED",
          },
          {
            label: "Screened",
            valueText: managedScreened.toLocaleString("en-IN"),
            percent: managedAppsCount > 0 ? Math.round((managedScreened / managedAppsCount) * 100) : 0,
            color: "#1D63ED",
          },
          {
            label: "Selected",
            valueText: managedSelected.toLocaleString("en-IN"),
            percent: managedAppsCount > 0 ? Math.round((managedSelected / managedAppsCount) * 100) : 0,
            color: "#10B981",
          },
        ],
      },
    },
    {
      id: "career-support",
      title: "Career Support",
      subtitle: "Student career development plans",
      icon: "compass",
      metrics: [
        { label: "Total enrollment", value: paidCareerDocs.length.toLocaleString("en-IN") },
        { label: "Active enrollment", value: activeCareer.toLocaleString("en-IN") },
        { label: "Expired enrollment", value: expiredCareer.toLocaleString("en-IN") },
        { label: "Pending sessions (in line)", value: openCareerTickets.toLocaleString("en-IN") },
        { label: "Total closed tickets", value: closedCareerTickets.toLocaleString("en-IN") },
        { label: "Revenue collected", value: formatInrCurrency(careerRev.total) },
      ],
      chart: {
        type: "donut",
        title: "Active / Expired / Pending sessions",
        rightText: `${openCareerTickets.toLocaleString("en-IN")} queued`,
        percent: careerActivePct,
        items: [
          {
            label: "Active",
            valueText: `(${activeCareer.toLocaleString("en-IN")})`,
            percent: Math.round((activeCareer / maxCareerSlice) * 100),
            color: "#1D63ED",
          },
          {
            label: "Expired",
            valueText: `(${expiredCareer.toLocaleString("en-IN")})`,
            percent: Math.round((expiredCareer / maxCareerSlice) * 100),
            color: "#94A3B8",
          },
          {
            label: "Pending Sessions",
            valueText: `(${openCareerTickets.toLocaleString("en-IN")})`,
            percent: Math.round((openCareerTickets / maxCareerSlice) * 100),
            color: "#F59E0B",
          },
        ],
      },
    },
    {
      id: "internship-program",
      title: "Internship Program",
      subtitle: "Paid student program",
      icon: "graduationCap",
      metrics: [
        { label: "Total enrollment", value: periodInternEnrolls.length.toLocaleString("en-IN") },
        { label: "Active enrollment", value: activeInternEnrolls.toLocaleString("en-IN") },
        { label: "Completed program", value: completedInternEnrolls.toLocaleString("en-IN") },
        { label: "In progress", value: inProgressInternEnrolls.toLocaleString("en-IN") },
        { label: "Total enquiries", value: internEnquiriesCount.toLocaleString("en-IN") },
        { label: "Revenue collected", value: formatInrCurrency(internRev.total) },
      ],
      chart: {
        type: "columns",
        title: "Internship cohort progress",
        badge: internPriceBadge,
        items: [
          {
            label: "Active",
            valueText: activeInternEnrolls.toLocaleString("en-IN"),
            percent: Math.round((activeInternEnrolls / maxInternStage) * 100),
            color: "#1D63ED",
          },
          {
            label: "In progress",
            valueText: inProgressInternEnrolls.toLocaleString("en-IN"),
            percent: Math.round((inProgressInternEnrolls / maxInternStage) * 100),
            color: "#F59E0B",
          },
          {
            label: "Completed",
            valueText: completedInternEnrolls.toLocaleString("en-IN"),
            percent: Math.round((completedInternEnrolls / maxInternStage) * 100),
            color: "#10B981",
          },
        ],
      },
    },
    {
      id: "corporate-launchpad",
      title: "Corporate Launchpad",
      subtitle: "Corporate placement pathway",
      icon: "rocket",
      metrics: [
        { label: "Total candidates enrolled", value: periodLpEnrolls.length.toLocaleString("en-IN") },
        { label: "Total registrations", value: periodLpApps.length.toLocaleString("en-IN") },
        { label: "Approved candidates", value: approvedLpApps.toLocaleString("en-IN") },
        { label: "Payment pending (candidates)", value: lpPendingCandidates.toLocaleString("en-IN") },
        { label: "Payment completed (candidates)", value: lpCompletedCandidates.toLocaleString("en-IN") },
        { label: "Total enquiries", value: lpEnquiriesCount.toLocaleString("en-IN") },
        { label: "Revenue collected", value: formatInrCurrency(lpRev.total) },
      ],
      chart: {
        type: "columns",
        title: "Registration to full payment stage",
        badge: `${deployDays}-day deployment`,
        items: [
          {
            label: "Registered",
            value: lpTotalCount,
            valueText: lpTotalCount.toLocaleString("en-IN"),
            percent: toLpPercent(lpTotalCount),
            color: "#0B2E7A",
          },
          {
            label: "Approved",
            value: approvedLpApps,
            valueText: approvedLpApps.toLocaleString("en-IN"),
            percent: toLpPercent(approvedLpApps),
            color: "#1D63ED",
          },
          {
            label: "Paid",
            value: lpCompletedCandidates,
            valueText: lpCompletedCandidates.toLocaleString("en-IN"),
            percent: toLpPercent(lpCompletedCandidates),
            color: "#10B981",
          },
        ],
      },
    },
  ];
};

const MIN_GROWTH_WINDOWS = 4;
const MAX_GROWTH_WINDOWS = 10;

const buildGrowthWindowBars = (ctx, endOffsetMonths) => {
  const months = getLastNMonthsIst(6, ctx.now, endOffsetMonths);
  return months.map((m, idx) => {
    const rev = sumConfirmedRevenue(ctx.confirmedPayments, m.range);
    const style = GROWTH_BAR_STYLES[idx % GROWTH_BAR_STYLES.length];
    return {
      month: m.label,
      fullMonth: m.fullLabel,
      monthKey: m.key,
      current: rev.total,
      amountLakhs: Number((rev.total / 100000).toFixed(2)),
      label: formatLakhsShort(rev.total),
      count: rev.count,
      color: style.color,
      valueClassName: style.valueClassName,
    };
  });
};

const formatGrowthWindowLabel = (bars = []) => {
  if (bars.length === 0) return "";
  const first = bars[0];
  const last = bars[bars.length - 1];
  const firstYear = first.fullMonth?.split(" ")[1] || "";
  const lastYear = last.fullMonth?.split(" ")[1] || "";
  const startText =
    firstYear && firstYear === lastYear ? first.month : first.fullMonth || first.month;
  const endText = last.fullMonth || last.month;
  return bars.length >= 2 ? `${startText} – ${endText}` : endText;
};

const buildMonthlyGrowthWindows = (ctx) => {
  let maxDiffMonths = 0;
  for (const payment of ctx.confirmedPayments) {
    const parts = getIstDateParts(payment.paidAtMs);
    if (!parts) continue;
    const diffMonths =
      (ctx.istParts.year - parts.year) * 12 + (ctx.istParts.monthIndex - parts.monthIndex);
    if (diffMonths > maxDiffMonths) {
      maxDiffMonths = diffMonths;
    }
  }

  const neededWindows = Math.floor(maxDiffMonths / 6) + 1;
  const windowCount = Math.min(
    MAX_GROWTH_WINDOWS,
    Math.max(MIN_GROWTH_WINDOWS, neededWindows)
  );

  const windows = [];
  for (let w = 0; w < windowCount; w += 1) {
    const bars = buildGrowthWindowBars(ctx, w * 6);
    windows.push({
      id: `${bars[0].monthKey}_${bars[bars.length - 1].monthKey}`,
      label: formatGrowthWindowLabel(bars),
      bars,
    });
  }
  return windows;
};

const buildRevenueSection = (ctx) => {
  const lifetime = sumConfirmedRevenue(ctx.confirmedPayments);
  const today = sumConfirmedRevenue(ctx.confirmedPayments, ctx.todayBounds);
  const month = sumConfirmedRevenue(ctx.confirmedPayments, ctx.currentMonthBounds);
  const year = sumConfirmedRevenue(ctx.confirmedPayments, ctx.yearBounds);
  const currentMonthName = MONTH_FULL[ctx.istParts.monthIndex];
  const currentYear = ctx.istParts.year;

  const monthlyGrowthWindows = buildMonthlyGrowthWindows(ctx);
  const monthlyGrowth = monthlyGrowthWindows[0]?.bars || [];

  const serviceTotals = SERVICE_META.map((svc) => ({
    ...svc,
    ...sumConfirmedRevenue(ctx.confirmedPayments, null, svc.name),
  }));
  const servicePercents = computePercentages(serviceTotals.map((s) => s.total), 1);

  return {
    kpis: [
      {
        id: "total-revenue",
        label: "Total Revenue",
        value: formatInrCurrency(lifetime.total),
        numericValue: lifetime.total,
        subtext: "All-time successful revenue",
        labelClassName: "text-slate-600",
        valueClassName: "text-slate-900",
        subtextClassName: "text-slate-500",
      },
      {
        id: "todays-revenue",
        label: "Today's Revenue",
        value: formatInrCurrency(today.total),
        numericValue: today.total,
        subtext: "Successful transactions today",
        labelClassName: "text-slate-600",
        valueClassName: "text-slate-900",
        subtextClassName: "text-slate-500",
      },
      {
        id: "this-month-revenue",
        label: "This Month Revenue",
        value: formatInrCurrency(month.total),
        numericValue: month.total,
        subtext: `${currentMonthName} ${currentYear} collections`,
        labelClassName: "text-slate-600",
        valueClassName: "text-slate-900",
        subtextClassName: "text-slate-500",
      },
      {
        id: "this-year-revenue",
        label: "This Year Revenue",
        value: formatInrCurrency(year.total),
        numericValue: year.total,
        subtext: `Calendar year ${currentYear} total`,
        labelClassName: "text-slate-600",
        valueClassName: "text-slate-900",
        subtextClassName: "text-slate-500",
      },
    ],
    monthlyGrowth,
    monthlyGrowthWindows,
    serviceBreakdown: serviceTotals.map((svc, idx) => ({
      label: svc.displayLabel,
      serviceName: svc.name,
      rawAmount: svc.total,
      amount: formatInrCurrency(svc.total),
      count: svc.count,
      percent: servicePercents[idx],
      color: svc.color,
      amountClassName: svc.amountClassName,
    })),
  };
};

const summarizeKindStats = (docs, isLiveFn, isExpiredFn, applications, targetKey, now) => {
  const postedDocs = docs.filter((d) => !isDraftOrPendingPost(d));
  const idSet = new Set(postedDocs.map((d) => toIdStr(d._id)));
  const free = postedDocs.filter((d) => !isPaidPost(d) && !isManagedPost(d)).length;
  const paid = postedDocs.filter((d) => isPaidPost(d) || isManagedPost(d)).length;
  const active = postedDocs.filter((d) => isLiveFn(d, now)).length;
  const expired = postedDocs.filter((d) => isExpiredFn(d, now)).length;
  const appCount = sumWeightedDocs(applications.filter((a) => idSet.has(toIdStr(a[targetKey]))));
  return { total: postedDocs.length, free, paid, active, expired, applications: appCount };
};

const buildJobsInternshipsSection = (ctx) => {
  const jobStats = summarizeKindStats(
    ctx.jobs,
    isLiveJob,
    isExpiredJob,
    ctx.applications,
    "jobId",
    ctx.now
  );
  const internStats = summarizeKindStats(
    ctx.internships,
    isLiveInternship,
    isExpiredInternship,
    ctx.applications,
    "internshipId",
    ctx.now
  );
  const activeTotal = jobStats.active + internStats.active;
  const expiredTotal = jobStats.expired + internStats.expired;

  const [jobFreePct, jobPaidPct] = computePercentages([jobStats.free, jobStats.paid], 0);
  const [internFreePct, internPaidPct] = computePercentages([internStats.free, internStats.paid], 0);

  return {
    kpis: [
      {
        id: "total-jobs-posted",
        label: "Total Jobs Posted",
        value: jobStats.total.toLocaleString("en-IN"),
        subtext: "All-time full-time postings",
        labelClassName: "text-slate-800",
        valueClassName: "text-slate-900",
        subtextClassName: "text-blue-600/80",
      },
      {
        id: "total-internships-posted",
        label: "Total Internships Posted",
        value: internStats.total.toLocaleString("en-IN"),
        subtext: "All-time internship postings",
        labelClassName: "text-slate-800",
        valueClassName: "text-slate-900",
        subtextClassName: "text-blue-600/80",
      },
      {
        id: "active-opportunities",
        label: "Active Opportunities",
        value: activeTotal.toLocaleString("en-IN"),
        subtext: "Currently accepting applications",
        labelClassName: "text-slate-800",
        valueClassName: "text-slate-900",
        subtextClassName: "text-emerald-700/80",
      },
      {
        id: "expired-opportunities",
        label: "Expired Opportunities",
        value: expiredTotal.toLocaleString("en-IN"),
        subtext: "Past live visibility window",
        labelClassName: "text-slate-800",
        valueClassName: "text-slate-900",
        subtextClassName: "text-amber-700/80",
      },
    ],
    statusRows: [
      {
        type: "Full-Time",
        total: jobStats.total.toLocaleString("en-IN"),
        free: jobStats.free.toLocaleString("en-IN"),
        paid: jobStats.paid.toLocaleString("en-IN"),
        active: jobStats.active.toLocaleString("en-IN"),
        applications: jobStats.applications.toLocaleString("en-IN"),
      },
      {
        type: "Internships",
        total: internStats.total.toLocaleString("en-IN"),
        free: internStats.free.toLocaleString("en-IN"),
        paid: internStats.paid.toLocaleString("en-IN"),
        active: internStats.active.toLocaleString("en-IN"),
        applications: internStats.applications.toLocaleString("en-IN"),
      },
    ],
    freeVsPaidMix: [
      {
        label: `Full-Time (${jobStats.total.toLocaleString("en-IN")})`,
        labelClassName: "text-slate-800",
        freeText: jobStats.free.toLocaleString("en-IN"),
        paidText: jobStats.paid.toLocaleString("en-IN"),
        freePercent: jobFreePct,
        paidPercent: jobPaidPct,
      },
      {
        label: `Internships (${internStats.total.toLocaleString("en-IN")})`,
        labelClassName: "text-[#1D4ED8]",
        freeText: internStats.free.toLocaleString("en-IN"),
        paidText: internStats.paid.toLocaleString("en-IN"),
        freePercent: internFreePct,
        paidPercent: internPaidPct,
      },
    ],
  };
};

const getPostOpenings = (doc) => Math.max(0, Number(doc?.numberOfOpenings) || 0);

const sumOpenings = (docs) =>
  docs.reduce((acc, doc) => acc + getPostOpenings(doc), 0);

const buildLiveVacanciesSection = (ctx) => {
  const liveJobs = ctx.jobs.filter((j) => isLiveJob(j, ctx.now));
  const liveInternships = ctx.internships.filter((i) => isLiveInternship(i, ctx.now));

  const jobSeats = sumOpenings(liveJobs);
  const internSeats = sumOpenings(liveInternships);
  const totalSeats = jobSeats + internSeats;

  const fresherJobs = liveJobs.filter((j) => isFresherRole(j, false));
  const fresherInternships = liveInternships.filter((i) => isFresherRole(i, true));
  const freshersSeats = sumOpenings(fresherJobs) + sumOpenings(fresherInternships);
  const experiencedSeats = Math.max(0, totalSeats - freshersSeats);
  const premiumSeats = sumOpenings(
    [...liveJobs, ...liveInternships].filter((p) => isManagedPost(p) || isPaidPost(p))
  );

  const seatsByMode = { "On-site": 0, Remote: 0, Hybrid: 0 };
  for (const post of [...liveJobs, ...liveInternships]) {
    const mode = normalizeWorkModeLabel(post.workMode);
    seatsByMode[mode] += getPostOpenings(post);
  }
  const modePercents = computePercentages(
    [seatsByMode["On-site"], seatsByMode.Remote, seatsByMode.Hybrid],
    1
  );

  return {
    kpis: [
      {
        id: "total-live-vacancies",
        label: "Total Live Vacancies",
        value: totalSeats.toLocaleString("en-IN"),
        labelClassName: "text-slate-900",
        valueClassName: "text-slate-700",
      },
      {
        id: "full-time-vacancies",
        label: "Full-Time Vacancies",
        value: jobSeats.toLocaleString("en-IN"),
        labelClassName: "text-slate-900",
        valueClassName: "text-slate-700",
      },
      {
        id: "internship-vacancies",
        label: "Internship Vacancies",
        value: internSeats.toLocaleString("en-IN"),
        labelClassName: "text-slate-900",
        valueClassName: "text-slate-700",
      },
      {
        id: "freshers-vacancies",
        label: "Freshers Vacancies",
        value: freshersSeats.toLocaleString("en-IN"),
        labelClassName: "text-slate-900",
        valueClassName: "text-slate-700",
      },
      {
        id: "experienced-vacancies",
        label: "Experienced Vacancies",
        value: experiencedSeats.toLocaleString("en-IN"),
        labelClassName: "text-slate-900",
        valueClassName: "text-slate-700",
      },
      {
        id: "premium-opps-vacancies",
        label: "Premium Opps Vacancies",
        value: premiumSeats.toLocaleString("en-IN"),
        labelClassName: "text-slate-900",
        valueClassName: "text-slate-700",
      },
    ],
    vacancyTypeBars: [
      {
        label: "Full-Time",
        count: jobSeats,
        display: jobSeats.toLocaleString("en-IN"),
        color: "#1c294e",
        valueClassName: "text-slate-800",
        labelClassName: "text-slate-600",
      },
      {
        label: "Internship",
        count: internSeats,
        display: internSeats.toLocaleString("en-IN"),
        color: "#097f4c",
        valueClassName: "text-[#0284C7]",
        labelClassName: "text-[#0284C7]",
      },
      {
        label: "Fresher",
        count: freshersSeats,
        display: freshersSeats.toLocaleString("en-IN"),
        color: "#4F46E5",
        valueClassName: "text-[#4F46E5]",
        labelClassName: "text-[#4F46E5]",
      },
      {
        label: "Experienced",
        count: experiencedSeats,
        display: experiencedSeats.toLocaleString("en-IN"),
        color: "#D97706",
        valueClassName: "text-[#B45309]",
        labelClassName: "text-[#B45309]",
      },
      {
        label: "Premium",
        count: premiumSeats,
        display: premiumSeats.toLocaleString("en-IN"),
        color: "#4aac8d",
        valueClassName: "text-[#047857]",
        labelClassName: "text-[#047857]",
      },
    ],
    workModeItems: [
      {
        mode: "On-site",
        count: seatsByMode["On-site"],
        countText: `${seatsByMode["On-site"].toLocaleString("en-IN")} (${modePercents[0]}%)`,
        percent: modePercents[0],
        barClassName: "bg-[#1E3A8A]",
        modeClassName: "text-slate-800",
        valueClassName: "text-slate-900",
      },
      {
        mode: "Remote",
        count: seatsByMode.Remote,
        countText: `${seatsByMode.Remote.toLocaleString("en-IN")} (${modePercents[1]}%)`,
        percent: modePercents[1],
        barClassName: "bg-[#059669]",
        modeClassName: "text-[#047857]",
        valueClassName: "text-[#047857]",
      },
      {
        mode: "Hybrid",
        count: seatsByMode.Hybrid,
        countText: `${seatsByMode.Hybrid.toLocaleString("en-IN")} (${modePercents[2]}%)`,
        percent: modePercents[2],
        barClassName: "bg-[#1D4ED8]",
        modeClassName: "text-[#1D4ED8]",
        valueClassName: "text-[#1D4ED8]",
      },
    ],
  };
};

const buildCandidateActivitySection = (ctx) => {
  const newRegistrationsMonth =
    ctx.candidateStats?.newRegistrationsMonth ??
    ctx.candidates.filter((c) => isInRange(c.createdAt, ctx.currentMonthBounds)).length;
  const completedProfiles =
    ctx.candidateStats?.completedProfiles ??
    ctx.candidates.filter((c) => c.profileCompleted === true).length;
  const openToWork =
    ctx.candidateStats?.openToWork ??
    ctx.candidates.filter((c) => c.preferences?.openToWork === true).length;
  const monthName = MONTH_FULL[ctx.istParts.monthIndex];

  let internshipOnly = ctx.candidateStats?.prefs?.internshipOnly ?? 0;
  let intAndFresher = ctx.candidateStats?.prefs?.intAndFresher ?? 0;
  let fresherOnly = ctx.candidateStats?.prefs?.fresherOnly ?? 0;
  let experiencedJobs = ctx.candidateStats?.prefs?.experiencedJobs ?? 0;

  if (!ctx.candidateStats) {
    for (const c of ctx.candidates) {
      const types = (c.preferences?.preferredJobTypes || []).map((t) => String(t).toLowerCase());
      const wantsInternship = types.some((t) => t.includes("intern"));
      const wantsJob = types.some((t) => !t.includes("intern") && t.length > 0);
      const hasExp = c.experience?.hasFullTimeExperience === true;

      if (hasExp) experiencedJobs += 1;
      else if (wantsInternship && wantsJob) intAndFresher += 1;
      else if (wantsInternship) internshipOnly += 1;
      else fresherOnly += 1;
    }
  }

  const paidOrManagedPostIds = new Set();
  for (const item of [...ctx.jobs, ...ctx.internships]) {
    if (isPaidPost(item) || isManagedPost(item)) paidOrManagedPostIds.add(toIdStr(item._id));
  }

  let freeApps = 0;
  let premiumApps = 0;
  for (const app of ctx.applications) {
    const w = Number(app?.count ?? 1);
    if (paidOrManagedPostIds.has(getApplicationTargetId(app))) premiumApps += w;
    else freeApps += w;
  }

  const paidCareerCount = ctx.careerGuidances.filter(
    (d) => String(d.paymentStatus || "").toUpperCase() === "SUCCESS"
  ).length;

  return {
    kpis: [
      {
        id: "new-registrations",
        label: "New Registrations (This Month)",
        value: newRegistrationsMonth.toLocaleString("en-IN"),
        subtext: `Joined in ${monthName} ${ctx.istParts.year}`,
        valueClassName: "text-slate-900",
      },
      {
        id: "completed-profile",
        label: "Completed Profile",
        value: completedProfiles.toLocaleString("en-IN"),
        subtext: "100% profile completed",
        valueClassName: "text-slate-900",
      },
      {
        id: "open-to-work",
        label: "Open to Work",
        value: openToWork.toLocaleString("en-IN"),
        subtext: "Actively seeking opportunities",
        valueClassName: "text-slate-900",
      },
      {
        id: "job-applications",
        label: "Job Applications",
        value: ctx.totalApplicationsCount.toLocaleString("en-IN"),
        subtext: "Total applications submitted",
        valueClassName: "text-slate-900",
      },
    ],
    preferenceRows: [
      {
        category: "Internship Only",
        count: internshipOnly,
        display: internshipOnly.toLocaleString("en-IN"),
        shortLabel: "Internship",
        color: "#3B82F6",
        countClassName: "text-slate-900",
      },
      {
        category: "Internship + Fresher Jobs",
        count: intAndFresher,
        display: intAndFresher.toLocaleString("en-IN"),
        shortLabel: "Int + Fresher",
        color: "#1D4ED8",
        countClassName: "text-[#1D4ED8]",
      },
      {
        category: "Fresher Jobs Only",
        count: fresherOnly,
        display: fresherOnly.toLocaleString("en-IN"),
        shortLabel: "Fresher Only",
        color: "#1E3A8A",
        countClassName: "text-slate-900",
      },
      {
        category: "Experienced Jobs",
        count: experiencedJobs,
        display: experiencedJobs.toLocaleString("en-IN"),
        shortLabel: "Experienced",
        color: "#059669",
        countClassName: "text-slate-900",
      },
    ],
    platformActivityRows: [
      {
        label: "Free Job Applications",
        value: freeApps.toLocaleString("en-IN"),
        numericValue: freeApps,
        valueClassName: "text-slate-900",
        isTotal: false,
      },
      {
        label: "Premium Job Applications",
        value: premiumApps.toLocaleString("en-IN"),
        numericValue: premiumApps,
        valueClassName: "text-[#1D4ED8]",
        isTotal: false,
      },
      {
        label: "Career Support Enrollment",
        value: paidCareerCount.toLocaleString("en-IN"),
        numericValue: paidCareerCount,
        valueClassName: "text-slate-900",
        isTotal: false,
      },
      {
        label: "Internship Program Enrollment",
        value: ctx.internshipEnrollments.length.toLocaleString("en-IN"),
        numericValue: ctx.internshipEnrollments.length,
        valueClassName: "text-slate-900",
        isTotal: false,
      },
      {
        label: "Corporate Launchpad",
        value: ctx.launchpadEnrollments.length.toLocaleString("en-IN"),
        numericValue: ctx.launchpadEnrollments.length,
        valueClassName: "text-slate-900",
        isTotal: false,
      },
      {
        label: "Total Selected Candidates",
        value: ctx.selectedApplicationsCount.toLocaleString("en-IN"),
        numericValue: ctx.selectedApplicationsCount,
        valueClassName: "text-[#059669]",
        isTotal: true,
      },
    ],
  };
};

const buildRecruiterCompanySection = (ctx) => {
  const verifiedCount = ctx.recruiters.filter(
    (r) => r.accountStatus === "approved" || r.isCompanyVerified === true
  ).length;
  const underReviewCount = ctx.recruiters.filter((r) => r.accountStatus === "under_review").length;
  const blockedCount = ctx.recruiters.filter((r) => {
    const u = ctx.userById.get(toIdStr(r.userId));
    return (
      r.accountStatus === "rejected" ||
      r.accountStatus === "on_hold" ||
      (u && u.isActive === false)
    );
  }).length;

  const companyGroups = new Map();
  const recruiterToCompanyKey = new Map();
  const postToCompanyKey = new Map();

  const ensureGroup = (key, displayName) => {
    if (!companyGroups.has(key)) {
      companyGroups.set(key, {
        company: displayName,
        recruitersSet: new Set(),
        totalPosts: 0,
        freePosts: 0,
        paidPosts: 0,
        selected: 0,
      });
    }
    return companyGroups.get(key);
  };

  for (const rec of ctx.recruiters) {
    const recId = toIdStr(rec._id);
    const comp = ctx.companyById.get(toIdStr(rec.companyId));
    const displayName = comp?.organizationName || rec.companyName || "Independent Recruiter";
    const groupKey = toIdStr(rec.companyId) || displayName.toLowerCase();
    recruiterToCompanyKey.set(recId, groupKey);
    ensureGroup(groupKey, displayName).recruitersSet.add(recId);
  }

  for (const post of [...ctx.jobs, ...ctx.internships]) {
    if (isDraftOrPendingPost(post)) continue;
    const recId = toIdStr(post.recruiterId);
    const compId = toIdStr(post.companyId);
    const groupKey = recruiterToCompanyKey.get(recId) || compId;
    if (!groupKey) continue;
    const comp = ctx.companyById.get(compId);
    const bucket = ensureGroup(groupKey, comp?.organizationName || "Registered Company");
    postToCompanyKey.set(toIdStr(post._id), groupKey);
    bucket.totalPosts += 1;
    if (isPaidPost(post) || isManagedPost(post)) bucket.paidPosts += 1;
    else bucket.freePosts += 1;
  }

  for (const app of ctx.selectedApplications) {
    const groupKey = postToCompanyKey.get(getApplicationTargetId(app));
    if (!groupKey || !companyGroups.has(groupKey)) continue;
    companyGroups.get(groupKey).selected += Number(app?.count ?? 1);
  }

  const planRows = [...companyGroups.values()]
    .map((g) => ({
      company: g.company,
      recruitersCount: g.recruitersSet.size,
      totalPostsCount: g.totalPosts,
      freePostsCount: g.freePosts,
      paidPostsCount: g.paidPosts,
      selectedCount: g.selected,
      recruiters: g.recruitersSet.size.toLocaleString("en-IN"),
      totalPosts: g.totalPosts.toLocaleString("en-IN"),
      freePosts: g.freePosts.toLocaleString("en-IN"),
      paidPosts: g.paidPosts.toLocaleString("en-IN"),
      selected: g.selected.toLocaleString("en-IN"),
    }))
    .filter((r) => r.totalPostsCount > 0 || r.recruitersCount > 0)
    .sort((a, b) => b.totalPostsCount - a.totalPostsCount || b.selectedCount - a.selectedCount)
    .slice(0, 8);

  return {
    kpis: [
      {
        id: "total-recruiter-accounts",
        label: "Total Recruiter Accounts",
        value: ctx.recruiters.length.toLocaleString("en-IN"),
        valueClassName: "text-slate-900",
      },
      {
        id: "verified-recruiters",
        label: "Verified Recruiters",
        value: verifiedCount.toLocaleString("en-IN"),
        valueClassName: "text-[#059669]",
      },
      {
        id: "under-verification",
        label: "Under Verification",
        value: underReviewCount.toLocaleString("en-IN"),
        valueClassName: "text-[#D97706]",
      },
      {
        id: "blocked-recruiters",
        label: "Blocked",
        value: blockedCount.toLocaleString("en-IN"),
        valueClassName: "text-[#E11D48]",
      },
    ],
    planRows,
  };
};

const buildEnquiryManagementSection = (ctx) => {
  const totalEnquiries = ctx.enquiryChannels.reduce((acc, r) => acc + r.total, 0);
  const openEnquiries = ctx.enquiryChannels.reduce((acc, r) => acc + r.pending + r.inProgress, 0);
  const resolvedEnquiries = ctx.enquiryChannels.reduce((acc, r) => acc + r.resolved, 0);

  return {
    kpis: [
      {
        id: "total-enquiries",
        label: "Total Enquiries",
        value: totalEnquiries.toLocaleString("en-IN"),
        valueClassName: "text-slate-900",
      },
      {
        id: "new-pending-enquiries",
        label: "New / Pending Enquiries",
        value: openEnquiries.toLocaleString("en-IN"),
        valueClassName: "text-[#EA580C]",
      },
      {
        id: "resolved-enquiries",
        label: "Resolved Enquiries",
        value: resolvedEnquiries.toLocaleString("en-IN"),
        valueClassName: "text-[#059669]",
      },
    ],
    sources: ctx.enquiryChannels.map((row) => ({
      id: row.id,
      category: row.category,
      route: row.route,
      today: row.today.toLocaleString("en-IN"),
      thisMonth: row.thisMonth.toLocaleString("en-IN"),
      total: row.total.toLocaleString("en-IN"),
      status: row.status,
      numericTotal: row.total,
      numericPending: row.pending,
    })),
  };
};

const buildPendingActionsSection = (ctx) => {
  const recruitersPending = ctx.recruiters.filter((r) => r.accountStatus === "under_review").length;
  const postsUnderReview = [...ctx.jobs, ...ctx.internships].filter(
    (p) => p.status === "UNDER_REVIEW"
  ).length;
  const lpReviewPending = ctx.launchpadApplications.filter(
    (a) => a.applicationStatus === "SUBMITTED" && a.reviewStatus === "UNDER_REVIEW"
  ).length;
  const openCareerTickets = ctx.careerGuidances.reduce(
    (acc, d) => acc + (d.tickets || []).filter((t) => t.status !== "Completed").length,
    0
  );
  const openEnquiries = ctx.enquiryChannels.reduce((acc, c) => acc + c.pending + c.inProgress, 0);

  return [
    {
      id: "pending-verifications",
      badge: "Pending Verifications",
      badgeClassName: "bg-amber-50 text-[#B45309]",
      count: recruitersPending + postsUnderReview,
      title: `${recruitersPending.toLocaleString("en-IN")} Recruiter Accounts & ${postsUnderReview.toLocaleString("en-IN")} Postings Under Review`,
      description:
        "Company KYC checks and recruiter job/internship postings awaiting moderation.",
      actionLabel: "Verify",
      actionVariant: "primary",
      route: "/admin/under-review",
    },
    {
      id: "payment-approvals",
      badge: "Payment Approvals",
      badgeClassName: "bg-blue-50 text-[#1D4ED8]",
      count: lpReviewPending,
      title: `${lpReviewPending.toLocaleString("en-IN")} Corporate Launchpad Enrollments Awaiting Approval`,
      description:
        "Portal registration applications awaiting admin review and offline fee ledger activation.",
      actionLabel: "Review",
      actionVariant: "primary",
      route: "/admin/corporate-launchpad-enrollments",
    },
    {
      id: "career-support-sessions",
      badge: "Career Support Sessions",
      badgeClassName: "bg-amber-50 text-[#B45309]",
      count: openCareerTickets,
      title: `${openCareerTickets.toLocaleString("en-IN")} Students Pending Mentorship Sessions`,
      description:
        "Active Career Support enrollees waiting in queue for mentorship session resolution.",
      actionLabel: "Schedule",
      actionVariant: "secondary",
      route: "/admin/career-support-tickets",
    },
    {
      id: "unassigned-enquiries",
      badge: "Unassigned Enquiries",
      badgeClassName: "bg-rose-50 text-[#E11D48]",
      count: openEnquiries,
      title: `${openEnquiries.toLocaleString("en-IN")} New / Pending Enquiries Across Channels`,
      description:
        "Student, College/TPO, Company, and Program enquiries awaiting counselor assignment.",
      actionLabel: "Assign",
      actionVariant: "secondary",
      route: "/admin/college-tpo-enquiries",
    },
  ];
};

const resolvePortalForUserDoc = (user, candidateUserIds, recruiterUserIds) => {
  const fromRole = resolvePortalForRole(user?.role);
  if (fromRole) return fromRole;
  const uid = toIdStr(user?._id);
  if (!uid) return null;
  if (recruiterUserIds.has(uid)) return "recruiter";
  if (candidateUserIds.has(uid)) return "student";
  return null;
};

const buildPortalLoginWindowStats = (
  ctx,
  range,
  candidateUserIds,
  recruiterUserIds,
  bucketKey = null
) => {
  const preAgg = bucketKey ? ctx.trafficAggregates?.logins?.[bucketKey] : null;
  const uniqueIds = { student: new Set(), recruiter: new Set() };
  const eventUserIds = { student: new Set(), recruiter: new Set() };
  const eventCounts = {
    student: preAgg ? preAgg.studentTotal : 0,
    recruiter: preAgg ? preAgg.recruiterTotal : 0,
  };
  const legacyOnlyCounts = { student: 0, recruiter: 0 };

  if (preAgg) {
    for (const id of preAgg.studentIds || []) {
      const s = String(id);
      uniqueIds.student.add(s);
      eventUserIds.student.add(s);
    }
    for (const id of preAgg.recruiterIds || []) {
      const s = String(id);
      uniqueIds.recruiter.add(s);
      eventUserIds.recruiter.add(s);
    }
  } else {
    for (const ev of ctx.loginEvents) {
      if (!isInRange(ev?.loggedInAt, range)) continue;
      const portal = ev?.portal === "recruiter" ? "recruiter" : ev?.portal === "student" ? "student" : null;
      if (!portal) continue;
      eventCounts[portal] += 1;
      const uid = toIdStr(ev.userId);
      if (uid) {
        uniqueIds[portal].add(uid);
        eventUserIds[portal].add(uid);
      }
    }
  }

  for (const user of ctx.users) {
    if (!isInRange(user?.lastLogin, range)) continue;
    const portal = resolvePortalForUserDoc(user, candidateUserIds, recruiterUserIds);
    if (!portal) continue;
    const uid = toIdStr(user._id);
    if (uid && !uniqueIds[portal].has(uid)) {
      uniqueIds[portal].add(uid);
      if (!eventUserIds[portal].has(uid)) {
        legacyOnlyCounts[portal] += 1;
      }
    }
  }

  const student = {
    unique: uniqueIds.student.size,
    total: eventCounts.student + legacyOnlyCounts.student,
  };
  const recruiter = {
    unique: uniqueIds.recruiter.size,
    total: eventCounts.recruiter + legacyOnlyCounts.recruiter,
  };

  return {
    student,
    recruiter,
    combined: {
      unique: student.unique + recruiter.unique,
      total: student.total + recruiter.total,
    },
  };
};

const buildPublicVisitWindowStats = (ctxOrVisits, range, bucketKey = null) => {
  const preAgg = !Array.isArray(ctxOrVisits) && bucketKey
    ? ctxOrVisits?.trafficAggregates?.visits?.[bucketKey]
    : null;
  if (preAgg) {
    return {
      uniqueVisitors: Number(preAgg.uniqueVisitors || 0),
      overallViews: Number(preAgg.overallViews || 0),
    };
  }

  const publicVisits = Array.isArray(ctxOrVisits) ? ctxOrVisits : ctxOrVisits?.publicVisits || [];
  const uniqueVisitors = new Set();
  let overallViews = 0;

  for (const visit of publicVisits) {
    if (!isInRange(visit?.visitedAt, range)) continue;
    overallViews += 1;
    const key = String(visit?.visitorKey || "").trim();
    if (key) uniqueVisitors.add(key);
  }

  return {
    uniqueVisitors: uniqueVisitors.size,
    overallViews,
  };
};

const makeIstHourRange = (year, monthIndex, day, startHour, endHour) => ({
  start: new Date(Date.UTC(year, monthIndex, day, startHour, 0, 0, 0) - IST_OFFSET_MS),
  end: new Date(Date.UTC(year, monthIndex, day, endHour, 59, 59, 999) - IST_OFFSET_MS),
});

const buildDayPartBuckets = (dateParts) => [
  { label: "Morning", range: makeIstHourRange(dateParts.year, dateParts.monthIndex, dateParts.day, 0, 11) },
  { label: "Afternoon", range: makeIstHourRange(dateParts.year, dateParts.monthIndex, dateParts.day, 12, 16) },
  { label: "Evening", range: makeIstHourRange(dateParts.year, dateParts.monthIndex, dateParts.day, 17, 20) },
  { label: "Night", range: makeIstHourRange(dateParts.year, dateParts.monthIndex, dateParts.day, 21, 23) },
];

const buildMonthWeekBuckets = ({ year, monthIndex }) => {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const buckets = [];
  for (let weekStart = 1, idx = 1; weekStart <= lastDay; weekStart += 7, idx += 1) {
    const weekEnd = Math.min(lastDay, weekStart + 6);
    buckets.push({
      label: `Wk ${idx}`,
      range: makeIstRange(year, monthIndex, weekStart, year, monthIndex, weekEnd),
    });
  }
  return buckets;
};

const buildYearMonthBuckets = (year) =>
  MONTH_SHORT.map((label, monthIndex) => ({
    label,
    range: getIstMonthBounds(`${year}-${pad2(monthIndex + 1)}`),
  }));

const buildCustomRangeBuckets = (startKey, endKey) => {
  if (startKey === endKey) {
    const parts = getIstDateParts(getIstDateKeyBounds(startKey).start);
    return buildDayPartBuckets(parts);
  }

  const startBounds = getIstDateKeyBounds(startKey);
  const endBounds = getIstDateKeyBounds(endKey);
  const dayCount =
    Math.floor((endBounds.end.getTime() - startBounds.start.getTime()) / DAY_MS) + 1;

  if (dayCount <= 31) {
    const buckets = [];
    for (let i = 0; i < dayCount; i += 1) {
      const refParts = getIstDateParts(new Date(startBounds.start.getTime() + i * DAY_MS));
      buckets.push({
        label: `${refParts.day} ${MONTH_SHORT[refParts.monthIndex]}`,
        range: getIstDateKeyBounds(refParts.dateKey),
      });
    }
    return buckets;
  }

  const startParts = getIstDateParts(startBounds.start);
  const endParts = getIstDateParts(endBounds.end);
  const buckets = [];
  let cursor = new Date(Date.UTC(startParts.year, startParts.monthIndex, 1));
  const limit = new Date(Date.UTC(endParts.year, endParts.monthIndex, 1));

  while (cursor <= limit && buckets.length < 24) {
    const y = cursor.getUTCFullYear();
    const m = cursor.getUTCMonth();
    const monthBounds = getIstMonthBounds(`${y}-${pad2(m + 1)}`);
    buckets.push({
      label: `${MONTH_SHORT[m]} '${String(y).slice(-2)}`,
      range: {
        start: new Date(Math.max(monthBounds.start.getTime(), startBounds.start.getTime())),
        end: new Date(Math.min(monthBounds.end.getTime(), endBounds.end.getTime())),
      },
    });
    cursor = new Date(Date.UTC(y, m + 1, 1));
  }

  return buckets;
};

const computeTrafficTrend = (
  ctx,
  buckets,
  candidateUserIds,
  recruiterUserIds,
  keyPrefix = ""
) =>
  buckets.map(({ label, range }, idx) => {
    const bucketKey = keyPrefix ? `${keyPrefix}_${idx}` : null;
    const loginStats = buildPortalLoginWindowStats(
      ctx,
      range,
      candidateUserIds,
      recruiterUserIds,
      bucketKey
    );
    const visitStats = buildPublicVisitWindowStats(ctx, range, bucketKey);
    return {
      label,
      loginsTotal: loginStats.combined.total,
      loginsUnique: loginStats.combined.unique,
      studentTotal: loginStats.student.total,
      studentUnique: loginStats.student.unique,
      recruiterTotal: loginStats.recruiter.total,
      recruiterUnique: loginStats.recruiter.unique,
      visitsTotal: visitStats.overallViews,
      visitsUnique: visitStats.uniqueVisitors,
    };
  });

export const buildTrafficFacetDescriptors = ({
  trafficStartDate = "",
  trafficEndDate = "",
  now = new Date(),
} = {}) => {
  const istParts = getIstDateParts(now);
  const descriptors = [
    { key: "today", range: getIstDayBounds(now) },
    { key: "thisMonth", range: getIstMonthBounds(istParts.monthKey) },
    { key: "thisYear", range: getIstYearBounds(now) },
  ];

  buildDayPartBuckets(istParts).forEach((b, idx) =>
    descriptors.push({ key: `today_${idx}`, range: b.range })
  );
  buildMonthWeekBuckets(istParts).forEach((b, idx) =>
    descriptors.push({ key: `thisMonth_${idx}`, range: b.range })
  );
  buildYearMonthBuckets(istParts.year).forEach((b, idx) =>
    descriptors.push({ key: `thisYear_${idx}`, range: b.range })
  );

  const cleanStart = String(trafficStartDate || "").trim();
  const cleanEnd = String(trafficEndDate || "").trim();
  if (cleanStart || cleanEnd) {
    let startKey = cleanStart || cleanEnd;
    let endKey = cleanEnd || cleanStart;
    if (startKey > endKey) [startKey, endKey] = [endKey, startKey];
    const startBounds = getIstDateKeyBounds(startKey);
    const endBounds = getIstDateKeyBounds(endKey);
    if (startBounds && endBounds) {
      descriptors.push({
        key: "custom",
        range: { start: startBounds.start, end: endBounds.end },
      });
      buildCustomRangeBuckets(startKey, endKey).forEach((b, idx) =>
        descriptors.push({ key: `custom_${idx}`, range: b.range })
      );
    }
  }

  return descriptors;
};

const buildCustomTrafficStats = (
  ctx,
  { trafficStartDate = "", trafficEndDate = "" },
  candidateUserIds,
  recruiterUserIds
) => {
  const cleanStart = String(trafficStartDate || "").trim();
  const cleanEnd = String(trafficEndDate || "").trim();
  if (!cleanStart && !cleanEnd) return null;

  let startKey = cleanStart || cleanEnd;
  let endKey = cleanEnd || cleanStart;
  if (startKey > endKey) {
    [startKey, endKey] = [endKey, startKey];
  }

  const startBounds = getIstDateKeyBounds(startKey);
  const endBounds = getIstDateKeyBounds(endKey);
  if (!startBounds || !endBounds) return null;

  const range = { start: startBounds.start, end: endBounds.end };
  const buckets = buildCustomRangeBuckets(startKey, endKey);

  return {
    startDate: startKey,
    endDate: endKey,
    logins: buildPortalLoginWindowStats(ctx, range, candidateUserIds, recruiterUserIds, "custom"),
    preLoginVisits: buildPublicVisitWindowStats(ctx, range, "custom"),
    trend: computeTrafficTrend(ctx, buckets, candidateUserIds, recruiterUserIds, "custom"),
  };
};

const buildPortalTrafficSection = (ctx, trafficFilter = {}) => {
  const candidateUserIds = new Set(
    [
      ...ctx.candidates.map((c) => toIdStr(c.userId)),
      ...(ctx.candidateStats?.extraCandidateUserIds || []).map((id) => toIdStr(id)),
    ].filter(Boolean)
  );
  const recruiterUserIds = new Set(
    ctx.nonDeletedRecruiters.map((r) => toIdStr(r.userId)).filter(Boolean)
  );

  const windows = [
    ["today", ctx.todayBounds],
    ["thisMonth", ctx.currentMonthBounds],
    ["thisYear", ctx.yearBounds],
  ];

  const logins = {};
  const preLoginVisits = {};

  for (const [key, range] of windows) {
    logins[key] = buildPortalLoginWindowStats(ctx, range, candidateUserIds, recruiterUserIds, key);
    preLoginVisits[key] = buildPublicVisitWindowStats(ctx, range, key);
  }

  const trends = {
    today: computeTrafficTrend(
      ctx,
      buildDayPartBuckets(ctx.istParts),
      candidateUserIds,
      recruiterUserIds,
      "today"
    ),
    thisMonth: computeTrafficTrend(
      ctx,
      buildMonthWeekBuckets(ctx.istParts),
      candidateUserIds,
      recruiterUserIds,
      "thisMonth"
    ),
    thisYear: computeTrafficTrend(
      ctx,
      buildYearMonthBuckets(ctx.istParts.year),
      candidateUserIds,
      recruiterUserIds,
      "thisYear"
    ),
  };

  return {
    logins,
    preLoginVisits,
    trends,
    custom: buildCustomTrafficStats(ctx, trafficFilter, candidateUserIds, recruiterUserIds),
  };
};

export const buildMasterDashboardPayload = (
  raw = {},
  {
    month = "ALL_MONTHS",
    date = "",
    trafficStartDate = "",
    trafficEndDate = "",
    now = new Date(),
  } = {}
) => {
  const filter = resolvePeriodFilter({ month, date }, now);
  const ctx = buildContext(raw, filter, now);

  return {
    generatedAt: now.toISOString(),
    appliedFilter: {
      mode: filter.mode,
      month: filter.month,
      date: filter.date,
      label: filter.label,
    },
    availableMonths: ctx.availableMonths,
    portalTraffic: buildPortalTrafficSection(ctx, { trafficStartDate, trafficEndDate }),
    overview: buildOverviewCards(ctx),
    modelWiseBusiness: buildModelWiseCards(ctx),
    revenueAnalysis: buildRevenueSection(ctx),
    jobsAndInternships: buildJobsInternshipsSection(ctx),
    liveVacancies: buildLiveVacanciesSection(ctx),
    candidateActivity: buildCandidateActivitySection(ctx),
    recruiterCompany: buildRecruiterCompanySection(ctx),
    enquiryManagement: buildEnquiryManagementSection(ctx),
    pendingActions: buildPendingActionsSection(ctx),
  };
};
