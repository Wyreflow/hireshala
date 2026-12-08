import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough, Readable } from "node:stream";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import candidateManagementService from "../src/modules/admin/candidate-management/services/candidate-management.service.js";
import candidateManagementRepository from "../src/modules/admin/candidate-management/repositories/candidate-management.repository.js";
import candidateManagementController from "../src/modules/admin/candidate-management/controllers/candidate-management.controller.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import User from "../src/modules/auth/models/user.model.js";
import ApiError from "../src/utils/apiError.util.js";
import cloudinary, { isCloudinaryConfigured } from "../src/config/cloudinary.config.js";
import env from "../src/config/env.config.js";

/* -------------------------------------------------------------------------- */
/*                     REPOSITORY UNIT TESTS                                  */
/* -------------------------------------------------------------------------- */

test("candidateManagementRepository.getAccountStats returns proper lifetime and calendar metrics", async () => {
  const InternshipProgram = (await import("../src/modules/premium/models/premiumApplication.model.js")).default;
  const CorporateLaunchpad = (await import("../src/modules/premium/models/corporateLaunchpadApplication.model.js")).default;
  const CareerGuidance = (await import("../src/modules/career-guidance/models/career-guidance.model.js")).default;

  const originalCandidateCount = Candidate.countDocuments;
  const originalInternshipCount = InternshipProgram.countDocuments;
  const originalCorporateCount = CorporateLaunchpad.countDocuments;
  const originalCareerCount = CareerGuidance.countDocuments;

  try {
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
    await assert.rejects(async () => candidateManagementService.getStudents({ page: 1, limit: 150 }), TypeError);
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
    Candidate.findOne = originalFindOne;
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
  const originalFindById = Candidate.findById;
  try {
    Candidate.findById = () => ({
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
      userId: { email: "neha@example.com", isActive: true },
    };
    Candidate.findById = () => ({
      populate: async () => dummyProfile,
    });

    const profile = await candidateManagementService.getStudentFullProfile("c1");
    assert.strictEqual(profile.firstName, "Neha");
    assert.strictEqual(profile.userId.email, "neha@example.com");
    assert.strictEqual(profile.uniqueId, "HSC1");
  } finally {
    Candidate.findById = originalFindById;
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
  const originalUserFindById = User.findById;
  const originalUserFindOne = User.findOne;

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
    User.findById = originalUserFindById;
    User.findOne = originalUserFindOne;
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
  const originalUserFindById = User.findById;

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
    User.findById = originalUserFindById;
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


