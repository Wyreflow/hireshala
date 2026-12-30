import mongoose from "mongoose";
import User from "../../../auth/models/user.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Company from "../../../company/models/company.model.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import Application from "../../../application/models/application.model.js";
import Manager from "../../hrmanager-management/models/manager.model.js";
import PricingModel from "../../content-management/models/pricing-model.model.js";
import CareerGuidance from "../../../career-guidance/models/career-guidance.model.js";
import InternshipEnrollment from "../../enrollment-management/models/internship-enrollment.model.js";
import LaunchpadEnrollment from "../../enrollment-management/models/launchpad-enrollment.model.js";
import Refund from "../../enrollment-management/models/refund.model.js";
import PremiumApplication from "../../../premium/models/premiumApplication.model.js";
import CorporateLaunchpadApplication from "../../../premium/models/corporateLaunchpadApplication.model.js";
import CollegeEnquiry from "../../../college-enquiry/models/collegeEnquiry.model.js";
import ManagedHiringRequest from "../../../managedHiring/models/managed-hiring.model.js";
import RecruiterEnquiry from "../../../recruiterEnquiry/models/recruiterEnquiry.model.js";
import PremiumEnquiry from "../../../premium/models/premiumEnquiry.model.js";
import InternshipProgramQuery from "../../../premium/models/internshipProgramQuery.model.js";
import LaunchpadHelpEnquiry from "../../../premium/models/launchpadHelpEnquiry.model.js";
import Ticket from "../../../recruiter/models/ticket.model.js";
import LoginEvent from "../../../analytics/models/loginEvent.model.js";
import PublicVisit from "../../../analytics/models/publicVisit.model.js";
import {
  loadConfirmedOnlinePaymentSummaries,
  loadConfirmedPaymentSummaries,
  toConfirmedOfflineLaunchpadPaymentSummaries,
} from "../../payment-management/repositories/payment-management.repository.js";
import { findDeletedRecruiterIds } from "../../recruiter-management/repositories/recruiter-access.repository.js";
import {
  buildTrafficFacetDescriptors,
  getIstDateKeyBounds,
  getIstDateParts,
  getIstMonthBounds,
  getIstYearBounds,
} from "../utils/master-dashboard.utils.js";

const IST_TIMEZONE = "Asia/Kolkata";

const findLean = (Model, select = "", filter = {}) =>
  Model.find(filter).select(select).lean();

const dayKeyToIstNoonDate = (dayKey) => {
  if (!dayKey || typeof dayKey !== "string") return null;
  const [y, m, d] = dayKey.split("-").map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  return new Date(Date.UTC(y, m - 1, d, 6, 30, 0, 0));
};

const aggregateGroupedEnquiries = async (Model, { includeProgram = false } = {}) => {
  const groupId = {
    status: "$status",
    dayKey: {
      $dateToString: {
        format: "%Y-%m-%d",
        date: "$createdAt",
        timezone: IST_TIMEZONE,
        onNull: null,
      },
    },
    ...(includeProgram ? { program: "$program" } : {}),
  };

  const rows = await Model.aggregate([
    { $group: { _id: groupId, count: { $sum: 1 } } },
  ]);

  return rows.map((r) => ({
    status: r._id?.status,
    ...(includeProgram ? { program: r._id?.program } : {}),
    createdAt: dayKeyToIstNoonDate(r._id?.dayKey),
    count: r.count || 0,
  }));
};

const aggregateGroupedApplications = async () => {
  const rows = await Application.aggregate([
    {
      $group: {
        _id: {
          jobId: "$jobId",
          internshipId: "$internshipId",
          status: "$status",
          dayKey: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: { $ifNull: ["$appliedAt", "$createdAt"] },
              timezone: IST_TIMEZONE,
              onNull: null,
            },
          },
        },
        count: { $sum: 1 },
      },
    },
  ]);

  return rows.map((r) => ({
    jobId: r._id?.jobId || null,
    internshipId: r._id?.internshipId || null,
    status: r._id?.status,
    appliedAt: dayKeyToIstNoonDate(r._id?.dayKey),
    count: r.count || 0,
  }));
};

