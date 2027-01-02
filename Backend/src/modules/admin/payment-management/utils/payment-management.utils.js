import { PAYMENT_MODULES, PAYMENT_STATUSES } from "../../../payment/models/payment.model.js";
import {
  addCalendarMonths,
  getPlanDurationMonths,
} from "../../../career-guidance/career-guidance-plans.util.js";

export const PAYMENT_SERVICE_FILTERS = Object.freeze([
  "All",
  "Corporate Launchpad",
  "Internship Program",
  "Premium Opportunities",
  "Recruiter Job Post",
  "Career Support",
]);

const MODULE_TO_SERVICE_MAP = Object.freeze({
  [PAYMENT_MODULES.CORPORATE_LAUNCHPAD]: "Corporate Launchpad",
  [PAYMENT_MODULES.INTERNSHIP_PROGRAM]: "Internship Program",
  [PAYMENT_MODULES.JOB]: "Premium Opportunities",
  [PAYMENT_MODULES.INTERNSHIP]: "Premium Opportunities",
  [PAYMENT_MODULES.PREMIUM_OPPORTUNITY]: "Premium Opportunities",
  [PAYMENT_MODULES.RECRUITER_POSTING]: "Recruiter Job Post",
  [PAYMENT_MODULES.CAREER_GUIDANCE]: "Career Support",
});

const SERVICE_TO_MODULES_MAP = Object.freeze({
  "corporate launchpad": [PAYMENT_MODULES.CORPORATE_LAUNCHPAD],
  "internship program": [PAYMENT_MODULES.INTERNSHIP_PROGRAM],
  "premium opportunities": [
    PAYMENT_MODULES.JOB,
    PAYMENT_MODULES.INTERNSHIP,
    PAYMENT_MODULES.PREMIUM_OPPORTUNITY,
  ],
  "recruiter job post": [PAYMENT_MODULES.RECRUITER_POSTING],
  "career support": [PAYMENT_MODULES.CAREER_GUIDANCE],
});

const SERVICE_CHART_CONFIG = Object.freeze([
  { service: "Corporate Launchpad", color: "#2563EB" },
  { service: "Internship Program", color: "#10B981" },
  { service: "Premium Opportunities", color: "#8B5CF6" },
  { service: "Recruiter Job Post", color: "#F59E0B" },
  { service: "Career Support", color: "#06B6D4" },
]);

const SHORT_MONTHS = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

const pad2 = (n) => String(n).padStart(2, "0");

export const validDateOrNull = (val) => {
  if (!val) return null;
  const d = val instanceof Date ? new Date(val.getTime()) : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * Formats a date as YYYY-MM-DD in local calendar coordinates.
 */
export const toIsoDateKey = (date) => {
  const d = validDateOrNull(date);
  if (!d) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

/**
 * Formats a date for display: "DD MMM YYYY hh:mm AM/PM" or "DD MMM YYYY" when dateOnly is true.
 */
export const formatPaymentDateDisplay = (date, { dateOnly = false } = {}) => {
  const d = validDateOrNull(date);
  if (!d) return "—";

  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(dateOnly ? {} : {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }),
  }).formatToParts(d);

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  if (dateOnly) {
    return `${values.day} ${values.month} ${values.year}`;
  }

  return `${values.day} ${values.month} ${values.year} ${values.hour}:${values.minute} ${values.dayPeriod}`;
};

/**
 * Formats INR amounts without decimals unless fractional rupees exist.
 */
export const formatInrCurrency = (amount) => {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = Number.isInteger(safe)
    ? safe.toLocaleString("en-IN")
    : safe.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return `₹${formatted}`;
};

/**
 * Parses YYYY-MM-DD or generic date boundary into start/end of day local Date.
 */
