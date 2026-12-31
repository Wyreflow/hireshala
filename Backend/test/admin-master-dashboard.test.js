import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import User from "../src/modules/auth/models/user.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import Company from "../src/modules/company/models/company.model.js";
import Job from "../src/modules/job/models/job.model.js";
import Internship from "../src/modules/internship/models/internship.model.js";
import Application from "../src/modules/application/models/application.model.js";
import Manager from "../src/modules/admin/hrmanager-management/models/manager.model.js";
import PricingModel from "../src/modules/admin/content-management/models/pricing-model.model.js";
import CareerGuidance from "../src/modules/career-guidance/models/career-guidance.model.js";
import InternshipEnrollment from "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js";
import LaunchpadEnrollment from "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js";
import Refund from "../src/modules/admin/enrollment-management/models/refund.model.js";
import PremiumApplication from "../src/modules/premium/models/premiumApplication.model.js";
import CorporateLaunchpadApplication from "../src/modules/premium/models/corporateLaunchpadApplication.model.js";
import CollegeEnquiry from "../src/modules/college-enquiry/models/collegeEnquiry.model.js";
import ManagedHiringRequest from "../src/modules/managedHiring/models/managed-hiring.model.js";
import RecruiterEnquiry from "../src/modules/recruiterEnquiry/models/recruiterEnquiry.model.js";
import PremiumEnquiry from "../src/modules/premium/models/premiumEnquiry.model.js";
import InternshipProgramQuery from "../src/modules/premium/models/internshipProgramQuery.model.js";
import LaunchpadHelpEnquiry from "../src/modules/premium/models/launchpadHelpEnquiry.model.js";
import Ticket from "../src/modules/recruiter/models/ticket.model.js";
import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../src/modules/payment/models/payment.model.js";
import RecruiterAccessAction from "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js";

import { validateMasterDashboardQuery } from "../src/modules/admin/dashboard/validations/master-dashboard.validation.js";
import {
  buildMasterDashboardPayload,
  computePercentages,
} from "../src/modules/admin/dashboard/utils/master-dashboard.utils.js";
import { getMasterDashboardService } from "../src/modules/admin/dashboard/services/master-dashboard.service.js";
import { getMasterDashboardController } from "../src/modules/admin/dashboard/controllers/master-dashboard.controller.js";

const oid = () => new mongoose.Types.ObjectId();

const makeChain = (rows) => ({
  sort: () => makeChain(rows),
  select: () => makeChain(rows),
  lean: async () => rows,
});

const mockRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
};

const cardById = (cards, id) => cards.find((c) => c.id === id);

test("computePercentages adjusts remainder to 100 and keeps zero totals at 0", () => {
  assert.deepEqual(computePercentages([0, 0, 0]), [0, 0, 0]);
  const equal3 = computePercentages([1, 1, 1], 1);
  assert.equal(Number(equal3.reduce((a, b) => a + b, 0).toFixed(1)), 100);
});

test("validateMasterDashboardQuery validates defaults, month/date params, and rejects invalid formats", () => {
  const runValidation = (query) =>
    new Promise((resolve) => {
      const req = { query };
      validateMasterDashboardQuery(req, {}, (err) => resolve({ err, req }));
    });

  return Promise.all([
    runValidation({}).then(({ err, req }) => {
      assert.equal(err, undefined);
      assert.deepEqual(req.validatedQuery, { month: "ALL_MONTHS", date: "" });
    }),
    runValidation({ month: "2026-11", date: "2026-11-18" }).then(({ err, req }) => {
      assert.equal(err, undefined);
      assert.deepEqual(req.validatedQuery, { month: "2026-11", date: "2026-11-18" });
    }),
    runValidation({ month: "2026-13" }).then(({ err }) => {
      assert.equal(err.statusCode, 400);
    }),
    runValidation({ date: "18-11-2026" }).then(({ err }) => {
      assert.equal(err.statusCode, 400);
    }),
  ]);
});