const aggregateCandidateStats = async ({ currentMonthBounds, thirtyDaysAgoDate, analyticsLookbackStart }) => {
  const [facetRow] = await Candidate.aggregate([
    {
      $facet: {
        total: [{ $count: "n" }],
        completedProfiles: [{ $match: { profileCompleted: true } }, { $count: "n" }],
        openToWork: [{ $match: { "preferences.openToWork": true } }, { $count: "n" }],
        newRegistrationsMonth: [
          {
            $match: {
              createdAt: {
                $gte: currentMonthBounds.start,
                $lte: currentMonthBounds.end,
              },
            },
          },
          { $count: "n" },
        ],
        activeStudents30d: [
          {
            $lookup: {
              from: "users",
              localField: "userId",
              foreignField: "_id",
              pipeline: [
                {
                  $match: {
                    isActive: { $ne: false },
                    lastLogin: { $gte: thirtyDaysAgoDate },
                  },
                },
                { $project: { _id: 1 } },
              ],
              as: "u",
            },
          },
          { $match: { "u.0": { $exists: true } } },
          { $count: "n" },
        ],
        prefs: [
          {
            $project: {
              hasExp: { $eq: ["$experience.hasFullTimeExperience", true] },
              lowerTypes: {
                $map: {
                  input: {
                    $cond: [
                      { $isArray: "$preferences.preferredJobTypes" },
                      "$preferences.preferredJobTypes",
                      [],
                    ],
                  },
                  as: "t",
                  in: { $toLower: { $toString: "$$t" } },
                },
              },
            },
          },
          {
            $project: {
              bucket: {
                $switch: {
                  branches: [
                    { case: "$hasExp", then: "experiencedJobs" },
                    {
                      case: {
                        $and: [
                          {
                            $anyElementTrue: {
                              $map: {
                                input: "$lowerTypes",
                                as: "t",
                                in: { $regexMatch: { input: "$$t", regex: "intern" } },
                              },
                            },
                          },
                          {
                            $anyElementTrue: {
                              $map: {
                                input: "$lowerTypes",
                                as: "t",
                                in: {
                                  $and: [
                                    { $gt: [{ $strLenCP: "$$t" }, 0] },
                                    { $not: [{ $regexMatch: { input: "$$t", regex: "intern" } }] },
                                  ],
                                },
                              },
                            },
                          },
                        ],
                      },
                      then: "intAndFresher",
                    },
                    {
                      case: {
                        $anyElementTrue: {
                          $map: {
                            input: "$lowerTypes",
                            as: "t",
                            in: { $regexMatch: { input: "$$t", regex: "intern" } },
                          },
                        },
                      },
                      then: "internshipOnly",
                    },
                  ],
                  default: "fresherOnly",
                },
              },
            },
          },
          { $group: { _id: "$bucket", count: { $sum: 1 } } },
        ],
        extraCandidateUsers: [
          {
            $lookup: {
              from: "users",
              localField: "userId",
              foreignField: "_id",
              pipeline: [
                {
                  $match: {
                    lastLogin: { $gte: analyticsLookbackStart },
                    role: { $nin: ["recruiter", "student", "candidate"] },
                  },
                },
                { $project: { _id: 1 } },
              ],
              as: "u",
            },
          },
          { $match: { "u.0": { $exists: true } } },
          { $project: { _id: 0, userId: 1 } },
        ],
      },
    },
  ]);

  const prefs = {
    internshipOnly: 0,
    intAndFresher: 0,
    fresherOnly: 0,
    experiencedJobs: 0,
  };
  for (const row of facetRow?.prefs || []) {
    if (row?._id && Object.hasOwn(prefs, row._id)) {
      prefs[row._id] = row.count || 0;
    }
  }

  return {
    total: facetRow?.total?.[0]?.n || 0,
    completedProfiles: facetRow?.completedProfiles?.[0]?.n || 0,
    openToWork: facetRow?.openToWork?.[0]?.n || 0,
    newRegistrationsMonth: facetRow?.newRegistrationsMonth?.[0]?.n || 0,
    activeStudents30d: facetRow?.activeStudents30d?.[0]?.n || 0,
    prefs,
    extraCandidateUserIds: (facetRow?.extraCandidateUsers || []).map((r) => r.userId),
  };
};

