import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough, Readable } from "node:stream";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import { candidateStudentsQuerySchema } from "../src/modules/admin/candidate-management/validations/candidate-management.validation.js";
import candidateManagementService from "../src/modules/admin/candidate-management/services/candidate-management.service.js";
import candidateManagementRepository from "../src/modules/admin/candidate-management/repositories/candidate-management.repository.js";
import candidateManagementController from "../src/modules/admin/candidate-management/controllers/candidate-management.controller.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import User from "../src/modules/auth/models/user.model.js";
import Application from "../src/modules/application/models/application.model.js";
import ApplicationCounter from "../src/modules/application/models/applicationCounter.model.js";
import applicationRepository from "../src/modules/application/repositories/application.repository.js";
import {
  formatApplicationCode,
  generateApplicationCode,
  resetApplicationCodeBackfillForTests,
} from "../src/modules/application/utils/applicationCode.util.js";
import CareerGuidance from "../src/modules/career-guidance/models/career-guidance.model.js";
import InternshipEnrollment from "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js";
import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../src/modules/payment/models/payment.model.js";
import ApiError from "../src/utils/apiError.util.js";
import cloudinary, { isCloudinaryConfigured } from "../src/config/cloudinary.config.js";
import env from "../src/config/env.config.js";

/* -------------------------------------------------------------------------- */
/*                     REPOSITORY UNIT TESTS                                  */
/* -------------------------------------------------------------------------- */

test("student list validates creation order and sorts filtered results before pagination", async (t) => {
  assert.equal(candidateStudentsQuerySchema.safeParse({ createdAtOrder: "invalid" }).success, false);
  let pipeline;
  t.mock.method(Candidate, "aggregate", async (stages) => {
    pipeline = stages;
    return [{ students: [], total: [{ count: 12 }] }];
  });
  let response;
  const res = {
    status() { return this; },
    json(body) { response = body; },
  };
  for (const [createdAtOrder, expected] of [
    ["desc", { createdAt: -1, candidateId: -1 }],
    ["asc", { createdAt: 1, candidateId: 1 }],
    [undefined, { lastActivityAt: -1, createdAt: -1 }],
  ]) {
    const validatedQuery = candidateStudentsQuerySchema.parse({
      createdAtOrder, page: "2", limit: "5", recentLogin: "3d",
      startDate: "2026-12-01", endDate: "2026-12-03",
    });
    await candidateManagementController.getStudents({ validatedQuery }, res, assert.ifError);
    const { $gte, $lte } = pipeline[0].$match.createdAt;
    assert.equal($gte.getTime(), new Date("2026-12-01").setHours(0, 0, 0, 0));
    assert.equal($lte.getTime(), new Date("2026-12-03").setHours(23, 59, 59, 999));
    assert.deepEqual(pipeline.at(-1).$facet.students, [
      { $sort: expected }, { $skip: 5 }, { $limit: 5 },
    ]);
    assert.equal(response.pagination.total, 12);
    assert.equal(response.pagination.totalPages, 3);
  }
});

test("student list and export intersect creation dates with the metric period", async (t) => {
  const ranges = [];
  t.mock.method(Candidate, "aggregate", async (pipeline) => {
    ranges.push(pipeline[0].$match.createdAt);
    return [];
  });
  const period = "today";
  await candidateManagementService.getStudents({ period });
  await candidateManagementService.getStudents({
    period, startDate: "2000-01-01", endDate: "2100-12-31",
  });
  assert.deepEqual(ranges[1], ranges[0]);
  const outside = { period, startDate: "2000-01-01", endDate: "2000-01-02" };
  await candidateManagementService.getStudents(outside);
  await candidateManagementService.getStudentsForExport(outside);
  assert.ok(ranges[2].$gte > ranges[2].$lte);
  assert.deepEqual(ranges[3], ranges[2]);
});

test("candidateManagementRepository.getAccountStats returns proper lifetime and calendar metrics", async () => {
  const InternshipProgram = (await import("../src/modules/premium/models/premiumApplication.model.js")).default;
  const CorporateLaunchpad = (await import("../src/modules/premium/models/corporateLaunchpadApplication.model.js")).default;
  const CareerGuidance = (await import("../src/modules/career-guidance/models/career-guidance.model.js")).default;

  const originalUserFind = User.find;
  const originalCandidateCount = Candidate.countDocuments;
  const originalInternshipCount = InternshipProgram.countDocuments;
  const originalCorporateCount = CorporateLaunchpad.countDocuments;
  const originalCareerCount = CareerGuidance.countDocuments;

  try {
    User.find = () => ({
      select: () => ({
        lean: async () => [{ _id: new mongoose.Types.ObjectId() }],
      }),
    });
    Candidate.countDocuments = async (filter) => {
      if (filter && filter.profileCompleted === true) return 3998;
      if (filter && filter.profileCompleted === false) return 892;
      if (filter && filter.createdAt && filter.createdAt.$gte) {
        return 142;
      }
      return 4892;
    };
    InternshipProgram.countDocuments = async () => 50;
    CorporateLaunchpad.countDocuments = async () => 30;
    CareerGuidance.countDocuments = async () => 20;

    const stats = await candidateManagementRepository.getAccountStats({});
    assert.strictEqual(stats.totalAccounts, 4892);
    assert.strictEqual(stats.accountsCreatedToday, 142);
    assert.strictEqual(stats.accountsCreatedThisMonth, 142);
    assert.strictEqual(stats.accountsCreatedThisYear, 142);
    assert.strictEqual(stats.completeProfile, 3998);
    assert.strictEqual(stats.completedProfile, 3998);
    assert.strictEqual(stats.incompleteProfile, 892);
    assert.strictEqual(stats.newCandidates, 142);
    assert.strictEqual(stats.internshipProgram, 50);
  } finally {
    User.find = originalUserFind;
    Candidate.countDocuments = originalCandidateCount;
    InternshipProgram.countDocuments = originalInternshipCount;
    CorporateLaunchpad.countDocuments = originalCorporateCount;
    CareerGuidance.countDocuments = originalCareerCount;
  }
});

test("candidateManagementRepository.getStudentAnalytics batches aggregation cleanly", async () => {
  const originalAggregate = Candidate.aggregate;
  try {
    Candidate.aggregate = async (pipeline) => {
      assert.ok(Array.isArray(pipeline));
      assert.ok(pipeline.some((stage) => stage.$facet));
      return [
        {
          registrationsByMonth: [{ _id: "2026-11", count: 24 }],
          degreeDistribution: [{ _id: "B.Tech", count: 18 }, { _id: "MCA", count: 6 }],
          stateDistribution: [{ _id: "Maharashtra", count: 15 }, { _id: "Delhi", count: 9 }],
          profileCompletion: [{ _id: true, count: 18 }, { _id: false, count: 6 }],
          experienceBreakdown: [{ _id: true, count: 10 }, { _id: false, count: 14 }],
        },
      ];
    };

    const analytics = await candidateManagementRepository.getStudentAnalytics({});
    assert.strictEqual(analytics.registrationsByMonth.length, 1);
    assert.strictEqual(analytics.degreeDistribution[0]._id, "B.Tech");
    assert.strictEqual(analytics.stateDistribution[0]._id, "Maharashtra");
    assert.strictEqual(analytics.profileCompletion[0]._id, true);
    assert.strictEqual(analytics.experienceBreakdown[0]._id, true);
  } finally {
    Candidate.aggregate = originalAggregate;
  }
});

test("candidateManagementRepository.getStudents and getStudentsForExport build complex pipelines with all filters", async () => {
  const originalAggregate = Candidate.aggregate;
  try {
    let capturedPipeline = null;
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [
        {
          students: [
            {
              candidateId: "66c111222333444555666777",
              name: "Rahul Sharma",
              email: "rahul@example.com",
            },
          ],
          total: [{ count: 1 }],
        },
      ];
    };

    // Test with all comprehensive filters
    const filterOptions = {
      dateFilter: { createdAt: { $gte: new Date("2026-01-01") } },
      search: "Rahul Sharma Noida B.Tech",
      gender: "Male",
      passingYear: 2025,
      lookingFor: "Full-Time",
      profileStatus: "complete",
      program: "internship",
      currentState: "Uttar Pradesh",
      birthplaceState: "Bihar",
      collegeState: "Delhi",
      degree: "B.Tech",
      tenthPercentage: "Above 60%",
      twelfthPercentage: "Below 60%",
      totalExp: "1+ yrs",
      internshipExp: "Yes",
      fullTimeExp: "No",
      openToWork: true,
      page: 2,
      limit: 5,
    };

    const result = await candidateManagementRepository.getStudents(filterOptions);
    assert.strictEqual(result.students.length, 1);
    assert.strictEqual(result.total, 1);
    assert.ok(Array.isArray(capturedPipeline));

    const facetStage = capturedPipeline.find((stage) => stage.$facet);
    assert.deepStrictEqual(facetStage.$facet.students[1], { $skip: 5 });
    assert.deepStrictEqual(facetStage.$facet.students[2], { $limit: 5 });

    // Verify program branches
    for (const prog of ["corporate_launchpad", "career_guidance", "unknown"]) {
      await candidateManagementRepository.getStudents({
        ...filterOptions,
        program: prog,
        tenthPercentage: "70-80%",
        twelfthPercentage: "60-70%",
        internshipExp: "No",
        fullTimeExp: "Yes",
        totalExp: "0-1 yrs",
        openToWork: false,
        profileStatus: false,
        passingYear: "2024",
      });
    }

    // Verify single-word search condition branch without extra program lookups
    await candidateManagementRepository.getStudents({ search: "Developer" });
    const lookupStages = capturedPipeline.filter((stage) => stage.$lookup);
    assert.strictEqual(lookupStages.length, 1);
    assert.strictEqual(lookupStages[0].$lookup.from, "users");
    const addFieldsStage = capturedPipeline.find((stage) => stage.$addFields);
    assert.ok(addFieldsStage.$addFields.computedUniqueId);
    const projectStage = capturedPipeline.find((stage) => stage.$project);
    assert.strictEqual(projectStage.$project.uniqueId, "$computedUniqueId");
    assert.ok(projectStage.$project.profileCompletionPercentage);
    assert.strictEqual(projectStage.$project.lastLogin, "$user.lastLogin");

    // Test getStudentsForExport
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [{ candidateId: "66c111222333444555666777", name: "Rahul Sharma" }];
    };
    const exportResult = await candidateManagementRepository.getStudentsForExport(filterOptions);
    assert.strictEqual(exportResult.length, 1);
  } finally {
    Candidate.aggregate = originalAggregate;
  }
});

/* -------------------------------------------------------------------------- */
/*                      SERVICE UNIT TESTS                                    */
/* -------------------------------------------------------------------------- */

test("candidateManagementService.getAccountStats handles period ranges", async () => {
  const originalGetStats = candidateManagementRepository.getAccountStats;
  try {
    let capturedFilter = null;
    candidateManagementRepository.getAccountStats = async (filter) => {
      capturedFilter = filter;
      return { totalAccounts: 100 };
    };

    // Default "all"
    let stats = await candidateManagementService.getAccountStats();
    assert.deepStrictEqual(capturedFilter, {});
    assert.strictEqual(stats.totalAccounts, 100);

    // "today", "this_week", "this_month", "this_year"
    for (const pName of ["today", "this_week", "this_month", "this_year"]) {
      stats = await candidateManagementService.getAccountStats({ period: pName });
      assert.ok(capturedFilter.createdAt.$gte instanceof Date);
      assert.ok(capturedFilter.createdAt.$lte instanceof Date);
      assert.strictEqual(capturedFilter.createdAt.$eq, undefined);
    }

    // "yesterday"
    stats = await candidateManagementService.getAccountStats({ period: "yesterday" });
    assert.ok(capturedFilter.createdAt);

    // "last_month"
    stats = await candidateManagementService.getAccountStats({ period: "last_month" });
    assert.ok(capturedFilter.createdAt);

    // "custom" with dates
    stats = await candidateManagementService.getAccountStats({
      period: "custom",
      startDate: "2026-01-01",
      endDate: "2026-02-01",
    });
    assert.ok(capturedFilter.createdAt);

    // "all" with custom dates provided
    stats = await candidateManagementService.getAccountStats({
      period: "all",
      startDate: "2026-01-01",
      endDate: "2026-02-01",
    });
    assert.ok(capturedFilter.createdAt);
  } finally {
    candidateManagementRepository.getAccountStats = originalGetStats;
  }
});

test("candidateManagementService.getStudentAnalytics handles periods", async () => {
  const originalGetAnalytics = candidateManagementRepository.getStudentAnalytics;
  try {
    let capturedFilter = null;
    candidateManagementRepository.getStudentAnalytics = async (filter) => {
      capturedFilter = filter;
      return { registrationsByMonth: [] };
    };

    const analytics = await candidateManagementService.getStudentAnalytics({
      period: "last_3_months",
    });
    assert.ok(capturedFilter.createdAt);
    assert.deepStrictEqual(analytics.registrationsByMonth, []);
  } finally {
    candidateManagementRepository.getStudentAnalytics = originalGetAnalytics;
  }
});

test("candidateManagementService.getStudents pagination validation and filter normalization", async () => {
  const originalGetStudents = candidateManagementRepository.getStudents;
  try {
    candidateManagementRepository.getStudents = async () => ({
      students: [{ candidateId: "c1", name: "Test Student" }],
      total: 15,
    });

    // Valid pagination
    const res = await candidateManagementService.getStudents({
      page: 1,
      limit: 10,
      search: " test ",
      gender: "Male",
      passingYear: "2025",
      lookingFor: "Full-Time",
      profileStatus: "complete",
      currentState: "Delhi",
      birthplaceState: "Bihar",
      collegeState: "UP",
      degree: "B.Tech",
      tenthPercentage: "Above 60%",
      twelfthPercentage: "Above 60%",
      totalExp: "1+ yrs",
      internshipExp: "Yes",
      fullTimeExp: "No",
      openToWork: true,
    });
    assert.strictEqual(res.students.length, 1);
    assert.strictEqual(res.pagination.total, 15);
    assert.strictEqual(res.pagination.page, 1);
    assert.strictEqual(res.pagination.limit, 10);
    assert.strictEqual(res.pagination.totalPages, 2);
    assert.strictEqual(res.pagination.hasNextPage, true);
    assert.strictEqual(res.pagination.hasPreviousPage, false);

    // Larger page sizes supported by the UI dropdown must be accepted
    for (const selectedLimit of [50, 100, 200, 500, 1000]) {
      const largeRes = await candidateManagementService.getStudents({
        page: 1,
        limit: selectedLimit,
      });
      assert.strictEqual(largeRes.pagination.limit, selectedLimit);
      assert.strictEqual(largeRes.pagination.total, 15);
      assert.strictEqual(largeRes.pagination.totalPages, 1);
      assert.strictEqual(largeRes.pagination.hasNextPage, false);
    }

    // Filter normalization with "All" and "incomplete"
    await candidateManagementService.getStudents({
      page: 2,
      limit: 10,
      gender: "All",
      passingYear: "All Years",
      lookingFor: "All",
      profileStatus: "incomplete",
      currentState: "All",
      birthplaceState: "All",
      collegeState: "All",
      degree: "All",
      tenthPercentage: "All",
      twelfthPercentage: "All",
      totalExp: "All",
      internshipExp: "All",
      fullTimeExp: "All",
      openToWork: "All",
    });

    // Pagination validation errors
    await assert.rejects(async () => candidateManagementService.getStudents({ page: -1 }), TypeError);
    await assert.rejects(async () => candidateManagementService.getStudents({ page: 1.5 }), TypeError);
    await assert.rejects(async () => candidateManagementService.getStudents({ page: 1, limit: 0 }), TypeError);
    await assert.rejects(async () => candidateManagementService.getStudents({ page: 1, limit: 1001 }), TypeError);
  } finally {
    candidateManagementRepository.getStudents = originalGetStudents;
  }
});

