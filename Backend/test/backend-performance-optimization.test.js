import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Application } = await import("../src/modules/application/models/application.model.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Interview } = await import("../src/modules/interview/models/interview.model.js");
const { default: CareerGuidance } = await import("../src/modules/career-guidance/models/career-guidance.model.js");
const { default: ManagedHiringRequest } = await import("../src/modules/managedHiring/models/managed-hiring.model.js");
const { default: careerGuidanceRepository } = await import(
  "../src/modules/career-guidance/repositories/career-guidance.repository.js"
);
const ticketRepository = await import("../src/modules/recruiter/repositories/ticket.repository.js");
const { default: Ticket } = await import("../src/modules/recruiter/models/ticket.model.js");
const { findEnrichedPaymentById } = await import(
  "../src/modules/admin/payment-management/repositories/payment-management.repository.js"
);
const { default: Payment, PAYMENT_MODULES, PAYMENT_STATUSES } = await import(
  "../src/modules/payment/models/payment.model.js"
);
const { default: LaunchpadEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js"
);
const { default: InternshipEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js"
);
const { default: Refund } = await import(
  "../src/modules/admin/enrollment-management/models/refund.model.js"
);
const { default: Candidate } = await import("../src/modules/candidate/models/candidate.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { syncRefundRequests } = await import(
  "../src/modules/admin/enrollment-management/services/enrollment-management.service.js"
);
const { getVacanciesList } = await import(
  "../src/modules/admin/vacancies/repositories/vacancies.repository.js"
);
const { getPremiumOpportunitiesService } = await import(
  "../src/modules/admin/premium-opportunities/premium-opportunities.service.js"
);

const hasIndex = (model, expectedSpec) => {
  const indexes = model.schema.indexes().map(([spec]) => JSON.stringify(spec));
  return indexes.includes(JSON.stringify(expectedSpec));
};

test("Tier 1: Models define expected compound indexes without dropping existing unique constraints", () => {
  assert.ok(hasIndex(Application, { jobId: 1, status: 1, createdAt: -1 }));
  assert.ok(hasIndex(Application, { internshipId: 1, status: 1, createdAt: -1 }));
  assert.ok(hasIndex(Application, { status: 1, createdAt: -1 }));
  assert.ok(hasIndex(Application, { candidateId: 1, jobId: 1 }));
  assert.ok(hasIndex(Application, { candidateId: 1, internshipId: 1 }));

  assert.ok(hasIndex(Job, { status: 1, applicationEndDate: 1, createdAt: -1, _id: -1 }));
  assert.ok(hasIndex(Job, { recruiterId: 1, status: 1, createdAt: -1 }));
  assert.ok(hasIndex(Job, { companyId: 1, status: 1, createdAt: -1 }));
  assert.ok(!hasIndex(Job, { companyId: 1 }));
  assert.ok(!hasIndex(Job, { recruiterId: 1 }));
  assert.ok(!hasIndex(Job, { status: 1 }));

  assert.ok(hasIndex(Interview, { recruiterId: 1, status: 1, scheduledAt: 1 }));
  assert.ok(hasIndex(Interview, { jobId: 1, status: 1 }));
  assert.ok(hasIndex(Interview, { internshipId: 1, status: 1 }));
  assert.ok(hasIndex(Interview, { applicationId: 1 }));
  assert.ok(!hasIndex(Interview, { jobId: 1 }));
  assert.ok(!hasIndex(Interview, { internshipId: 1 }));
  assert.ok(!hasIndex(Interview, { recruiterId: 1 }));

  const refundEnrollmentIdx = Refund.schema
    .indexes()
    .find(([spec]) => JSON.stringify(spec) === JSON.stringify({ enrollmentId: 1 }));
  assert.ok(refundEnrollmentIdx && refundEnrollmentIdx[1]?.unique === true);

  assert.ok(hasIndex(CareerGuidance, { paymentStatus: 1, createdAt: -1 }));
  assert.ok(hasIndex(CareerGuidance, { bookingStatus: 1 }));
  assert.ok(hasIndex(CareerGuidance, { "tickets._id": 1 }));

  assert.ok(hasIndex(ManagedHiringRequest, { status: 1, createdAt: -1 }));
});

test("Tier 2: careerGuidanceRepository.getDashboardStatistics executes all 6 counts concurrently", async (t) => {
  const origCount = CareerGuidance.countDocuments;
  t.after(() => {
    CareerGuidance.countDocuments = origCount;
  });

  let activeCalls = 0;
  let maxConcurrent = 0;
  CareerGuidance.countDocuments = async (filter = {}) => {
    activeCalls += 1;
    maxConcurrent = Math.max(maxConcurrent, activeCalls);
    await new Promise((r) => setTimeout(r, 15));
    activeCalls -= 1;
    if (filter.paymentStatus === "SUCCESS") return 8;
    if (filter.paymentStatus === "PENDING") return 2;
    if (filter.bookingStatus === "PENDING") return 3;
    if (filter.bookingStatus === "ON_HOLD") return 1;
    if (filter.bookingStatus === "COMPLETED") return 4;
    return 10;
  };

  const stats = await careerGuidanceRepository.getDashboardStatistics();
  assert.equal(maxConcurrent, 6);
  assert.deepEqual(stats, {
    totalConsultations: 10,
    successfulPayments: 8,
    pendingPayments: 2,
    pending: 3,
    onHold: 1,
    completed: 4,
  });
});

test("Tier 2: ticketRepository runs list+count and stats in parallel with lean()", async (t) => {
  const origFind = Ticket.find;
  const origCount = Ticket.countDocuments;
  t.after(() => {
    Ticket.find = origFind;
    Ticket.countDocuments = origCount;
  });

  let leanUsed = false;
  let concurrent = 0;
  let maxConcurrent = 0;

  Ticket.find = () => {
    const chain = {
      where: () => chain,
      equals: () => chain,
      or: () => chain,
      sort: () => chain,
      skip: () => chain,
      limit: () => chain,
      lean: async () => {
        leanUsed = true;
        concurrent += 1;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await new Promise((r) => setTimeout(r, 15));
        concurrent -= 1;
        return [{ ticketNumber: "TKT-1", status: "OPEN" }];
      },
      countDocuments: async () => {
        concurrent += 1;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await new Promise((r) => setTimeout(r, 15));
        concurrent -= 1;
        return 1;
      },
    };
    return chain;
  };

  const listResult = await ticketRepository.findTicketsByRecruiterId(
    new mongoose.Types.ObjectId(),
    { page: 1, limit: 10 }
  );
  assert.equal(leanUsed, true);
  assert.equal(maxConcurrent, 2);
  assert.equal(listResult.tickets.length, 1);
  assert.equal(listResult.pagination.total, 1);

  let statsActive = 0;
  let statsMaxConcurrent = 0;
  Ticket.countDocuments = async (filter = {}) => {
    statsActive += 1;
    statsMaxConcurrent = Math.max(statsMaxConcurrent, statsActive);
    await new Promise((r) => setTimeout(r, 15));
    statsActive -= 1;
    if (filter.status === "OPEN") return 2;
    if (filter.status === "RESOLVED") return 3;
    if (filter.status === "PENDING") return 1;
    return 6;
  };

  const stats = await ticketRepository.getTicketStatsByRecruiterId(new mongoose.Types.ObjectId());
  assert.equal(statsMaxConcurrent, 4);
  assert.deepEqual(stats, { total: 6, open: 2, resolved: 3, pending: 1 });
});

test("Tier 3: findEnrichedPaymentById fetches single record directly without full-collection scan", async (t) => {
  const origPaymentFind = Payment.find;
  const origPaymentFindById = Payment.findById;
  const origLaunchpadFind = LaunchpadEnrollment.find;
  const origLaunchpadFindById = LaunchpadEnrollment.findById;
  const origCandidateFind = Candidate.find;
  const origRecruiterFind = Recruiter.find;
  const origUserFind = User.find;
  const origJobFind = Job.find;

  t.after(() => {
    Payment.find = origPaymentFind;
    Payment.findById = origPaymentFindById;
    LaunchpadEnrollment.find = origLaunchpadFind;
    LaunchpadEnrollment.findById = origLaunchpadFindById;
    Candidate.find = origCandidateFind;
    Recruiter.find = origRecruiterFind;
    User.find = origUserFind;
    Job.find = origJobFind;
  });

  Payment.find = (filter) =>
    assert.fail(`Payment.find(${JSON.stringify(filter)}) full scan must not be called`);
  LaunchpadEnrollment.find = (filter) =>
    assert.fail(`LaunchpadEnrollment.find(${JSON.stringify(filter)}) full scan must not be called`);

  assert.equal(await findEnrichedPaymentById("invalid-id"), null);

  const paymentId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const jobId = new mongoose.Types.ObjectId();
  const enrollId = new mongoose.Types.ObjectId();
  const entryId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();

  Payment.findById = (id) => ({
    lean: async () =>
      String(id) === String(paymentId)
        ? {
            _id: paymentId,
            userId,
            moduleType: PAYMENT_MODULES.JOB,
            referenceId: jobId,
            amount: 199,
            currency: "INR",
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
            razorpayOrderId: "order_single_1",
            paymentDate: new Date("2026-12-01T10:00:00Z"),
          }
        : null,
  });
  Candidate.find = () => ({
    select: () => ({
      lean: async () => [
        { _id: candidateId, userId, firstName: "Asha", lastName: "Rao", uniqueId: "HS000001" },
      ],
    }),
  });
  Recruiter.find = () => ({ select: () => ({ lean: async () => [] }) });
  Job.find = () => ({ select: () => ({ lean: async () => [{ _id: jobId }] }) });
  User.find = () => ({
    select: () => ({ lean: async () => [{ _id: userId, email: "asha@example.com" }] }),
  });

  const onlineRow = await findEnrichedPaymentById(String(paymentId));
  assert.ok(onlineRow);
  assert.equal(onlineRow.id, String(paymentId));
  assert.equal(onlineRow.amount, 199);

  LaunchpadEnrollment.findById = (id) => ({
    select: () => ({
      lean: async () =>
        String(id) === String(enrollId)
          ? {
              _id: enrollId,
              enrollmentId: "LP-001",
              candidateId,
              payments: [
                { _id: entryId, amount: 5000, isOffline: true, paymentDate: new Date("2026-12-02T10:00:00Z") },
              ],
            }
          : null,
    }),
  });

  const offlineRow = await findEnrichedPaymentById(`lp_${enrollId}_${entryId}`);
  assert.ok(offlineRow);
  assert.equal(offlineRow.id, `lp_${enrollId}_${entryId}`);
  assert.equal(offlineRow.amount, 5000);
});

test("Tier 3: syncRefundRequests batches lookups via $in and bulk-inserts without N+1 queries", async (t) => {
  const origEnrollFind = InternshipEnrollment.find;
  const origRefundFind = Refund.find;
  const origRefundFindOne = Refund.findOne;
  const origRefundCount = Refund.countDocuments;
  const origRefundCreate = Refund.create;
  const origRefundInsertMany = Refund.insertMany;
  const origPaymentFind = Payment.find;
  const origPaymentFindOne = Payment.findOne;

  t.after(() => {
    InternshipEnrollment.find = origEnrollFind;
    Refund.find = origRefundFind;
    Refund.findOne = origRefundFindOne;
    Refund.countDocuments = origRefundCount;
    Refund.create = origRefundCreate;
    Refund.insertMany = origRefundInsertMany;
    Payment.find = origPaymentFind;
    Payment.findOne = origPaymentFindOne;
  });

  Refund.findOne = () => assert.fail("Refund.findOne N+1 query must not be called");
  Refund.create = () => assert.fail("Refund.create per-doc insert must not be called");
  Payment.findOne = () => assert.fail("Payment.findOne N+1 query must not be called");

  const cand1 = new mongoose.Types.ObjectId();
  const cand2 = new mongoose.Types.ObjectId();
  const user1 = new mongoose.Types.ObjectId();
  const user2 = new mongoose.Types.ObjectId();
  const enr1 = new mongoose.Types.ObjectId();
  const enr2 = new mongoose.Types.ObjectId();

  InternshipEnrollment.find = () => ({
    select: () => ({
      populate: () => ({
        lean: async () => [
          { _id: enr1, candidateId: { _id: cand1, userId: user1 } },
          { _id: enr2, candidateId: { _id: cand2, userId: user2 } },
        ],
      }),
    }),
  });

  // enr1 already has a refund; enr2 needs one
  Refund.find = () => ({ select: () => ({ lean: async () => [{ enrollmentId: enr1 }] }) });
  Payment.find = () => ({
    select: () => ({
      lean: async () => [
        { userId: user1, amount: 8000, razorpayOrderId: "order_1" },
        { userId: user2, amount: 8000, razorpayOrderId: "order_2" },
      ],
    }),
  });
  Refund.countDocuments = async () => 5;

  let insertedDocs = null;
  let insertOptions = null;
  Refund.insertMany = async (docs, opts) => {
    insertedDocs = docs;
    insertOptions = opts;
    return docs;
  };

  await syncRefundRequests();

  assert.equal(insertedDocs.length, 1);
  assert.equal(String(insertedDocs[0].enrollmentId), String(enr2));
  assert.equal(insertedDocs[0].orderId, "order_2");
  assert.equal(insertedDocs[0].amount, 8000);
  assert.equal(insertOptions.ordered, false);

  // Handles duplicate-key BulkWriteError gracefully without throwing
  Refund.insertMany = async () => {
    const err = new Error("duplicate");
    err.writeErrors = [{ code: 11000 }];
    throw err;
  };
  await assert.doesNotReject(syncRefundRequests());
});

test("Tier 3: syncRefundRequests handles concurrency, retries, partial failures, DB errors, and eligibility rules", async (t) => {
  const origEnrollFind = InternshipEnrollment.find;
  const origRefundFind = Refund.find;
  const origRefundInsertMany = Refund.insertMany;
  const origPaymentFind = Payment.find;

  t.after(() => {
    InternshipEnrollment.find = origEnrollFind;
    Refund.find = origRefundFind;
    Refund.insertMany = origRefundInsertMany;
    Payment.find = origPaymentFind;
  });

  const cand1 = new mongoose.Types.ObjectId();
  const cand2 = new mongoose.Types.ObjectId();
  const user1 = new mongoose.Types.ObjectId();
  const user2 = new mongoose.Types.ObjectId();
  const enr1 = new mongoose.Types.ObjectId();
  const enr2 = new mongoose.Types.ObjectId();

  // 1. Two simultaneous sync calls for the same enrollment yield at most one refund
  const storedRefunds = [];
  const seenEnrollments = new Set();
  const seenRequestIds = new Set();
  let capturedQueryFilter = null;

  InternshipEnrollment.find = (filter) => {
    capturedQueryFilter = filter;
    return {
      select: () => ({
        populate: () => ({
          lean: async () => [
            { _id: enr1, candidateId: { _id: cand1, userId: user1 } },
            { _id: enr2, candidateId: null }, // ineligible: missing candidateId
          ],
        }),
      }),
    };
  };
  let refundChecks = 0;
  let releaseRefundChecks;
  const bothPassedPrecheck = new Promise((resolve) => {
    releaseRefundChecks = resolve;
  });

  Refund.find = () => ({
    select: () => ({
      lean: async () => {
        const snapshot = storedRefunds.map((doc) => ({ enrollmentId: doc.enrollmentId }));
        refundChecks += 1;
        if (refundChecks === 2) releaseRefundChecks();
        await bothPassedPrecheck;
        return snapshot;
      },
    }),
  });
  Payment.find = () => ({
    select: () => ({
      lean: async () => [
        { userId: user1, amount: 9500, razorpayOrderId: "order_eligible_1" },
        { userId: user2, amount: 8000, razorpayOrderId: null }, // ineligible: no orderId
      ],
    }),
  });

  let insertCalls = 0;
  Refund.insertMany = async (docs) => {
    insertCalls += 1;
    const writeErrors = [];
    for (const doc of docs) {
      const eid = String(doc.enrollmentId);
      if (seenEnrollments.has(eid) || seenRequestIds.has(doc.requestId)) {
        writeErrors.push({ code: 11000 });
        continue;
      }
      seenEnrollments.add(eid);
      seenRequestIds.add(doc.requestId);
      storedRefunds.push(doc);
    }
    if (writeErrors.length > 0) {
      const err = new Error("E11000 duplicate key error");
      err.code = 11000;
      err.writeErrors = writeErrors;
      throw err;
    }
    return docs;
  };

  await Promise.all([syncRefundRequests(), syncRefundRequests()]);

  assert.deepEqual(capturedQueryFilter, { timeCycle: { $gte: 30 } });
  assert.equal(insertCalls, 2);
  assert.equal(storedRefunds.length, 1);
  assert.equal(String(storedRefunds[0].enrollmentId), String(enr1));
  assert.equal(String(storedRefunds[0].candidateId), String(cand1));
  assert.equal(storedRefunds[0].amount, 9500);
  assert.equal(storedRefunds[0].orderId, "order_eligible_1");
  assert.equal(storedRefunds[0].programName, "Premium Internship Program");
  assert.equal(storedRefunds[0].reason, "30 days cycle completed");
  assert.equal(storedRefunds[0].status, "PENDING");
  assert.equal(storedRefunds[0].requestId, `REF-${String(enr1).toUpperCase()}`);

  // 2. Repeated sync skips insertMany once refund exists
  let insertCalledOnRepeat = false;
  Refund.insertMany = async () => {
    insertCalledOnRepeat = true;
    return [];
  };
  await syncRefundRequests();
  assert.equal(insertCalledOnRepeat, false);

  // 3. Partial batch failure (mixed 11000 + non-11000) is NOT swallowed, and retry inserts remaining doc
  InternshipEnrollment.find = () => ({
    select: () => ({
      populate: () => ({
        lean: async () => [
          { _id: enr1, candidateId: { _id: cand1, userId: user1 } },
          { _id: enr2, candidateId: { _id: cand2, userId: user2 } },
        ],
      }),
    }),
  });
  Payment.find = () => ({
    select: () => ({
      lean: async () => [
        { userId: user1, amount: 9500, razorpayOrderId: "order_eligible_1" },
        { userId: user2, amount: 7500, razorpayOrderId: "order_eligible_2" },
      ],
    }),
  });

  // Simulate enr1 already inserted in DB, while enr2 is new and fails with a non-11000 write error
  Refund.find = () => ({ select: () => ({ lean: async () => [] }) });
  Refund.insertMany = async () => {
    const err = new Error("partial bulk write failure");
    err.code = 11000; // outer code mimics driver copying first writeError code
    err.writeErrors = [{ code: 11000 }, { code: 121, errmsg: "Document failed validation" }];
    throw err;
  };
  await assert.rejects(() => syncRefundRequests(), /partial bulk write failure/);

  // Retry after partial failure: enr1 now visible in Refund.find, only enr2 is inserted
  Refund.find = () => ({
    select: () => ({ lean: async () => [{ enrollmentId: enr1 }] }),
  });
  let retriedDocs = null;
  Refund.insertMany = async (docs) => {
    retriedDocs = docs;
    return docs;
  };
  await syncRefundRequests();
  assert.equal(retriedDocs.length, 1);
  assert.equal(String(retriedDocs[0].enrollmentId), String(enr2));
  assert.equal(retriedDocs[0].amount, 7500);

  // 4. Scalar duplicate-key error (err.code === 11000 without writeErrors) is safe
  Refund.insertMany = async () => {
    const err = new Error("E11000 duplicate key");
    err.code = 11000;
    throw err;
  };
  await assert.doesNotReject(syncRefundRequests());

  // 5. Unexpected database error propagates instead of reporting success
  Refund.insertMany = async () => {
    throw new Error("MongoNetworkError: connection closed");
  };
  await assert.rejects(() => syncRefundRequests(), /MongoNetworkError/);
});

test("Tier 4: vacancies and premium opportunities apply .select() projections while preserving DTO shape", async (t) => {
  const origJobFind = Job.find;
  const origInternFind = Internship.find;
  const origAppAgg = Application.aggregate;
  const origIntAgg = Interview.aggregate;

  t.after(() => {
    Job.find = origJobFind;
    Internship.find = origInternFind;
    Application.aggregate = origAppAgg;
    Interview.aggregate = origIntAgg;
  });

  const jobId = new mongoose.Types.ObjectId();
  let jobSelectApplied = false;
  let popSelectCount = 0;

  const sampleJob = {
    _id: jobId,
    title: "Backend Engineer",
    status: "PUBLISHED",
    postedByType: "MANAGED_BY_HIRESHALA",
    isManaged: true,
    numberOfOpenings: 3,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    recruiterId: { _id: new mongoose.Types.ObjectId(), firstName: "Asha", lastName: "Rao", isManagedHiringHr: true },
    companyId: { _id: new mongoose.Types.ObjectId(), organizationName: "Wyreflow" },
  };

  const mockChain = (items) => {
    const chain = {
      select: (proj) => {
        if (proj) jobSelectApplied = true;
        return chain;
      },
      populate: (_path, proj) => {
        if (proj) popSelectCount += 1;
        return chain;
      },
      lean: async () => items,
    };
    return chain;
  };

  Job.find = () => mockChain([sampleJob]);
  Internship.find = () => mockChain([]);
  Application.aggregate = async () => [];
  Interview.aggregate = async () => [];

  const vac = await getVacanciesList();
  assert.equal(jobSelectApplied, true);
  assert.ok(popSelectCount >= 4);
  assert.equal(vac.vacancies.length, 1);
  assert.equal(vac.vacancies[0].profile, "Backend Engineer");
  assert.equal(vac.vacancies[0].companyName, "Wyreflow");

  jobSelectApplied = false;
  popSelectCount = 0;
  const prem = await getPremiumOpportunitiesService({ page: 1, limit: 10 });
  assert.equal(jobSelectApplied, true);
  assert.ok(popSelectCount >= 4);
  assert.equal(prem.opportunities.length, 1);
  assert.equal(prem.opportunities[0].jobId, "HSPO1");
  assert.equal(prem.opportunities[0].companyName, "Wyreflow");
});
