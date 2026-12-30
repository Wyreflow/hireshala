import mongoose from "mongoose";
import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../../../payment/models/payment.model.js";
import User from "../../../auth/models/user.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import CareerGuidance from "../../../career-guidance/models/career-guidance.model.js";
import LaunchpadEnrollment from "../../enrollment-management/models/launchpad-enrollment.model.js";
import CorporateLaunchpadApplication from "../../../premium/models/corporateLaunchpadApplication.model.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import {
  normalizeOnlinePayment,
  normalizeOfflineLaunchpadEntry,
  normalizePaymentStatus,
  resolveServiceName,
  resolveFilterModuleTypes,
  parseDateBoundary,
  validDateOrNull,
  toIsoDateKey,
  matchesPaymentFilters,
  computePaymentKpiStats,
  computeCollectionTrends,
  computeRevenueByService,
} from "../utils/payment-management.utils.js";

const toIdStrings = (values) =>
  [...new Set(values.filter(Boolean).map((v) => String(v)))];

const indexById = (docs, key = "_id") => {
  const map = new Map();
  for (const doc of docs) {
    if (doc?.[key]) map.set(String(doc[key]), doc);
  }
  return map;
};

const canUseLiveAggregation = () =>
  mongoose.connection?.readyState === 1 && !Payment.find?.mock;

const LOCAL_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const ONLINE_PAID_AT_EXPR = { $ifNull: ["$paymentDate", "$createdAt"] };
const OFFLINE_PAID_AT_EXPR = {
  $ifNull: [
    "$payments.date",
    { $ifNull: ["$payments.createdAt", "$createdAt"] },
  ],
};

const buildNormalizedStatusSwitch = (fieldExpr, defaultWhenEmpty = PAYMENT_STATUSES.PENDING) => ({
  $let: {
    vars: {
      upper: {
        $toUpper: {
          $trim: {
            input: { $toString: { $ifNull: [fieldExpr, defaultWhenEmpty] } },
          },
        },
      },
    },
    in: {
      $switch: {
        branches: [
          {
            case: {
              $or: [
                { $eq: ["$$upper", ""] },
                { $eq: ["$$upper", PAYMENT_STATUSES.SUCCESS] },
                { $eq: ["$$upper", "PAYMENT DONE"] },
                { $regexMatch: { input: "$$upper", regex: /^VERIFIED/ } },
              ],
            },
            then: PAYMENT_STATUSES.SUCCESS,
          },
          {
            case: {
              $or: [
                { $eq: ["$$upper", PAYMENT_STATUSES.FAILED] },
                { $regexMatch: { input: "$$upper", regex: /FAILED|REJECTED/ } },
              ],
            },
            then: PAYMENT_STATUSES.FAILED,
          },
        ],
        default: {
          $cond: [{ $eq: ["$$upper", ""] }, "", PAYMENT_STATUSES.PENDING],
        },
      },
    },
  },
});

const buildOnlineStatusSwitch = () => ({
  $let: {
    vars: {
      upper: {
        $toUpper: {
          $trim: {
            input: { $toString: { $ifNull: ["$paymentStatus", ""] } },
          },
        },
      },
    },
    in: {
      $switch: {
        branches: [
          {
            case: {
              $or: [
                { $eq: ["$$upper", PAYMENT_STATUSES.SUCCESS] },
                { $eq: ["$$upper", "PAYMENT DONE"] },
                { $regexMatch: { input: "$$upper", regex: /^VERIFIED/ } },
              ],
            },
            then: PAYMENT_STATUSES.SUCCESS,
          },
          {
            case: {
              $or: [
                { $eq: ["$$upper", PAYMENT_STATUSES.FAILED] },
                { $regexMatch: { input: "$$upper", regex: /FAILED|REJECTED/ } },
              ],
            },
            then: PAYMENT_STATUSES.FAILED,
          },
        ],
        default: {
          $cond: [{ $eq: ["$$upper", ""] }, "", PAYMENT_STATUSES.PENDING],
        },
      },
    },
  },
});

const buildServiceNameSwitch = () => ({
  $let: {
    vars: {
      rawMod: {
        $trim: {
          input: {
            $toString: {
              $ifNull: [
                {
                  $cond: [
                    {
                      $and: [
                        { $ne: ["$enrollmentType", null] },
                        { $ne: ["$enrollmentType", ""] },
                      ],
                    },
                    "$enrollmentType",
                    "$moduleType",
                  ],
                },
                "",
              ],
            },
          },
        },
      },
    },
    in: {
      $switch: {
        branches: [
          { case: { $eq: ["$$rawMod", PAYMENT_MODULES.CORPORATE_LAUNCHPAD] }, then: "Corporate Launchpad" },
          { case: { $eq: ["$$rawMod", PAYMENT_MODULES.INTERNSHIP_PROGRAM] }, then: "Internship Program" },
          {
            case: {
              $in: [
                "$$rawMod",
                [PAYMENT_MODULES.JOB, PAYMENT_MODULES.INTERNSHIP, PAYMENT_MODULES.PREMIUM_OPPORTUNITY],
              ],
            },
            then: "Premium Opportunities",
          },
          { case: { $eq: ["$$rawMod", PAYMENT_MODULES.RECRUITER_POSTING] }, then: "Recruiter Job Post" },
          { case: { $eq: ["$$rawMod", PAYMENT_MODULES.CAREER_GUIDANCE] }, then: "Career Support" },
        ],
        default: "$$rawMod",
      },
    },
  },
});