test("candidateManagementService.getStudentsForExport forwards filters cleanly", async () => {
  const originalGetExport = candidateManagementRepository.getStudentsForExport;
  try {
    let capturedParams = null;
    candidateManagementRepository.getStudentsForExport = async (params) => {
      capturedParams = params;
      return [{ candidateId: "c1" }];
    };

    const res = await candidateManagementService.getStudentsForExport({
      search: "John",
      gender: "Male",
      passingYear: "2024",
    });
    assert.strictEqual(res.length, 1);
    assert.strictEqual(capturedParams.search, "John");
    assert.strictEqual(capturedParams.gender, "Male");
    assert.strictEqual(capturedParams.passingYear, 2024);
  } finally {
    candidateManagementRepository.getStudentsForExport = originalGetExport;
  }
});

test("candidateManagementService.getStudents forwards complete email search without double-escaping", async () => {
  const originalGetStudents = candidateManagementRepository.getStudents;
  let capturedFilters = null;

  try {
    candidateManagementRepository.getStudents = async (filters) => {
      capturedFilters = filters;
      return { students: [], total: 0 };
    };

    await candidateManagementService.getStudents({
      page: 1,
      limit: 10,
      search: "  First.Last+1@Example.COM  ",
    });

    assert.strictEqual(capturedFilters.search, "First.Last+1@Example.COM");

    const conditions = candidateManagementRepository.buildSearchConditions(capturedFilters.search);
    const emailClause = conditions[0].$or.find((c) => c.email);
    const regex = new RegExp(emailClause.email.$regex, emailClause.email.$options);
    assert.strictEqual(regex.test("first.last+1@example.com"), true);
  } finally {
    candidateManagementRepository.getStudents = originalGetStudents;
  }
});

test("candidateManagementService.toggleStudentStatus toggles active state and handles errors", async () => {
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalUserFindById = User.findById;

  try {
    // 1. Missing candidate throws 404
    Candidate.findById = () => ({
      select: async () => null,
    });
    Candidate.findOne = () => ({
      select: async () => null,
    });

    await assert.rejects(
      async () => candidateManagementService.toggleStudentStatus("nonexistent-id", { isBlocked: true }),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    // 2. Candidate found but User missing throws 404
    const dummyCandidate = {
      _id: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      firstName: "Aman",
      lastName: "Mishra",
    };
    Candidate.findById = () => ({
      select: async () => dummyCandidate,
    });
    User.findById = async () => null;

    await assert.rejects(
      async () => candidateManagementService.toggleStudentStatus(dummyCandidate._id.toString(), { isBlocked: true }),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    // 3. Candidate and User found, explicit isBlocked
    const dummyUser = {
      _id: dummyCandidate.userId,
      email: "aman@example.com",
      isActive: true,
      save: async () => {},
    };
    User.findById = async () => dummyUser;

    let result = await candidateManagementService.toggleStudentStatus(dummyCandidate._id.toString(), { isBlocked: true });
    assert.strictEqual(result.isBlocked, true);
    assert.strictEqual(result.isActive, false);
    assert.strictEqual(result.status, "Blocked");

    // 4. Toggle without explicit isBlocked (inverts current)
    result = await candidateManagementService.toggleStudentStatus(dummyCandidate._id.toString(), {});
    assert.strictEqual(result.isActive, true);
    assert.strictEqual(result.isBlocked, false);
    assert.strictEqual(result.status, "Active");
  } finally {
    Candidate.findById = originalFindById;
    User.findById = originalUserFindById;
  }
});

test("candidateManagementService.deleteStudentAccount deletes both candidate and user", async () => {
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalCandDelete = Candidate.findByIdAndDelete;
  const originalUserDelete = User.findByIdAndDelete;

  try {
    // 1. Missing candidate throws 404
    Candidate.findById = () => ({ select: async () => null });
    Candidate.findOne = () => ({ select: async () => null });

    await assert.rejects(
      async () => candidateManagementService.deleteStudentAccount("nonexistent-id"),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    // 2. Existing candidate deletes records
    const candidateId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    Candidate.findById = () => ({
      select: async () => ({ _id: candidateId, userId }),
    });

    let candDeletedId = null;
    let userDeletedId = null;
    Candidate.findByIdAndDelete = async (id) => { candDeletedId = id; };
    User.findByIdAndDelete = async (id) => { userDeletedId = id; };

    const result = await candidateManagementService.deleteStudentAccount(candidateId.toString());
    assert.strictEqual(result.deleted, true);
    assert.strictEqual(candDeletedId.toString(), candidateId.toString());
    assert.strictEqual(userDeletedId.toString(), userId.toString());
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    Candidate.findByIdAndDelete = originalCandDelete;
    User.findByIdAndDelete = originalUserDelete;
  }
});

test("candidateManagementService.getStudentFullProfile fetches populated candidate profile", async () => {
  const originals = {
    candidateFindById: Candidate.findById,
    candidateFindOne: Candidate.findOne,
    applicationFind: Application.find,
    careerGuidanceFindOne: CareerGuidance.findOne,
    internshipEnrollmentFindOne: InternshipEnrollment.findOne,
    paymentFind: Payment.find,
  };
  try {
    Candidate.findById = () => ({
      populate: async () => null,
    });
    Candidate.findOne = () => ({
      populate: async () => null,
    });

    await assert.rejects(
      async () => candidateManagementService.getStudentFullProfile("nonexistent-id"),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    const dummyProfile = {
      _id: "c1",
      firstName: "Neha",
      lastName: "Singh",
      userId: { _id: "u1", email: "neha@example.com", isActive: true },
    };
    const careerGuidance = {
      _id: "career-1",
      planName: "3 Months",
      planPrice: 599,
      paymentStatus: "SUCCESS",
      bookingStatus: "PENDING",
      paymentDate: "2026-09-10T10:00:00.000Z",
    };
    const internshipEnrollment = {
      _id: "internship-1",
      status: "ONGOING",
      timeCycle: 25,
      createdAt: "2026-09-10T10:00:00.000Z",
    };
    const successfulPayments = [
      {
        _id: "payment-1",
        moduleType: PAYMENT_MODULES.JOB,
        referenceId: "job-1",
        amount: 1299,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayPaymentId: "pay-1",
      },
      {
        _id: "payment-2",
        moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
        referenceId: "career-1",
        amount: 599,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayPaymentId: "pay-2",
      },
    ];
    const applications = [
      {
        _id: "application-job-1",
        applicationCode: "APP-26-01",
        applicationType: "JOB",
        appliedAt: "2026-10-28T10:00:00.000Z",
        status: "INTERVIEW_SCHEDULED",
        jobId: {
          title: "Software Developer",
          companyId: { organizationName: "Example Corp" },
          isManaged: false,
          postedByType: "POSTED_DIRECTLY_BY_COMPANY",
        },
      },
      {
        _id: "application-internship-1",
        applicationCode: "APP-26-02",
        applicationType: "INTERNSHIP",
        appliedAt: "2026-10-20T10:00:00.000Z",
        status: "APPLIED",
        internshipId: {
          title: "Software Intern",
          companyId: { organizationName: "Managed Corp" },
          isManaged: true,
          postedByType: "POSTED_DIRECTLY_BY_COMPANY",
        },
      },
      {
        _id: "application-premium-1",
        applicationCode: "APP-26-03",
        applicationType: "JOB",
        createdAt: "2026-10-02T10:00:00.000Z",
        status: "UNDER_REVIEW",
        jobId: {
          title: "Junior Software Engineer",
          companyId: { organizationName: "Premium Corp" },
          isManaged: true,
          postedByType: "MANAGED_BY_HIRESHALA",
        },
      },
    ];
    const populatedPaths = [];

    Candidate.findById = () => ({
      populate: async () => dummyProfile,
    });
    Application.find = (filter) => {
      assert.strictEqual(String(filter.candidateId), "u1");
      const query = {
        sort: (sort) => {
          assert.deepStrictEqual(sort, { appliedAt: -1, createdAt: -1 });
          return query;
        },
        populate: (options) => {
          populatedPaths.push(options.path);
          return query;
        },
        lean: async () => applications,
      };
      return query;
    };
    CareerGuidance.findOne = (filter) => {
      assert.strictEqual(String(filter.candidateId), "c1");
      assert.strictEqual(filter.paymentStatus, "SUCCESS");
      return { lean: async () => careerGuidance };
    };
    InternshipEnrollment.findOne = (filter) => {
      assert.strictEqual(String(filter.candidateId), "c1");
      return { lean: async () => internshipEnrollment };
    };
    Payment.find = (filter) => {
      assert.strictEqual(String(filter.userId), "u1");
      assert.strictEqual(filter.paymentStatus, PAYMENT_STATUSES.SUCCESS);
      return {
        sort: () => ({ lean: async () => successfulPayments }),
      };
    };

    const profile = await candidateManagementService.getStudentFullProfile("c1");
    assert.strictEqual(profile.firstName, "Neha");
    assert.strictEqual(profile.userId.email, "neha@example.com");
    assert.strictEqual(profile.uniqueId, "HSU1");
    assert.deepStrictEqual(
      profile.programEnrollments.map(({ type }) => type),
      ["CAREER_SUPPORT", "INTERNSHIP_PROGRAM"]
    );
    assert.strictEqual(profile.programEnrollments[0].formattedAmountPaid, "₹599");
    assert.strictEqual(profile.programEnrollments[1].rawStatus, "ONGOING");
    assert.deepStrictEqual(
      profile.applications.map(({ applicationId, role, company, channel, statusLabel }) => ({
        applicationId,
        role,
        company,
        channel,
        statusLabel,
      })),
      [
        {
          applicationId: "APP-26-01",
          role: "Software Developer",
          company: "Example Corp",
          channel: "Direct Application",
          statusLabel: "Interview Scheduled",
        },
        {
          applicationId: "APP-26-02",
          role: "Software Intern",
          company: "Managed Corp",
          channel: "Managed Hiring",
          statusLabel: "Applied",
        },
        {
          applicationId: "APP-26-03",
          role: "Junior Software Engineer",
          company: "Premium Corp",
          channel: "Premium Opportunity",
          statusLabel: "Under Review",
        },
      ]
    );
    assert.deepStrictEqual(populatedPaths, ["jobId", "internshipId"]);
    assert.strictEqual(profile.paidServices.length, 2);
    assert.strictEqual(profile.paidServices[0].title, "Managed Hiring Application");
    assert.strictEqual(profile.paidServices[0].formattedAmount, "₹1,299");
  } finally {
    Candidate.findById = originals.candidateFindById;
    Candidate.findOne = originals.candidateFindOne;
    Application.find = originals.applicationFind;
    CareerGuidance.findOne = originals.careerGuidanceFindOne;
    InternshipEnrollment.findOne = originals.internshipEnrollmentFindOne;
    Payment.find = originals.paymentFind;
  }
});

test("candidateManagementService.createStudentManually validates fields and creates user + candidate", async () => {
  const originalFindOne = User.findOne;
  const originalUserCreate = User.create;
  const originalCandCreate = Candidate.create;

  try {
    // Missing required fields
    await assert.rejects(
      async () => candidateManagementService.createStudentManually({ email: "" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    // Duplicate email
    User.findOne = async () => ({ _id: "existing-user" });
    await assert.rejects(
      async () =>
        candidateManagementService.createStudentManually({
          email: "existing@example.com",
          firstName: "John",
          lastName: "Doe",
        }),
      (err) => err instanceof ApiError && err.statusCode === 409
    );

    // Successful creation
    User.findOne = async () => null;
    const dummyUser = {
      _id: new mongoose.Types.ObjectId(),
      email: "newstudent@example.com",
      role: "student",
      isActive: true,
    };
    User.create = async () => dummyUser;

    const dummyCandidate = {
      _id: new mongoose.Types.ObjectId(),
      userId: dummyUser._id,
      firstName: "Ananya",
      lastName: "Roy",
    };
    Candidate.create = async () => dummyCandidate;

    const result = await candidateManagementService.createStudentManually({
      email: "newstudent@example.com",
      firstName: "Ananya",
      lastName: "Roy",
      contactNumber: "9876543210",
      gender: "Female",
    });

    assert.strictEqual(result.email, "newstudent@example.com");
    assert.strictEqual(result.firstName, "Ananya");
    assert.strictEqual(result.status, "Active");
    assert.strictEqual(result.isBlocked, false);
  } finally {
    User.findOne = originalFindOne;
    User.create = originalUserCreate;
    Candidate.create = originalCandCreate;
  }
});

/* -------------------------------------------------------------------------- */
/*                    CONTROLLER UNIT TESTS                                   */
/* -------------------------------------------------------------------------- */

test("candidateManagementController handlers invoke service and handle successes & errors", async () => {
  const originalGetStats = candidateManagementService.getAccountStats;
  const originalGetAnalytics = candidateManagementService.getStudentAnalytics;
  const originalGetStudents = candidateManagementService.getStudents;
  const originalGetExport = candidateManagementService.getStudentsForExport;
  const originalGetById = candidateManagementService.getStudentFullProfile;
  const originalToggleStatus = candidateManagementService.toggleStudentStatus;
  const originalDelete = candidateManagementService.deleteStudentAccount;
  const originalCreate = candidateManagementService.createStudentManually;

  try {
    candidateManagementService.getAccountStats = async () => ({ totalAccounts: 120 });
    candidateManagementService.getStudentAnalytics = async () => ({ degreeDistribution: [] });
    candidateManagementService.getStudents = async () => ({ students: [], pagination: { total: 0 } });
    candidateManagementService.getStudentsForExport = async () => [];
    candidateManagementService.getStudentFullProfile = async () => ({ _id: "c1" });
    candidateManagementService.toggleStudentStatus = async () => ({ isBlocked: true });
    candidateManagementService.deleteStudentAccount = async () => ({ deleted: true });
    candidateManagementService.createStudentManually = async () => ({ candidateId: "c2" });

    const createMockRes = () => {
      let responseObj = null;
      let statusCode = null;
      return {
        get statusCode() { return statusCode; },
        get responseObj() { return responseObj; },
        status(code) { statusCode = code; return this; },
        json(data) { responseObj = data; return this; },
      };
    };

    // 1. getAccountStats
    let res = createMockRes();
    await candidateManagementController.getAccountStats({ query: {} }, res, () => {});
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.responseObj.success, true);
    assert.strictEqual(res.responseObj.data.totalAccounts, 120);

    // 2. getStudentAnalytics
    res = createMockRes();
    await candidateManagementController.getStudentAnalytics({ query: {} }, res, () => {});
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.responseObj.success, true);

    // 3. getStudents
    res = createMockRes();
    await candidateManagementController.getStudents({ query: {} }, res, () => {});
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.responseObj.success, true);

    // 4. getStudentsForExport
    res = createMockRes();
    await candidateManagementController.getStudentsForExport({ query: {} }, res, () => {});
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.responseObj.success, true);

    // 5. getStudentById
    res = createMockRes();
    await candidateManagementController.getStudentById({ params: { id: "c1" } }, res, () => {});
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.responseObj.data._id, "c1");

    // 6. toggleStudentStatus
    res = createMockRes();
    await candidateManagementController.toggleStudentStatus({ params: { id: "c1" }, body: { isBlocked: true } }, res, () => {});
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.responseObj.data.isBlocked, true);

    // 7. deleteStudent
    res = createMockRes();
    await candidateManagementController.deleteStudent({ params: { id: "c1" } }, res, () => {});
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.responseObj.data.deleted, true);

    // 8. createStudent
    res = createMockRes();
    await candidateManagementController.createStudent({ body: {} }, res, () => {});
    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.responseObj.data.candidateId, "c2");

    // Test error forwarding via next
    let capturedErr = null;
    candidateManagementService.getAccountStats = async () => { throw new Error("Database error"); };
    await candidateManagementController.getAccountStats({ query: {} }, res, (err) => { capturedErr = err; });
    assert.strictEqual(capturedErr.message, "Database error");
  } finally {
    candidateManagementService.getAccountStats = originalGetStats;
    candidateManagementService.getStudentAnalytics = originalGetAnalytics;
    candidateManagementService.getStudents = originalGetStudents;
    candidateManagementService.getStudentsForExport = originalGetExport;
    candidateManagementService.getStudentFullProfile = originalGetById;
    candidateManagementService.toggleStudentStatus = originalToggleStatus;
    candidateManagementService.deleteStudentAccount = originalDelete;
    candidateManagementService.createStudentManually = originalCreate;
  }
});