export const parseDateBoundary = (value, isEndOfDay = false) => {
  if (!value) return null;
  const str = String(value).trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (ymd) {
    const [, y, m, d] = ymd.map(Number);
    return isEndOfDay
      ? new Date(y, m - 1, d, 23, 59, 59, 999)
      : new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  const d = validDateOrNull(str);
  if (!d) return null;
  if (isEndOfDay) d.setHours(23, 59, 59, 999);
  else d.setHours(0, 0, 0, 0);
  return d;
};

/**
 * Maps a Payment.moduleType or display label to one of the 5 canonical UI service names.
 */
export const resolveServiceName = (moduleTypeOrLabel) => {
  const raw = String(moduleTypeOrLabel || "").trim();
  if (!raw) return "Other";
  if (MODULE_TO_SERVICE_MAP[raw]) return MODULE_TO_SERVICE_MAP[raw];
  const matched = PAYMENT_SERVICE_FILTERS.find(
    (svc) => svc !== "All" && svc.toLowerCase() === raw.toLowerCase()
  );
  return matched || raw;
};

/**
 * Resolves an optional UI service or moduleType filter into an array of moduleTypes (or null for All).
 */
export const resolveFilterModuleTypes = ({ service, moduleType } = {}) => {
  if (moduleType && String(moduleType).trim()) {
    return [String(moduleType).trim()];
  }
  const normalizedService = String(service || "").trim().toLowerCase();
  if (!normalizedService || normalizedService === "all") return null;
  return SERVICE_TO_MODULES_MAP[normalizedService] || null;
};

/**
 * Normalizes status strings (including UI labels and Launchpad verification statuses) to SUCCESS/PENDING/FAILED.
 */
export const normalizePaymentStatus = (rawStatus) => {
  const normalized = String(rawStatus || "").trim().toUpperCase();
  if (
    !normalized ||
    normalized === "ALL" ||
    normalized === "ALL PAYMENTS"
  ) {
    return "";
  }
  if (
    normalized === PAYMENT_STATUSES.SUCCESS ||
    normalized === "SUCCESS" ||
    normalized === "PAYMENT DONE" ||
    normalized.startsWith("VERIFIED")
  ) {
    return PAYMENT_STATUSES.SUCCESS;
  }
  if (
    normalized === PAYMENT_STATUSES.FAILED ||
    normalized.includes("FAILED") ||
    normalized.includes("REJECTED")
  ) {
    return PAYMENT_STATUSES.FAILED;
  }
  return PAYMENT_STATUSES.PENDING;
};

/**
 * Converts canonical backend payment status into UI badge label.
 */
export const formatStatusForUi = (status) => {
  const canonical = normalizePaymentStatus(status);
  if (canonical === PAYMENT_STATUSES.SUCCESS) return "Success";
  if (canonical === PAYMENT_STATUSES.FAILED) return "Failed";
  return "Pending";
};

const pickFirstNonEmpty = (...values) => {
  for (const v of values) {
    if (v !== undefined && v !== null) {
      const str = String(v).trim();
      if (str && str !== "N/A" && str !== "null" && str !== "undefined") return str;
    }
  }
  return "";
};

const formatFullName = (doc) => {
  if (!doc) return "";
  if (doc.fullName) return String(doc.fullName).trim();
  const joined = [doc.firstName, doc.lastName].filter(Boolean).join(" ").trim();
  return joined;
};

/**
 * Resolves the canonical HS Unique ID for a payer/transaction without synthetic row-index mocks.
 */
export const resolveHsUniqueId = ({ explicitUniqueId, enrollmentId, userId, referenceId }) => {
  const explicit = pickFirstNonEmpty(explicitUniqueId, enrollmentId);
  if (explicit) return explicit;
  const fallbackId = userId || referenceId;
  if (!fallbackId) return "—";
  return `HS${String(fallbackId).slice(-6).toUpperCase()}`;
};

/**
 * Infers payment method accurately from payment doc without hardcoding "UPI".
 */
export const resolvePaymentMethod = (payment) => {
  const explicit = pickFirstNonEmpty(payment?.transactionMode, payment?.mode);
  if (explicit) return explicit;
  const payId = String(payment?.razorpayPaymentId || "");
  const orderId = String(payment?.razorpayOrderId || "");
  if (payId.startsWith("pay_sim_") || orderId.startsWith("order_sim_")) {
    return "Simulated Online";
  }
  if (payId || orderId) return "Razorpay";
  return "—";
};

/**
 * Computes real service expiry date when applicable for the payment's service/module.
 */
export const resolveServiceExpiry = ({ moduleType, paidAt, careerGuidance, launchpadEnrollment, opportunity }) => {
  if (moduleType === PAYMENT_MODULES.CAREER_GUIDANCE && careerGuidance) {
    const baseDate = validDateOrNull(careerGuidance.paymentDate) || validDateOrNull(paidAt);
    const months = getPlanDurationMonths(careerGuidance.planId, careerGuidance.planDuration);
    if (baseDate && months) {
      return formatPaymentDateDisplay(addCalendarMonths(baseDate, months), { dateOnly: true });
    }
  }
  if (moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD && launchpadEnrollment?.completedAt) {
    return formatPaymentDateDisplay(launchpadEnrollment.completedAt, { dateOnly: true });
  }
  if (
    (moduleType === PAYMENT_MODULES.RECRUITER_POSTING ||
      moduleType === PAYMENT_MODULES.JOB ||
      moduleType === PAYMENT_MODULES.INTERNSHIP) &&
    opportunity
  ) {
    const deadline = opportunity.applicationEndDate || opportunity.applicationDeadline;
    if (deadline) return formatPaymentDateDisplay(deadline, { dateOnly: true });
  }
  return "—";
};

const resolvePaymentJobRole = (payment, { opportunity } = {}) => {
  if (
    payment?.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD ||
    payment?.moduleType === PAYMENT_MODULES.INTERNSHIP_PROGRAM
  ) {
    return pickFirstNonEmpty(payment.selectedProfile) || "—";
  }

  if (
    payment?.moduleType === PAYMENT_MODULES.JOB ||
    payment?.moduleType === PAYMENT_MODULES.INTERNSHIP ||
    payment?.moduleType === PAYMENT_MODULES.PREMIUM_OPPORTUNITY ||
    payment?.moduleType === PAYMENT_MODULES.RECRUITER_POSTING
  ) {
    return pickFirstNonEmpty(payment.selectedProfile, opportunity?.title) || "—";
  }

  return "—";
};

/**
 * Normalizes a Payment collection record with enriched User/Candidate/Recruiter/Service metadata.
 */
export const normalizeOnlinePayment = (payment, lookups = {}) => {
  const user = lookups.usersById?.get(String(payment.userId || ""));
  const opportunity = lookups.opportunitiesById?.get(String(payment.referenceId || "")) || null;
  const candidate =
    lookups.candidatesByUserId?.get(String(payment.userId || "")) ||
    lookups.candidatesById?.get(String(payment.referenceId || ""));
  const isRecruiterPosting = payment.moduleType === PAYMENT_MODULES.RECRUITER_POSTING;
  const recruiter =
    lookups.recruitersByUserId?.get(String(payment.userId || "")) ||
    (isRecruiterPosting
      ? lookups.recruitersById?.get(String(opportunity?.recruiterId || ""))
      : null);
  const careerGuidance =
    payment.moduleType === PAYMENT_MODULES.CAREER_GUIDANCE
      ? lookups.careerGuidanceById?.get(String(payment.referenceId || ""))
      : null;
  const launchpadEnrollment =
    payment.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD && candidate
      ? lookups.launchpadByCandidateId?.get(String(candidate._id || ""))
      : null;

  const paidAt = validDateOrNull(payment.paymentDate) || validDateOrNull(payment.createdAt);
  const serviceName = resolveServiceName(payment.enrollmentType || payment.moduleType);
  const rawStatus = normalizePaymentStatus(payment.paymentStatus);
  const amount = Number(payment.amount) || 0;
  const discountAmount = Number(payment.discountAmount) || 0;
  const discountVoucherName = pickFirstNonEmpty(payment.couponCode) || "NA";
  const formattedDiscountAmount =
    discountAmount > 0 ? formatInrCurrency(discountAmount) : "NA";
  const hsUniqueId = resolveHsUniqueId({
    explicitUniqueId: payment.uniqueId || user?.uniqueId || candidate?.uniqueId,
    enrollmentId: launchpadEnrollment?.enrollmentId,
    userId: payment.userId,
    referenceId: payment.referenceId,
  });
  const paymentMethod = resolvePaymentMethod(payment);

  return {
    id: String(payment._id),
    hsUniqueId,
    uniqueId: hsUniqueId,
    name:
      pickFirstNonEmpty(
        payment.payerName,
        formatFullName(careerGuidance),
        formatFullName(candidate),
        formatFullName(recruiter),
        recruiter?.companyName
      ) || "—",
    email:
      pickFirstNonEmpty(
        payment.payerEmail,
        user?.email,
        careerGuidance?.emailAddress,
        recruiter?.personalEmail,
        recruiter?.companyEmail
      ) || "—",
    mobile:
      pickFirstNonEmpty(
        payment.payerMobile,
        careerGuidance?.mobileNumber,
        candidate?.personal?.contactNumber,
        candidate?.personal?.whatsappNumber,
        recruiter?.contactNumber,
        recruiter?.whatsappNumber
      ) || "—",
    transactionId:
      pickFirstNonEmpty(payment.transactionId, payment.razorpayPaymentId, payment.razorpayOrderId) || "—",
    serviceName,
    jobRole: resolvePaymentJobRole(payment, { opportunity }),
    enrollmentType: serviceName,
    moduleType: payment.moduleType,
    amount,
    formattedAmount: formatInrCurrency(amount),
    discountAmount,
    formattedDiscountAmount,
    discountVoucherName,
    currency: payment.currency || "INR",
    paymentMethod,
    transactionMode: paymentMethod,
    utrNo: pickFirstNonEmpty(payment.utrNo) || "—",
    failureReason: pickFirstNonEmpty(payment.failureReason) || null,
    paymentDate: formatPaymentDateDisplay(paidAt),
    dateRaw: toIsoDateKey(paidAt),
    paidAtIso: paidAt ? paidAt.toISOString() : null,
    paidAtMs: paidAt ? paidAt.getTime() : 0,
    serviceExpiryDate: resolveServiceExpiry({
      moduleType: payment.moduleType,
      paidAt,
      careerGuidance,
      launchpadEnrollment,
      opportunity,
    }),
    paymentStatus: formatStatusForUi(rawStatus),
    status: formatStatusForUi(rawStatus),
    rawStatus,
    isOffline: false,
  };
};

/**
 * Normalizes a Corporate Launchpad offline installment payment entry into the unified shape.
 */
export const normalizeOfflineLaunchpadEntry = (enrollment, entry, lookups = {}) => {
  const candidate = lookups.candidatesById?.get(String(enrollment.candidateId || ""));
  const user = candidate ? lookups.usersById?.get(String(candidate.userId || "")) : null;
  const launchpadApp = enrollment?.applicationId
    ? lookups.launchpadAppsById?.get(String(enrollment.applicationId))
    : null;
  const paidAt = validDateOrNull(entry.date) || validDateOrNull(entry.createdAt) || validDateOrNull(enrollment.createdAt);
  const rawStatus = normalizePaymentStatus(entry.verification || PAYMENT_STATUSES.SUCCESS);
  const amount = Number(entry.amount) || 0;
  const hsUniqueId = resolveHsUniqueId({
    explicitUniqueId: candidate?.uniqueId || user?.uniqueId,
    enrollmentId: enrollment.enrollmentId,
    userId: candidate?.userId,
    referenceId: enrollment.candidateId,
  });

  return {
    id: `lp_${String(enrollment._id)}_${String(entry._id)}`,
    hsUniqueId,
    uniqueId: hsUniqueId,
    name: pickFirstNonEmpty(formatFullName(candidate)) || "—",
    email: pickFirstNonEmpty(user?.email) || "—",
    mobile:
      pickFirstNonEmpty(
        candidate?.personal?.contactNumber,
        candidate?.personal?.whatsappNumber
      ) || "—",
    transactionId: pickFirstNonEmpty(entry.reference) || "—",
    serviceName: "Corporate Launchpad",
    jobRole:
      pickFirstNonEmpty(
        launchpadApp?.selectedProfile,
        launchpadApp?.careerPreferences?.preferredJobRole
      ) || "—",
    enrollmentType: "Corporate Launchpad",
    moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
    amount,
    formattedAmount: formatInrCurrency(amount),
    discountAmount: 0,
    formattedDiscountAmount: "NA",
    discountVoucherName: "NA",
    currency: "INR",
    paymentMethod: pickFirstNonEmpty(entry.mode) || "Offline",
    transactionMode: pickFirstNonEmpty(entry.mode) || "Offline",
    utrNo: pickFirstNonEmpty(entry.reference) || "—",
    paymentDate: formatPaymentDateDisplay(paidAt),
    dateRaw: toIsoDateKey(paidAt),
    paidAtIso: paidAt ? paidAt.toISOString() : null,
    paidAtMs: paidAt ? paidAt.getTime() : 0,
    serviceExpiryDate: enrollment.completedAt
      ? formatPaymentDateDisplay(enrollment.completedAt, { dateOnly: true })
      : "—",
    paymentStatus: formatStatusForUi(rawStatus),
    status: formatStatusForUi(rawStatus),
    rawStatus,
    isOffline: true,
    account: entry.account || "",
    verification: entry.verification || "",
    remarks: entry.remarks || "",
    recordedBy: entry.recordedBy || "Admin",
  };
};

/**
 * Checks whether a normalized payment record matches query filters.
 */
export const matchesPaymentFilters = (record, { search, status, service, moduleType, startDate, endDate } = {}) => {
  const targetModules = resolveFilterModuleTypes({ service, moduleType });
  if (targetModules && !targetModules.includes(record.moduleType)) {
    return false;
  }

  const canonicalStatus = normalizePaymentStatus(status);
  if (canonicalStatus && record.rawStatus !== canonicalStatus) {
    return false;
  }

  const start = parseDateBoundary(startDate, false);
  if (start && (!record.paidAtMs || record.paidAtMs < start.getTime())) {
    return false;
  }

  const end = parseDateBoundary(endDate, true);
  if (end && (!record.paidAtMs || record.paidAtMs > end.getTime())) {
    return false;
  }

  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    const haystack = [
      record.hsUniqueId,
      record.name,
      record.email,
      record.mobile,
      record.transactionId,
      record.serviceName,
      record.amount,
      record.formattedAmount,
      record.formattedDiscountAmount,
      record.discountVoucherName,
      record.paymentMethod,
      record.utrNo,
      record.failureReason,
      record.paymentDate,
      record.serviceExpiryDate,
      record.paymentStatus,
    ];
    if (!haystack.some((v) => String(v || "").toLowerCase().includes(q))) {
      return false;
    }
  }

  return true;
};

