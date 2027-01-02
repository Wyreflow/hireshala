import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import candidateManagementRepository from "../src/modules/admin/candidate-management/repositories/candidate-management.repository.js";
import candidateManagementService from "../src/modules/admin/candidate-management/services/candidate-management.service.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import User from "../src/modules/auth/models/user.model.js";
import InternshipProgram from "../src/modules/premium/models/premiumApplication.model.js";
import CorporateLaunchpad from "../src/modules/premium/models/corporateLaunchpadApplication.model.js";
import CareerGuidance from "../src/modules/career-guidance/models/career-guidance.model.js";

const oid = () => new mongoose.Types.ObjectId();

const runPipelineInMemory = (pipeline, candidates, usersById) => {
  // Simulate the repository's User $lookup + $unwind + $match({"user.isEmailVerified": true})
  const lookupIdx = pipeline.findIndex((s) => s.$lookup?.from === "users");
  const verifiedMatchIdx = pipeline.findIndex(
    (s) => s.$match && s.$match["user.isEmailVerified"] === true,
  );
  const facetIdx = pipeline.findIndex((s) => Boolean(s.$facet));

  assert.ok(lookupIdx !== -1, "Pipeline must lookup users");
  assert.ok(verifiedMatchIdx > lookupIdx, "Verified match must come after users lookup");
  if (facetIdx !== -1) {
    assert.ok(verifiedMatchIdx < facetIdx, "Verified match must come before $facet");
  }

  let rows = candidates.map((c) => ({
    ...c,
    user: usersById.get(String(c.userId)) || null,
  }));

  // Apply the verified user match
  rows = rows.filter((r) => r.user && r.user.isEmailVerified === true);

  // Apply simple search match if present in pipeline (directly in $match.$or or nested in $match.$and)
  const findSearchOr = (node) => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node.$or) && node.$or.some((c) => c.userEmail || c.firstName)) {
      return node.$or;
    }
    if (Array.isArray(node.$and)) {
      for (const item of node.$and) {
        const found = findSearchOr(item);
        if (found) return found;
      }
    }
    return null;
  };
  for (const s of pipeline) {
    if (!s.$match) continue;
    const orClauses = findSearchOr(s.$match);
    if (orClauses) {
      const regexClause = orClauses.find((c) => c.userEmail)?.userEmail;
      if (regexClause) {
        const re = regexClause instanceof RegExp
          ? regexClause
          : new RegExp(regexClause.$regex, regexClause.$options || "i");
        rows = rows.filter(
          (r) =>
            re.test(r.user?.email || "") ||
            re.test(`${r.firstName || ""} ${r.lastName || ""}`),
        );
      }
    }
  }

  // Apply profileStatus match if present
  const profileMatchStage = pipeline.find(
    (s) => s.$match && typeof s.$match.profileCompleted === "boolean",
  );
  if (profileMatchStage) {
    rows = rows.filter((r) => r.profileCompleted === profileMatchStage.$match.profileCompleted);
  }

  if (facetIdx !== -1) {
    const facet = pipeline[facetIdx].$facet;
    const skipStage = facet.students.find((s) => typeof s.$skip === "number");
    const limitStage = facet.students.find((s) => typeof s.$limit === "number");
    const skip = skipStage?.$skip ?? 0;
    const limit = limitStage?.$limit ?? rows.length;
    const sorted = [...rows].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return [
      {
        students: sorted.slice(skip, skip + limit),
        total: [{ count: rows.length }],
      },
    ];
  }

  return [...rows].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