/* -------------------------------------------------------------------------- */
/*          UPDATE PROFILE & RESUME STREAM UNIT TESTS                         */
/* -------------------------------------------------------------------------- */

test("candidateManagementService.updateStudentProfile updates profile blocks and persists", async () => {
  const originalFindById = Candidate.findById;
  const originalApplicationFind = Application.find;
  const originalUserFindById = User.findById;
  const originalUserFindOne = User.findOne;
  const originalCareerGuidanceFindOne = CareerGuidance.findOne;
  const originalInternshipEnrollmentFindOne = InternshipEnrollment.findOne;
  const originalPaymentFind = Payment.find;

  let savedCandidate = false;
  let savedUser = false;

  const mockUserDoc = {
    _id: "507f1f77bcf86cd799439011",
    email: "old@example.com",
    role: "student",
    isActive: true,
    async save() {
      savedUser = true;
    },
  };

  const mockCandidateDoc = {
    _id: "507f1f77bcf86cd799439012",
    userId: "507f1f77bcf86cd799439011",
    firstName: "Aditi",
    lastName: "Sharma",
    personal: {},
    academics: {},
    experience: {},
    preferences: {},
    resume: null,
    async save() {
      savedCandidate = true;
    },
    toObject() {
      return {
        _id: this._id,
        userId: { _id: this.userId, email: mockUserDoc.email },
        firstName: this.firstName,
        lastName: this.lastName,
        personal: this.personal,
        academics: this.academics,
        experience: this.experience,
        preferences: this.preferences,
        resume: this.resume,
      };
    },
  };

  try {
    Candidate.findById = (id) => {
      if (id === mockCandidateDoc._id) {
        return {
          populate: async () => mockCandidateDoc,
          then: (resolve) => Promise.resolve(mockCandidateDoc).then(resolve),
        };
      }
      return {
        populate: async () => null,
        then: (resolve) => Promise.resolve(null).then(resolve),
      };
    };
    User.findById = async () => mockUserDoc;
    User.findOne = async () => null;
    Application.find = () => ({
      sort() {
        return this;
      },
      populate() {
        return this;
      },
      lean: async () => [],
    });
    CareerGuidance.findOne = () => ({ lean: async () => null });
    InternshipEnrollment.findOne = () => ({ lean: async () => null });
    Payment.find = () => ({ sort: () => ({ lean: async () => [] }) });

    const updated = await candidateManagementService.updateStudentProfile(
      mockCandidateDoc._id,
      {
        name: "Riya Verma",
        email: "Riya@Example.com",
        gender: "Female",
        dob: "2002-05-12",
        mobileNo: "9876543210",
        currentCity: "Pune",
        currentState: "Maharashtra",
        address: "123 MG Road",
        collegeName: "COEP",
        collegeState: "Maharashtra",
        degree: "B.Tech",
        passingYear: "2025",
        tenthPercentage: "Above 60%",
        twelfthPercentage: "Below 60%",
        internshipExp: "Yes",
        fullTimeExp: "No",
        whichRoleLookingFor: "Frontend Developer, React Developer",
        opportunities: "Job, Internship",
        workMode: "Hybrid",
        availability: "Immediate",
        openToWork: "Yes",
        resumeUrl: "https://res.cloudinary.com/demo/image/upload/v1/hireshala/resume.pdf",
      }
    );

    assert.strictEqual(savedCandidate, true);
    assert.strictEqual(savedUser, true);
    assert.strictEqual(mockUserDoc.email, "riya@example.com");
    assert.strictEqual(updated.firstName, "Riya");
    assert.strictEqual(updated.lastName, "Verma");
    assert.strictEqual(updated.personal.currentAddress.city, "Pune");
    assert.strictEqual(updated.academics.higherEducation.passingYear, 2025);
    assert.strictEqual(updated.academics.schoolEducation.tenth.percentageRange, "Above 60%");
    assert.strictEqual(updated.academics.schoolEducation.twelfthOrDiploma.percentageRange, "Below 60%");
    assert.strictEqual(updated.experience.hasInternshipExperience, true);
    assert.strictEqual(updated.experience.hasFullTimeExperience, false);
    assert.deepStrictEqual(updated.preferences.preferredRoles, ["Frontend Developer", "React Developer"]);
    assert.strictEqual(updated.resume.url, "https://res.cloudinary.com/demo/image/upload/v1/hireshala/resume.pdf");
  } finally {
    Candidate.findById = originalFindById;
    Application.find = originalApplicationFind;
    User.findById = originalUserFindById;
    User.findOne = originalUserFindOne;
    CareerGuidance.findOne = originalCareerGuidanceFindOne;
    InternshipEnrollment.findOne = originalInternshipEnrollmentFindOne;
    Payment.find = originalPaymentFind;
  }
});

test("candidateManagementService.updateStudentProfile rejects duplicate email with 409 and missing candidate with 404", async () => {
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalUserFindById = User.findById;
  const originalUserFindOne = User.findOne;

  try {
    Candidate.findById = async () => null;
    Candidate.findOne = async () => null;

    await assert.rejects(
      () => candidateManagementService.updateStudentProfile("NONEXISTENT", { name: "Test" }),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    const mockCandidate = {
      _id: "507f1f77bcf86cd799439013",
      userId: "507f1f77bcf86cd799439014",
    };
    Candidate.findById = async () => mockCandidate;
    User.findById = async () => ({ _id: "507f1f77bcf86cd799439014", email: "a@test.com" });
    User.findOne = async () => ({ _id: "507f1f77bcf86cd799439099", email: "taken@test.com" });

    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidate._id, { email: "taken@test.com" }),
      (err) => err instanceof ApiError && err.statusCode === 409
    );

    User.findOne = async () => null;
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidate._id, { resumeUrl: "javascript:alert(1)" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    User.findById = originalUserFindById;
    User.findOne = originalUserFindOne;
  }
});

test("candidateManagementService.getStudentResumeStream proxies external URLs, blocks private Drive HTML, and handles missing resumes", async () => {
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalFetch = globalThis.fetch;

  try {
    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Aditi",
        lastName: "Sharma",
        resume: { url: "https://drive.google.com/file/d/abc/view" },
      }),
    });

    let requestedUrl = null;
    globalThis.fetch = async (url) => {
      requestedUrl = url;
      return new Response("%PDF-1.4", {
        status: 200,
        headers: { "content-type": "application/pdf" },
      });
    };

    const externalResult = await candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012");
    assert.strictEqual(requestedUrl, "https://drive.google.com/uc?export=download&confirm=t&id=abc");
    assert.strictEqual(externalResult.isExternal, false);
    assert.strictEqual(externalResult.contentType, "application/pdf");
    assert.strictEqual(externalResult.disposition, "inline");
    assert.strictEqual(externalResult.fileName, "Aditi_Sharma_Resume.pdf");

    // Google Docs document link (including URLs with numeric fragment like #heading=h.0) should export as PDF with .pdf extension
    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Aditi",
        lastName: "Sharma",
        resume: { url: "https://docs.google.com/document/d/doc123/edit#heading=h.0" },
      }),
    });
    const docsResult = await candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012");
    assert.strictEqual(requestedUrl, "https://docs.google.com/document/d/doc123/export?format=pdf");
    assert.strictEqual(docsResult.contentType, "application/pdf");
    assert.strictEqual(docsResult.disposition, "inline");
    assert.strictEqual(docsResult.fileName, "Aditi_Sharma_Resume.pdf");

    // Stored external web page URL (e.g. Vecteezy vector art / /resume-upload) returning HTML should reject with 422
    for (const webpageUrl of [
      "https://hireshala.com/resume-upload",
      "https://www.vecteezy.com/vector-art/27806381-doraemon-cute-vector",
    ]) {
      Candidate.findById = () => ({
        select: async () => ({
          firstName: "Aditi",
          lastName: "Sharma",
          resume: { url: webpageUrl },
        }),
      });
      globalThis.fetch = async () =>
        new Response("<!doctype html><html><body>Web Page</body></html>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      await assert.rejects(
        () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
        (err) =>
          err instanceof ApiError &&
          err.statusCode === 422 &&
          err.code === "EXTERNAL_WEB_PAGE" &&
          err.message ===
            "The stored resume URL points to a web page instead of a resume file. Please replace it with a direct resume upload."
      );
    }

    // WAF/bot-blocked HTML 403 on a normal webpage should also report EXTERNAL_WEB_PAGE (not 502)
    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Aditi",
        lastName: "Sharma",
        resume: { url: "https://www.vecteezy.com/vector-art/27806381-doraemon-cute-vector" },
      }),
    });
    globalThis.fetch = async () =>
      new Response("<!doctype html><html><body>Forbidden</body></html>", {
        status: 403,
        headers: { "content-type": "text/html; charset=UTF-8" },
      });
    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) =>
        err instanceof ApiError &&
        err.statusCode === 422 &&
        err.code === "EXTERNAL_WEB_PAGE"
    );

    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Aditi",
        lastName: "Sharma",
        resume: { url: "https://drive.google.com/file/d/abc/view" },
      }),
    });

    globalThis.fetch = async () =>
      new Response("<html><body>Sign in</body></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });

    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 422
    );

    globalThis.fetch = async () => {
      throw new TypeError("fetch failed");
    };

    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 502
    );

    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(
        "507f1f77bcf86cd799439012",
        { resumeUrl: "http://127.0.0.1:5000/secret.pdf" }
      ),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Aditi",
        lastName: "Sharma",
        resume: { url: "http://169.254.169.254/latest/meta-data/" },
      }),
    });

    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Aditi",
        lastName: "Sharma",
        resume: null,
      }),
    });

    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 404
    );
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    globalThis.fetch = originalFetch;
  }
});

test("candidateManagementController.updateStudent and getStudentResume handle responses", async () => {
  const originalUpdate = candidateManagementService.updateStudentProfile;
  const originalResumeStream = candidateManagementService.getStudentResumeStream;

  try {
    candidateManagementService.updateStudentProfile = async (id, body) => ({
      _id: id,
      firstName: body.firstName || "Updated",
    });

    let statusCode = null;
    let jsonPayload = null;
    const res = {
      status(code) { statusCode = code; return this; },
      json(data) { jsonPayload = data; return this; },
      redirect(url) { this.redirectUrl = url; return this; },
      setHeader() {},
    };

    await candidateManagementController.updateStudent(
      { params: { id: "c1" }, body: { firstName: "Neha" } },
      res,
      () => {}
    );
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonPayload.success, true);
    assert.strictEqual(jsonPayload.data.firstName, "Neha");

    candidateManagementService.getStudentResumeStream = async () => ({
      isExternal: true,
      url: "https://drive.google.com/resume",
    });
    await candidateManagementController.getStudentResume(
      { params: { id: "c1" } },
      res,
      () => {}
    );
    assert.strictEqual(res.redirectUrl, "https://drive.google.com/resume");
  } finally {
    candidateManagementService.updateStudentProfile = originalUpdate;
    candidateManagementService.getStudentResumeStream = originalResumeStream;
  }
});

test("candidateManagementController.getStudentResume pipes streams and handles stream/controller errors", async () => {
  const originalUpdate = candidateManagementService.updateStudentProfile;
  const originalResumeStream = candidateManagementService.getStudentResumeStream;

  try {
    // 1. Stream piping success
    const sourceStream = Readable.from([Buffer.from("%PDF-1.4")]);
    const sink = new PassThrough();
    const headers = {};
    sink.setHeader = (k, v) => {
      headers[k] = v;
    };
    sink.headersSent = false;

    candidateManagementService.getStudentResumeStream = async () => ({
      isExternal: false,
      stream: sourceStream,
      contentType: "application/pdf",
      disposition: "inline",
      fileName: "Aditi_Resume.pdf",
    });

    await candidateManagementController.getStudentResume(
      { params: { id: "c1" } },
      sink,
      () => {}
    );
    await new Promise((resolve) => sink.on("finish", resolve));
    assert.strictEqual(headers["Content-Type"], "application/pdf");
    assert.strictEqual(headers["Content-Disposition"], 'inline; filename="Aditi_Resume.pdf"');
    assert.strictEqual(headers["Cache-Control"], "private, no-store");

    // 2. Stream error before headersSent -> forwards to next()
    const emitterBeforeHeaders = new EventEmitter();
    emitterBeforeHeaders.pipe = () => emitterBeforeHeaders;
    let nextErr = null;
    candidateManagementService.getStudentResumeStream = async () => ({
      isExternal: false,
      stream: emitterBeforeHeaders,
      contentType: "application/pdf",
      disposition: "inline",
      fileName: "Aditi_Resume.pdf",
    });
    const resBeforeHeaders = {
      headersSent: false,
      setHeader() {},
      destroy() {},
    };
    await candidateManagementController.getStudentResume(
      { params: { id: "c1" } },
      resBeforeHeaders,
      (err) => { nextErr = err; }
    );
    emitterBeforeHeaders.emit("error", new Error("stream read failed"));
    assert.strictEqual(nextErr.message, "stream read failed");

    // 3. Stream error after headersSent -> destroys response
    const emitterAfterHeaders = new EventEmitter();
    emitterAfterHeaders.pipe = () => emitterAfterHeaders;
    let destroyedErr = null;
    candidateManagementService.getStudentResumeStream = async () => ({
      isExternal: false,
      stream: emitterAfterHeaders,
      contentType: "application/pdf",
      disposition: "inline",
      fileName: "Aditi_Resume.pdf",
    });
    const resAfterHeaders = {
      headersSent: true,
      setHeader() {},
      destroy(err) { destroyedErr = err; },
    };
    await candidateManagementController.getStudentResume(
      { params: { id: "c1" } },
      resAfterHeaders,
      () => {}
    );
    emitterAfterHeaders.emit("error", new Error("late stream error"));
    assert.strictEqual(destroyedErr.message, "late stream error");

    // 4. Controller catch blocks for getStudentResume and updateStudent
    candidateManagementService.getStudentResumeStream = async () => {
      throw new ApiError(404, "Missing resume");
    };
    let caughtResumeErr = null;
    await candidateManagementController.getStudentResume(
      { params: { id: "c1" } },
      resBeforeHeaders,
      (err) => { caughtResumeErr = err; }
    );
    assert.strictEqual(caughtResumeErr.statusCode, 404);

    candidateManagementService.updateStudentProfile = async () => {
      throw new ApiError(400, "Invalid update");
    };
    let caughtUpdateErr = null;
    await candidateManagementController.updateStudent(
      { params: { id: "c1" }, body: {} },
      resBeforeHeaders,
      (err) => { caughtUpdateErr = err; }
    );
    assert.strictEqual(caughtUpdateErr.statusCode, 400);
  } finally {
    candidateManagementService.updateStudentProfile = originalUpdate;
    candidateManagementService.getStudentResumeStream = originalResumeStream;
  }
});