const buildPaymentFilterStages = ({ status, service, moduleType, startDate, endDate } = {}) => {
  const targetModules = resolveFilterModuleTypes({ service, moduleType });
  const canonicalStatus = normalizePaymentStatus(status);
  const start = parseDateBoundary(startDate, false);
  const end = parseDateBoundary(endDate, true);

  const onlineMatch = {};
  if (targetModules) {
    onlineMatch.moduleType = { $in: targetModules };
  }
  const onlineExprs = [];
  if (canonicalStatus) {
    onlineExprs.push({ $eq: [buildOnlineStatusSwitch(), canonicalStatus] });
  }
  if (start) {
    onlineExprs.push({ $gte: [ONLINE_PAID_AT_EXPR, start] });
  }
  if (end) {
    onlineExprs.push({ $lte: [ONLINE_PAID_AT_EXPR, end] });
  }
  if (onlineExprs.length === 1) {
    onlineMatch.$expr = onlineExprs[0];
  } else if (onlineExprs.length > 1) {
    onlineMatch.$expr = { $and: onlineExprs };
  }

  const includeLaunchpad =
    !targetModules || targetModules.includes(PAYMENT_MODULES.CORPORATE_LAUNCHPAD);

  const offlineInnerExprs = [{ $ne: ["$payments.isOffline", false] }];
  if (canonicalStatus) {
    offlineInnerExprs.push({
      $eq: [
        buildNormalizedStatusSwitch("$payments.verification", PAYMENT_STATUSES.SUCCESS),
        canonicalStatus,
      ],
    });
  }
  if (start) {
    offlineInnerExprs.push({ $gte: [OFFLINE_PAID_AT_EXPR, start] });
  }
  if (end) {
    offlineInnerExprs.push({ $lte: [OFFLINE_PAID_AT_EXPR, end] });
  }

  return {
    targetModules,
    includeLaunchpad,
    onlineMatch,
    offlineMatchExpr:
      offlineInnerExprs.length === 1 ? offlineInnerExprs[0] : { $and: offlineInnerExprs },
  };
};

const toLightweightOnline = (payment) => {
  const paidAt = validDateOrNull(payment.paymentDate) || validDateOrNull(payment.createdAt);
  return {
    id: String(payment._id),
    moduleType: payment.moduleType,
    serviceName: resolveServiceName(payment.enrollmentType || payment.moduleType),
    rawStatus: normalizePaymentStatus(payment.paymentStatus),
    amount: Number(payment.amount) || 0,
    dateRaw: toIsoDateKey(paidAt),
    paidAtIso: paidAt ? paidAt.toISOString() : null,
    paidAtMs: paidAt ? paidAt.getTime() : 0,
  };
};

const toLightweightOffline = (enrollment, entry) => {
  const paidAt =
    validDateOrNull(entry.date) ||
    validDateOrNull(entry.createdAt) ||
    validDateOrNull(enrollment.createdAt);
  return {
    id: `lp_${String(enrollment._id)}_${String(entry._id)}`,
    moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
    serviceName: "Corporate Launchpad",
    rawStatus: normalizePaymentStatus(entry.verification || PAYMENT_STATUSES.SUCCESS),
    amount: Number(entry.amount) || 0,
    dateRaw: toIsoDateKey(paidAt),
    paidAtIso: paidAt ? paidAt.toISOString() : null,
    paidAtMs: paidAt ? paidAt.getTime() : 0,
  };
};