/**
 * Computes top KPI metrics filtered optionally by service/moduleType, counting only SUCCESS rows for revenue.
 */
export const computePaymentKpiStats = (records, { service, moduleType } = {}, now = new Date()) => {
  const targetModules = resolveFilterModuleTypes({ service, moduleType });
  const scoped = targetModules
    ? records.filter((r) => targetModules.includes(r.moduleType))
    : records;

  const successRows = scoped.filter((r) => r.rawStatus === PAYMENT_STATUSES.SUCCESS);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const sumAmount = (rows) => rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const sumByService = (svcName) =>
    sumAmount(records.filter((r) => r.rawStatus === PAYMENT_STATUSES.SUCCESS && r.serviceName === svcName));

  const totalRevenue = sumAmount(successRows);
  const asOfTodayRevenue = sumAmount(successRows.filter((r) => r.paidAtMs >= startOfToday));
  const thisMonthRevenue = sumAmount(successRows.filter((r) => r.paidAtMs >= startOfMonth));
  const successfulPayments = successRows.length;

  return {
    totalCollected: formatInrCurrency(totalRevenue),
    successfulPayments: successfulPayments.toLocaleString("en-IN"),
    todaysCollection: formatInrCurrency(asOfTodayRevenue),
    thisMonth: formatInrCurrency(thisMonthRevenue),
    // Numeric & legacy keys preserved
    totalPayments: scoped.length,
    successfulPaymentCount: successfulPayments,
    totalRevenue,
    asOfTodayRevenue,
    thisMonthRevenue,
    corporateLaunchpadRevenue: sumByService("Corporate Launchpad"),
    internshipProgramRevenue: sumByService("Internship Program"),
    premiumOpportunitiesRevenue: sumByService("Premium Opportunities"),
    recruiterPostingRevenue: sumByService("Recruiter Job Post"),
    careerGuidanceRevenue: sumByService("Career Support"),
  };
};