test("buildMasterDashboardPayload handles empty data gracefully matching original dashboard UI shape", () => {
  const now = new Date("2026-12-05T09:00:00.000Z");
  const payload = buildMasterDashboardPayload({}, { now });

  assert.equal(payload.overview.length, 13);
  assert.equal(cardById(payload.overview, "total-registered-students").value, 0);
  assert.equal(payload.modelWiseBusiness.length, 6);
  assert.ok(payload.availableMonths.some((m) => m.value === "2026-12"));
  assert.equal(payload.revenueAnalysis.serviceBreakdown.length, 5);
  assert.equal(cardById(payload.revenueAnalysis.kpis, "total-revenue").value, "₹0");
  assert.deepEqual(
    payload.liveVacancies.workModeItems.map((i) => i.percent),
    [0, 0, 0]
  );
  assert.equal(payload.pendingActions.length, 4);
  for (const item of payload.pendingActions) {
    assert.ok(item.route.startsWith("/admin/"));
    assert.equal(item.count, 0);
  }
});

test("paid job posting badge prefers the pricing-management record with legacy fallback", () => {
  const now = new Date("2026-12-05T09:00:00.000Z");
  const buildBadge = (pricingModels) =>
    cardById(
      buildMasterDashboardPayload({ pricingModels }, { now }).modelWiseBusiness,
      "paid-job-posting"
    ).chart.badge;

  assert.equal(
    buildBadge([
      { key: "PAID_JOB_POST", price: 1999, isActive: true },
      { key: "JOB_POSTING", price: 299, isActive: true },
    ]),
    "₹299 / job"
  );
  assert.equal(
    buildBadge([{ key: "PAID_JOB_POST", price: 299, isActive: true }]),
    "₹299 / job"
  );
});