const enrichPaymentCollections = async (onlinePayments = [], offlineEnrollments = []) => {
  const userIds = toIdStrings(onlinePayments.map((p) => p.userId));
  const candidateRefIds = toIdStrings([
    ...onlinePayments
      .filter((p) =>
        [PAYMENT_MODULES.CORPORATE_LAUNCHPAD, PAYMENT_MODULES.INTERNSHIP_PROGRAM].includes(p.moduleType)
      )
      .map((p) => p.referenceId),
    ...offlineEnrollments.map((e) => e.candidateId),
  ]);
  const careerGuidanceIds = toIdStrings(
    onlinePayments
      .filter((p) => p.moduleType === PAYMENT_MODULES.CAREER_GUIDANCE)
      .map((p) => p.referenceId)
  );
  const jobIds = toIdStrings(
    onlinePayments
      .filter((p) => p.moduleType === PAYMENT_MODULES.JOB || p.moduleType === PAYMENT_MODULES.RECRUITER_POSTING)
      .map((p) => p.referenceId)
  );
  const internshipIds = toIdStrings(
    onlinePayments
      .filter((p) => p.moduleType === PAYMENT_MODULES.INTERNSHIP || p.moduleType === PAYMENT_MODULES.RECRUITER_POSTING)
      .map((p) => p.referenceId)
  );

  const [
    candidates,
    recruitersFromUsers,
    careerGuidances,
    jobs,
    internships,
    launchpadEnrollments,
  ] = await Promise.all([
    userIds.length || candidateRefIds.length
      ? Candidate.find({
          $or: [
            ...(userIds.length ? [{ userId: { $in: userIds } }] : []),
            ...(candidateRefIds.length ? [{ _id: { $in: candidateRefIds } }] : []),
          ],
        })
          .select("_id userId firstName lastName uniqueId personal.contactNumber personal.whatsappNumber")
          .lean()
      : [],
    userIds.length
      ? Recruiter.find({ userId: { $in: userIds } })
          .select("_id userId firstName lastName companyName personalEmail companyEmail contactNumber whatsappNumber")
          .lean()
      : [],
    careerGuidanceIds.length
      ? CareerGuidance.find({ _id: { $in: careerGuidanceIds } })
          .select("_id candidateId fullName emailAddress mobileNumber planId planDuration paymentDate")
          .lean()
      : [],
    jobIds.length
      ? Job.find({ _id: { $in: jobIds } })
          .select("_id title recruiterId applicationEndDate")
          .lean()
      : [],
    internshipIds.length
      ? Internship.find({ _id: { $in: internshipIds } })
          .select("_id title recruiterId applicationDeadline")
          .lean()
      : [],
    onlinePayments.length && candidateRefIds.length
      ? LaunchpadEnrollment.find({ candidateId: { $in: candidateRefIds } })
          .select("_id enrollmentId candidateId applicationId completedAt")
          .lean()
      : offlineEnrollments,
  ]);

  const launchpadAppIds = toIdStrings(
    (launchpadEnrollments || []).map((e) => e.applicationId)
  );
  const launchpadApps = launchpadAppIds.length
    ? await CorporateLaunchpadApplication.find({ _id: { $in: launchpadAppIds } })
        .select("_id selectedProfile careerPreferences.preferredJobRole")
        .lean()
    : [];

  const oppRecruiterIds = toIdStrings([
    ...jobs.map((j) => j.recruiterId),
    ...internships.map((i) => i.recruiterId),
  ]);
  const extraRecruiters = oppRecruiterIds.length
    ? await Recruiter.find({ _id: { $in: oppRecruiterIds } })
        .select("_id userId firstName lastName companyName personalEmail companyEmail contactNumber whatsappNumber")
        .lean()
    : [];

  const allUserIdsToFetch = toIdStrings([
    ...userIds,
    ...candidates.map((c) => c.userId),
    ...extraRecruiters.map((r) => r.userId),
  ]);
  const users = allUserIdsToFetch.length
    ? await User.find({ _id: { $in: allUserIdsToFetch } })
        .select("_id email uniqueId")
        .lean()
    : [];

  const lookups = {
    usersById: indexById(users),
    candidatesById: indexById(candidates),
    candidatesByUserId: indexById(candidates, "userId"),
    recruitersByUserId: indexById([...recruitersFromUsers, ...extraRecruiters], "userId"),
    recruitersById: indexById([...recruitersFromUsers, ...extraRecruiters]),
    careerGuidanceById: indexById(careerGuidances),
    launchpadByCandidateId: indexById(launchpadEnrollments, "candidateId"),
    launchpadAppsById: indexById(launchpadApps),
    opportunitiesById: indexById([...jobs, ...internships]),
  };

  return [
    ...onlinePayments.map((payment) => normalizeOnlinePayment(payment, lookups)),
    ...offlineEnrollments.flatMap((enrollment) =>
      (enrollment.payments || [])
        .filter((entry) => entry && entry.isOffline !== false)
        .map((entry) => normalizeOfflineLaunchpadEntry(enrollment, entry, lookups))
    ),
  ];
};

/**
 * Loads lightweight un-enriched records (no User/Candidate/Recruiter/Job lookups)
 * for analytics/KPI fallback when MongoDB live aggregation is unavailable (e.g. unit test mocks).
 */