const TODAY_SLOTS = Object.freeze([
  { dayLabel: "00-06 AM", startHour: 0, endHour: 6 },
  { dayLabel: "06-12 PM", startHour: 6, endHour: 12 },
  { dayLabel: "12-03 PM", startHour: 12, endHour: 15 },
  { dayLabel: "03-06 PM", startHour: 15, endHour: 18 },
  { dayLabel: "06-09 PM", startHour: 18, endHour: 21 },
  { dayLabel: "09-12 AM", startHour: 21, endHour: 24 },
]);

/**
 * Computes real Collection Trend buckets ("today" | "week" | "month" | "year") from confirmed payments.
 */
export const computeCollectionTrends = (
  records,
  { period = "week", service, moduleType } = {},
  now = new Date()
) => {
  const targetModules = resolveFilterModuleTypes({ service, moduleType });
  const successRows = records.filter(
    (r) =>
      r.rawStatus === PAYMENT_STATUSES.SUCCESS &&
      (!targetModules || targetModules.includes(r.moduleType))
  );

  const filterLower = String(period || "week").toLowerCase();
  const currentYear = now.getFullYear();

  if (filterLower.includes("today")) {
    const todayKey = toIsoDateKey(now);
    const dayLabelPrefix = `${pad2(now.getDate())} ${SHORT_MONTHS[now.getMonth()]}`;
    const todaySuccess = successRows.filter((r) => r.dateRaw === todayKey);

    return TODAY_SLOTS.map((slot) => {
      const matched = todaySuccess.filter((r) => {
        const d = validDateOrNull(r.paidAtIso);
        const h = d ? d.getHours() : -1;
        return h >= slot.startHour && h < slot.endHour;
      });
      const amount = matched.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      return {
        date: `${dayLabelPrefix}, ${pad2(slot.startHour)}:00 - ${pad2(slot.endHour)}:00`,
        dayLabel: slot.dayLabel,
        count: matched.length,
        amount,
        formatted: formatInrCurrency(amount),
      };
    });
  }

  if (filterLower.includes("month")) {
    return SHORT_MONTHS.map((mLabel, monthIdx) => {
      const matched = successRows.filter((r) => {
        const d = validDateOrNull(r.paidAtIso);
        return d && d.getFullYear() === currentYear && d.getMonth() === monthIdx;
      });
      const amount = matched.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      return {
        date: `${mLabel} ${currentYear}`,
        dayLabel: mLabel,
        count: matched.length,
        amount,
        formatted: formatInrCurrency(amount),
      };
    });
  }

  if (filterLower.includes("year")) {
    const years = [currentYear - 2, currentYear - 1, currentYear];
    return years.map((yr) => {
      const matched = successRows.filter((r) => {
        const d = validDateOrNull(r.paidAtIso);
        return d && d.getFullYear() === yr;
      });
      const amount = matched.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      return {
        date: yr === currentYear ? `Year ${yr} (YTD)` : `Year ${yr}`,
        dayLabel: String(yr),
        count: matched.length,
        amount,
        formatted: formatInrCurrency(amount),
      };
    });
  }

  // Default: Last 7 calendar days ending today
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const dayLabel = `${pad2(d.getDate())} ${SHORT_MONTHS[d.getMonth()]}`;
    days.push({
      dateKey: toIsoDateKey(d),
      dayLabel,
      date: `${dayLabel} ${d.getFullYear()}`,
    });
  }

  return days.map((bucket) => {
    const matched = successRows.filter((r) => r.dateRaw === bucket.dateKey);
    const amount = matched.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return {
      date: bucket.date,
      dayLabel: bucket.dayLabel,
      count: matched.length,
      amount,
      formatted: formatInrCurrency(amount),
    };
  });
};

