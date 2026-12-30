export const DATE_FILTER_OPTIONS = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "month", label: "This Month" },
  { value: "year", label: "This Year" },
];

export const CATEGORY_FILTER_OPTIONS = [
  { value: "all", label: "All Categories" },
  { value: "referral", label: "Candidate Referral" },
  { value: "broker", label: "Broker Vouchers" },
  { value: "discount", label: "Discount Vouchers" },
  { value: "affiliate", label: "Affiliate Marketing" },
];

export const PROGRAM_ANALYTICS_OPTIONS = [
  { value: "all", label: "All Programs" },
  { value: "Internship Program", label: "Internship Program" },
  { value: "Corporate Launchpad", label: "Corporate Launchpad" },
];

export const CATEGORY_META = {
  referral: {
    id: "referral",
    label: "Candidate Referral",
    shortLabel: "Referral",
    color: "#2563EB",
    badgeCls: "bg-blue-50 text-blue-700 border-blue-200/80",
  },
  broker: {
    id: "broker",
    label: "Broker Vouchers",
    shortLabel: "Broker",
    color: "#059669",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  },
  discount: {
    id: "discount",
    label: "Discount Vouchers",
    shortLabel: "Discount",
    color: "#D97706",
    badgeCls: "bg-amber-50 text-amber-700 border-amber-200/80",
  },
  affiliate: {
    id: "affiliate",
    label: "Affiliate Marketing",
    shortLabel: "Affiliate",
    color: "#7C3AED",
    badgeCls: "bg-violet-50 text-violet-700 border-violet-200/80",
  },
};

export const CATEGORY_ORDER = ["referral", "broker", "discount", "affiliate"];

export const formatInr = (value) =>
  `₹${Math.round(Number(value || 0)).toLocaleString("en-IN")}`;

export const getTodayIstDateString = (now = new Date()) => {
  const istMs = new Date(now).getTime() + 330 * 60_000;
  return new Date(istMs).toISOString().slice(0, 10);
};

export const normalizeIsoDate = (value) => {
  if (!value) return "";
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";
  const istMs = parsed.getTime() + 330 * 60_000;
  return new Date(istMs).toISOString().slice(0, 10);
};

export const matchesDateRange = (dateStr, dateFilter, todayStr) => {
  if (dateFilter === "all") return true;
  if (!dateStr) return false;
  if (dateFilter === "today") return dateStr === todayStr;
  if (dateFilter === "month") return dateStr.slice(0, 7) === todayStr.slice(0, 7);
  if (dateFilter === "year") return dateStr.slice(0, 4) === todayStr.slice(0, 4);
  return true;
};

const sumBy = (items, getter) =>
  items.reduce((acc, item) => acc + Number(getter(item) || 0), 0);

const normalizePartnerRecords = (items = [], cat) =>
  (Array.isArray(items) ? items : []).map((item) => ({
    id: String(item.id || item._id || item.code),
    displayId: item.code || String(item.id || ""),
    code: item.code || "",
    cat,
    owner: item.name || item.voucherName || CATEGORY_META[cat].shortLabel,
    applicableProgram: item.applicableProgram || "Both Programs",
    createdAt: normalizeIsoDate(item.createdAt),
    events: (Array.isArray(item.appliedUsers) ? item.appliedUsers : []).map((u) => ({
      program: u.program || item.applicableProgram || "",
      date: normalizeIsoDate(u.appliedAt),
      revenue: Number(u.paidAmount || 0),
      discount: Number(u.discountAmount || 0),
      commission:
        u.commissionStatus === "Pending Payment"
          ? 0
          : Number(u.commissionEarned || 0),
    })),
    payoutEvents: (Array.isArray(item.transfers) ? item.transfers : []).map((t) => ({
      date: normalizeIsoDate(t.date),
      amount: Number(t.amount || 0),
    })),
    totalPaidAllTime: Number(item.transferredAmount || 0),
  }));