export const loadLightweightPaymentRecords = async () => {
  const [onlinePayments, offlineEnrollments] = await Promise.all([
    Payment.find({})
      .select("_id moduleType enrollmentType amount paymentStatus paymentDate createdAt")
      .lean(),
    LaunchpadEnrollment.find({ "payments.0": { $exists: true } })
      .select("_id enrollmentId candidateId applicationId completedAt createdAt payments")
      .lean(),
  ]);

  return [
    ...onlinePayments.map(toLightweightOnline),
    ...offlineEnrollments.flatMap((enrollment) =>
      (enrollment.payments || [])
        .filter((entry) => entry && entry.isOffline !== false)
        .map((entry) => toLightweightOffline(enrollment, entry))
    ),
  ];
};

const toServiceRevenueKey = (serviceName) => {
  if (serviceName === "Corporate Launchpad") return "corporateLaunchpadRevenue";
  if (serviceName === "Internship Program") return "internshipProgramRevenue";
  if (serviceName === "Premium Opportunities") return "premiumOpportunitiesRevenue";
  if (serviceName === "Recruiter Job Post") return "recruiterPostingRevenue";
  if (serviceName === "Career Support") return "careerGuidanceRevenue";
  return null;
};

/**
 * Computes KPI stats directly in MongoDB via $match + $group without loading or enriching documents.
 */
export const aggregatePaymentKpiStatsFromDb = async (
  { service, moduleType } = {},
  now = new Date()
) => {
  const targetModules = resolveFilterModuleTypes({ service, moduleType });
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [onlineBuckets, offlineBuckets] = await Promise.all([
    Payment.aggregate([
      {
        $project: {
          moduleType: 1,
          amount: { $ifNull: ["$amount", 0] },
          rawStatus: buildOnlineStatusSwitch(),
          serviceName: buildServiceNameSwitch(),
          paidAt: ONLINE_PAID_AT_EXPR,
        },
      },
      {
        $group: {
          _id: {
            moduleType: "$moduleType",
            serviceName: "$serviceName",
            rawStatus: "$rawStatus",
          },
          count: { $sum: 1 },
          totalAmount: { $sum: "$amount" },
          todayAmount: {
            $sum: {
              $cond: [{ $gte: ["$paidAt", startOfToday] }, "$amount", 0],
            },
          },
          monthAmount: {
            $sum: {
              $cond: [{ $gte: ["$paidAt", startOfMonth] }, "$amount", 0],
            },
          },
        },
      },
    ]),
    LaunchpadEnrollment.aggregate([
      { $match: { "payments.0": { $exists: true } } },
      { $unwind: "$payments" },
      { $match: { "payments.isOffline": { $ne: false } } },
      {
        $project: {
          moduleType: { $literal: PAYMENT_MODULES.CORPORATE_LAUNCHPAD },
          serviceName: { $literal: "Corporate Launchpad" },
          amount: { $ifNull: ["$payments.amount", 0] },
          rawStatus: buildNormalizedStatusSwitch(
            "$payments.verification",
            PAYMENT_STATUSES.SUCCESS
          ),
          paidAt: OFFLINE_PAID_AT_EXPR,
        },
      },
      {
        $group: {
          _id: {
            moduleType: "$moduleType",
            serviceName: "$serviceName",
            rawStatus: "$rawStatus",
          },
          count: { $sum: 1 },
          totalAmount: { $sum: "$amount" },
          todayAmount: {
            $sum: {
              $cond: [{ $gte: ["$paidAt", startOfToday] }, "$amount", 0],
            },
          },
          monthAmount: {
            $sum: {
              $cond: [{ $gte: ["$paidAt", startOfMonth] }, "$amount", 0],
            },
          },
        },
      },
    ]),
  ]);

  let totalPayments = 0;
  let successfulPayments = 0;
  let totalRevenue = 0;
  let asOfTodayRevenue = 0;
  let thisMonthRevenue = 0;

  const byService = {
    corporateLaunchpadRevenue: 0,
    internshipProgramRevenue: 0,
    premiumOpportunitiesRevenue: 0,
    recruiterPostingRevenue: 0,
    careerGuidanceRevenue: 0,
  };

  for (const row of [...onlineBuckets, ...offlineBuckets]) {
    const { moduleType: rowModule, serviceName, rawStatus } = row._id || {};
    const count = Number(row.count) || 0;
    const totalAmt = Number(row.totalAmount) || 0;

    if (rawStatus === PAYMENT_STATUSES.SUCCESS) {
      const svcKey = toServiceRevenueKey(serviceName);
      if (svcKey) byService[svcKey] += totalAmt;
    }

    const inScope = !targetModules || targetModules.includes(rowModule);
    if (!inScope) continue;

    totalPayments += count;
    if (rawStatus === PAYMENT_STATUSES.SUCCESS) {
      successfulPayments += count;
      totalRevenue += totalAmt;
      asOfTodayRevenue += Number(row.todayAmount) || 0;
      thisMonthRevenue += Number(row.monthAmount) || 0;
    }
  }

  return computePaymentKpiStatsFromAggregates({
    totalPayments,
    successfulPayments,
    totalRevenue,
    asOfTodayRevenue,
    thisMonthRevenue,
    byService,
  });
};