/**
 * Computes real Revenue by Service distribution for "today", "week", "month", "year", or "all".
 */
export const computeRevenueByService = (records, { period = "year" } = {}, now = new Date()) => {
  const filterLower = String(period || "year").toLowerCase();
  let scoped = records.filter((r) => r.rawStatus === PAYMENT_STATUSES.SUCCESS);

  if (filterLower.includes("today") || filterLower.includes("daily")) {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    scoped = scoped.filter((r) => r.paidAtMs >= startOfToday);
  } else if (filterLower.includes("week")) {
    const sevenDaysStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
    scoped = scoped.filter((r) => r.paidAtMs >= sevenDaysStart);
  } else if (filterLower.includes("month")) {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    scoped = scoped.filter((r) => r.paidAtMs >= startOfMonth);
  } else if (filterLower.includes("year")) {
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
    scoped = scoped.filter((r) => r.paidAtMs >= startOfYear);
  }

  const totalCollectedAll = scoped.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

  return SERVICE_CHART_CONFIG.map(({ service, color }) => {
    const matched = scoped.filter((r) => r.serviceName === service);
    const totalCollected = matched.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const percentage =
      totalCollectedAll > 0
        ? Number(((totalCollected / totalCollectedAll) * 100).toFixed(1))
        : 0;

    return {
      service,
      successfulPayments: matched.length,
      totalCollected,
      formattedCollected: formatInrCurrency(totalCollected),
      percentage,
      color,
    };
  });
};

/**
 * Formats a plain text payment receipt without demo placeholders.
 */
export const formatPaymentReceiptText = (record, sNo = 1) => `==================================================
              HIRESHALA PAYMENT RECEIPT
==================================================
S.No                : ${sNo}
HS Unique ID        : ${record.hsUniqueId || "—"}
Transaction ID      : ${record.transactionId || "—"}
Date & Time         : ${record.paymentDate || "—"}
Payment Method      : ${record.paymentMethod || "—"}
UTR Number          : ${record.utrNo || "—"}
--------------------------------------------------
Name                : ${record.name || "—"}
Email ID            : ${record.email || "—"}
Mobile Number       : ${record.mobile || "—"}
--------------------------------------------------
Service Name        : ${record.serviceName || "—"}
Service Expiry Date : ${record.serviceExpiryDate || "—"}
Amount Paid         : ${record.formattedAmount || formatInrCurrency(record.amount)}
Payment Status      : ${record.paymentStatus || "—"}${
  record.failureReason ? `\nFailure Reason      : ${record.failureReason}` : ""
}
==================================================
Thank you for choosing HireShala!
==================================================
`;