test("buildMasterDashboardPayload computes live metrics across all 9 sections and respects month/date filters", () => {
  const now = new Date("2026-12-05T09:00:00.000Z");
  const decToday = new Date("2026-12-05T04:00:00.000Z");
  const novDay = new Date("2026-11-14T06:00:00.000Z");

  const uCand1 = oid();
  const uCand2 = oid();
  const uRec1 = oid();
  const uRec2 = oid();
  const uDeleted = oid();
  const uMgr = oid();
  const uHr = oid();

  const cand1 = oid();
  const cand2 = oid();
  const comp1 = oid();
  const rec1 = oid();
  const rec2 = oid();
  const recDeleted = oid();
  const recManagedHr = oid();

  const jobFreeLive = oid();
  const jobPaidLive = oid();
  const jobUnderReview = oid();
  const internFreeLive = oid();
  const internExpired = oid();

  const raw = {
    users: [
      { _id: uCand1, role: "student", isActive: true, lastLogin: decToday, createdAt: decToday },
      { _id: uCand2, role: "candidate", isActive: false, createdAt: novDay },
      { _id: uRec1, role: "recruiter", isActive: true, createdAt: novDay },
      { _id: uRec2, role: "recruiter", isActive: true, createdAt: decToday },
      { _id: uDeleted, role: "recruiter", isActive: false, createdAt: novDay },
      { _id: uMgr, role: "manager", isActive: true, createdAt: novDay },
      { _id: uHr, role: "recruiter", isActive: true, createdAt: novDay },
    ],
    candidates: [
      {
        _id: cand1,
        userId: uCand1,
        createdAt: decToday,
        profileCompleted: true,
        preferences: { openToWork: true, preferredJobTypes: ["Full-time", "Internship"] },
        experience: { hasInternshipExperience: true, hasFullTimeExperience: false },
      },
      {
        _id: cand2,
        userId: uCand2,
        createdAt: novDay,
        profileCompleted: false,
        preferences: { openToWork: false, preferredJobTypes: ["Internship"] },
        experience: { hasInternshipExperience: false, hasFullTimeExperience: false },
      },
    ],
    companies: [
      { _id: comp1, organizationName: "Acme Tech", verificationStatus: "VERIFIED", createdAt: novDay },
    ],
    managers: [{ _id: oid(), userId: uMgr, fullName: "Manager One", expiryDate: null }],
    recruiters: [
      {
        _id: rec1,
        userId: uRec1,
        companyId: comp1,
        firstName: "Neha",
        lastName: "Sharma",
        accountStatus: "approved",
        isCompanyVerified: true,
        createdAt: novDay,
      },
      {
        _id: rec2,
        userId: uRec2,
        companyName: "Beta Hiring",
        firstName: "Rohan",
        lastName: "Verma",
        accountStatus: "under_review",
        isCompanyVerified: false,
        createdAt: decToday,
      },
      {
        _id: recDeleted,
        userId: uDeleted,
        companyName: "Deleted Co",
        firstName: "Deleted",
        lastName: "User",
        accountStatus: "approved",
        createdAt: novDay,
      },
      {
        _id: recManagedHr,
        userId: uHr,
        firstName: "Internal",
        lastName: "HR",
        isManagedHiringHr: true,
        accountStatus: "approved",
        createdAt: novDay,
      },
    ],
    deletedRecruiterIds: [recDeleted],
    jobs: [
      {
        _id: jobFreeLive,
        recruiterId: rec1,
        companyId: comp1,
        status: "PUBLISHED",
        workMode: "REMOTE",
        numberOfOpenings: 3,
        experience: "Fresher",
        applicationEndDate: new Date("2026-12-30T00:00:00.000Z"),
        isPaid: false,
        plan: "FREE",
        createdAt: decToday,
      },
      {
        _id: jobPaidLive,
        recruiterId: rec1,
        companyId: comp1,
        status: "PUBLISHED",
        workMode: "WORK_FROM_OFFICE",
        numberOfOpenings: 5,
        experience: "2-4 Years",
        applicationEndDate: new Date("2026-12-30T00:00:00.000Z"),
        isPaid: true,
        plan: "PREMIUM",
        postingPlan: "premium",
        createdAt: novDay,
      },
      {
        _id: jobUnderReview,
        recruiterId: rec1,
        companyId: comp1,
        status: "UNDER_REVIEW",
        workMode: "HYBRID",
        numberOfOpenings: 2,
        isManaged: true,
        postedByType: "MANAGED_BY_HIRESHALA",
        createdAt: novDay,
      },
      {
        _id: oid(),
        recruiterId: rec1,
        companyId: comp1,
        status: "DRAFT",
        workMode: "REMOTE",
        numberOfOpenings: 10,
        createdAt: decToday,
      },
      {
        _id: oid(),
        recruiterId: rec1,
        companyId: comp1,
        status: "PENDING_PAYMENT",
        workMode: "REMOTE",
        numberOfOpenings: 4,
        createdAt: decToday,
      },
      {
        _id: oid(),
        recruiterId: rec1,
        companyId: comp1,
        status: "PUBLISHED",
        workMode: "REMOTE",
        numberOfOpenings: 0,
        experience: "0-1 Years",
        applicationEndDate: new Date("2026-12-30T00:00:00.000Z"),
        isPaid: false,
        plan: "FREE",
        createdAt: decToday,
      },
    ],
    internships: [
      {
        _id: internFreeLive,
        recruiterId: rec2,
        status: "PUBLISHED",
        isActive: true,
        workMode: "HYBRID",
        numberOfOpenings: 4,
        applicationDeadline: new Date("2026-12-30T00:00:00.000Z"),
        isPaid: false,
        plan: "FREE",
        createdAt: decToday,
      },
      {
        _id: internExpired,
        recruiterId: rec2,
        status: "PUBLISHED",
        isActive: true,
        workMode: "ONSITE",
        numberOfOpenings: 2,
        applicationDeadline: new Date("2026-11-20T00:00:00.000Z"),
        isPaid: false,
        createdAt: novDay,
      },
      {
        _id: oid(),
        recruiterId: rec2,
        status: "PUBLISHED",
        isActive: true,
        workMode: "REMOTE",
        numberOfOpenings: 3,
        applicationDeadline: null,
        isPaid: false,
        createdAt: novDay,
      },
    ],
    applications: [
      { _id: oid(), applicationType: "JOB", jobId: jobFreeLive, status: "SELECTED", appliedAt: decToday },
      { _id: oid(), applicationType: "JOB", jobId: jobPaidLive, status: "SHORTLISTED", appliedAt: novDay },
    ],
    pricingModels: [
      {
        key: "FREE_JOB_POST",
        jobPostsPerMonth: 7,
        applicationsPerJob: 75,
        postLiveDuration: 45,
        isActive: true,
      },
      { key: "PAID_JOB_POST", price: 1999, isActive: true },
    ],
    careerGuidances: [
      {
        _id: oid(),
        planId: "oneYear",
        planDuration: "1 Year",
        paymentStatus: "SUCCESS",
        paymentDate: novDay,
        tickets: [{ _id: oid(), status: "Pending" }, { _id: oid(), status: "Completed" }],
      },
      {
        _id: oid(),
        planId: "oneMonth",
        planDuration: "1 Month",
        paymentStatus: "SUCCESS",
        paymentDate: new Date("2026-09-01T00:00:00.000Z"),
        tickets: [],
      },
    ],
    internshipEnrollments: [
      { _id: oid(), status: "ONGOING", createdAt: decToday },
      { _id: oid(), status: "COMPLETED", createdAt: novDay },
    ],
    launchpadApplications: [
      { _id: oid(), applicationStatus: "SUBMITTED", reviewStatus: "ACCEPTED", submittedAt: novDay },
      { _id: oid(), applicationStatus: "SUBMITTED", reviewStatus: "UNDER_REVIEW", submittedAt: decToday },
    ],
    launchpadEnrollments: [
      {
        _id: oid(),
        status: "ONGOING",
        payments: [{ verification: "Verified — Receipt confirmed" }],
        createdAt: novDay,
      },
    ],
    collegeEnquiries: [{ _id: oid(), status: "NEW", createdAt: decToday }],
    managedHiringRequests: [
      { _id: oid(), status: "NEW", createdAt: decToday },
      { _id: oid(), status: "COMPLETED", createdAt: novDay },
    ],
    recruiterEnquiries: [{ _id: oid(), createdAt: novDay }],
    tickets: [
      { _id: oid(), status: "OPEN", createdAt: decToday },
      { _id: oid(), status: "RESOLVED", createdAt: novDay },
    ],
    premiumEnquiries: [
      { _id: oid(), program: "GENERAL", status: "RESOLVED", createdAt: novDay },
      { _id: oid(), program: "GENERAL", status: "PENDING", createdAt: decToday },
      { _id: oid(), program: "PREMIUM_INTERNSHIP", status: "PENDING", createdAt: decToday },
      { _id: oid(), program: "CORPORATE_LAUNCHPAD", status: "RESOLVED", createdAt: decToday },
    ],
    internshipProgramQueries: [{ _id: oid(), status: "IN_PROGRESS", createdAt: decToday }],
    launchpadHelpEnquiries: [{ _id: oid(), status: "NEW", createdAt: decToday }],
    payments: [
      {
        amount: 1999,
        serviceName: "Recruiter Job Post",
        rawStatus: "SUCCESS",
        paidAtMs: novDay.getTime(),
      },
      {
        amount: 25000,
        serviceName: "Corporate Launchpad",
        rawStatus: "SUCCESS",
        paidAtMs: decToday.getTime(),
      },
      {
        amount: 99999,
        serviceName: "Corporate Launchpad",
        rawStatus: "PENDING",
        paidAtMs: decToday.getTime(),
      },
    ],
  };

  const payload = buildMasterDashboardPayload(raw, { now });

  // Section 01: exact original 13 cards
  assert.equal(cardById(payload.overview, "total-registered-students").value, 2);
  assert.equal(cardById(payload.overview, "total-selected-students").value, 1);
  assert.equal(cardById(payload.overview, "active-students").value, 1);
  assert.equal(cardById(payload.overview, "total-active-recruiters").value, 2);
  assert.equal(cardById(payload.overview, "verified-recruiters").value, 1);
  assert.equal(cardById(payload.overview, "active-jobs").value, 3);
  assert.equal(cardById(payload.overview, "active-internships").value, 1);
  assert.equal(cardById(payload.overview, "jobs-internships-under-review").value, 1);
  assert.equal(cardById(payload.overview, "active-manager-accounts").value, 1);
  assert.equal(cardById(payload.overview, "active-premium-jobs-recruiter-accounts").value, 1);

  // Section 02: Free rules + Career Support active/expired + month/date filters
  const freeCard = cardById(payload.modelWiseBusiness, "free-job-posting");
  assert.deepEqual(freeCard.rulesBox.items, [
    "7 free jobs per recruiter / month",
    "75 applications per job / month",
    "Independent 75-application allowance per job",
    "Active post visibility window: 45 days",
  ]);
  const careerCard = cardById(payload.modelWiseBusiness, "career-support");
  assert.equal(careerCard.metrics.find((m) => m.label === "Total enrollment").value, "2");
  assert.equal(careerCard.metrics.find((m) => m.label === "Pending sessions (in line)").value, "1");

  const novPayload = buildMasterDashboardPayload(raw, { month: "2026-11", now });
  assert.equal(
    cardById(novPayload.modelWiseBusiness, "paid-job-posting").revenue.value,
    "₹1,999"
  );
  assert.equal(
    cardById(novPayload.modelWiseBusiness, "corporate-launchpad").metrics.find(
      (m) => m.label === "Revenue collected"
    ).value,
    "₹0"
  );

  const decDayPayload = buildMasterDashboardPayload(raw, {
    month: "2026-11",
    date: "2026-12-05",
    now,
  });
  assert.equal(decDayPayload.appliedFilter.mode, "date");
  assert.equal(
    cardById(decDayPayload.modelWiseBusiness, "corporate-launchpad").metrics.find(
      (m) => m.label === "Revenue collected"
    ).value,
    "₹25,000"
  );

  // Section 03: Total Revenue & Service Breakdown sum
  assert.equal(cardById(payload.revenueAnalysis.kpis, "total-revenue").numericValue, 26999);
  assert.equal(cardById(payload.revenueAnalysis.kpis, "todays-revenue").numericValue, 25000);
  const svcTotalPct = payload.revenueAnalysis.serviceBreakdown.reduce((a, i) => a + i.percent, 0);
  assert.equal(Number(svcTotalPct.toFixed(1)), 100);
  assert.equal(payload.revenueAnalysis.monthlyGrowth.length, 6);
  assert.equal(payload.revenueAnalysis.monthlyGrowthWindows.length, 4);
  assert.equal(payload.revenueAnalysis.monthlyGrowthWindows[0].label, "Jul – Dec 2026");
  assert.equal(payload.revenueAnalysis.monthlyGrowthWindows[1].label, "Jan – Jun 2026");
  assert.equal(payload.revenueAnalysis.monthlyGrowthWindows[2].label, "Jul – Dec 2025");
  assert.equal(payload.revenueAnalysis.monthlyGrowthWindows[3].label, "Jan – Jun 2025");

  const multiYearPayload = buildMasterDashboardPayload(
    {
      payments: [
        ...raw.payments,
        {
          amount: 150000,
          serviceName: "Corporate Launchpad",
          rawStatus: "SUCCESS",
          paidAtMs: new Date("2024-03-10T10:00:00.000Z").getTime(),
        },
      ],
    },
    { now }
  );
  assert.equal(multiYearPayload.revenueAnalysis.monthlyGrowthWindows.length, 6);
  assert.equal(multiYearPayload.revenueAnalysis.monthlyGrowthWindows[5].label, "Jan – Jun 2024");
  const mar2024Bar = multiYearPayload.revenueAnalysis.monthlyGrowthWindows[5].bars.find(
    (b) => b.monthKey === "2024-03"
  );
  assert.equal(mar2024Bar.current, 150000);
  assert.equal(mar2024Bar.label, "₹1.5L");

  // Section 04: Jobs & Internships Analysis (excludes DRAFT & PENDING_PAYMENT; true expired only)
  assert.equal(cardById(payload.jobsAndInternships.kpis, "total-jobs-posted").value, "4");
  assert.equal(cardById(payload.jobsAndInternships.kpis, "total-internships-posted").value, "3");
  assert.equal(cardById(payload.jobsAndInternships.kpis, "active-opportunities").value, "4");
  assert.equal(cardById(payload.jobsAndInternships.kpis, "expired-opportunities").value, "1");
  assert.equal(
    payload.jobsAndInternships.freeVsPaidMix[0].freePercent +
      payload.jobsAndInternships.freeVsPaidMix[0].paidPercent,
    100
  );
  assert.equal(
    payload.jobsAndInternships.freeVsPaidMix[1].freePercent +
      payload.jobsAndInternships.freeVsPaidMix[1].paidPercent,
    100
  );

  // Section 05: Live Vacancies & Freshers vs Experienced parsing
  assert.equal(cardById(payload.liveVacancies.kpis, "total-live-vacancies").value, "12");
  assert.equal(cardById(payload.liveVacancies.kpis, "full-time-vacancies").value, "8");
  assert.equal(cardById(payload.liveVacancies.kpis, "internship-vacancies").value, "4");
  assert.equal(cardById(payload.liveVacancies.kpis, "freshers-vacancies").value, "7");
  assert.equal(cardById(payload.liveVacancies.kpis, "experienced-vacancies").value, "5");
  assert.equal(cardById(payload.liveVacancies.kpis, "premium-opps-vacancies").value, "5");

  // Section 05: Open seats work mode breakdown (Remote: 3, On-site: 5, Hybrid: 4)
  const modeCounts = Object.fromEntries(
    payload.liveVacancies.workModeItems.map((w) => [w.mode, w.count])
  );
  assert.deepEqual(modeCounts, { "On-site": 5, Remote: 3, Hybrid: 4 });

  // Section 06: Candidate activity Free + Premium == Total applications
  const actMap = Object.fromEntries(
    payload.candidateActivity.platformActivityRows.map((r) => [r.label, r.numericValue])
  );
  assert.equal(actMap["Free Job Applications"] + actMap["Premium Job Applications"], 2);

  // Section 07: Plan rows grouped by company, excluding deleted & managed-HR recruiters
  assert.equal(payload.recruiterCompany.planRows[0].company, "Acme Tech");
  assert.equal(payload.recruiterCompany.planRows[0].totalPosts, "4");
  assert.equal(
    payload.recruiterCompany.planRows.some((r) => r.company === "Deleted Co"),
    false
  );

  // Section 08: Enquiry management splits PremiumEnquiry by program and uses Ticket for recruiter enquiries
  const enqById = Object.fromEntries(
    payload.enquiryManagement.sources.map((s) => [s.id, s])
  );
  assert.equal(enqById["student-general"].numericTotal, 2);
  assert.equal(enqById["student-general"].numericPending, 1);
  assert.equal(enqById["recruiter-enquiry"].numericTotal, 2);
  assert.equal(enqById["recruiter-enquiry"].numericPending, 1);
  assert.equal(enqById["recruiter-enquiry"].today, "1");
  assert.equal(enqById["internship-program"].numericTotal, 2);
  assert.equal(enqById["corporate-launchpad"].numericTotal, 2);
  assert.equal(cardById(payload.enquiryManagement.kpis, "total-enquiries").value, "11");
  assert.equal(cardById(payload.enquiryManagement.kpis, "new-pending-enquiries").value, "7");
  assert.equal(cardById(payload.enquiryManagement.kpis, "resolved-enquiries").value, "4");

  // Section 02 downstream check for Internship Program & Corporate Launchpad enquiry totals
  assert.equal(
    cardById(payload.modelWiseBusiness, "internship-program").metrics.find(
      (m) => m.label === "Total enquiries"
    ).value,
    "2"
  );
  assert.equal(
    cardById(payload.modelWiseBusiness, "corporate-launchpad").metrics.find(
      (m) => m.label === "Total enquiries"
    ).value,
    "2"
  );
});

