import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../src/modules/payment/models/payment.model.js";
import User from "../src/modules/auth/models/user.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import CareerGuidance from "../src/modules/career-guidance/models/career-guidance.model.js";
import LaunchpadEnrollment from "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js";
import Job from "../src/modules/job/models/job.model.js";
import Internship from "../src/modules/internship/models/internship.model.js";

import {
  resolveServiceName,
  resolveFilterModuleTypes,
  normalizePaymentStatus,
  formatStatusForUi,
  formatInrCurrency,
  normalizeOnlinePayment,
  normalizeOfflineLaunchpadEntry,
  matchesPaymentFilters,
  computePaymentKpiStats,
  computeCollectionTrends,
  computeRevenueByService,
  formatPaymentReceiptText,
} from "../src/modules/admin/payment-management/utils/payment-management.utils.js";
import {
  getStatsService,
  getPaymentSummaryService,
  getPaymentTrendsService,
  getPaymentAnalyticsService,
  getPaymentsService,
  getPaymentByIdService,
  exportPaymentsCsvService,
  downloadReceiptService,
} from "../src/modules/admin/payment-management/services/payment-management.service.js";
import {
  validatePaymentsQuery,
  validatePaymentByIdParams,
} from "../src/modules/admin/payment-management/validations/payment-management.validation.js";
import {
  getStats,
  getPaymentSummaryController,
  getPaymentTrendsController,
  getPaymentAnalyticsController,
  getPaymentsController,
  getPaymentByIdController,
  exportPaymentsController,
  downloadReceiptController,
} from "../src/modules/admin/payment-management/controllers/payment-management.controller.js";
import paymentManagementRoutes from "../src/modules/admin/payment-management/routes/payment-management.routes.js";

const oid = () => new mongoose.Types.ObjectId();

const makeChain = (rows) => ({
  sort: () => makeChain(rows),
  select: () => makeChain(rows),
  lean: async () => rows,
});

const mockRes = () => {
  const out = { statusCode: 200, headers: {}, body: null, chunks: [] };
  out.status = (code) => {
    out.statusCode = code;
    return out;
  };
  out.json = (payload) => {
    out.body = payload;
    return out;
  };
  out.setHeader = (k, v) => {
    out.headers[k] = v;
  };
  out.write = (chunk) => {
    out.chunks.push(String(chunk));
  };
  out.send = (text) => {
    out.body = text;
    return out;
  };
  out.end = () => out;
  return out;
};

const setupDbMocks = (t, fixture) => {
  t.mock.method(Payment, "find", () => makeChain(fixture.payments || []));
  t.mock.method(Payment, "findById", (id) => ({
    lean: async () =>
      (fixture.payments || []).find((p) => String(p._id) === String(id)) || null,
  }));
  t.mock.method(LaunchpadEnrollment, "find", (q) =>
    makeChain(q?.["payments.0"] ? fixture.offlineEnrollments || [] : fixture.launchpadEnrollments || [])
  );
  t.mock.method(LaunchpadEnrollment, "findById", (id) => ({
    select: () => ({
      lean: async () =>
        (fixture.offlineEnrollments || []).find((e) => String(e._id) === String(id)) || null,
    }),
  }));
  t.mock.method(Candidate, "find", () => makeChain(fixture.candidates || []));
  t.mock.method(Recruiter, "find", () => makeChain(fixture.recruiters || []));
  t.mock.method(CareerGuidance, "find", () => makeChain(fixture.careerGuidances || []));
  t.mock.method(Job, "find", () => makeChain(fixture.jobs || []));
  t.mock.method(Internship, "find", () => makeChain(fixture.internships || []));
  t.mock.method(User, "find", () => makeChain(fixture.users || []));
};