test("candidateManagementService.updateStudentProfile handles direct names, invalid flags, and SSRF host variants", async () => {
  const originalFindById = Candidate.findById;
  const originalApplicationFind = Application.find;
  const originalUserFindById = User.findById;
  const originalCareerGuidanceFindOne = CareerGuidance.findOne;
  const originalInternshipEnrollmentFindOne = InternshipEnrollment.findOne;
  const originalPaymentFind = Payment.find;

  const mockCandidateDoc = {
    _id: "507f1f77bcf86cd799439020",
    userId: "507f1f77bcf86cd799439021",
    firstName: "Old",
    lastName: "Name",
    personal: {},
    academics: {},
    experience: {},
    preferences: { openToWork: true },
    resume: { url: "https://res.cloudinary.com/demo/image/upload/v1/cv.pdf" },
    async save() {},
    toObject() {
      return {
        _id: this._id,
        userId: { _id: this.userId, email: "old@example.com" },
        firstName: this.firstName,
        lastName: this.lastName,
        personal: this.personal,
        academics: this.academics,
        experience: this.experience,
        preferences: this.preferences,
        resume: this.resume,
      };
    },
  };

  try {
    Candidate.findById = () => ({
      populate: async () => mockCandidateDoc,
      then: (resolve) => Promise.resolve(mockCandidateDoc).then(resolve),
    });
    User.findById = async () => ({ _id: mockCandidateDoc.userId, email: "old@example.com" });
    Application.find = () => ({
      sort() {
        return this;
      },
      populate() {
        return this;
      },
      lean: async () => [],
    });
    CareerGuidance.findOne = () => ({ lean: async () => null });
    InternshipEnrollment.findOne = () => ({ lean: async () => null });
    Payment.find = () => ({ sort: () => ({ lean: async () => [] }) });

    const updated = await candidateManagementService.updateStudentProfile(
      mockCandidateDoc._id,
      {
        firstName: "Karan",
        lastName: "Mehta",
        openToWork: "maybe",
        resumeUrl: "https://cdn.example.com/resumes/karan.pdf",
      }
    );
    assert.strictEqual(updated.firstName, "Karan");
    assert.strictEqual(updated.lastName, "Mehta");
    assert.strictEqual(updated.preferences.openToWork, true);

    for (const supportedUrl of [
      "https://drive.google.com/file/d/abc123def456/view",
      "https://docs.google.com/document/d/doc123def456/edit",
    ]) {
      const linkUpdated = await candidateManagementService.updateStudentProfile(
        mockCandidateDoc._id,
        { resumeUrl: supportedUrl }
      );
      assert.strictEqual(linkUpdated.resume.url, supportedUrl);
    }

    const invalidResumeUrls = [
      "not-a-valid-url",
      "http://localhost:3000/resume.pdf",
      "http://internal.local/resume.pdf",
      "http://192.168.1.50/resume.pdf",
      "http://[::1]/resume.pdf",
      "http://[fe80::1]/resume.pdf",
      "http://[::ffff:127.0.0.1]/resume.pdf",
      "http://[::ffff:7f00:0001]/resume.pdf",
      "https://user:pass@example.com/resume.pdf",
    ];
    for (const badUrl of invalidResumeUrls) {
      await assert.rejects(
        () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { resumeUrl: badUrl }),
        (err) => err instanceof ApiError && err.statusCode === 400
      );
    }
  } finally {
    Candidate.findById = originalFindById;
    Application.find = originalApplicationFind;
    User.findById = originalUserFindById;
    CareerGuidance.findOne = originalCareerGuidanceFindOne;
    InternshipEnrollment.findOne = originalInternshipEnrollmentFindOne;
    Payment.find = originalPaymentFind;
  }
});

test("candidateManagementService.getStudentResumeStream handles redirects, file formats, size limits, and Cloudinary assets", async () => {
  const originalFindById = Candidate.findById;
  const originalFetch = globalThis.fetch;
  const originalPrivateDownloadUrl = cloudinary.utils.private_download_url;
  const originalCloudName = env.CLOUDINARY_CLOUD_NAME;

  try {
    // 1. Non-Drive DOCX via octet-stream + Content-Disposition
    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Riya",
        lastName: "Verma",
        resume: { url: "https://cdn.example.com/files/download?id=42" },
      }),
    });
    globalThis.fetch = async () =>
      new Response("DOCX", {
        status: 200,
        headers: {
          "content-type": "application/octet-stream",
          "content-disposition": 'attachment; filename="Riya_CV.docx"',
        },
      });
    const docxResult = await candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012");
    assert.strictEqual(
      docxResult.contentType,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    assert.strictEqual(docxResult.disposition, "attachment");
    assert.strictEqual(docxResult.fileName, "Riya_Verma_Resume.docx");

    // 2. Non-Drive .doc extension via URL
    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Riya",
        lastName: "Verma",
        resume: { url: "https://cdn.example.com/files/resume.doc" },
      }),
    });
    globalThis.fetch = async () =>
      new Response("DOC", {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
      });
    const docResult = await candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012");
    assert.strictEqual(docResult.contentType, "application/msword");
    assert.strictEqual(docResult.disposition, "attachment");
    assert.strictEqual(docResult.fileName, "Riya_Verma_Resume.doc");

    // 3. Valid external 302 redirect followed cleanly
    let fetchCount = 0;
    globalThis.fetch = async (url) => {
      fetchCount += 1;
      if (fetchCount === 1) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://files.example.com/final.pdf" },
        });
      }
      assert.strictEqual(url, "https://files.example.com/final.pdf");
      return new Response("%PDF-1.4", {
        status: 200,
        headers: { "content-type": "application/pdf" },
      });
    };
    const redirected = await candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012");
    assert.strictEqual(redirected.disposition, "inline");
    assert.strictEqual(fetchCount, 2);

    // 4. Redirect to private IP blocked (SSRF)
    globalThis.fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/secret.pdf" },
      });
    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    // 5. Redirect without location -> 502
    globalThis.fetch = async () => new Response(null, { status: 302 });
    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 502
    );

    // 6. Oversized content-length -> 413
    globalThis.fetch = async () =>
      new Response("too big", {
        status: 200,
        headers: { "content-length": String(25 * 1024 * 1024) },
      });
    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 413
    );

    // 7. External 404 and 500 responses
    globalThis.fetch = async () => new Response("Not Found", { status: 404 });
    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 404
    );

    globalThis.fetch = async () => new Response("Error", { status: 500 });
    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 502
    );

    // 8. Non-Drive HTML response -> 422
    globalThis.fetch = async () =>
      new Response("<html>Web page</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    await assert.rejects(
      () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
      (err) => err instanceof ApiError && err.statusCode === 422
    );

    // 9. Cloudinary URL handling (raw & image)
    const cloudName = env.CLOUDINARY_CLOUD_NAME || "demo";
    Candidate.findById = () => ({
      select: async () => ({
        firstName: "Riya",
        lastName: "Verma",
        resume: { url: `https://res.cloudinary.com/${cloudName}/raw/upload/v123/resumes/riya_cv.pdf` },
      }),
    });

    if (!isCloudinaryConfigured) {
      await assert.rejects(
        () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
        (err) => err instanceof ApiError && err.statusCode === 503
      );
    } else {
      cloudinary.utils.private_download_url = () =>
        `https://res.cloudinary.com/${cloudName}/raw/upload/signed/riya_cv.pdf`;
      globalThis.fetch = async () =>
        new Response("%PDF-1.4", {
          status: 200,
          headers: { "content-type": "application/octet-stream" },
        });
      const cloudResult = await candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012");
      assert.strictEqual(cloudResult.contentType, "application/pdf");
      assert.strictEqual(cloudResult.disposition, "inline");

      globalThis.fetch = async () => new Response("Missing", { status: 404 });
      await assert.rejects(
        () => candidateManagementService.getStudentResumeStream("507f1f77bcf86cd799439012"),
        (err) => err instanceof ApiError && err.statusCode === 404
      );
    }
  } finally {
    Candidate.findById = originalFindById;
    globalThis.fetch = originalFetch;
    cloudinary.utils.private_download_url = originalPrivateDownloadUrl;
    env.CLOUDINARY_CLOUD_NAME = originalCloudName;
  }
});

test("candidateManagementRepository.getStudentAnalytics sorts latest 12 months in IST and includes daily facet", async () => {
  const originalAggregate = Candidate.aggregate;
  try {
    let capturedPipeline = null;
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [
        {
          registrationsByMonth: [{ _id: "2026-11", count: 24 }],
          registrationsByDay: [{ _id: "2026-11-30", count: 5 }],
        },
      ];
    };

    const analytics = await candidateManagementRepository.getStudentAnalytics({});
    const facet = capturedPipeline.find((stage) => stage.$facet).$facet;
    assert.ok(Array.isArray(facet.registrationsByMonth));
    assert.ok(Array.isArray(facet.registrationsByDay));
    assert.strictEqual(facet.registrationsByMonth[0].$match.createdAt.$type, "date");
    assert.strictEqual(
      facet.registrationsByMonth[1].$group._id.$dateToString.timezone,
      "Asia/Kolkata"
    );
    assert.deepStrictEqual(facet.registrationsByMonth[2], { $sort: { _id: -1 } });
    assert.deepStrictEqual(facet.registrationsByMonth[3], { $limit: 12 });
    assert.deepStrictEqual(facet.registrationsByMonth[4], { $sort: { _id: 1 } });
    assert.strictEqual(analytics.registrationsByDay[0]._id, "2026-11-30");
  } finally {
    Candidate.aggregate = originalAggregate;
  }
});

test("candidateManagementService.getStudentAnalytics fills all 12 months for all/this_year and all days for this_week/this_month", async () => {
  const originalGetAnalytics = candidateManagementRepository.getStudentAnalytics;
  const fixedNow = new Date("2026-12-04T09:00:00.000Z"); // 2026-12-04 14:30 IST
  try {
    candidateManagementRepository.getStudentAnalytics = async () => ({
      registrationsByMonth: [
        { _id: null, count: 99 },
        { _id: "2026-03", count: 7 },
        { _id: "2026-11", count: 24 },
        { _id: "2026-12", count: 12 },
      ],
      registrationsByDay: [
        { _id: "2026-12-01", count: 4 },
        { _id: "2026-12-04", count: 8 },
      ],
      degreeDistribution: [],
      stateDistribution: [],
      profileCompletion: [],
      experienceBreakdown: [],
    });

    const allAnalytics = await candidateManagementService.getStudentAnalytics({
      period: "all",
      now: fixedNow,
    });
    assert.strictEqual(allAnalytics.registrationsByMonth.length, 12);
    assert.strictEqual(allAnalytics.registrationsByMonth[0]._id, "2026-01");
    assert.strictEqual(allAnalytics.registrationsByMonth[0].count, 0);
    assert.strictEqual(allAnalytics.registrationsByMonth[2]._id, "2026-03");
    assert.strictEqual(allAnalytics.registrationsByMonth[2].count, 7);
    assert.strictEqual(allAnalytics.registrationsByMonth[10]._id, "2026-11");
    assert.strictEqual(allAnalytics.registrationsByMonth[10].count, 24);
    assert.strictEqual(allAnalytics.registrationsByMonth[11]._id, "2026-12");
    assert.strictEqual(allAnalytics.registrationsByMonth[11].count, 12);

    const yearAnalytics = await candidateManagementService.getStudentAnalytics({
      period: "this_year",
      now: fixedNow,
    });
    assert.strictEqual(yearAnalytics.registrationsByMonth.length, 12);
    assert.strictEqual(yearAnalytics.registrationsByMonth[0]._id, "2026-01");
    assert.strictEqual(yearAnalytics.registrationsByMonth[11]._id, "2026-12");
    assert.strictEqual(yearAnalytics.registrationsByMonth[11].count, 12);

    const weekAnalytics = await candidateManagementService.getStudentAnalytics({
      period: "this_week",
      now: fixedNow,
    });
    assert.strictEqual(weekAnalytics.registrationsByDay.length, 7);
    assert.strictEqual(weekAnalytics.registrationsByDay[0]._id, "2026-11-30");
    assert.strictEqual(weekAnalytics.registrationsByDay[1]._id, "2026-12-01");
    assert.strictEqual(weekAnalytics.registrationsByDay[1].count, 4);
    assert.strictEqual(weekAnalytics.registrationsByDay[4]._id, "2026-12-04");
    assert.strictEqual(weekAnalytics.registrationsByDay[4].count, 8);
    assert.strictEqual(weekAnalytics.registrationsByDay[6]._id, "2026-12-06");

    const monthAnalytics = await candidateManagementService.getStudentAnalytics({
      period: "this_month",
      now: fixedNow,
    });
    assert.strictEqual(monthAnalytics.registrationsByDay.length, 31);
    assert.strictEqual(monthAnalytics.registrationsByDay[0]._id, "2026-12-01");
    assert.strictEqual(monthAnalytics.registrationsByDay[0].count, 4);
    assert.strictEqual(monthAnalytics.registrationsByDay[3]._id, "2026-12-04");
    assert.strictEqual(monthAnalytics.registrationsByDay[3].count, 8);
    assert.strictEqual(monthAnalytics.registrationsByDay[30]._id, "2026-12-31");
    assert.strictEqual(monthAnalytics.registrationsByDay[30].count, 0);
  } finally {
    candidateManagementRepository.getStudentAnalytics = originalGetAnalytics;
  }
});