test("getMasterDashboardService and getMasterDashboardController work end-to-end with mocked repositories", async (t) => {
  const models = [
    User,
    Candidate,
    Recruiter,
    Company,
    Job,
    Internship,
    Application,
    Manager,
    PricingModel,
    CareerGuidance,
    InternshipEnrollment,
    LaunchpadEnrollment,
    Refund,
    PremiumApplication,
    CorporateLaunchpadApplication,
    CollegeEnquiry,
    ManagedHiringRequest,
    RecruiterEnquiry,
    PremiumEnquiry,
    InternshipProgramQuery,
    LaunchpadHelpEnquiry,
    Ticket,
    Payment,
  ];
  for (const Model of models) {
    t.mock.method(Model, "find", () => makeChain([]));
  }
  t.mock.method(RecruiterAccessAction, "aggregate", async () => []);

  const data = await getMasterDashboardService({ month: "ALL_MONTHS" });
  assert.equal(data.overview.length, 13);

  const req = { validatedQuery: { month: "ALL_MONTHS", date: "" } };
  const res = mockRes();
  let nextErr = null;
  await getMasterDashboardController(req, res, (err) => {
    nextErr = err;
  });

  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.modelWiseBusiness.length, 6);
});

test("Corporate Launchpad chart computes equal percentages/values for equal counts, proportional for distinct, and 0 for zero", () => {
  const now = new Date("2026-12-05T09:00:00.000Z");

  // Case 1: Registered = 2, Approved = 2 (1 Payment Pending + 1 Payment Completed), Paid = 1
  const payloadEqualRegApp = buildMasterDashboardPayload(
    {
      launchpadApplications: [
        { _id: oid(), applicationStatus: "SUBMITTED", reviewStatus: "ACCEPTED", submittedAt: now },
        { _id: oid(), applicationStatus: "SUBMITTED", reviewStatus: "ACCEPTED", submittedAt: now },
      ],
      launchpadEnrollments: [
        { _id: oid(), status: "COMPLETED", payments: [{ verification: "Verified" }], createdAt: now },
        { _id: oid(), status: "ONGOING", payments: [], createdAt: now },
      ],
    },
    { now }
  );
  const lpCard1 = cardById(payloadEqualRegApp.modelWiseBusiness, "corporate-launchpad");
  assert.deepEqual(
    lpCard1.chart.items.map((i) => ({ label: i.label, value: i.value, valueText: i.valueText, percent: i.percent })),
    [
      { label: "Registered", value: 2, valueText: "2", percent: 100 },
      { label: "Approved", value: 2, valueText: "2", percent: 100 },
      { label: "Paid", value: 1, valueText: "1", percent: 50 },
    ]
  );

  // Orphaned enrollments whose Candidate/User was deleted are excluded when directory is present
  const candId1 = oid();
  const userId1 = oid();
  const orphanCandId = oid();
  const payloadWithOrphan = buildMasterDashboardPayload(
    {
      users: [{ _id: userId1, role: "student" }],
      candidates: [{ _id: candId1, userId: userId1 }],
      launchpadEnrollments: [
        { _id: oid(), candidateId: candId1, status: "COMPLETED", createdAt: now },
        { _id: oid(), candidateId: orphanCandId, status: "COMPLETED", createdAt: now },
      ],
    },
    { now }
  );
  const lpCardOrphan = cardById(payloadWithOrphan.modelWiseBusiness, "corporate-launchpad");
  assert.equal(lpCardOrphan.metrics.find((m) => m.label === "Total candidates enrolled")?.value, "1");
  assert.equal(lpCardOrphan.metrics.find((m) => m.label === "Payment completed (candidates)")?.value, "1");

  // Case 2: All equal (2, 2, 2)
  const payloadAllEqual = buildMasterDashboardPayload(
    {
      launchpadApplications: [
        { _id: oid(), applicationStatus: "SUBMITTED", reviewStatus: "ACCEPTED", submittedAt: now },
        { _id: oid(), applicationStatus: "SUBMITTED", reviewStatus: "ACCEPTED", submittedAt: now },
      ],
      launchpadEnrollments: [
        { _id: oid(), status: "COMPLETED", payments: [{ verification: "Verified" }], createdAt: now },
        { _id: oid(), status: "ONBOARDED", payments: [{ verification: "Verified" }], createdAt: now },
      ],
    },
    { now }
  );
  const lpCard2 = cardById(payloadAllEqual.modelWiseBusiness, "corporate-launchpad");
  assert.deepEqual(
    lpCard2.chart.items.map((i) => i.percent),
    [100, 100, 100]
  );

  // Case 3: All zero (0, 0, 0)
  const payloadZero = buildMasterDashboardPayload({}, { now });
  const lpCard3 = cardById(payloadZero.modelWiseBusiness, "corporate-launchpad");
  assert.deepEqual(
    lpCard3.chart.items.map((i) => ({ value: i.value, percent: i.percent })),
    [
      { value: 0, percent: 0 },
      { value: 0, percent: 0 },
      { value: 0, percent: 0 },
    ]
  );
});