test("payment-management utils map services, statuses, currency, and module filters", () => {
  assert.equal(resolveServiceName(PAYMENT_MODULES.CORPORATE_LAUNCHPAD), "Corporate Launchpad");
  assert.equal(resolveServiceName(PAYMENT_MODULES.INTERNSHIP_PROGRAM), "Internship Program");
  assert.equal(resolveServiceName(PAYMENT_MODULES.JOB), "Premium Opportunities");
  assert.equal(resolveServiceName(PAYMENT_MODULES.INTERNSHIP), "Premium Opportunities");
  assert.equal(resolveServiceName(PAYMENT_MODULES.PREMIUM_OPPORTUNITY), "Premium Opportunities");
  assert.equal(resolveServiceName(PAYMENT_MODULES.RECRUITER_POSTING), "Recruiter Job Post");
  assert.equal(resolveServiceName(PAYMENT_MODULES.CAREER_GUIDANCE), "Career Support");

  assert.deepEqual(resolveFilterModuleTypes({ service: "Premium Opportunities" }), [
    PAYMENT_MODULES.JOB,
    PAYMENT_MODULES.INTERNSHIP,
    PAYMENT_MODULES.PREMIUM_OPPORTUNITY,
  ]);
  assert.equal(resolveFilterModuleTypes({ service: "All" }), null);

  assert.equal(normalizePaymentStatus("Verified — Receipt confirmed"), "SUCCESS");
  assert.equal(normalizePaymentStatus("Failed / Rejected"), "FAILED");
  assert.equal(normalizePaymentStatus("All Payments"), "");
  assert.equal(formatStatusForUi("SUCCESS"), "Success");
  assert.equal(formatStatusForUi("PENDING"), "Pending");
  assert.equal(formatStatusForUi("FAILED"), "Failed");
  assert.equal(formatInrCurrency(10250), "₹10,250");
});

test("normalizeOnlinePayment enriches Candidate, CareerGuidance, Recruiter, and PremiumOpportunity without leaking recruiter on candidate Job payment", () => {
  const candUserId = oid();
  const recUserId = oid();
  const candId = oid();
  const recId = oid();
  const jobId = oid();
  const cgId = oid();
  const deadline = new Date(2026, 11, 25, 10, 0, 0);

  const lookups = {
    usersById: new Map([
      [String(candUserId), { _id: candUserId, email: "cand@example.com" }],
      [String(recUserId), { _id: recUserId, email: "hr@acme.com" }],
    ]),
    candidatesById: new Map([
      [String(candId), { _id: candId, userId: candUserId, firstName: "Asha", lastName: "Rao", personal: { contactNumber: "9999999999" } }],
    ]),
    candidatesByUserId: new Map([
      [String(candUserId), { _id: candId, userId: candUserId, firstName: "Asha", lastName: "Rao", personal: { contactNumber: "9999999999" } }],
    ]),
    recruitersByUserId: new Map([
      [String(recUserId), { _id: recId, userId: recUserId, firstName: "Vikram", lastName: "Mehta", companyName: "Acme", contactNumber: "8888888888" }],
    ]),
    recruitersById: new Map([
      [String(recId), { _id: recId, userId: recUserId, firstName: "Vikram", lastName: "Mehta", companyName: "Acme", contactNumber: "8888888888" }],
    ]),
    careerGuidanceById: new Map([
      [String(cgId), { _id: cgId, candidateId: candId, fullName: "Asha CG", emailAddress: "cg@example.com", mobileNumber: "9111111111", planId: "threeMonths", planDuration: "3 Months", paymentDate: new Date(2026, 10, 1, 10, 0, 0) }],
    ]),
    launchpadByCandidateId: new Map([
      [String(candId), { _id: oid(), enrollmentId: "LPE-2026-0042", candidateId: candId, completedAt: deadline }],
    ]),
    opportunitiesById: new Map([
      [String(jobId), { _id: jobId, recruiterId: recId, applicationEndDate: deadline }],
    ]),
  };

  // Candidate paid for Job application (Premium Opportunities): must show candidate, NOT recruiter!
  const jobApplyPay = normalizeOnlinePayment(
    {
      _id: oid(),
      userId: candUserId,
      moduleType: PAYMENT_MODULES.JOB,
      referenceId: jobId,
      amount: 199,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_sim_123",
      razorpayPaymentId: "pay_sim_123",
      paymentDate: new Date(2026, 11, 2, 11, 30, 0),
    },
    lookups
  );
  assert.equal(jobApplyPay.name, "Asha Rao");
  assert.equal(jobApplyPay.email, "cand@example.com");
  assert.equal(jobApplyPay.serviceName, "Premium Opportunities");
  assert.equal(jobApplyPay.paymentMethod, "Simulated Online");
  assert.notEqual(jobApplyPay.serviceExpiryDate, "—");

  // Career Guidance expiry computed from 3 Months plan
  const cgPay = normalizeOnlinePayment(
    {
      _id: oid(),
      userId: candUserId,
      moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
      referenceId: cgId,
      amount: 599,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_live_1",
      razorpayPaymentId: "pay_live_1",
      paymentDate: new Date(2026, 10, 1, 10, 0, 0),
    },
    lookups
  );
  assert.equal(cgPay.name, "Asha CG");
  assert.equal(cgPay.paymentMethod, "Razorpay");
  assert.equal(cgPay.serviceExpiryDate, "01 Feb 2027");

  // Recruiter job post resolves recruiter
  const recPay = normalizeOnlinePayment(
    {
      _id: oid(),
      userId: recUserId,
      moduleType: PAYMENT_MODULES.RECRUITER_POSTING,
      referenceId: jobId,
      amount: 14999,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_rec_1",
      razorpayPaymentId: "pay_rec_1",
      paymentDate: new Date(2026, 11, 2, 14, 0, 0),
    },
    lookups
  );
  assert.equal(recPay.name, "Vikram Mehta");
  assert.equal(recPay.serviceName, "Recruiter Job Post");
});