/**
 * Normalizes live records from Refer & Earn, Broker Vouchers, Discount Coupons,
 * and Affiliate Marketing into a unified analytics dataset.
 */
export const normalizeAnalyticsSources = ({
  referralAccounts = [],
  brokers = [],
  coupons = [],
  affiliates = [],
} = {}) => {
  const normalizedReferrals = (Array.isArray(referralAccounts) ? referralAccounts : []).map(
    (acc) => {
      const validReferrals = (Array.isArray(acc.referrals) ? acc.referrals : []).filter(
        (r) => r?.status !== "Voided"
      );
      const payouts = Array.isArray(acc.payouts) ? acc.payouts : [];
      return {
        id: String(acc.id || acc._id || acc.code),
        displayId: acc.hireshalaId || acc.code || String(acc.id || ""),
        code: acc.code || "",
        cat: "referral",
        owner: acc.name || "Candidate",
        applicableProgram: acc.program || "Internship Program",
        createdAt: normalizeIsoDate(acc.createdAt),
        events: validReferrals.map((r) => ({
          program: r.program || acc.program || "",
          date: normalizeIsoDate(r.createdAt),
          revenue: Number(r.amount || 0),
          discount: 0,
          commission: r.status === "Approved" ? Number(r.commission || 0) : 0,
        })),
        payoutEvents: payouts.map((p) => ({
          date: normalizeIsoDate(p.date),
          amount: Number(p.amount || 0),
        })),
        totalPaidAllTime: sumBy(payouts, (p) => p.amount),
      };
    }
  );

  const normalizedCoupons = (Array.isArray(coupons) ? coupons : []).map((c) => ({
    id: String(c.id || c._id || c.code),
    displayId: c.voucherId || c.code || String(c.id || ""),
    code: c.code || "",
    cat: "discount",
    owner: c.name || "Discount Campaign",
    applicableProgram: c.applicableProgram || "Both Programs",
    createdAt: normalizeIsoDate(c.createdAt),
    events: (Array.isArray(c.appliedCandidates) ? c.appliedCandidates : []).map((u) => ({
      program: u.program || c.applicableProgram || "",
      date: normalizeIsoDate(u.appliedAt),
      revenue: Number(u.paidAmount || 0),
      discount: Number(u.discountAmount || 0),
      commission: 0,
    })),
    payoutEvents: [],
    totalPaidAllTime: 0,
  }));

  return [
    ...normalizedReferrals,
    ...normalizePartnerRecords(brokers, "broker"),
    ...normalizedCoupons,
    ...normalizePartnerRecords(affiliates, "affiliate"),
  ];
};

const sourceSupportsProgram = (applicableProgram, programFilter) =>
  programFilter === "all" ||
  applicableProgram === "Both Programs" ||
  applicableProgram === programFilter;

/**
 * Filters normalized sources by date range, category, and program, and builds
 * summary KPIs, chart series, top performers, and report rows.
 */