const aggregateTrafficWindows = async ({ descriptors, analyticsLookbackStart }) => {
  const visitFacets = {};
  const loginFacets = {};

  for (const { key, range } of descriptors) {
    visitFacets[key] = [
      { $match: { visitedAt: { $gte: range.start, $lte: range.end } } },
      {
        $group: {
          _id: null,
          overallViews: { $sum: 1 },
          visitors: { $addToSet: { $trim: { input: { $ifNull: ["$visitorKey", ""] } } } },
        },
      },
      {
        $project: {
          _id: 0,
          overallViews: 1,
          uniqueVisitors: {
            $size: {
              $filter: {
                input: "$visitors",
                as: "v",
                cond: { $ne: ["$$v", ""] },
              },
            },
          },
        },
      },
    ];

    loginFacets[key] = [
      {
        $match: {
          loggedInAt: { $gte: range.start, $lte: range.end },
          portal: { $in: ["student", "recruiter"] },
        },
      },
      {
        $group: {
          _id: null,
          studentTotal: { $sum: { $cond: [{ $eq: ["$portal", "student"] }, 1, 0] } },
          recruiterTotal: { $sum: { $cond: [{ $eq: ["$portal", "recruiter"] }, 1, 0] } },
          studentIds: { $addToSet: { $cond: [{ $eq: ["$portal", "student"] }, "$userId", "$$REMOVE"] } },
          recruiterIds: { $addToSet: { $cond: [{ $eq: ["$portal", "recruiter"] }, "$userId", "$$REMOVE"] } },
        },
      },
    ];
  }

  const [visitRes, loginRes] = await Promise.all([
    PublicVisit.aggregate([
      { $match: { visitedAt: { $gte: analyticsLookbackStart } } },
      { $facet: visitFacets },
    ]),
    LoginEvent.aggregate([
      { $match: { loggedInAt: { $gte: analyticsLookbackStart } } },
      { $facet: loginFacets },
    ]),
  ]);

  const visitsRow = visitRes?.[0] || {};
  const loginsRow = loginRes?.[0] || {};
  const visits = {};
  const logins = {};

  for (const { key } of descriptors) {
    const v = visitsRow[key]?.[0];
    visits[key] = {
      overallViews: v?.overallViews || 0,
      uniqueVisitors: v?.uniqueVisitors || 0,
    };

    const l = loginsRow[key]?.[0];
    logins[key] = {
      studentTotal: l?.studentTotal || 0,
      recruiterTotal: l?.recruiterTotal || 0,
      studentIds: l?.studentIds || [],
      recruiterIds: l?.recruiterIds || [],
    };
  }

  return { visits, logins };
};

const canUseLiveQueryOptimizations = () =>
  mongoose.connection?.readyState === 1 && !User.find?.mock;

const canQueryAnalyticsModel = (Model) =>
  mongoose.connection?.readyState === 1 ||
  Model.find !== mongoose.Model.find;

const resolveAnalyticsLookbackStart = ({
  trafficStartDate = "",
  trafficEndDate = "",
  now = new Date(),
} = {}) => {
  const yearStart = getIstYearBounds(now).start;
  const rolling31dStart = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);
  let startMs = Math.min(yearStart.getTime(), rolling31dStart.getTime());

  for (const key of [trafficStartDate, trafficEndDate]) {
    const bounds = key ? getIstDateKeyBounds(key) : null;
    if (bounds && bounds.start.getTime() < startMs) {
      startMs = bounds.start.getTime();
    }
  }

  return new Date(startMs);
};