test("computePaymentKpiStats, computeCollectionTrends, and computeRevenueByService compute strictly from confirmed records", () => {
  const now = new Date(2026, 11, 2, 15, 0, 0);
  const candId = oid();
  const userId = oid();
  const enrollId = oid();
  const payEntryId = oid();

  const enrollment = {
    _id: enrollId,
    enrollmentId: "LPE-2026-0099",
    candidateId: candId,
    completedAt: new Date(2027, 5, 1),
    payments: [],
  };
  const offlineRow = normalizeOfflineLaunchpadEntry(
    enrollment,
    { _id: payEntryId, date: new Date(2026, 11, 2, 10, 15, 0), amount: 25000, mode: "Bank Transfer", verification: "Verified — Receipt confirmed", reference: "UTR999", isOffline: true },
    {
      candidatesById: new Map([[String(candId), { _id: candId, userId, firstName: "Neha", lastName: "Verma", personal: { contactNumber: "9123456789" } }]]),
      usersById: new Map([[String(userId), { _id: userId, email: "neha@example.com" }]]),
    }
  );
  const pendingRow = normalizeOfflineLaunchpadEntry(
    enrollment,
    { _id: oid(), date: new Date(2026, 11, 2, 11, 0, 0), amount: 50000, mode: "NEFT", verification: "Pending Verification", reference: "UTR888", isOffline: true },
    {}
  );
  const prevMonthRow = normalizeOnlinePayment(
    {
      _id: oid(),
      userId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      referenceId: candId,
      amount: 1500,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "ord_prev",
      razorpayPaymentId: "pay_prev",
      paymentDate: new Date(2026, 10, 10, 12, 0, 0),
    },
    {}
  );

  const records = [offlineRow, pendingRow, prevMonthRow];
  const allStats = computePaymentKpiStats(records, { service: "All" }, now);
  assert.equal(allStats.totalRevenue, 26500);
  assert.equal(allStats.successfulPaymentCount, 2);
  assert.equal(allStats.asOfTodayRevenue, 26500 - 1500);
  assert.equal(allStats.thisMonthRevenue, 25000);

  const lpStats = computePaymentKpiStats(records, { service: "Corporate Launchpad" }, now);
  assert.equal(lpStats.totalRevenue, 25000);
  assert.equal(lpStats.successfulPaymentCount, 1);

  const weekTrends = computeCollectionTrends(records, { period: "week", service: "All" }, now);
  assert.equal(weekTrends.length, 7);
  assert.equal(weekTrends[6].amount, 25000);

  const monthTrends = computeCollectionTrends(records, { period: "month", service: "All" }, now);
  assert.equal(monthTrends.length, 12);
  assert.equal(monthTrends[10].amount, 1500);
  assert.equal(monthTrends[11].amount, 25000);

  const todayTrends = computeCollectionTrends(records, { period: "today", service: "All" }, now);
  assert.equal(todayTrends.length, 6);
  assert.equal(todayTrends[1].amount, 25000);

  const yearTrends = computeCollectionTrends(records, { period: "year", service: "All" }, now);
  assert.equal(yearTrends.length, 3);
  assert.equal(yearTrends[2].amount, 26500);

  const bySvc = computeRevenueByService(records, { period: "year" }, now);
  assert.equal(bySvc.length, 5);
  assert.equal(bySvc[0].totalCollected, 25000);
  assert.equal(bySvc[1].totalCollected, 1500);

  assert.equal(matchesPaymentFilters(offlineRow, { search: "UTR999", service: "Corporate Launchpad", status: "Success" }), true);
  assert.equal(matchesPaymentFilters(pendingRow, { status: "Success" }), false);

  const receipt = formatPaymentReceiptText(offlineRow, 1);
  assert.match(receipt, /UTR999/);
  assert.doesNotMatch(receipt, /Demo Receipt/i);
});