test("candidateManagementService.getStudentPaymentHistory returns only successful candidate payments with normalized fields", async () => {
  const originalFindById = Candidate.findById;
  const paymentRepository = (await import("../src/modules/payment/repositories/payment.repository.js")).default;
  const { PAYMENT_MODULES, PAYMENT_STATUSES } = await import("../src/modules/payment/models/payment.model.js");
  const originalFindPayments = paymentRepository.findSuccessfulPaymentsByCandidate;

  try {
    const candidateId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const referenceId = new mongoose.Types.ObjectId();

    Candidate.findById = () => ({
      select: async () => ({ _id: candidateId, userId }),
    });

    let capturedQuery = null;
    paymentRepository.findSuccessfulPaymentsByCandidate = async (query) => {
      capturedQuery = query;
      return [
        {
          _id: new mongoose.Types.ObjectId(),
          userId,
          moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
          referenceId,
          amount: 999,
          currency: "INR",
          paymentStatus: PAYMENT_STATUSES.SUCCESS,
          razorpayOrderId: "order_test_1",
          razorpayPaymentId: "pay_test_1",
          transactionId: "TXN-REAL-1",
          paymentDate: new Date("2026-09-10T10:00:00.000Z"),
          createdAt: new Date("2026-09-10T09:00:00.000Z"),
        },
      ];
    };

    const history = await candidateManagementService.getStudentPaymentHistory(candidateId.toString());

    assert.strictEqual(capturedQuery.userId.toString(), userId.toString());
    assert.strictEqual(capturedQuery.candidateId.toString(), candidateId.toString());
    assert.ok(capturedQuery.moduleTypes.includes(PAYMENT_MODULES.CORPORATE_LAUNCHPAD));
    assert.ok(capturedQuery.moduleTypes.includes(PAYMENT_MODULES.INTERNSHIP_PROGRAM));

    assert.strictEqual(history.length, 1);
    assert.strictEqual(history[0].transactionId, "TXN-REAL-1");
    assert.strictEqual(history[0].serviceName, "Career Support");
    assert.strictEqual(history[0].formattedAmount, "\u20B9999");
    assert.strictEqual(history[0].paymentStatus, "Success");
    assert.strictEqual(history[0].rawStatus, PAYMENT_STATUSES.SUCCESS);
    assert.ok(history[0].paymentDate);
  } finally {
    Candidate.findById = originalFindById;
    paymentRepository.findSuccessfulPaymentsByCandidate = originalFindPayments;
  }
});

test("paymentRepository.findSuccessfulPaymentsByCandidate queries only SUCCESS payments for the candidate", async () => {
  const Payment = (await import("../src/modules/payment/models/payment.model.js")).default;
  const { PAYMENT_MODULES, PAYMENT_STATUSES } = await import("../src/modules/payment/models/payment.model.js");
  const paymentRepository = (await import("../src/modules/payment/repositories/payment.repository.js")).default;
  const originalFind = Payment.find;

  try {
    const userId = new mongoose.Types.ObjectId();
    const candidateId = new mongoose.Types.ObjectId();
    let capturedQuery = null;

    Payment.find = (query) => {
      capturedQuery = query;
      return {
        sort: () => ({
          lean: async () => [],
        }),
      };
    };

    const rows = await paymentRepository.findSuccessfulPaymentsByCandidate({
      userId,
      candidateId,
      moduleTypes: [PAYMENT_MODULES.CORPORATE_LAUNCHPAD, PAYMENT_MODULES.INTERNSHIP_PROGRAM],
    });

    assert.deepStrictEqual(rows, []);
    assert.strictEqual(capturedQuery.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.ok(Array.isArray(capturedQuery.$or));
    assert.strictEqual(capturedQuery.$or.length, 2);
    assert.strictEqual(capturedQuery.$or[0].userId.toString(), userId.toString());
    assert.strictEqual(capturedQuery.$or[1].referenceId.toString(), candidateId.toString());
    assert.ok(capturedQuery.$or[1].moduleType.$in.includes(PAYMENT_MODULES.CORPORATE_LAUNCHPAD));
  } finally {
    Payment.find = originalFind;
  }
});

test("candidateManagementService.getStudentProgramEnrollments maps candidate-specific program data", async () => {
  const originalFindById = Candidate.findById;
  const paymentRepository = (await import("../src/modules/payment/repositories/payment.repository.js")).default;
  const originalFindUserPayments = paymentRepository.findSuccessfulPaymentsByUserAndModules;
  const originalFindCareer = candidateManagementRepository.findCareerGuidanceEnrollment;
  const originalFindInternship = candidateManagementRepository.findInternshipEnrollment;
  const originalFindLaunchpad = candidateManagementRepository.findLaunchpadEnrollment;

  try {
    const candidateId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const now = new Date();
    Candidate.findById = () => ({
      select: async () => ({ _id: candidateId, userId }),
    });

    candidateManagementRepository.findCareerGuidanceEnrollment = async (id) => {
      assert.strictEqual(String(id), String(candidateId));
      return {
        _id: new mongoose.Types.ObjectId(),
        candidateId,
        paymentStatus: "SUCCESS",
        planId: "threeMonths",
        planName: "3 Months Career Support",
        planPrice: 999,
        paymentDate: now,
        razorpayPaymentId: "pay_career_1",
      };
    };
    candidateManagementRepository.findInternshipEnrollment = async () => ({
      _id: new mongoose.Types.ObjectId(),
      candidateId,
      status: "ONGOING",
      createdAt: now,
      applicationId: {
        internshipProgramSelection: { preferredDomain: "Web Development" },
      },
    });
    candidateManagementRepository.findLaunchpadEnrollment = async () => ({
      _id: new mongoose.Types.ObjectId(),
      candidateId,
      status: "ONGOING",
      createdAt: now,
      applicationId: { selectedProfile: "SDE" },
      payments: [
        {
          amount: 5000,
          isOffline: true,
          verification: "Verified - Receipt confirmed",
          reference: "CASH-1",
        },
        {
          amount: 1000,
          isOffline: false,
          verification: "Verified - Receipt confirmed",
          reference: "pay_launchpad_1",
        },
      ],
    });
    paymentRepository.findSuccessfulPaymentsByUserAndModules = async ({ moduleTypes }) => {
      if (moduleTypes.includes("InternshipProgram")) {
        return [{ amount: 15000, transactionId: "TXN-INTERN-1" }];
      }
      return [
        { amount: 1000, razorpayPaymentId: "pay_launchpad_1" },
        { amount: 2000, razorpayPaymentId: "pay_launchpad_2" },
      ];
    };

    const enrollments = await candidateManagementService.getStudentProgramEnrollments(
      candidateId.toString()
    );

    assert.strictEqual(enrollments.length, 3);
    const career = enrollments.find((item) => item.type === "CAREER_SUPPORT");
    const internship = enrollments.find((item) => item.type === "INTERNSHIP_PROGRAM");
    const launchpad = enrollments.find((item) => item.type === "CORPORATE_LAUNCHPAD");
    assert.strictEqual(career.rawStatus, "ACTIVE");
    assert.strictEqual(career.formattedAmountPaid, "\u20B9999");
    assert.strictEqual(internship.status, "In Progress");
    assert.strictEqual(internship.planName, "Web Development");
    assert.strictEqual(internship.formattedAmountPaid, "\u20B915,000");
    assert.strictEqual(launchpad.status, "In Progress");
    assert.strictEqual(launchpad.planName, "SDE");
    assert.strictEqual(launchpad.amountPaid, 8000);
    assert.strictEqual(launchpad.formattedAmountPaid, "\u20B98,000");
  } finally {
    Candidate.findById = originalFindById;
    paymentRepository.findSuccessfulPaymentsByUserAndModules = originalFindUserPayments;
    candidateManagementRepository.findCareerGuidanceEnrollment = originalFindCareer;
    candidateManagementRepository.findInternshipEnrollment = originalFindInternship;
    candidateManagementRepository.findLaunchpadEnrollment = originalFindLaunchpad;
  }
});

test("candidateManagementService.getStudentPaidServices returns paid application services and Career Support activities", async () => {
  const originalFindById = Candidate.findById;
  const paymentRepository = (await import("../src/modules/payment/repositories/payment.repository.js")).default;
  const originalFindUserPayments = paymentRepository.findSuccessfulPaymentsByUserAndModules;
  const originalFindCareer = candidateManagementRepository.findCareerGuidanceEnrollment;

  try {
    const candidateId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    Candidate.findById = () => ({
      select: async () => ({ _id: candidateId, userId }),
    });

    let capturedQuery = null;
    paymentRepository.findSuccessfulPaymentsByUserAndModules = async (query) => {
      capturedQuery = query;
      return [
        {
          _id: new mongoose.Types.ObjectId(),
          moduleType: "Job",
          referenceId: new mongoose.Types.ObjectId(),
          amount: 1299,
          transactionId: "TXN-JOB-1",
          selectedProfile: "Amazon Software Developer Intern",
          paymentDate: new Date("2026-09-10T10:00:00.000Z"),
          createdAt: new Date("2026-09-10T09:00:00.000Z"),
        },
      ];
    };
    candidateManagementRepository.findCareerGuidanceEnrollment = async () => ({
      _id: new mongoose.Types.ObjectId(),
      paymentDate: new Date("2026-09-01T10:00:00.000Z"),
      tickets: [
        {
          ticketId: "ticket-1",
          topic: "Resume Review",
          status: "Completed",
          summary: "Reviewed resume and ATS compatibility.",
          completedAt: new Date("2026-09-12T10:00:00.000Z"),
        },
      ],
    });

    const paidServices = await candidateManagementService.getStudentPaidServices(
      candidateId.toString()
    );

    assert.deepStrictEqual(capturedQuery.moduleTypes, ["Job", "Internship", "PremiumOpportunity"]);
    assert.strictEqual(capturedQuery.userId.toString(), userId.toString());
    assert.strictEqual(paidServices.length, 2);
    const service = paidServices.find((item) => item.kind === "PAYMENT");
    const activity = paidServices.find((item) => item.kind === "ACTIVITY");
    assert.strictEqual(service.title, "Premium Opportunities");
    assert.strictEqual(service.transactionId, "TXN-JOB-1");
    assert.strictEqual(service.formattedAmount, "\u20B91,299");
    assert.strictEqual(service.status, "Paid");
    assert.strictEqual(activity.title, "Resume Review");
    assert.strictEqual(activity.status, "Completed");
    assert.strictEqual(activity.formattedAmount, null);
  } finally {
    Candidate.findById = originalFindById;
    paymentRepository.findSuccessfulPaymentsByUserAndModules = originalFindUserPayments;
    candidateManagementRepository.findCareerGuidanceEnrollment = originalFindCareer;
  }
});

test("paymentRepository.findSuccessfulPaymentsByUserAndModules filters only the requested user modules and SUCCESS", async () => {
  const Payment = (await import("../src/modules/payment/models/payment.model.js")).default;
  const { PAYMENT_MODULES, PAYMENT_STATUSES } = await import("../src/modules/payment/models/payment.model.js");
  const paymentRepository = (await import("../src/modules/payment/repositories/payment.repository.js")).default;
  const originalFind = Payment.find;

  try {
    const userId = new mongoose.Types.ObjectId();
    let capturedQuery = null;

    Payment.find = (query) => {
      capturedQuery = query;
      return {
        sort: () => ({
          lean: async () => [],
        }),
      };
    };

    const rows = await paymentRepository.findSuccessfulPaymentsByUserAndModules({
      userId,
      moduleTypes: [
        PAYMENT_MODULES.JOB,
        PAYMENT_MODULES.INTERNSHIP,
        PAYMENT_MODULES.PREMIUM_OPPORTUNITY,
      ],
    });

    assert.deepStrictEqual(rows, []);
    assert.strictEqual(capturedQuery.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.strictEqual(capturedQuery.userId.toString(), userId.toString());
    assert.deepStrictEqual(capturedQuery.moduleType.$in, [
      PAYMENT_MODULES.JOB,
      PAYMENT_MODULES.INTERNSHIP,
      PAYMENT_MODULES.PREMIUM_OPPORTUNITY,
    ]);
  } finally {
    Payment.find = originalFind;
  }
});

test("candidateManagementService.getStudents supports large page sizes and fewer records than the limit", async () => {
  const originalGetStudents = candidateManagementRepository.getStudents;
  try {
    const TOTAL = 80;
    const allRecords = Array.from({ length: TOTAL }, (_, index) => ({
      candidateId: `c${index + 1}`,
    }));
    let capturedParams = null;

    candidateManagementRepository.getStudents = async ({ page, limit }) => {
      capturedParams = { page, limit };
      const start = (page - 1) * limit;
      return {
        students: allRecords.slice(start, start + limit),
        total: TOTAL,
      };
    };

    for (const selectedLimit of [50, 100, 200, 500, 1000]) {
      const res = await candidateManagementService.getStudents({
        page: 1,
        limit: selectedLimit,
      });
      assert.strictEqual(capturedParams.limit, selectedLimit);
      assert.strictEqual(res.pagination.limit, selectedLimit);
      assert.strictEqual(res.pagination.total, TOTAL);
      assert.strictEqual(res.students.length, Math.min(selectedLimit, TOTAL));
      assert.strictEqual(res.pagination.totalPages, Math.ceil(TOTAL / selectedLimit));
    }

    const stringLimitRes = await candidateManagementService.getStudents({
      page: 1,
      limit: "500",
    });
    assert.strictEqual(stringLimitRes.pagination.limit, 500);
    assert.strictEqual(stringLimitRes.students.length, TOTAL);

    const secondPage = await candidateManagementService.getStudents({
      page: 2,
      limit: 50,
    });
    assert.strictEqual(capturedParams.page, 2);
    assert.strictEqual(capturedParams.limit, 50);
    assert.strictEqual(secondPage.students.length, 30);
    assert.strictEqual(secondPage.pagination.hasPreviousPage, true);
    assert.strictEqual(secondPage.pagination.hasNextPage, false);
  } finally {
    candidateManagementRepository.getStudents = originalGetStudents;
  }
});

test("formatApplicationCode validates year and sequence bounds", () => {
  assert.strictEqual(formatApplicationCode(2026, 1), "APP-26-01");
  assert.strictEqual(formatApplicationCode(2026, 99), "APP-26-99");
  assert.strictEqual(formatApplicationCode(2026, 100), "APP-26-100");
  assert.throws(() => formatApplicationCode(999, 1), RangeError);
  assert.throws(() => formatApplicationCode(2026, 0), RangeError);
});

test("application creation backfills legacy records and assigns unique yearly codes", async () => {
  const originalApplicationFind = Application.find;
  const originalApplicationUpdateOne = Application.updateOne;
  const originalApplicationCreate = Application.create;
  const originalCounterFindOne = ApplicationCounter.findOne;
  const originalCounterUpdateOne = ApplicationCounter.updateOne;
  const originalCounterFindOneAndUpdate = ApplicationCounter.findOneAndUpdate;
  const legacyApplications = [
    {
      _id: "legacy-application-1",
      appliedAt: new Date("2026-01-15T10:00:00.000Z"),
      createdAt: new Date("2026-01-15T10:00:00.000Z"),
    },
    {
      _id: "legacy-application-2",
      appliedAt: new Date("2026-04-15T10:00:00.000Z"),
      createdAt: new Date("2026-04-15T10:00:00.000Z"),
    },
    {
      _id: "legacy-application-3",
      applicationCode: "APP-2026-00007",
      appliedAt: new Date("2026-07-15T10:00:00.000Z"),
      createdAt: new Date("2026-07-15T10:00:00.000Z"),
    },
  ];
  const counters = new Map();
  let backfillCompleted = false;
  let createdApplication;

  resetApplicationCodeBackfillForTests();

  try {
    Application.find = () => ({
      select() {
        return this;
      },
      sort() {
        return this;
      },
      lean: async () => legacyApplications,
    });
    Application.updateOne = async (filter, update) => {
      const application = legacyApplications.find(
        (record) => record._id === filter._id,
      );
      if (!application) {
        return { modifiedCount: 0 };
      }
      if (
        filter.applicationCode !== undefined &&
        application.applicationCode !== filter.applicationCode
      ) {
        return { modifiedCount: 0 };
      }
      if (filter.$or && application.applicationCode) {
        return { modifiedCount: 0 };
      }

      application.applicationCode = update.$set.applicationCode;
      return { modifiedCount: 1 };
    };
    Application.create = async (data) => {
      createdApplication = data;
      return { _id: "new-application", ...data };
    };
    ApplicationCounter.findOne = (filter) => ({
      lean: async () =>
        filter.key === "application_code_backfill_v2" && backfillCompleted
          ? { sequence: 1 }
          : filter.key === "application_code_2026"
            ? { sequence: 7 }
          : null,
    });
    ApplicationCounter.updateOne = async (filter, update) => {
      if (filter.key === "application_code_backfill_v2") {
        backfillCompleted = true;
      } else if (update.$max) {
        counters.set(
          filter.key,
          Math.max(counters.get(filter.key) || 0, update.$max.sequence),
        );
      }
      return { acknowledged: true };
    };
    ApplicationCounter.findOneAndUpdate = async (filter) => {
      const sequence = (counters.get(filter.key) || 0) + 1;
      counters.set(filter.key, sequence);
      return { sequence };
    };

    await applicationRepository.createApplication({
      applicationCode: "CLIENT-PROVIDED-VALUE",
      appliedAt: new Date("2026-10-28T10:00:00.000Z"),
    });

    assert.deepStrictEqual(
      legacyApplications.map((application) => application.applicationCode),
      ["APP-26-08", "APP-26-09", "APP-26-07"],
    );
    assert.strictEqual(createdApplication.applicationCode, "APP-26-10");

    const additionalCodes = await Promise.all(
      Array.from({ length: 5 }, () =>
        generateApplicationCode(new Date("2026-10-29T10:00:00.000Z")),
      ),
    );
    assert.deepStrictEqual(additionalCodes, [
      "APP-26-11",
      "APP-26-12",
      "APP-26-13",
      "APP-26-14",
      "APP-26-15",
    ]);
    assert.strictEqual(
      await generateApplicationCode(new Date("2027-01-01T00:00:00.000Z")),
      "APP-27-01",
    );
    assert.strictEqual(
      new Set([
        ...additionalCodes,
        createdApplication.applicationCode,
        legacyApplications[2].applicationCode,
      ]).size,
      7,
    );
  } finally {
    Application.find = originalApplicationFind;
    Application.updateOne = originalApplicationUpdateOne;
    Application.create = originalApplicationCreate;
    ApplicationCounter.findOne = originalCounterFindOne;
    ApplicationCounter.updateOne = originalCounterUpdateOne;
    ApplicationCounter.findOneAndUpdate = originalCounterFindOneAndUpdate;
    resetApplicationCodeBackfillForTests();
  }
});
test("candidateManagementRepository maps totalExp from computedTotalExp and builds normalized totalExp filter conditions", async () => {
  const originalAggregate = Candidate.aggregate;
  try {
    let capturedPipeline = null;
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [{ students: [], total: [{ count: 0 }] }];
    };

    await candidateManagementRepository.getStudents({
      totalExp: "2-3 yrs",
      page: 1,
      limit: 10,
    });

    const addFieldsStage = capturedPipeline.find((stage) => stage.$addFields);
    assert.ok(addFieldsStage.$addFields.computedTotalExp);
    const projectStage = capturedPipeline.find((stage) => stage.$project);
    assert.strictEqual(projectStage.$project.totalExp, "$computedTotalExp");

    const matchStage = capturedPipeline.find(
      (stage) => stage.$match && Array.isArray(stage.$match.$and)
    );
    const expCondition = matchStage.$match.$and.find((cond) => cond.computedTotalExp);
    assert.ok(expCondition);
    assert.ok(expCondition.computedTotalExp.$regex instanceof RegExp);
    assert.ok(expCondition.computedTotalExp.$regex.test("2-3 yrs"));
    assert.ok(expCondition.computedTotalExp.$regex.test("2–3 Years"));
    assert.ok(expCondition.computedTotalExp.$regex.test("2 years"));
    assert.strictEqual(expCondition.computedTotalExp.$regex.test("1–2 Years"), false);

    // Verify 1-2 yrs filter matches both onboarding ("1–2 Years") and short ("1-2 yrs") formats
    await candidateManagementRepository.getStudents({
      totalExp: "1-2 yrs",
      page: 1,
      limit: 10,
    });
    const oneToTwoMatch = capturedPipeline.find(
      (stage) => stage.$match && Array.isArray(stage.$match.$and)
    );
    const oneToTwoCond = oneToTwoMatch.$match.$and.find((cond) => cond.computedTotalExp);
    for (const valid of ["1-2 yrs", "1–2 Years", "1-2 Years", "1–2 yrs", "1 to 2 years", "1 year", "1.5 years", "2 years", "18 months", "24 months"]) {
      assert.ok(oneToTwoCond.computedTotalExp.$regex.test(valid), `Expected 1-2 yrs to match "${valid}"`);
    }
    for (const invalid of ["0-1 yrs", "0–1 Years", "6 months", "2.5 years", "2-3 yrs", "2–3 Years", "10+ Years", "1+ yrs", "Fresher", "College student"]) {
      assert.strictEqual(oneToTwoCond.computedTotalExp.$regex.test(invalid), false, `Expected 1-2 yrs NOT to match "${invalid}"`);
    }

    // Verify 3+ yrs matches 3+ yrs as well as 3–5 Years, 5–10 Years, and 10+ Years
    await candidateManagementRepository.getStudents({
      totalExp: "3+ yrs",
      page: 1,
      limit: 10,
    });
    const threePlusMatch = capturedPipeline.find(
      (stage) => stage.$match && Array.isArray(stage.$match.$and)
    );
    const threePlusCond = threePlusMatch.$match.$and.find((cond) => cond.computedTotalExp);
    for (const valid of ["3+ yrs", "3+ Years", "3–5 Years", "5–10 Years", "10+ Years", "4 years"]) {
      assert.ok(threePlusCond.computedTotalExp.$regex.test(valid), `Expected 3+ yrs to match "${valid}"`);
    }
    for (const invalid of ["0-1 yrs", "1–2 Years", "2–3 Years", "1+ yrs"]) {
      assert.strictEqual(threePlusCond.computedTotalExp.$regex.test(invalid), false, `Expected 3+ yrs NOT to match "${invalid}"`);
    }

    // Verify 1+ yrs filter matches both 1+ yrs and range buckets like 1–2 Years / 2-3 yrs / 3–5 Years / 10+ Years
    await candidateManagementRepository.getStudents({
      totalExp: "1+ yrs",
      page: 1,
      limit: 10,
    });
    const onePlusMatch = capturedPipeline.find(
      (stage) => stage.$match && Array.isArray(stage.$match.$and)
    );
    const onePlusCond = onePlusMatch.$match.$and.find((cond) => cond.computedTotalExp);
    for (const valid of ["1+ yrs", "1–2 Years", "2-3 yrs", "3–5 Years", "5–10 Years", "10+ Years"]) {
      assert.ok(onePlusCond.computedTotalExp.$regex.test(valid), `Expected 1+ yrs to match "${valid}"`);
    }
    assert.strictEqual(onePlusCond.computedTotalExp.$regex.test("0-1 yrs"), false);
    assert.strictEqual(onePlusCond.computedTotalExp.$regex.test("0–1 Years"), false);

    // Verify 0-1 yrs and resolvedWorkExperienceType treat 0-1 yrs & 0–1 Years consistently
    await candidateManagementRepository.getStudents({
      totalExp: "0-1 yrs",
      page: 1,
      limit: 10,
    });
    const zeroToOneMatch = capturedPipeline.find(
      (stage) => stage.$match && Array.isArray(stage.$match.$and)
    );
    const zeroToOneCond = zeroToOneMatch.$match.$and.find((cond) => cond.computedTotalExp);
    assert.ok(zeroToOneCond.computedTotalExp.$regex.test("0-1 yrs"));
    assert.ok(zeroToOneCond.computedTotalExp.$regex.test("0–1 Years"));
    assert.ok(zeroToOneCond.computedTotalExp.$regex.test("6 months"));
    assert.strictEqual(zeroToOneCond.computedTotalExp.$regex.test("1–2 Years"), false);
    assert.strictEqual(zeroToOneCond.computedTotalExp.$regex.test("Fresher"), false);

    const resolvedStage = capturedPipeline.find(
      (stage) => stage.$addFields && stage.$addFields.resolvedWorkExperienceType
    );
    const fresherBranch = resolvedStage.$addFields.resolvedWorkExperienceType.$switch.branches.find(
      (b) => b.then === "Fresher"
    );
    assert.strictEqual(fresherBranch.case.$in[1].includes("0-1 yrs"), false);

    // Verify all generated totalExp regexes avoid \uXXXX escapes (rejected by MongoDB PCRE2)
    for (const opt of ["0-1 yrs", "1-2 yrs", "1+ yrs", "2-3 yrs", "3+ yrs", "3-5 yrs", "5-10 yrs", "10+ yrs", "4–6 Years", "true", "false"]) {
      await candidateManagementRepository.getStudents({
        totalExp: opt,
        page: 1,
        limit: 10,
      });
      const serialized = JSON.stringify(capturedPipeline, (_k, v) =>
        v instanceof RegExp ? v.source : v
      );
      assert.strictEqual(/\\u[0-9a-f]{4}/i.test(serialized), false, `PCRE2-unsafe \\u escape found for "${opt}"`);
    }

    // Verify export uses the same computedTotalExp projection
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [];
    };
    await candidateManagementRepository.getStudentsForExport({ totalExp: "0-1 yrs" });
    const exportProject = capturedPipeline.find((stage) => stage.$project);
    assert.strictEqual(exportProject.$project.totalExp, "$computedTotalExp");
  } finally {
    Candidate.aggregate = originalAggregate;
  }
});