const computePaymentKpiStatsFromAggregates = ({
  totalPayments,
  successfulPayments,
  totalRevenue,
  asOfTodayRevenue,
  thisMonthRevenue,
  byService,
}) => ({
  totalCollected: `₹${(Number.isInteger(totalRevenue) ? totalRevenue.toLocaleString("en-IN") : totalRevenue.toLocaleString("en-IN", { maximumFractionDigits: 2 }))}`,
  successfulPayments: successfulPayments.toLocaleString("en-IN"),
  todaysCollection: `₹${(Number.isInteger(asOfTodayRevenue) ? asOfTodayRevenue.toLocaleString("en-IN") : asOfTodayRevenue.toLocaleString("en-IN", { maximumFractionDigits: 2 }))}`,
  thisMonth: `₹${(Number.isInteger(thisMonthRevenue) ? thisMonthRevenue.toLocaleString("en-IN") : thisMonthRevenue.toLocaleString("en-IN", { maximumFractionDigits: 2 }))}`,
  totalPayments,
  successfulPaymentCount: successfulPayments,
  totalRevenue,
  asOfTodayRevenue,
  thisMonthRevenue,
  ...byService,
});

export const loadPaymentKpiStats = async ({ service, moduleType } = {}, now = new Date()) => {
  if (canUseLiveAggregation()) {
    return await aggregatePaymentKpiStatsFromDb({ service, moduleType }, now);
  }
  const records = await loadLightweightPaymentRecords();
  return computePaymentKpiStats(records, { service, moduleType }, now);
};

/**
 * Derives lightweight SUCCESS summaries for offline Launchpad installment entries
 * from preloaded LaunchpadEnrollment docs (avoiding a duplicate collection scan).
 */
export const toConfirmedOfflineLaunchpadPaymentSummaries = (enrollments = []) => {
  const summaries = [];
  for (const enrollment of enrollments) {
    const entries = Array.isArray(enrollment?.payments) ? enrollment.payments : [];
    for (const entry of entries) {
      if (!entry || entry.isOffline === false) continue;
      const rawStatus = normalizePaymentStatus(entry.verification || PAYMENT_STATUSES.SUCCESS);
      if (rawStatus !== PAYMENT_STATUSES.SUCCESS) continue;
      const paidAt =
        validDateOrNull(entry.date) ||
        validDateOrNull(entry.createdAt) ||
        validDateOrNull(enrollment.createdAt);
      summaries.push({
        moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
        serviceName: "Corporate Launchpad",
        rawStatus: PAYMENT_STATUSES.SUCCESS,
        paymentStatus: "Success",
        amount: Number(entry.amount) || 0,
        dateRaw: toIsoDateKey(paidAt),
        paidAtIso: paidAt ? paidAt.toISOString() : null,
        paidAtMs: paidAt ? paidAt.getTime() : 0,
      });
    }
  }
  return summaries;
};

/**
 * Aggregates ONLY online Payment SUCCESS summaries from MongoDB.
 */
export const loadConfirmedOnlinePaymentSummaries = async () => {
  const onlineSuccess = await Payment.aggregate([
    {
      $project: {
        _id: 0,
        moduleType: 1,
        enrollmentType: 1,
        amount: { $ifNull: ["$amount", 0] },
        rawStatus: buildOnlineStatusSwitch(),
        paidAt: ONLINE_PAID_AT_EXPR,
      },
    },
    { $match: { rawStatus: PAYMENT_STATUSES.SUCCESS } },
  ]);

  return onlineSuccess.map((row) => {
    const paidAt = validDateOrNull(row.paidAt);
    return {
      moduleType: row.moduleType,
      serviceName: resolveServiceName(row.enrollmentType || row.moduleType),
      rawStatus: PAYMENT_STATUSES.SUCCESS,
      paymentStatus: "Success",
      amount: Number(row.amount) || 0,
      dateRaw: toIsoDateKey(paidAt),
      paidAtIso: paidAt ? paidAt.toISOString() : null,
      paidAtMs: paidAt ? paidAt.getTime() : 0,
    };
  });
};

/**
 * Loads lightweight SUCCESS records scoped by moduleType/paidAt directly from MongoDB
 * without loading or enriching User/Candidate/Recruiter/Job/Internship documents.
 */