export const computeAnalyticsView = ({
  sources = [],
  dateFilter = "all",
  categoryFilter = "all",
  programFilter = "all",
  todayStr = getTodayIstDateString(),
} = {}) => {
  const rows = [];

  for (const src of sources) {
    if (categoryFilter !== "all" && src.cat !== categoryFilter) continue;

    const matchingEvents = src.events.filter(
      (ev) =>
        (programFilter === "all" || ev.program === programFilter) &&
        matchesDateRange(ev.date, dateFilter, todayStr)
    );

    const hasCreatedMatch =
      sourceSupportsProgram(src.applicableProgram, programFilter) &&
      (dateFilter === "all" || matchesDateRange(src.createdAt, dateFilter, todayStr));

    if (matchingEvents.length === 0 && !hasCreatedMatch) continue;

    const earned = sumBy(matchingEvents, (ev) => ev.commission);
    const matchingPayouts = src.payoutEvents.filter((p) =>
      matchesDateRange(p.date, dateFilter, todayStr)
    );
    const paid =
      dateFilter === "all" && programFilter === "all"
        ? src.totalPaidAllTime
        : sumBy(matchingPayouts, (p) => p.amount);

    rows.push({
      id: src.id,
      displayId: src.displayId,
      code: src.code,
      cat: src.cat,
      categoryLabel: CATEGORY_META[src.cat]?.label || src.cat,
      owner: src.owner,
      program: programFilter === "all" ? src.applicableProgram : programFilter,
      createdAt: src.createdAt,
      uses: matchingEvents.length,
      revenue: sumBy(matchingEvents, (ev) => ev.revenue),
      discount: sumBy(matchingEvents, (ev) => ev.discount),
      earned,
      paid,
      pending: Math.max(0, earned - paid),
      internshipRevenue: sumBy(
        matchingEvents.filter((ev) => ev.program === "Internship Program"),
        (ev) => ev.revenue
      ),
      launchpadRevenue: sumBy(
        matchingEvents.filter((ev) => ev.program === "Corporate Launchpad"),
        (ev) => ev.revenue
      ),
    });
  }

  const totalEnrollments = sumBy(rows, (r) => r.uses);
  const totalRevenue = sumBy(rows, (r) => r.revenue);
  const totalDiscounts = sumBy(rows, (r) => r.discount);
  const totalEarned = sumBy(rows, (r) => r.earned);
  const totalPaid = sumBy(rows, (r) => r.paid);
  const pendingCommission = Math.max(0, totalEarned - totalPaid);

  const enrollmentSeries = CATEGORY_ORDER.map((cat) => ({
    key: cat,
    label: CATEGORY_META[cat].shortLabel,
    fullLabel: CATEGORY_META[cat].label,
    value: sumBy(
      rows.filter((r) => r.cat === cat),
      (r) => r.uses
    ),
    color: CATEGORY_META[cat].color,
  }));

  const programSeries = [
    {
      key: "Internship Program",
      label: "Internship",
      fullLabel: "Internship Program",
      value: sumBy(rows, (r) => r.internshipRevenue),
      color: "#2563EB",
    },
    {
      key: "Corporate Launchpad",
      label: "Corporate Launchpad",
      fullLabel: "Corporate Launchpad",
      value: sumBy(rows, (r) => r.launchpadRevenue),
      color: "#059669",
    },
  ];

  const groupedOwners = new Map();
  for (const r of rows) {
    const key = `${r.cat}::${r.owner}`;
    const prev = groupedOwners.get(key) || {
      id: key,
      owner: r.owner,
      cat: r.cat,
      categoryLabel: r.categoryLabel,
      uses: 0,
      revenue: 0,
    };
    prev.uses += r.uses;
    prev.revenue += r.revenue;
    groupedOwners.set(key, prev);
  }

  const topSources = [...groupedOwners.values()]
    .filter((item) => item.uses > 0)
    .sort((a, b) => b.uses - a.uses || b.revenue - a.revenue)
    .slice(0, 5)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  return {
    rows,
    summary: {
      totalEnrollments,
      totalRevenue,
      totalDiscounts,
      totalEarned,
      totalPaid,
      pendingCommission,
    },
    enrollmentSeries,
    programSeries,
    topSources,
  };
};

export const buildAnalyticsCsvRows = (rows = []) =>
  rows.map((r) => ({
    "Voucher ID": r.displayId || "",
    Code: r.code || "",
    Category: r.categoryLabel || "",
    Owner: r.owner || "",
    Program: r.program || "",
    Enrollments: r.uses ?? 0,
    Revenue: r.revenue ?? 0,
    Discount: r.discount ?? 0,
    "Commission Earned": r.earned ?? 0,
    "Commission Paid": r.paid ?? 0,
    "Commission Pending": r.pending ?? 0,
  }));