test("candidateManagementService syncs admin totalExp edits into experience.workingExperience/totalExperience and returns consistent detail profile", async () => {
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalUserFindById = User.findById;
  const originalCareerGuidanceFindOne = CareerGuidance.findOne;
  const originalInternshipEnrollmentFindOne = InternshipEnrollment.findOne;
  const originalPaymentFind = Payment.find;
  const originalApplicationFind = Application.find;

  const unsetCalls = [];
  const mockCandidateDoc = {
    _id: "507f1f77bcf86cd799439030",
    userId: "507f1f77bcf86cd799439031",
    firstName: "Meera",
    lastName: "Nair",
    personal: {},
    academics: {},
    experience: {
      hasInternshipExperience: false,
      internshipExperiences: [],
      hasFullTimeExperience: true,
      fullTimeExperiences: [],
      workingExperience: "1-2 yrs",
      totalExperience: "1-2 yrs",
    },
    preferences: {},
    resume: null,
    set(key, val, opts) {
      unsetCalls.push({ key, val, opts });
    },
    markModified() {},
    async save() {},
    toObject() {
      return {
        _id: this._id,
        userId: { _id: this.userId, email: "meera@example.com" },
        firstName: this.firstName,
        lastName: this.lastName,
        personal: this.personal,
        academics: this.academics,
        experience: this.experience,
        preferences: this.preferences,
        resume: this.resume,
      };
    },
  };

  try {
    Candidate.findById = () => ({
      populate: async () => mockCandidateDoc,
      then: (resolve) => Promise.resolve(mockCandidateDoc).then(resolve),
    });
    User.findById = async () => ({ _id: mockCandidateDoc.userId, email: "meera@example.com" });
    CareerGuidance.findOne = () => ({ lean: async () => null });
    InternshipEnrollment.findOne = () => ({ lean: async () => null });
    Payment.find = () => ({
      sort() {
        return this;
      },
      lean: async () => [],
    });
    Application.find = () => ({
      sort() {
        return this;
      },
      populate() {
        return this;
      },
      lean: async () => [],
    });

    const detailBefore = await candidateManagementService.getStudentFullProfile(mockCandidateDoc._id);
    assert.strictEqual(detailBefore.experience.workingExperience, "1-2 yrs");
    assert.strictEqual(detailBefore.experience.totalExperience, "1-2 yrs");
    assert.strictEqual(detailBefore.totalExp, "1-2 yrs");

    const updated = await candidateManagementService.updateStudentProfile(mockCandidateDoc._id, {
      totalExp: "3+ yrs",
    });
    assert.strictEqual(updated.experience.workingExperience, "3+ yrs");
    assert.strictEqual(updated.experience.totalExperience, "3+ yrs");
    assert.strictEqual(updated.totalExp, "3+ yrs");
    assert.deepStrictEqual(unsetCalls, [
      { key: "totalExp", val: undefined, opts: { strict: false } },
      { key: "totalExperience", val: undefined, opts: { strict: false } },
    ]);
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    User.findById = originalUserFindById;
    CareerGuidance.findOne = originalCareerGuidanceFindOne;
    InternshipEnrollment.findOne = originalInternshipEnrollmentFindOne;
    Payment.find = originalPaymentFind;
    Application.find = originalApplicationFind;
  }
});