export const loadConfirmedPaymentSummaries = async () => {
  if (!canUseLiveAggregation()) {
    const records = await loadLightweightPaymentRecords();
    return records.filter(
      (row) =>
        row?.rawStatus === PAYMENT_STATUSES.SUCCESS ||
        String(row?.paymentStatus || "").toUpperCase() === PAYMENT_STATUSES.SUCCESS
    );
  }

  const [onlineSuccess, offlineSuccess] = await Promise.all([
    Payment.aggregate([
      {
        $project: {
          _id: 0,
          moduleType: 1,
          enrollmentType: 1,
          amount: { $ifNull: ["$amount", 0] },
          rawStatus: buildOnlineStatusSwitch(),
          paidAt: ONLINE_PAID_AT_EXPR,
        },
      },
      { $match: { rawStatus: PAYMENT_STATUSES.SUCCESS } },
    ]),
    LaunchpadEnrollment.aggregate([
      { $match: { "payments.0": { $exists: true } } },
      { $unwind: "$payments" },
      { $match: { "payments.isOffline": { $ne: false } } },
      {
        $project: {
          _id: 0,
          moduleType: { $literal: PAYMENT_MODULES.CORPORATE_LAUNCHPAD },
          enrollmentType: { $literal: "Corporate Launchpad" },
          amount: { $ifNull: ["$payments.amount", 0] },
          rawStatus: buildNormalizedStatusSwitch(
            "$payments.verification",
            PAYMENT_STATUSES.SUCCESS
          ),
          paidAt: OFFLINE_PAID_AT_EXPR,
        },
      },
      { $match: { rawStatus: PAYMENT_STATUSES.SUCCESS } },
    ]),
  ]);

  return [...onlineSuccess, ...offlineSuccess].map((row) => {
    const paidAt = validDateOrNull(row.paidAt);
    return {
      moduleType: row.moduleType,
      serviceName: resolveServiceName(row.enrollmentType || row.moduleType),
      rawStatus: PAYMENT_STATUSES.SUCCESS,
      paymentStatus: "Success",
      amount: Number(row.amount) || 0,
      dateRaw: toIsoDateKey(paidAt),
      paidAtIso: paidAt ? paidAt.toISOString() : null,
      paidAtMs: paidAt ? paidAt.getTime() : 0,
    };
  });
};

export const loadPaymentAnalyticsData = async (
  { trendPeriod = "week", revenuePeriod = "year", service, moduleType } = {},
  now = new Date()
) => {
  if (!canUseLiveAggregation()) {
    const records = await loadLightweightPaymentRecords();
    return {
      trends: computeCollectionTrends(records, { period: trendPeriod, service, moduleType }, now),
      revenueByService: computeRevenueByService(records, { period: revenuePeriod }, now),
    };
  }

  const records = await loadConfirmedPaymentSummaries();

  return {
    trends: computeCollectionTrends(records, { period: trendPeriod, service, moduleType }, now),
    revenueByService: computeRevenueByService(records, { period: revenuePeriod }, now),
  };
};

const hydratePaymentRefs = async (pageRefs = []) => {
  if (!pageRefs.length) return [];

  const pageOnlineIds = pageRefs.filter((r) => r.source === "online").map((r) => r.id);
  const pageOfflineRefs = pageRefs.filter((r) => r.source === "offline");
  const pageEnrollmentIds = toIdStrings(pageOfflineRefs.map((r) => r.enrollmentId));

  const [pagedOnlinePayments, pagedRawEnrollments] = await Promise.all([
    pageOnlineIds.length ? Payment.find({ _id: { $in: pageOnlineIds } }).lean() : [],
    pageEnrollmentIds.length
      ? LaunchpadEnrollment.find({ _id: { $in: pageEnrollmentIds } })
          .select("_id enrollmentId candidateId applicationId completedAt createdAt payments")
          .lean()
      : [],
  ]);

  const allowedEntryIdsByEnroll = new Map();
  for (const ref of pageOfflineRefs) {
    const k = String(ref.enrollmentId);
    if (!allowedEntryIdsByEnroll.has(k)) allowedEntryIdsByEnroll.set(k, new Set());
    allowedEntryIdsByEnroll.get(k).add(String(ref.entryId));
  }

  const pagedOfflineEnrollments = pagedRawEnrollments.map((enroll) => {
    const allowed = allowedEntryIdsByEnroll.get(String(enroll._id)) || new Set();
    return {
      ...enroll,
      payments: (enroll.payments || []).filter(
        (entry) => entry && entry.isOffline !== false && allowed.has(String(entry._id))
      ),
    };
  });

  const enriched = await enrichPaymentCollections(pagedOnlinePayments, pagedOfflineEnrollments);
  enriched.sort((a, b) => (b.paidAtMs || 0) - (a.paidAtMs || 0));
  return enriched;
};

/**
 * Fetches and enriches only the records needed for the active page whenever filters
 * operate on Payment/Launchpad fields. When a text `search` spans enriched fields
 * (name/email/mobile/HS ID), pre-filters in MongoDB first before enrichment.
 */