export const fetchMasterDashboardRawData = async ({
  trafficStartDate = "",
  trafficEndDate = "",
  now = new Date(),
} = {}) => {
  const useLiveOptimizations = canUseLiveQueryOptimizations();
  const analyticsLookbackStart = resolveAnalyticsLookbackStart({
    trafficStartDate,
    trafficEndDate,
    now,
  });

  if (useLiveOptimizations) {
    const istParts = getIstDateParts(now);
    const currentMonthBounds = getIstMonthBounds(istParts.monthKey);
    const thirtyDaysAgoDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const trafficDescriptors = buildTrafficFacetDescriptors({
      trafficStartDate,
      trafficEndDate,
      now,
    });

    const userFilter = {
      $or: [
        { isActive: false },
        { lastLogin: { $gte: analyticsLookbackStart } },
      ],
    };

    const [
      users,
      candidateStats,
      recruiters,
      companies,
      jobs,
      internships,
      applications,
      managers,
      pricingModels,
      careerGuidances,
      internshipEnrollments,
      launchpadEnrollments,
      launchpadApplications,
      collegeEnquiries,
      managedHiringRequests,
      premiumEnquiries,
      internshipProgramQueries,
      launchpadHelpEnquiries,
      tickets,
      onlinePayments,
      deletedRecruiterIds,
      trafficAggregates,
    ] = await Promise.all([
      findLean(User, "role isActive lastLogin", userFilter),
      aggregateCandidateStats({
        currentMonthBounds,
        thirtyDaysAgoDate,
        analyticsLookbackStart,
      }),
      findLean(
        Recruiter,
        "userId companyId companyName firstName lastName accountStatus isCompanyVerified isManagedHiringHr planConfig createdAt"
      ),
      findLean(Company, "organizationName verificationStatus createdAt"),
      findLean(
        Job,
        "recruiterId companyId status workMode numberOfOpenings experience applicationEndDate isPaid plan postingPlan isManaged postedByType createdAt"
      ),
      findLean(
        Internship,
        "recruiterId companyId status isActive workMode numberOfOpenings experience applicationDeadline isPaid plan postingPlan isManaged postedByType createdAt"
      ),
      aggregateGroupedApplications(),
      findLean(Manager, "userId fullName expiryDate createdAt"),
      findLean(
        PricingModel,
        "key price jobPostsPerMonth applicationsPerJob postLiveDuration deploymentCommitment isActive"
      ),
      findLean(CareerGuidance, "planId planDuration paymentStatus paymentDate createdAt tickets.status"),
      findLean(InternshipEnrollment, "status enrolledDate createdAt"),
      findLean(
        LaunchpadEnrollment,
        "status candidateId payments.amount payments.verification payments.date payments.createdAt payments.isOffline createdAt"
      ),
      findLean(CorporateLaunchpadApplication, "applicationStatus reviewStatus submittedAt createdAt"),
      aggregateGroupedEnquiries(CollegeEnquiry),
      findLean(ManagedHiringRequest, "status createdAt"),
      aggregateGroupedEnquiries(PremiumEnquiry, { includeProgram: true }),
      aggregateGroupedEnquiries(InternshipProgramQuery),
      aggregateGroupedEnquiries(LaunchpadHelpEnquiry),
      aggregateGroupedEnquiries(Ticket),
      loadConfirmedOnlinePaymentSummaries(),
      findDeletedRecruiterIds(),
      aggregateTrafficWindows({
        descriptors: trafficDescriptors,
        analyticsLookbackStart,
      }),
    ]);

    const offlinePayments = toConfirmedOfflineLaunchpadPaymentSummaries(launchpadEnrollments);

    return {
      users,
      candidates: [],
      candidateStats,
      recruiters,
      companies,
      jobs,
      internships,
      applications,
      managers,
      pricingModels,
      careerGuidances,
      internshipEnrollments,
      launchpadEnrollments,
      refunds: [],
      premiumApplications: [],
      launchpadApplications,
      collegeEnquiries,
      managedHiringRequests,
      recruiterEnquiries: [],
      premiumEnquiries,
      internshipProgramQueries,
      launchpadHelpEnquiries,
      tickets,
      payments: [...onlinePayments, ...offlinePayments],
      deletedRecruiterIds,
      loginEvents: [],
      publicVisits: [],
      trafficAggregates,
    };
  }

  const userFilter = {};

  const [
    users,
    candidates,
    recruiters,
    companies,
    jobs,
    internships,
    applications,
    managers,
    pricingModels,
    careerGuidances,
    internshipEnrollments,
    launchpadEnrollments,
    refunds,
    premiumApplications,
    launchpadApplications,
    collegeEnquiries,
    managedHiringRequests,
    recruiterEnquiries,
    premiumEnquiries,
    internshipProgramQueries,
    launchpadHelpEnquiries,
    tickets,
    payments,
    deletedRecruiterIds,
    loginEvents,
    publicVisits,
  ] = await Promise.all([
    findLean(User, "role isActive lastLogin", userFilter),
    findLean(
      Candidate,
      "userId createdAt profileCompleted profileCompletionPercentage preferences.openToWork preferences.preferredJobTypes experience.hasInternshipExperience experience.hasFullTimeExperience"
    ),
    findLean(
      Recruiter,
      "userId companyId companyName firstName lastName accountStatus isCompanyVerified isManagedHiringHr planConfig createdAt"
    ),
    findLean(Company, "organizationName verificationStatus createdAt"),
    findLean(
      Job,
      "recruiterId companyId status workMode numberOfOpenings experience applicationEndDate isPaid plan postingPlan isManaged postedByType createdAt"
    ),
    findLean(
      Internship,
      "recruiterId companyId status isActive workMode numberOfOpenings experience applicationDeadline isPaid plan postingPlan isManaged postedByType createdAt"
    ),
    findLean(Application, "applicationType jobId internshipId status appliedAt createdAt"),
    findLean(Manager, "userId fullName expiryDate createdAt"),
    findLean(
      PricingModel,
      "key price jobPostsPerMonth applicationsPerJob postLiveDuration deploymentCommitment isActive"
    ),
    findLean(CareerGuidance, "planId planDuration paymentStatus paymentDate createdAt tickets.status"),
    findLean(InternshipEnrollment, "status enrolledDate createdAt"),
    findLean(LaunchpadEnrollment, "status candidateId payments.verification createdAt"),
    findLean(Refund, "status requestedOn createdAt"),
    findLean(PremiumApplication, "applicationStatus reviewStatus submittedAt createdAt"),
    findLean(CorporateLaunchpadApplication, "applicationStatus reviewStatus submittedAt createdAt"),
    findLean(CollegeEnquiry, "status createdAt"),
    findLean(ManagedHiringRequest, "status createdAt"),
    findLean(RecruiterEnquiry, "createdAt"),
    findLean(PremiumEnquiry, "program status createdAt"),
    findLean(InternshipProgramQuery, "status createdAt"),
    findLean(LaunchpadHelpEnquiry, "status createdAt"),
    findLean(Ticket, "status createdAt"),
    loadConfirmedPaymentSummaries(),
    findDeletedRecruiterIds(),
    canQueryAnalyticsModel(LoginEvent)
      ? findLean(LoginEvent, "userId portal loggedInAt", {
          loggedInAt: { $gte: analyticsLookbackStart },
        })
      : Promise.resolve([]),
    canQueryAnalyticsModel(PublicVisit)
      ? findLean(PublicVisit, "visitorKey visitedAt", {
          visitedAt: { $gte: analyticsLookbackStart },
        })
      : Promise.resolve([]),
  ]);

  return {
    users,
    candidates,
    recruiters,
    companies,
    jobs,
    internships,
    applications,
    managers,
    pricingModels,
    careerGuidances,
    internshipEnrollments,
    launchpadEnrollments,
    refunds,
    premiumApplications,
    launchpadApplications,
    collegeEnquiries,
    managedHiringRequests,
    recruiterEnquiries,
    premiumEnquiries,
    internshipProgramQueries,
    launchpadHelpEnquiries,
    tickets,
    payments,
    deletedRecruiterIds,
    loginEvents,
    publicVisits,
  };
};