test("candidateManagementRepository resolves states cleanly without $or leakage, anchors state regexes, and wires lastLogin filters", async () => {
  const originalAggregate = Candidate.aggregate;
  const originalServiceGetStudents = candidateManagementService.getStudents;
  const originalServiceExport = candidateManagementService.getStudentsForExport;

  try {
    let capturedPipeline = null;
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [{ students: [], total: [{ count: 0 }] }];
    };

    await candidateManagementRepository.getStudents({
      currentState: "Madhya Pradesh",
      birthplaceState: "Bihar (East)",
      collegeState: "Uttar Pradesh",
      lastLoginStartDate: "2026-12-01",
      lastLoginEndDate: "2026-12-16",
      recentLogin: "7d",
    });

    const addFieldsStage = capturedPipeline.find((stage) => stage.$addFields);
    assert.ok(addFieldsStage.$addFields.resolvedCurrentState);
    assert.ok(addFieldsStage.$addFields.resolvedBirthplaceState);
    assert.ok(addFieldsStage.$addFields.resolvedBirthplaceCity);
    assert.ok(addFieldsStage.$addFields.resolvedCollegeState);

    const matchStage = capturedPipeline.find((stage) => stage.$match && stage.$match.$and);
    const andClauses = matchStage.$match.$and;

    // 1. State filters match resolved fields with escaped, anchored exact regex (no $or fallback leakage)
    const currentClause = andClauses.find((c) => Object.hasOwn(c, "resolvedCurrentState"));
    const birthplaceClause = andClauses.find((c) => Object.hasOwn(c, "resolvedBirthplaceState"));
    const collegeClause = andClauses.find((c) => Object.hasOwn(c, "resolvedCollegeState"));

    assert.deepStrictEqual(currentClause.resolvedCurrentState, {
      $regex: "^Madhya Pradesh$",
      $options: "i",
    });
    assert.deepStrictEqual(birthplaceClause.resolvedBirthplaceState, {
      $regex: "^Bihar \\(East\\)$",
      $options: "i",
    });
    assert.deepStrictEqual(collegeClause.resolvedCollegeState, {
      $regex: "^Uttar Pradesh$",
      $options: "i",
    });

    // 2. Projection uses resolved fields and does not alias birthplace to currentAddress.city
    const projectStage = capturedPipeline.find((stage) => stage.$project);
    assert.notStrictEqual(projectStage.$project.birthplace, "$personal.currentAddress.city");
    assert.ok(JSON.stringify(projectStage.$project.birthplaceState).includes("resolvedBirthplaceState"));
    assert.ok(JSON.stringify(projectStage.$project.collegeState).includes("resolvedCollegeState"));
    assert.ok(JSON.stringify(projectStage.$project.currentState).includes("resolvedCurrentState"));

    // 3. Last login range + recentLogin window applied on user.lastLogin
    const loginClause = andClauses.find((c) => Object.hasOwn(c, "user.lastLogin"));
    assert.ok(loginClause["user.lastLogin"].$gte instanceof Date);
    assert.ok(loginClause["user.lastLogin"].$lte instanceof Date);
    assert.strictEqual(
      loginClause["user.lastLogin"].$lte.toISOString(),
      "2026-12-16T23:59:59.999Z",
    );

    // 4. recentLogin="never" builds null/missing check
    await candidateManagementRepository.getStudents({ recentLogin: "never" });
    const neverMatch = capturedPipeline.find((stage) => stage.$match && stage.$match.$and);
    assert.ok(
      neverMatch.$match.$and.some(
        (c) => Array.isArray(c.$or) && c.$or.some((branch) => branch["user.lastLogin"] === null),
      ),
    );

    // 5. Controller forwards lastLoginStartDate, lastLoginEndDate, and recentLogin to getStudents & getStudentsForExport
    let capturedListArgs = null;
    let capturedExportArgs = null;
    candidateManagementService.getStudents = async (args) => {
      capturedListArgs = args;
      return { students: [], pagination: {} };
    };
    candidateManagementService.getStudentsForExport = async (args) => {
      capturedExportArgs = args;
      return [];
    };

    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };

    const query = {
      lastLoginStartDate: "2026-12-01",
      lastLoginEndDate: "2026-12-15",
      recentLogin: "30d",
      birthplaceState: "Bihar",
    };

    await candidateManagementController.getStudents({ query }, res, (err) => {
      if (err) throw err;
    });
    assert.strictEqual(capturedListArgs.lastLoginStartDate, "2026-12-01");
    assert.strictEqual(capturedListArgs.lastLoginEndDate, "2026-12-15");
    assert.strictEqual(capturedListArgs.recentLogin, "30d");

    await candidateManagementController.getStudentsForExport({ query }, res, (err) => {
      if (err) throw err;
    });
    assert.strictEqual(capturedExportArgs.lastLoginStartDate, "2026-12-01");
    assert.strictEqual(capturedExportArgs.lastLoginEndDate, "2026-12-15");
    assert.strictEqual(capturedExportArgs.recentLogin, "30d");
  } finally {
    Candidate.aggregate = originalAggregate;
    candidateManagementService.getStudents = originalServiceGetStudents;
    candidateManagementService.getStudentsForExport = originalServiceExport;
  }
});