export const loadPaginatedEnrichedPayments = async ({
  search,
  status,
  service,
  moduleType,
  startDate,
  endDate,
  page = 1,
  limit = 10,
} = {}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;
  const hasSearch = Boolean(search && String(search).trim());

  if (!canUseLiveAggregation()) {
    const allPayments = await loadAllEnrichedPayments();
    const filtered = allPayments.filter((row) =>
      matchesPaymentFilters(row, { search, status, service, moduleType, startDate, endDate })
    );
    const totalRecords = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / safeLimit));
    const paged = filtered.slice(offset, offset + safeLimit).map((row, idx) => ({
      ...row,
      sNo: offset + idx + 1,
    }));
    return {
      payments: paged,
      pagination: {
        currentPage: safePage,
        limit: safeLimit,
        totalRecords,
        totalPages,
      },
    };
  }

  const { includeLaunchpad, onlineMatch, offlineMatchExpr } = buildPaymentFilterStages({
    status,
    service,
    moduleType,
    startDate,
    endDate,
  });

  // When search is present, pre-filter in MongoDB first (service/status/date) so only matching slice is enriched.
  if (hasSearch) {
    const [onlinePayments, offlineEnrollments] = await Promise.all([
      Payment.find(onlineMatch).sort({ paymentDate: -1, createdAt: -1 }).lean(),
      includeLaunchpad
        ? LaunchpadEnrollment.aggregate([
            { $match: { "payments.0": { $exists: true } } },
            { $unwind: "$payments" },
            { $match: { $expr: offlineMatchExpr } },
            {
              $group: {
                _id: "$_id",
                enrollmentId: { $first: "$enrollmentId" },
                candidateId: { $first: "$candidateId" },
                completedAt: { $first: "$completedAt" },
                createdAt: { $first: "$createdAt" },
                payments: { $push: "$payments" },
              },
            },
          ])
        : [],
    ]);

    const normalized = await enrichPaymentCollections(onlinePayments, offlineEnrollments);
    normalized.sort((a, b) => (b.paidAtMs || 0) - (a.paidAtMs || 0));
    const filtered = normalized.filter((row) =>
      matchesPaymentFilters(row, { search, status, service, moduleType, startDate, endDate })
    );
    const totalRecords = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / safeLimit));
    const paged = filtered.slice(offset, offset + safeLimit).map((row, idx) => ({
      ...row,
      sNo: offset + idx + 1,
    }));
    return {
      payments: paged,
      pagination: {
        currentPage: safePage,
        limit: safeLimit,
        totalRecords,
        totalPages,
      },
    };
  }

  // No text search: push count + sort + top (offset + limit) selection into MongoDB,
  // and enrich ONLY the active page's <= limit (10-20) records!
  const fetchWindow = offset + safeLimit;
  const [onlineFacetResult, offlineFacetResult] = await Promise.all([
    Payment.aggregate([
      ...(Object.keys(onlineMatch).length ? [{ $match: onlineMatch }] : []),
      { $addFields: { paidAt: ONLINE_PAID_AT_EXPR } },
      {
        $facet: {
          total: [{ $count: "n" }],
          rows: [
            { $sort: { paidAt: -1, _id: -1 } },
            { $limit: fetchWindow },
            { $project: { _id: 1, paidAt: 1 } },
          ],
        },
      },
    ]),
    includeLaunchpad
      ? LaunchpadEnrollment.aggregate([
          { $match: { "payments.0": { $exists: true } } },
          { $unwind: "$payments" },
          { $match: { $expr: offlineMatchExpr } },
          { $addFields: { paidAt: OFFLINE_PAID_AT_EXPR } },
          {
            $facet: {
              total: [{ $count: "n" }],
              rows: [
                { $sort: { paidAt: -1, "payments._id": -1 } },
                { $limit: fetchWindow },
                { $project: { _id: 1, entryId: "$payments._id", paidAt: 1 } },
              ],
            },
          },
        ])
      : [{ total: [], rows: [] }],
  ]);

  const onlineTotal = onlineFacetResult?.[0]?.total?.[0]?.n || 0;
  const offlineTotal = offlineFacetResult?.[0]?.total?.[0]?.n || 0;
  const totalRecords = onlineTotal + offlineTotal;
  const totalPages = Math.max(1, Math.ceil(totalRecords / safeLimit));

  const mergedRefs = [
    ...(onlineFacetResult?.[0]?.rows || []).map((r) => ({
      source: "online",
      id: r._id,
      paidAtMs: validDateOrNull(r.paidAt)?.getTime() || 0,
    })),
    ...(offlineFacetResult?.[0]?.rows || []).map((r) => ({
      source: "offline",
      enrollmentId: r._id,
      entryId: r.entryId,
      paidAtMs: validDateOrNull(r.paidAt)?.getTime() || 0,
    })),
  ].sort((a, b) => b.paidAtMs - a.paidAtMs);

  const pageRefs = mergedRefs.slice(offset, offset + safeLimit);
  const enrichedPage = await hydratePaymentRefs(pageRefs);

  const payments = enrichedPage.map((row, idx) => ({
    ...row,
    sNo: offset + idx + 1,
  }));

  return {
    payments,
    pagination: {
      currentPage: safePage,
      limit: safeLimit,
      totalRecords,
      totalPages,
    },
  };
};

