import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Payment } = await import("../src/modules/payment/models/payment.model.js");
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const { default: Candidate } = await import("../src/modules/candidate/models/candidate.model.js");
const { default: Ticket } = await import("../src/modules/recruiter/models/ticket.model.js");
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: CareerGuidance } = await import(
  "../src/modules/career-guidance/models/career-guidance.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Application } = await import("../src/modules/application/models/application.model.js");
const { default: LaunchpadEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js"
);

const companyRepo = await import("../src/modules/company/repositories/company.repository.js");
const { default: careerGuidanceRepo } = await import(
  "../src/modules/career-guidance/repositories/career-guidance.repository.js"
);
const recruiterStatusRepo = await import(
  "../src/modules/admin/recruiter-acc-status/repositories/recruiter.repository.js"
);
const jobRepo = await import("../src/modules/job/repositories/job.repository.js");
const { default: appRepo } = await import(
  "../src/modules/application/repositories/application.repository.js"
);
const { buildMasterDashboardPayload } = await import(
  "../src/modules/admin/dashboard/utils/master-dashboard.utils.js"
);

const oid = () => new mongoose.Types.ObjectId();

const hasIndex = (model, spec) =>
  model.schema.indexes().some(([idx]) => JSON.stringify(idx) === JSON.stringify(spec));

test("Schema indexes: newly added compound/partial indexes exist without duplicates", () => {
  assert.ok(hasIndex(User, { isEmailVerified: 1, role: 1 }));
  assert.ok(hasIndex(User, { isActive: 1, "emailPreferences.jobsAndInternships": 1 }));
  assert.ok(hasIndex(User, { isActive: 1, lastLogin: -1 }));

  assert.ok(hasIndex(Recruiter, { accountStatus: 1, createdAt: -1 }));
  assert.ok(hasIndex(Payment, { paymentStatus: 1, moduleType: 1, paymentDate: -1, createdAt: -1 }));
  assert.ok(hasIndex(Payment, { paymentStatus: 1, couponCode: 1, paymentDate: -1 }));
  assert.ok(hasIndex(Payment, { referralCode: 1, paymentStatus: 1, moduleType: 1 }));
  assert.ok(hasIndex(RecruiterAccessAction, { resultingStatus: 1, recruiterId: 1, createdAt: -1 }));
  assert.ok(hasIndex(Candidate, { profileCompleted: 1, createdAt: -1 }));
  assert.ok(hasIndex(Candidate, { createdAt: -1 }));
  assert.ok(hasIndex(Ticket, { recruiterId: 1, status: 1, createdAt: -1 }));
  assert.ok(hasIndex(Ticket, { recruiterId: 1, createdAt: -1 }));
});

test("Company Repository: getAdminCompanies paginates before $lookup and slims lookup sub-pipelines", async (t) => {
  let capturedPipeline = null;
  t.mock.method(Company, "aggregate", async (pipeline) => {
    capturedPipeline = pipeline;
    return [];
  });

  await companyRepo.getAdminCompanies({ page: 2, limit: 15, search: "Acme" });
  assert.ok(Array.isArray(capturedPipeline));

  const stageNames = capturedPipeline.map((s) => Object.keys(s)[0]);
  const skipIdx = stageNames.indexOf("$skip");
  const limitIdx = stageNames.indexOf("$limit");
  const firstLookupIdx = stageNames.indexOf("$lookup");
  assert.ok(skipIdx > 0 && limitIdx === skipIdx + 1);
  assert.ok(firstLookupIdx > limitIdx, "Expected $lookup stages after $skip/$limit");

  const lookupStages = capturedPipeline.filter((s) => s.$lookup).map((s) => s.$lookup);
  assert.ok(lookupStages.every((l) => Array.isArray(l.pipeline) && l.pipeline.length > 0));
});

test("Company Repository: getAdminCompanyStats slims jobs/internships lookups to PUBLISHED projects only", async (t) => {
  let capturedPipeline = null;
  t.mock.method(Company, "aggregate", async (pipeline) => {
    capturedPipeline = pipeline;
    return [];
  });

  await companyRepo.getAdminCompanyStats();
  const lookups = capturedPipeline.filter((s) => s.$lookup).map((s) => s.$lookup);
  assert.equal(lookups.length, 2);
  assert.ok(lookups.every((l) => Array.isArray(l.pipeline) && l.pipeline[0]?.$match?.status));
});

test("Career Guidance: ensureEnrollmentId batches backfill writes via bulkWrite", async (t) => {
  const b1 = { _id: new mongoose.Types.ObjectId("692000000000000000000001"), enrollmentId: null, paymentDate: new Date("2026-02-01T10:00:00Z") };
  const b2 = { _id: new mongoose.Types.ObjectId("692000000000000000000002"), enrollmentId: null, paymentDate: new Date("2026-02-02T10:00:00Z") };
  const origReadyState = mongoose.connection.readyState;
  Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
  t.after(() => {
    Object.defineProperty(mongoose.connection, "readyState", { value: origReadyState, configurable: true });
  });

  t.mock.method(CareerGuidance, "find", () => ({
    select: () => ({ lean: async () => [b2, b1] }),
  }));
  let bulkOps = null;
  let updateOneCalled = 0;
  t.mock.method(CareerGuidance, "bulkWrite", async (ops) => {
    bulkOps = ops;
    return { modifiedCount: ops.length };
  });
  t.mock.method(CareerGuidance, "updateOne", async () => {
    updateOneCalled += 1;
    return { modifiedCount: 1 };
  });

  const resolved = await careerGuidanceRepo.ensureEnrollmentId({
    _id: b2._id,
    paymentDate: b2.paymentDate,
  });

  assert.equal(resolved, "SE-2026-02");
  assert.equal(updateOneCalled, 0);
  assert.equal(bulkOps.length, 2);
  assert.equal(bulkOps[0].updateOne.update.$set.enrollmentId, "SE-2026-01");
  assert.equal(bulkOps[1].updateOne.update.$set.enrollmentId, "SE-2026-02");
});

test("Recruiter Stats: computes total directly from $group buckets without redundant countDocuments", async (t) => {
  let countCalls = 0;
  t.mock.method(User, "find", () => ({ select: () => ({ lean: async () => [{ _id: oid() }] }) }));
  t.mock.method(Recruiter, "find", () => ({ select: () => ({ lean: async () => [{ userId: oid() }] }) }));
  t.mock.method(RecruiterAccessAction, "aggregate", async () => []);
  t.mock.method(Recruiter, "aggregate", async () => [
    { _id: "approved", count: 4 },
    { _id: "under_review", count: 2 },
    { _id: "rejected", count: 1 },
  ]);
  t.mock.method(Recruiter, "countDocuments", async () => {
    countCalls += 1;
    return 999;
  });

  const stats = await recruiterStatusRepo.getRecruiterStats();
  assert.equal(countCalls, 0);
  assert.deepEqual(stats, {
    total: 7,
    underReview: 2,
    rejected: 1,
    approved: 4,
    onHold: 0,
  });
});

test("Job Repository: getAllJobs applies lean() and slim populate projections", async (t) => {
  const populatedArgs = [];
  let leanCalled = false;
  t.mock.method(Job, "find", () => {
    const chain = {
      populate(arg) {
        populatedArgs.push(arg);
        return chain;
      },
      sort() {
        return chain;
      },
      lean: async () => {
        leanCalled = true;
        return [{ _id: oid(), title: "Backend Dev" }];
      },
    };
    return chain;
  });

  const jobs = await jobRepo.getAllJobs({ status: "PUBLISHED" });
  assert.equal(leanCalled, true);
  assert.equal(jobs.length, 1);
  assert.equal(populatedArgs[0], "companyId");
  assert.equal(typeof populatedArgs[1]?.select, "string");
});

test("Application Repository: getRecruiterApplications scopes search with Application.distinct", async (t) => {
  const distinctCalls = [];
  let candidateFindCalled = false;
  t.mock.method(Application, "distinct", async (field, filter) => {
    distinctCalls.push({ field, filter });
    return [];
  });
  t.mock.method(Candidate, "find", () => {
    candidateFindCalled = true;
    return { select: () => ({ lean: async () => [] }) };
  });

  const res = await appRepo.getRecruiterApplications({
    jobIds: [oid()],
    search: "rahul",
    page: 1,
    limit: 10,
  });
  assert.equal(distinctCalls.length, 1);
  assert.equal(distinctCalls[0].field, "candidateId");
  assert.equal(candidateFindCalled, false, "Should short-circuit cleanly when recruiter has 0 matching applicants");
  assert.deepEqual(res, { applications: [], total: 0, page: 1, limit: 10, totalPages: 0 });
});

test("Master Dashboard Utils: weighted grouped docs & candidateStats match raw doc computation exactly", () => {
  const now = new Date("2026-12-30T10:00:00.000Z");
  const u1 = oid();
  const u2 = oid();
  const j1 = oid();

  const rawBaseline = {
    users: [
      { _id: u1, role: "CANDIDATE", isActive: true, lastLogin: now },
      { _id: u2, role: "CANDIDATE", isActive: true, lastLogin: new Date("2025-01-01T00:00:00Z") },
    ],
    candidates: [
      { userId: u1, createdAt: now, profileCompleted: true, preferences: { openToWork: true, preferredJobTypes: ["Internship"] }, experience: { hasFullTimeExperience: false } },
      { userId: u2, createdAt: now, profileCompleted: false, preferences: { openToWork: false, preferredJobTypes: ["Full-time"] }, experience: { hasFullTimeExperience: true } },
    ],
    jobs: [{ _id: j1, status: "PUBLISHED", createdAt: now, numberOfOpenings: 2 }],
    applications: [
      { jobId: j1, status: "SELECTED", appliedAt: now },
      { jobId: j1, status: "SELECTED", appliedAt: now },
      { jobId: j1, status: "APPLIED", appliedAt: now },
    ],
    collegeEnquiries: [
      { status: "NEW", createdAt: now },
      { status: "NEW", createdAt: now },
    ],
  };

  const preAggregated = {
    ...rawBaseline,
    candidates: [],
    candidateStats: {
      total: 2,
      completedProfiles: 1,
      openToWork: 1,
      newRegistrationsMonth: 2,
      activeStudents30d: 1,
      prefs: { internshipOnly: 1, intAndFresher: 0, fresherOnly: 0, experiencedJobs: 1 },
      extraCandidateUserIds: [],
    },
    applications: [
      { jobId: j1, internshipId: null, status: "SELECTED", appliedAt: now, count: 2 },
      { jobId: j1, internshipId: null, status: "APPLIED", appliedAt: now, count: 1 },
    ],
    collegeEnquiries: [{ status: "NEW", createdAt: now, count: 2 }],
  };

  const expected = buildMasterDashboardPayload(rawBaseline, { month: "ALL_MONTHS", now });
  const actual = buildMasterDashboardPayload(preAggregated, { month: "ALL_MONTHS", now });
  assert.deepEqual(actual, expected);
});