test("payment-management services, controllers, validation, export CSV, and receipt download operate end-to-end", async (t) => {
  const uId = oid();
  const cId = oid();
  const pId = oid();
  const eId = oid();
  const entryId = oid();
  const now = new Date();

  setupDbMocks(t, {
    payments: [
      {
        _id: pId,
        userId: uId,
        moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
        referenceId: cId,
        amount: 1000,
        currency: "INR",
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_sim_lp1",
        razorpayPaymentId: "pay_sim_lp1",
        paymentDate: now,
        createdAt: now,
      },
    ],
    offlineEnrollments: [
      {
        _id: eId,
        enrollmentId: "LPE-2026-0001",
        candidateId: cId,
        createdAt: now,
        payments: [
          {
            _id: entryId,
            date: now,
            amount: 4000,
            mode: "UPI",
            verification: "Verified — Receipt confirmed",
            reference: "TXN-OFF-001",
            isOffline: true,
          },
        ],
      },
    ],
    candidates: [
      { _id: cId, userId: uId, firstName: "Riya", lastName: "Sharma", personal: { contactNumber: "9876543210" } },
    ],
    users: [{ _id: uId, email: "riya@example.com" }],
    launchpadEnrollments: [{ _id: eId, enrollmentId: "LPE-2026-0001", candidateId: cId }],
  });

  const stats = await getStatsService({ service: "Corporate Launchpad" });
  assert.equal(stats.totalRevenue, 5000);
  assert.equal(stats.successfulPaymentCount, 2);

  const summary = await getPaymentSummaryService();
  assert.equal(summary.totalRevenue, 5000);

  const trends = await getPaymentTrendsService({ period: "week", service: "All" });
  assert.equal(trends.length, 7);

  const analytics = await getPaymentAnalyticsService({ trendPeriod: "week", revenuePeriod: "year", service: "All" });
  assert.equal(analytics.trends.length, 7);
  assert.equal(analytics.revenueByService[0].totalCollected, 5000);

  const list = await getPaymentsService({ search: "Riya", service: "Corporate Launchpad", page: 1, limit: 10 });
  assert.equal(list.payments.length, 2);
  assert.equal(list.pagination.totalRecords, 2);

  const offlineKey = `lp_${String(eId)}_${String(entryId)}`;
  const offlineDetail = await getPaymentByIdService(offlineKey);
  assert.equal(offlineDetail.transactionId, "TXN-OFF-001");
  assert.equal(offlineDetail.name, "Riya Sharma");

  await assert.rejects(() => getPaymentByIdService(String(oid())), /not found/i);

  const csvOut = mockRes();
  await exportPaymentsCsvService({ service: "Corporate Launchpad", writable: csvOut });
  const csvText = csvOut.chunks.join("");
  assert.match(csvText, /HS Unique ID/);
  assert.match(csvText, /Riya Sharma/);
  assert.match(csvText, /TXN-OFF-001/);

  const receiptText = await downloadReceiptService(offlineKey);
  assert.match(receiptText, /LPE-2026-0001/);

  // Validation middleware accepts PremiumOpportunities modules & offline synthetic ID
  let nextCalled = false;
  const reqValid = { query: { moduleType: PAYMENT_MODULES.JOB, page: "1", limit: "25", status: "Success" } };
  validatePaymentsQuery(reqValid, mockRes(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  let paramNext = false;
  validatePaymentByIdParams({ params: { id: offlineKey } }, mockRes(), () => { paramNext = true; });
  assert.equal(paramNext, true);

  // Controllers respond with 200 and ApiResponse
  const rStats = mockRes();
  await getStats({ query: { service: "Corporate Launchpad" } }, rStats, () => {});
  assert.equal(rStats.body.data.totalRevenue, 5000);

  const rSummary = mockRes();
  await getPaymentSummaryController({ query: {} }, rSummary, () => {});
  assert.equal(rSummary.statusCode, 200);

  const rTrends = mockRes();
  await getPaymentTrendsController({ query: { period: "week" } }, rTrends, () => {});
  assert.equal(rTrends.statusCode, 200);

  const rAnalytics = mockRes();
  await getPaymentAnalyticsController({ query: { trendPeriod: "month", revenuePeriod: "year" } }, rAnalytics, () => {});
  assert.equal(rAnalytics.body.data.trends.length, 12);

  const rList = mockRes();
  await getPaymentsController({ query: { status: "All Payments", page: 1, limit: 10 } }, rList, () => {});
  assert.equal(rList.body.data.payments.length, 2);

  const rById = mockRes();
  await getPaymentByIdController({ params: { id: offlineKey } }, rById, () => {});
  assert.equal(rById.body.data.id, offlineKey);

  const rExport = mockRes();
  await exportPaymentsController({ query: {} }, rExport, () => {});
  assert.match(rExport.chunks.join(""), /TXN-OFF-001/);

  const rDownload = mockRes();
  await downloadReceiptController({ params: { id: offlineKey } }, rDownload, () => {});
  assert.match(rDownload.body, /HIRESHALA PAYMENT RECEIPT/);

  const paths = paymentManagementRoutes.stack.map((l) => l.route?.path).filter(Boolean);
  assert.ok(paths.includes("/analytics"));
  assert.ok(paths.includes("/stats"));
  assert.ok(paths.includes("/export"));
});

test("jobRole resolves independently for Launchpad, Internship Program, offline installments, and fallback services", () => {
  const userId = new mongoose.Types.ObjectId();
  const candId = new mongoose.Types.ObjectId();
  const app1Id = new mongoose.Types.ObjectId();
  const app2Id = new mongoose.Types.ObjectId();
  const jobId = new mongoose.Types.ObjectId();
  const internshipId = new mongoose.Types.ObjectId();
  const premiumOppId = new mongoose.Types.ObjectId();

  const lookups = {
    usersById: new Map([[String(userId), { _id: userId, email: "multi@example.com" }]]),
    candidatesByUserId: new Map([[String(userId), { _id: candId, userId, firstName: "Asha", lastName: "Rao" }]]),
    candidatesById: new Map([[String(candId), { _id: candId, userId, firstName: "Asha", lastName: "Rao" }]]),
    launchpadByCandidateId: new Map([
      [String(candId), { _id: new mongoose.Types.ObjectId(), candidateId: candId, applicationId: app1Id }],
    ]),
    launchpadAppsById: new Map([
      [String(app1Id), { _id: app1Id, selectedProfile: "Full-Stack Software Engineer" }],
      [String(app2Id), { _id: app2Id, careerPreferences: { preferredJobRole: "Backend Engineer / SDE-1" } }],
    ]),
    opportunitiesById: new Map([
      [String(jobId), { _id: jobId, title: "Frontend React Developer" }],
      [String(internshipId), { _id: internshipId, title: "Product Design Intern" }],
      [String(premiumOppId), { _id: premiumOppId, title: "AI Systems Engineer" }],
    ]),
  };

  const launchpadOnline = normalizeOnlinePayment(
    {
      _id: new mongoose.Types.ObjectId(),
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      referenceId: candId,
      amount: 10000,
      paymentStatus: "SUCCESS",
      razorpayOrderId: "order_lp_1",
      selectedProfile: "Full-Stack Software Engineer",
    },
    lookups
  );
  assert.equal(launchpadOnline.jobRole, "Full-Stack Software Engineer");

  const launchpadOnlineMissingProfile = normalizeOnlinePayment(
    {
      _id: new mongoose.Types.ObjectId(),
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      referenceId: candId,
      amount: 10000,
      paymentStatus: "SUCCESS",
      razorpayOrderId: "order_lp_missing",
    },
    lookups
  );
  assert.equal(launchpadOnlineMissingProfile.jobRole, "—");

  const internshipOnline = normalizeOnlinePayment(
    {
      _id: new mongoose.Types.ObjectId(),
      userId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      referenceId: candId,
      amount: 5000,
      paymentStatus: "SUCCESS",
      razorpayOrderId: "order_int_1",
      selectedProfile: "Data Analytics & Business Intelligence",
    },
    lookups
  );
  assert.equal(internshipOnline.jobRole, "Data Analytics & Business Intelligence");

  const jobPayment = normalizeOnlinePayment(
    {
      _id: new mongoose.Types.ObjectId(),
      userId,
      moduleType: PAYMENT_MODULES.JOB,
      referenceId: jobId,
      amount: 199,
      paymentStatus: "SUCCESS",
      razorpayOrderId: "order_job_1",
    },
    lookups
  );
  assert.equal(jobPayment.jobRole, "Frontend React Developer");

  const internshipPayment = normalizeOnlinePayment(
    {
      _id: new mongoose.Types.ObjectId(),
      userId,
      moduleType: PAYMENT_MODULES.INTERNSHIP,
      referenceId: internshipId,
      amount: 199,
      paymentStatus: "SUCCESS",
      razorpayOrderId: "order_internship_1",
    },
    lookups
  );
  assert.equal(internshipPayment.jobRole, "Product Design Intern");

  const premiumOpportunityPayment = normalizeOnlinePayment(
    {
      _id: new mongoose.Types.ObjectId(),
      userId,
      moduleType: PAYMENT_MODULES.PREMIUM_OPPORTUNITY,
      referenceId: premiumOppId,
      amount: 299,
      paymentStatus: "SUCCESS",
      razorpayOrderId: "order_prem_opp_1",
    },
    lookups
  );
  assert.equal(premiumOpportunityPayment.jobRole, "AI Systems Engineer");

  const offlineInstallment = normalizeOfflineLaunchpadEntry(
    { _id: new mongoose.Types.ObjectId(), candidateId: candId, applicationId: app2Id },
    { _id: new mongoose.Types.ObjectId(), amount: 50000, reference: "OFF-2" },
    lookups
  );
  assert.equal(offlineInstallment.jobRole, "Backend Engineer / SDE-1");

  const careerGuidance = normalizeOnlinePayment(
    {
      _id: new mongoose.Types.ObjectId(),
      userId,
      moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
      referenceId: new mongoose.Types.ObjectId(),
      amount: 349,
      paymentStatus: "SUCCESS",
      razorpayOrderId: "order_cg_1",
    },
    lookups
  );
  assert.equal(careerGuidance.jobRole, "—");
});