test("candidateManagementService.updateStudentProfile parses DD/MM/YYYY and named DOBs, persists birthplaceState, and validates errors cleanly", async () => {
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalUserFindById = User.findById;
  const originalCareerGuidanceFindOne = CareerGuidance.findOne;
  const originalInternshipEnrollmentFindOne = InternshipEnrollment.findOne;
  const originalPaymentFind = Payment.find;
  const originalApplicationFind = Application.find;

  const mockCandidateDoc = {
    _id: "507f1f77bcf86cd799439055",
    userId: "507f1f77bcf86cd799439056",
    firstName: "Asha",
    lastName: "Rao",
    personal: {
      currentAddress: { city: "Pune", state: "Maharashtra" },
      permanentAddress: { sameAsCurrent: true, address: { state: "Maharashtra" } },
    },
    academics: { higherEducation: { passingYear: 2024 } },
    experience: {},
    preferences: {},
    async save() {},
    toObject() {
      return {
        _id: this._id,
        userId: { _id: this.userId, email: "asha@example.com" },
        firstName: this.firstName,
        lastName: this.lastName,
        personal: this.personal,
        academics: this.academics,
        experience: this.experience,
        preferences: this.preferences,
      };
    },
  };

  try {
    Candidate.findById = () => ({
      populate: async () => mockCandidateDoc,
      then: (resolve) => Promise.resolve(mockCandidateDoc).then(resolve),
    });
    User.findById = async () => ({ _id: mockCandidateDoc.userId, email: "asha@example.com" });
    CareerGuidance.findOne = () => ({ lean: async () => null });
    InternshipEnrollment.findOne = () => ({ lean: async () => null });
    Payment.find = () => ({ sort: () => ({ lean: async () => [] }) });
    Application.find = () => ({
      sort() { return this; },
      populate() { return this; },
      lean: async () => [],
    });

    const updated = await candidateManagementService.updateStudentProfile(mockCandidateDoc._id, {
      dob: "14/03/2001",
      birthplaceState: "Gujarat",
      passingYear: "",
    });
    assert.strictEqual(updated.personal.dateOfBirth.toISOString(), "2001-03-14T00:00:00.000Z");
    assert.strictEqual(updated.personal.permanentAddress.address.state, "Gujarat");
    assert.strictEqual(updated.personal.permanentAddress.sameAsCurrent, false);
    assert.strictEqual(updated.academics.higherEducation.passingYear, undefined);

    const updatedNamedDob = await candidateManagementService.updateStudentProfile(mockCandidateDoc._id, {
      dob: "05 Nov 1999",
    });
    assert.strictEqual(updatedNamedDob.personal.dateOfBirth.toISOString(), "1999-11-05T00:00:00.000Z");

    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { name: "Single" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { firstName: "A" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { dob: "31/02/2001" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { dob: "15/13/2001" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { dob: "05 Foo 1999" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { dob: "not-a-date" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { passingYear: "1900" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    const clearedDob = await candidateManagementService.updateStudentProfile(mockCandidateDoc._id, {
      dob: "",
    });
    assert.strictEqual(clearedDob.personal.dateOfBirth, undefined);

    // Mongoose ValidationError during save surfaces as 400 ApiError instead of 500
    mockCandidateDoc.save = async () => {
      const err = new Error("Validation failed");
      err.name = "ValidationError";
      err.errors = { lastName: { message: "Last name is shorter than minimum allowed length" } };
      throw err;
    };
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { currentCity: "Surat" }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    // Non-validation persistence errors are rethrown without masking
    mockCandidateDoc.save = async () => {
      throw new Error("Database connection lost");
    };
    await assert.rejects(
      () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { currentCity: "Surat" }),
      /Database connection lost/
    );
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    User.findById = originalUserFindById;
    CareerGuidance.findOne = originalCareerGuidanceFindOne;
    InternshipEnrollment.findOne = originalInternshipEnrollmentFindOne;
    Payment.find = originalPaymentFind;
    Application.find = originalApplicationFind;
  }
});

test("candidateManagementService.getStudentFullProfile resolves by Candidate _id, userId, and uniqueId cleanly", async () => {
  const originals = {
    candidateFindById: Candidate.findById,
    candidateFindOne: Candidate.findOne,
    userFindOne: User.findOne,
    careerGuidanceFindOne: CareerGuidance.findOne,
    internshipEnrollmentFindOne: InternshipEnrollment.findOne,
    paymentFind: Payment.find,
    applicationFind: Application.find,
  };

  try {
    const candidateObjectId = new mongoose.Types.ObjectId();
    const userObjectId = new mongoose.Types.ObjectId();
    const studentId = `HS${userObjectId.toString().slice(-6).toUpperCase()}`;

    const fullDoc = {
      _id: candidateObjectId,
      userId: {
        _id: userObjectId,
        email: "student@example.com",
        studentId,
        isActive: false,
        createdAt: new Date("2026-10-01T08:00:00Z"),
        lastLogin: new Date("2026-12-10T11:15:00Z"),
      },
      firstName: "Aarav",
      lastName: "Mehta",
      createdAt: new Date("2026-10-01T09:00:00Z"),
      experience: {},
      toObject() {
        return {
          _id: this._id,
          userId: this.userId,
          firstName: this.firstName,
          lastName: this.lastName,
          createdAt: this.createdAt,
          experience: this.experience,
        };
      },
    };

    CareerGuidance.findOne = () => ({
      lean: async () => ({
        _id: "cg-1",
        planName: "6 Months",
        planPrice: 999,
        paymentStatus: "SUCCESS",
        bookingStatus: "ACTIVE",
      }),
    });
    InternshipEnrollment.findOne = () => ({ lean: async () => null });
    Payment.find = () => ({
      sort: () => ({
        lean: async () => [
          {
            _id: "pay-1",
            moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
            referenceId: "cg-1",
            amount: 999,
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
          },
        ],
      }),
    });
    Application.find = () => ({
      sort() {
        return this;
      },
      populate() {
        return this;
      },
      lean: async () => [
        {
          _id: "app-1",
          applicationCode: "APP-26-01",
          applicationType: "JOB",
          status: "APPLIED",
          jobId: { title: "Backend Dev", companyId: { organizationName: "Acme" } },
        },
      ],
    });

    // 1. Lookup by Candidate _id
    Candidate.findById = (id) => ({
      populate: async () =>
        String(id) === String(candidateObjectId) ? fullDoc : null,
    });
    Candidate.findOne = () => ({ populate: async () => null });
    User.findOne = () => ({ select: async () => null });

    const byCandidateId = await candidateManagementService.getStudentFullProfile(
      String(candidateObjectId)
    );
    assert.strictEqual(String(byCandidateId._id), String(candidateObjectId));
    assert.strictEqual(byCandidateId.uniqueId, studentId);
    assert.strictEqual(byCandidateId.isActive, false);
    assert.strictEqual(byCandidateId.isBlocked, true);
    assert.deepStrictEqual(byCandidateId.createdAt, new Date("2026-10-01T09:00:00Z"));
    assert.deepStrictEqual(byCandidateId.lastLogin, new Date("2026-12-10T11:15:00Z"));
    assert.deepStrictEqual(byCandidateId.lastActivityAt, new Date("2026-12-10T11:15:00Z"));
    assert.strictEqual(byCandidateId.programEnrollments.length, 1);
    assert.strictEqual(byCandidateId.paidServices.length, 1);
    assert.strictEqual(byCandidateId.applications.length, 1);

    // 2. Lookup by User _id (userId)
    Candidate.findById = () => ({ populate: async () => null });
    Candidate.findOne = (filter) => ({
      populate: async () =>
        String(filter?.userId) === String(userObjectId) ? fullDoc : null,
    });

    const byUserId = await candidateManagementService.getStudentFullProfile(
      String(userObjectId)
    );
    assert.strictEqual(String(byUserId._id), String(candidateObjectId));
    assert.strictEqual(byUserId.applications.length, 1);

    // 3. Lookup by uniqueId (User.studentId, case-insensitive)
    User.findOne = (filter) => ({
      select: async () =>
        filter?.studentId?.$in?.includes(studentId) ? { _id: userObjectId } : null,
    });

    const byUniqueId = await candidateManagementService.getStudentFullProfile(
      studentId.toLowerCase()
    );
    assert.strictEqual(String(byUniqueId._id), String(candidateObjectId));
    assert.strictEqual(byUniqueId.uniqueId, studentId);
    assert.strictEqual(byUniqueId.programEnrollments.length, 1);
    assert.strictEqual(byUniqueId.paidServices.length, 1);
    assert.strictEqual(byUniqueId.applications.length, 1);

    // 4. Lookup by legacy HS<6-hex> fallback when User.studentId is absent
    User.findOne = () => ({ select: async () => null });
    Candidate.findOne = (filter) => ({
      populate: async () => (filter?.$expr ? fullDoc : null),
    });

    const byLegacySuffix = await candidateManagementService.getStudentFullProfile(
      studentId
    );
    assert.strictEqual(String(byLegacySuffix._id), String(candidateObjectId));
  } finally {
    Candidate.findById = originals.candidateFindById;
    Candidate.findOne = originals.candidateFindOne;
    User.findOne = originals.userFindOne;
    CareerGuidance.findOne = originals.careerGuidanceFindOne;
    InternshipEnrollment.findOne = originals.internshipEnrollmentFindOne;
    Payment.find = originals.paymentFind;
    Application.find = originals.applicationFind;
  }
});

test("updateStudentProfile and createStudentManually validate 10-digit mobileNo", async () => {
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalUserFindById = User.findById;
  const originalCareerGuidanceFindOne = CareerGuidance.findOne;
  const originalInternshipEnrollmentFindOne = InternshipEnrollment.findOne;
  const originalPaymentFind = Payment.find;
  const originalApplicationFind = Application.find;
  const originalUserFindOne = User.findOne;

  const mockCandidateDoc = {
    _id: "cand-mobile-1",
    userId: "user-mobile-1",
    firstName: "Asha",
    lastName: "Rao",
    personal: { contactNumber: "9876543210" },
    academics: { higherEducation: {} },
    experience: {},
    preferences: {},
    save: async () => mockCandidateDoc,
  };

  Candidate.findById = () => ({
    populate: async () => mockCandidateDoc,
  });
  Candidate.findOne = async () => mockCandidateDoc;
  User.findById = async () => ({ _id: "user-mobile-1", email: "asha@example.com", save: async () => ({}) });
  const nullChain = { sort: () => nullChain, lean: async () => null };
  const emptyListChain = { sort: () => emptyListChain, lean: async () => [] };
  CareerGuidance.findOne = () => nullChain;
  InternshipEnrollment.findOne = () => nullChain;
  Payment.find = () => emptyListChain;
  const appChain = { sort: () => appChain, populate: () => appChain, lean: async () => [] };
  Application.find = () => appChain;
  User.findOne = async () => null;

  try {
    for (const invalidMobile of ["123456789", "12345678901", "98ab765432", "abcdefghij"]) {
      await assert.rejects(
        () => candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { mobileNo: invalidMobile }),
        (err) => err instanceof ApiError && err.statusCode === 400 && err.message === "Mobile number must be exactly 10 digits."
      );
      await assert.rejects(
        () =>
          candidateManagementService.createStudentManually({
            email: "new@example.com",
            firstName: "Asha",
            lastName: "Rao",
            contactNumber: invalidMobile,
          }),
        (err) => err instanceof ApiError && err.statusCode === 400 && err.message === "Mobile number must be exactly 10 digits."
      );
    }

    await assert.doesNotReject(() =>
      candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { mobileNo: "9123456789" })
    );
    assert.equal(mockCandidateDoc.personal.contactNumber, "9123456789");

    await assert.doesNotReject(() =>
      candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { mobileNo: "" })
    );
    assert.equal(mockCandidateDoc.personal.contactNumber, "");

    await assert.doesNotReject(() =>
      candidateManagementService.updateStudentProfile(mockCandidateDoc._id, { gender: "Female" })
    );
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    User.findById = originalUserFindById;
    CareerGuidance.findOne = originalCareerGuidanceFindOne;
    InternshipEnrollment.findOne = originalInternshipEnrollmentFindOne;
    Payment.find = originalPaymentFind;
    Application.find = originalApplicationFind;
    User.findOne = originalUserFindOne;
  }
});

const evaluateWorkExpTypeStage = (doc) => {
  const candidates = [
    doc.experience?.workExperienceType,
    doc.experience?.candidateType,
    doc.experience?.workingExperience,
    doc.experience?.totalExperience,
    doc.experience?.experienceLevel,
    doc.workingExperience,
  ];
  const raw =
    candidates
      .map((v) => (typeof v === "string" ? v.trim() : ""))
      .find((v) => v.length > 0) || "";
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lower === "student" || lower === "college student") return "Student";
  if (lower === "fresher") return "Fresher";
  return "Experienced";
};

test("Total Experience filter supports Student, Fresher, Experienced (without flag/totalExp inference) and duration filters in list and export", async () => {
  const originalAggregate = Candidate.aggregate;
  const originalServiceGetStudents = candidateManagementService.getStudents;
  const originalServiceExport = candidateManagementService.getStudentsForExport;

  const docs = [
    {
      _id: "c-fresher",
      experience: {
        workingExperience: "Fresher",
        totalExperience: "Fresher",
        hasInternshipExperience: true,
        hasFullTimeExperience: false,
      },
      computedTotalExp: "Fresher",
    },
    {
      _id: "c-student",
      experience: {
        workingExperience: "College student",
        totalExperience: "College student",
        hasInternshipExperience: true,
        hasFullTimeExperience: false,
      },
      computedTotalExp: "College student",
    },
    {
      _id: "c-experienced-2-3",
      experience: {
        workingExperience: "2-3 yrs",
        totalExperience: "2-3 yrs",
        hasInternshipExperience: false,
        hasFullTimeExperience: true,
      },
      computedTotalExp: "2-3 yrs",
    },
    {
      _id: "c-experienced-0-1",
      experience: {
        workingExperience: "0–1 Years",
        totalExperience: "0–1 Years",
        hasInternshipExperience: false,
        hasFullTimeExperience: true,
      },
      computedTotalExp: "0–1 Years",
    },
    {
      _id: "c-unsaved-inferred",
      experience: {
        workingExperience: "",
        totalExperience: "",
        hasInternshipExperience: true,
        hasFullTimeExperience: true,
      },
      computedTotalExp: "1+ yrs",
    },
  ];

  try {
    // 1. Validation accepts totalExp categories + durations and rejects unknown workExperienceType query param
    const { candidateStudentsQuerySchema } = await import(
      "../src/modules/admin/candidate-management/validations/candidate-management.validation.js"
    );
    for (const opt of ["Student", "Fresher", "Experienced", "0-1 yrs", "1-2 yrs", "1+ yrs", "2-3 yrs", "3+ yrs"]) {
      const parsed = candidateStudentsQuerySchema.parse({ totalExp: opt });
      assert.strictEqual(parsed.totalExp, opt);
    }
    assert.throws(() => candidateStudentsQuerySchema.parse({ workExperienceType: "Student" }));

    // 2. Repository filters Student / Fresher / Experienced strictly by resolvedWorkExperienceType, and preserves durations
    Candidate.aggregate = async (pipeline) => {
      const matchAnd = pipeline.find((s) => s.$match && Array.isArray(s.$match.$and))?.$match?.$and || [];
      const typeClause = matchAnd.find((c) => Object.hasOwn(c, "resolvedWorkExperienceType"));
      const compClause = matchAnd.find((c) => Object.hasOwn(c, "computedTotalExp"));
      const enriched = docs.map((d) => ({
        ...d,
        resolvedWorkExperienceType: evaluateWorkExpTypeStage(d),
      }));
      const matched = enriched.filter((d) => {
        if (typeClause && d.resolvedWorkExperienceType !== typeClause.resolvedWorkExperienceType) {
          return false;
        }
        if (compClause?.computedTotalExp?.$regex) {
          const rx =
            compClause.computedTotalExp.$regex instanceof RegExp
              ? compClause.computedTotalExp.$regex
              : new RegExp(compClause.computedTotalExp.$regex, compClause.computedTotalExp.$options || "");
          if (!rx.test(d.computedTotalExp)) return false;
        }
        return true;
      });
      const facetStage = pipeline.find((s) => s.$facet);
      if (facetStage) {
        return [{ students: matched, total: [{ count: matched.length }] }];
      }
      return matched;
    };

    const allRes = await candidateManagementService.getStudents({});
    assert.strictEqual(allRes.students.length, 5);

    const studentRes = await candidateManagementService.getStudents({ totalExp: "Student" });
    assert.deepStrictEqual(studentRes.students.map((d) => d._id), ["c-student"]);

    const fresherRes = await candidateManagementService.getStudents({ totalExp: "Fresher" });
    assert.deepStrictEqual(fresherRes.students.map((d) => d._id), ["c-fresher"]);

    // Experienced matches all candidates whose saved form selection is Experienced regardless of duration, and ignores unsaved flag/computed records
    const expRes = await candidateManagementService.getStudents({ totalExp: "Experienced" });
    assert.deepStrictEqual(expRes.students.map((d) => d._id), ["c-experienced-2-3", "c-experienced-0-1"]);

    // Existing duration filters still work
    const durRes = await candidateManagementService.getStudents({ totalExp: "2-3 yrs" });
    assert.deepStrictEqual(durRes.students.map((d) => d._id), ["c-experienced-2-3"]);

    const onePlusRes = await candidateManagementService.getStudents({ totalExp: "1+ yrs" });
    assert.deepStrictEqual(onePlusRes.students.map((d) => d._id), ["c-experienced-2-3", "c-unsaved-inferred"]);

    // Export uses the exact same totalExp filtering
    const exportStudentRes = await candidateManagementService.getStudentsForExport({ totalExp: "Student" });
    assert.deepStrictEqual(exportStudentRes.map((d) => d._id), ["c-student"]);
    const exportExpRes = await candidateManagementService.getStudentsForExport({ totalExp: "Experienced" });
    assert.deepStrictEqual(exportExpRes.map((d) => d._id), ["c-experienced-2-3", "c-experienced-0-1"]);

    // 3. Controller forwards totalExp to getStudents & getStudentsForExport
    let capturedListArgs = null;
    let capturedExportArgs = null;
    candidateManagementService.getStudents = async (args) => {
      capturedListArgs = args;
      return { students: [], pagination: {} };
    };
    candidateManagementService.getStudentsForExport = async (args) => {
      capturedExportArgs = args;
      return [];
    };

    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    await candidateManagementController.getStudents(
      { query: { totalExp: "Student", gender: "Female" } },
      res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.strictEqual(capturedListArgs.totalExp, "Student");
    assert.strictEqual(capturedListArgs.gender, "Female");

    await candidateManagementController.getStudentsForExport(
      { query: { totalExp: "Experienced" } },
      res,
      (err) => {
        if (err) throw err;
      }
    );
    assert.strictEqual(capturedExportArgs.totalExp, "Experienced");
  } finally {
    Candidate.aggregate = originalAggregate;
    candidateManagementService.getStudents = originalServiceGetStudents;
    candidateManagementService.getStudentsForExport = originalServiceExport;
  }
});

test("candidateManagementRepository computes resolvedWorkExperienceType in a separate $addFields stage after savedWorkExperienceRaw", async () => {
  const originalAggregate = Candidate.aggregate;
  let capturedPipeline = null;
  try {
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [{ data: [], totalCount: [{ count: 0 }] }];
    };

    await candidateManagementRepository.getStudents({ totalExp: "Experienced" }, { page: 1, limit: 10 });
    assert.ok(Array.isArray(capturedPipeline));

    const savedStageIdx = capturedPipeline.findIndex(
      (stage) => stage.$addFields && "savedWorkExperienceRaw" in stage.$addFields
    );
    const resolvedStageIdx = capturedPipeline.findIndex(
      (stage) => stage.$addFields && "resolvedWorkExperienceType" in stage.$addFields
    );
    assert.ok(savedStageIdx >= 0, "Expected savedWorkExperienceRaw $addFields stage");
    assert.ok(resolvedStageIdx > savedStageIdx, "resolvedWorkExperienceType must be in a subsequent $addFields stage");
  } finally {
    Candidate.aggregate = originalAggregate;
  }
});

test("candidateManagementRepository.getStudentAnalytics experienceBreakdown checks fullTime/internship/workExperienceType/duration fields", async () => {
  const originalAggregate = Candidate.aggregate;
  let capturedPipeline = null;
  try {
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [{ experienceBreakdown: [{ _id: true, count: 4 }, { _id: false, count: 10 }] }];
    };

    const result = await candidateManagementRepository.getStudentAnalytics({});
    assert.deepStrictEqual(result.experienceBreakdown, [
      { _id: true, count: 4 },
      { _id: false, count: 10 },
    ]);

    const facetStage = capturedPipeline.find((stage) => stage.$facet);
    const expGroupId = facetStage?.$facet?.experienceBreakdown?.[0]?.$group?._id;
    assert.ok(Array.isArray(expGroupId?.$or), "Expected $or expression in experienceBreakdown $group._id");
    const serialized = JSON.stringify(expGroupId);
    assert.ok(serialized.includes("experience.hasFullTimeExperience"));
    assert.ok(serialized.includes("experience.hasInternshipExperience"));
    assert.ok(serialized.includes("experience.workExperienceType"));
  } finally {
    Candidate.aggregate = originalAggregate;
  }
});

test("toggleStudentStatus persists blockReason and throwDisabledAccountError includes it on login", async () => {
  const { throwDisabledAccountError } = await import("../src/modules/auth/services/login.service.js");
  const Recruiter = (await import("../src/modules/recruiter/models/recruiter.model.js")).default;
  const originalFindById = Candidate.findById;
  const originalFindOne = Candidate.findOne;
  const originalUserFindById = User.findById;
  const originalRecruiterFindOne = Recruiter.findOne;

  const candidateObjectId = new mongoose.Types.ObjectId();
  const userDoc = {
    _id: new mongoose.Types.ObjectId(),
    email: "blocked@example.com",
    isActive: true,
    blockReason: "",
    save: async function () {
      return this;
    },
  };

  try {
    const mockCandidateQuery = () => ({
      select: async () => ({
        _id: candidateObjectId,
        userId: userDoc._id,
        firstName: "Blocked",
        lastName: "Student",
      }),
    });
    Candidate.findById = mockCandidateQuery;
    Candidate.findOne = mockCandidateQuery;
    User.findById = async () => userDoc;
    Recruiter.findOne = () => ({ select: () => ({ lean: async () => null }) });

    const blocked = await candidateManagementService.toggleStudentStatus(candidateObjectId.toString(), {
      isBlocked: true,
      reason: "  Spam applications  ",
    });
    assert.strictEqual(blocked.isBlocked, true);
    assert.strictEqual(userDoc.blockReason, "Spam applications");

    await assert.rejects(
      () => throwDisabledAccountError(userDoc),
      (err) =>
        err.statusCode === 403 &&
        err.message === "Your account has been disabled. Reason: Spam applications"
    );

    const unblocked = await candidateManagementService.toggleStudentStatus(candidateObjectId.toString(), {
      isBlocked: false,
    });
    assert.strictEqual(unblocked.isBlocked, false);
    assert.strictEqual(userDoc.blockReason, "");
  } finally {
    Candidate.findById = originalFindById;
    Candidate.findOne = originalFindOne;
    User.findById = originalUserFindById;
    Recruiter.findOne = originalRecruiterFindOne;
  }
});

test("candidateManagementRepository.getStudentAnalytics returns academic year, state variants, openToWork, lookingFor, and passingYear facets", async () => {
  const originalAggregate = Candidate.aggregate;
  let capturedPipeline = null;
  try {
    Candidate.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [
        {
          registrationsByMonth: [{ _id: "2026-12", count: 10 }],
          registrationsByDay: [],
          degreeDistribution: [{ _id: "B.Tech", count: 8 }],
          stateDistribution: [{ _id: "Maharashtra", count: 6 }],
          birthplaceStateDistribution: [{ _id: "Bihar", count: 5 }],
          collegeStateDistribution: [{ _id: "Karnataka", count: 7 }],
          academicYearDistribution: [{ _id: "3rd Year", count: 6 }, { _id: "Final Year", count: 4 }],
          passingYearDistribution: [{ _id: "2026", count: 6 }, { _id: "2027", count: 4 }],
          openToWorkBreakdown: [{ _id: true, count: 8 }, { _id: false, count: 2 }],
          lookingForDistribution: [{ _id: "Internship", count: 4 }, { _id: "Both", count: 4 }, { _id: "Job", count: 2 }],
          profileCompletion: [{ _id: true, count: 7 }, { _id: false, count: 3 }],
          experienceBreakdown: [{ _id: true, count: 3 }, { _id: false, count: 7 }],
        },
      ];
    };

    const result = await candidateManagementRepository.getStudentAnalytics({});
    assert.deepStrictEqual(result.birthplaceStateDistribution, [{ _id: "Bihar", count: 5 }]);
    assert.deepStrictEqual(result.collegeStateDistribution, [{ _id: "Karnataka", count: 7 }]);
    assert.deepStrictEqual(result.academicYearDistribution, [
      { _id: "3rd Year", count: 6 },
      { _id: "Final Year", count: 4 },
    ]);
    assert.deepStrictEqual(result.passingYearDistribution, [
      { _id: "2026", count: 6 },
      { _id: "2027", count: 4 },
    ]);
    assert.deepStrictEqual(result.openToWorkBreakdown, [
      { _id: true, count: 8 },
      { _id: false, count: 2 },
    ]);
    assert.deepStrictEqual(result.lookingForDistribution, [
      { _id: "Internship", count: 4 },
      { _id: "Both", count: 4 },
      { _id: "Job", count: 2 },
    ]);

    const addFieldsStage = capturedPipeline.find((stage) => stage.$addFields);
    assert.ok(addFieldsStage?.$addFields?.analyticsBirthplaceState);
    assert.ok(addFieldsStage?.$addFields?.analyticsCollegeState);
    assert.ok(addFieldsStage?.$addFields?.analyticsAcademicYear);
    assert.ok(addFieldsStage?.$addFields?.analyticsPassingYear);
    assert.ok(addFieldsStage?.$addFields?.analyticsLookingFor);

    const facetStage = capturedPipeline.find((stage) => stage.$facet);
    assert.ok(facetStage?.$facet?.academicYearDistribution);
    assert.ok(facetStage?.$facet?.birthplaceStateDistribution);
    assert.ok(facetStage?.$facet?.collegeStateDistribution);
    assert.ok(facetStage?.$facet?.openToWorkBreakdown);
    assert.ok(facetStage?.$facet?.lookingForDistribution);
    assert.ok(facetStage?.$facet?.passingYearDistribution);
  } finally {
    Candidate.aggregate = originalAggregate;
  }
});