/**
 * Streams DB-filtered and sorted payment records in bounded batches without loading
 * entire payment/enrollment collections into Node.js memory during CSV exports.
 */
export const streamFilteredEnrichedPayments = async (
  { search, status, service, moduleType, startDate, endDate } = {},
  onChunk,
  { chunkSize = 200 } = {}
) => {
  if (!canUseLiveAggregation()) {
    const allPayments = await loadAllEnrichedPayments();
    const filtered = allPayments.filter((row) =>
      matchesPaymentFilters(row, { search, status, service, moduleType, startDate, endDate })
    );
    if (filtered.length > 0) {
      await onChunk(filtered);
    }
    return;
  }

  const { includeLaunchpad, onlineMatch, offlineMatchExpr } = buildPaymentFilterStages({
    status,
    service,
    moduleType,
    startDate,
    endDate,
  });

  const [onlineRefs, offlineRefs] = await Promise.all([
    Payment.aggregate([
      ...(Object.keys(onlineMatch).length ? [{ $match: onlineMatch }] : []),
      { $project: { _id: 1, paidAt: ONLINE_PAID_AT_EXPR } },
    ]),
    includeLaunchpad
      ? LaunchpadEnrollment.aggregate([
          { $match: { "payments.0": { $exists: true } } },
          { $unwind: "$payments" },
          { $match: { $expr: offlineMatchExpr } },
          { $project: { _id: 1, entryId: "$payments._id", paidAt: OFFLINE_PAID_AT_EXPR } },
        ])
      : [],
  ]);

  const sortedRefs = [
    ...onlineRefs.map((r) => ({
      source: "online",
      id: r._id,
      paidAtMs: validDateOrNull(r.paidAt)?.getTime() || 0,
    })),
    ...offlineRefs.map((r) => ({
      source: "offline",
      enrollmentId: r._id,
      entryId: r.entryId,
      paidAtMs: validDateOrNull(r.paidAt)?.getTime() || 0,
    })),
  ].sort((a, b) => b.paidAtMs - a.paidAtMs);

  const hasSearch = Boolean(search && String(search).trim());
  for (let i = 0; i < sortedRefs.length; i += chunkSize) {
    const batchRefs = sortedRefs.slice(i, i + chunkSize);
    let enrichedChunk = await hydratePaymentRefs(batchRefs);
    if (hasSearch) {
      enrichedChunk = enrichedChunk.filter((row) =>
        matchesPaymentFilters(row, { search, status, service, moduleType, startDate, endDate })
      );
    }
    if (enrichedChunk.length > 0) {
      await onChunk(enrichedChunk);
    }
  }
};

/**
 * Fetches online Payment documents plus Corporate Launchpad offline installment entries,
 * batch-resolving linked User, Candidate, Recruiter, CareerGuidance, Enrollment, and Opportunity records.
 */
export const loadAllEnrichedPayments = async () => {
  const [onlinePayments, offlineEnrollments] = await Promise.all([
    Payment.find({}).sort({ paymentDate: -1, createdAt: -1 }).lean(),
    LaunchpadEnrollment.find({ "payments.0": { $exists: true } })
      .select("_id enrollmentId candidateId applicationId completedAt createdAt payments")
      .lean(),
  ]);

  const normalized = await enrichPaymentCollections(onlinePayments, offlineEnrollments);
  normalized.sort((a, b) => (b.paidAtMs || 0) - (a.paidAtMs || 0));
  return normalized;
};

/**
 * Fetches a single payment record by Payment ObjectId or synthetic Launchpad offline ID ("lp_<enrollId>_<entryId>").
 */
export const findEnrichedPaymentById = async (id) => {
  const idStr = String(id || "").trim();
  const offlineMatch = /^lp_([0-9a-fA-F]{24})_([0-9a-fA-F]{24})$/.exec(idStr);

  if (offlineMatch) {
    const [, enrollmentId, entryId] = offlineMatch;
    const enrollment = await LaunchpadEnrollment.findById(enrollmentId)
      .select("_id enrollmentId candidateId applicationId completedAt createdAt payments")
      .lean();
    if (!enrollment) return null;

    const matchedEntry = (enrollment.payments || []).find(
      (entry) => entry && entry.isOffline !== false && String(entry._id) === entryId
    );
    if (!matchedEntry) return null;

    const enriched = await enrichPaymentCollections([], [{ ...enrollment, payments: [matchedEntry] }]);
    return enriched[0] || null;
  }

  if (!mongoose.Types.ObjectId.isValid(idStr)) {
    return null;
  }

  const payment = await Payment.findById(idStr).lean();
  if (!payment) return null;

  const enriched = await enrichPaymentCollections([payment], []);
  return enriched[0] || null;
};

export { PAYMENT_MODULES, PAYMENT_STATUSES };