test("Admin Student Accounts repository filters to OTP/email-verified students only", async (t) => {
  const verifiedLocalUserId = oid();
  const verifiedGoogleUserId = oid();
  const unverifiedLocalUserId = oid();
  const missingUserId = oid();

  const now = new Date();

  const users = [
    { _id: verifiedLocalUserId, email: "local.verified@example.com", provider: "LOCAL", isEmailVerified: true },
    { _id: verifiedGoogleUserId, email: "google.verified@example.com", provider: "GOOGLE", isEmailVerified: true },
    { _id: unverifiedLocalUserId, email: "local.unverified@example.com", provider: "LOCAL", isEmailVerified: false },
  ];
  const usersById = new Map(users.map((u) => [String(u._id), u]));

  const candidates = [
    { _id: oid(), userId: verifiedLocalUserId, firstName: "Asha", lastName: "Local", profileCompleted: true, createdAt: now },
    { _id: oid(), userId: verifiedGoogleUserId, firstName: "Riya", lastName: "Google", profileCompleted: false, createdAt: new Date(now.getTime() - 1000) },
    { _id: oid(), userId: unverifiedLocalUserId, firstName: "Unverified", lastName: "Signup", profileCompleted: false, createdAt: new Date(now.getTime() - 2000) },
    { _id: oid(), userId: missingUserId, firstName: "Orphan", lastName: "Candidate", profileCompleted: true, createdAt: new Date(now.getTime() - 3000) },
  ];

  await t.test("getStudents excludes unverified LOCAL and orphaned candidates while keeping verified LOCAL and GOOGLE students and accurate pagination", async (st) => {
    st.mock.method(Candidate, "aggregate", async (pipeline) =>
      runPipelineInMemory(pipeline, candidates, usersById),
    );

    const page1 = await candidateManagementService.getStudents({ page: 1, limit: 1 });
    assert.equal(page1.pagination.total, 2);
    assert.equal(page1.pagination.totalPages, 2);
    assert.equal(page1.pagination.hasNextPage, true);
    assert.equal(page1.students.length, 1);
    assert.equal(page1.students[0].user.email, "local.verified@example.com");

    const page2 = await candidateManagementService.getStudents({ page: 2, limit: 1 });
    assert.equal(page2.pagination.total, 2);
    assert.equal(page2.students.length, 1);
    assert.equal(page2.students[0].user.email, "google.verified@example.com");

    // Searching for the unverified student returns 0 results
    const searchUnverified = await candidateManagementService.getStudents({ search: "Unverified" });
    assert.equal(searchUnverified.pagination.total, 0);
    assert.equal(searchUnverified.students.length, 0);

    // Searching for verified Google student works with existing search + profileStatus filter
    const searchGoogle = await candidateManagementService.getStudents({
      search: "Riya",
      profileStatus: "incomplete",
    });
    assert.equal(searchGoogle.pagination.total, 1);
    assert.equal(searchGoogle.students[0].user.email, "google.verified@example.com");
  });

  await t.test("getStudentsForExport excludes unverified and orphaned accounts", async (st) => {
    st.mock.method(Candidate, "aggregate", async (pipeline) =>
      runPipelineInMemory(pipeline, candidates, usersById),
    );

    const exported = await candidateManagementService.getStudentsForExport({});
    assert.equal(exported.length, 2);
    const emails = exported.map((s) => s.user.email);
    assert.deepEqual(emails, ["local.verified@example.com", "google.verified@example.com"]);
  });

  await t.test("getAccountStats excludes unverified and orphaned candidates across all counters", async (st) => {
    st.mock.method(User, "find", (query) => {
      assert.deepEqual(query, { isEmailVerified: true });
      return {
        select: () => ({
          lean: async () => users.filter((u) => u.isEmailVerified === true).map((u) => ({ _id: u._id })),
        }),
      };
    });

    st.mock.method(Candidate, "countDocuments", async (filter = {}) => {
      const allowedIds = new Set((filter.userId?.$in || []).map(String));
      return candidates.filter((c) => {
        if (!allowedIds.has(String(c.userId))) return false;
        if (typeof filter.profileCompleted === "boolean" && c.profileCompleted !== filter.profileCompleted) {
          return false;
        }
        if (filter.createdAt?.$gte && c.createdAt < filter.createdAt.$gte) return false;
        if (filter.createdAt?.$lte && c.createdAt > filter.createdAt.$lte) return false;
        return true;
      }).length;
    });

    st.mock.method(InternshipProgram, "countDocuments", async () => 5);
    st.mock.method(CorporateLaunchpad, "countDocuments", async () => 3);
    st.mock.method(CareerGuidance, "countDocuments", async () => 2);

    const stats = await candidateManagementRepository.getAccountStats({});
    assert.equal(stats.totalAccounts, 2);
    assert.equal(stats.accountsCreatedToday, 2);
    assert.equal(stats.accountsCreatedThisMonth, 2);
    assert.equal(stats.accountsCreatedThisYear, 2);
    assert.equal(stats.completeProfile, 1);
    assert.equal(stats.incompleteProfile, 1);
    assert.equal(stats.internshipProgram, 5);
    assert.equal(stats.corporateLaunchpad, 3);
    assert.equal(stats.careerGuidance, 2);
  });

  await t.test("getAccountStats safely returns zero candidate counts when no verified users exist", async (st) => {
    st.mock.method(User, "find", () => ({
      select: () => ({
        lean: async () => [],
      }),
    }));
    let candidateCountCalled = false;
    st.mock.method(Candidate, "countDocuments", async () => {
      candidateCountCalled = true;
      return 999;
    });
    st.mock.method(InternshipProgram, "countDocuments", async () => 4);
    st.mock.method(CorporateLaunchpad, "countDocuments", async () => 2);
    st.mock.method(CareerGuidance, "countDocuments", async () => 1);

    const stats = await candidateManagementRepository.getAccountStats({});
    assert.equal(candidateCountCalled, false);
    assert.equal(stats.totalAccounts, 0);
    assert.equal(stats.accountsCreatedToday, 0);
    assert.equal(stats.accountsCreatedThisMonth, 0);
    assert.equal(stats.accountsCreatedThisYear, 0);
    assert.equal(stats.completeProfile, 0);
    assert.equal(stats.incompleteProfile, 0);
    assert.equal(stats.internshipProgram, 4);
  });

  await t.test("getStudentAnalytics filters verified students before $facet", async (st) => {
    let capturedPipeline = null;
    st.mock.method(Candidate, "aggregate", async (pipeline) => {
      capturedPipeline = pipeline;
      return [
        {
          registrationsByMonth: [{ _id: "2026-12", count: 2 }],
          registrationsByDay: [{ _id: "2026-12-22", count: 2 }],
          degreeDistribution: [],
          stateDistribution: [],
          profileCompletion: [
            { _id: true, count: 1 },
            { _id: false, count: 1 },
          ],
          experienceBreakdown: [],
        },
      ];
    });

    const analytics = await candidateManagementRepository.getStudentAnalytics({});
    assert.ok(Array.isArray(capturedPipeline));
    const lookupIdx = capturedPipeline.findIndex((s) => s.$lookup?.from === "users");
    const matchIdx = capturedPipeline.findIndex(
      (s) => s.$match && s.$match["user.isEmailVerified"] === true,
    );
    const facetIdx = capturedPipeline.findIndex((s) => Boolean(s.$facet));
    assert.ok(lookupIdx !== -1);
    assert.ok(matchIdx > lookupIdx && matchIdx < facetIdx);
    assert.equal(analytics.registrationsByMonth[0].count, 2);
  });
});
