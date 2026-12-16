import test from "node:test";
import assert from "node:assert/strict";

import Candidate from "../src/modules/candidate/models/candidate.model.js";
import User from "../src/modules/auth/models/user.model.js";
import InternshipEnrollment from "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js";
import { findEnrollments } from "../src/modules/admin/enrollment-management/repositories/enrollment-management.repository.js";

const mockFindChain = (result) => ({
  select: async () => result,
});

const mockEnrollmentFindChain = (result) => {
  const chain = {
    populate: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
};

const withMockedEnrollmentModels = async (
  { candidateFind, userFind, enrollmentFind, countDocuments },
  fn
) => {
  const originals = {
    candidateFind: Candidate.find,
    userFind: User.find,
    enrollmentFind: InternshipEnrollment.find,
    countDocuments: InternshipEnrollment.countDocuments,
  };

  Candidate.find = candidateFind;
  User.find = userFind;
  InternshipEnrollment.find = enrollmentFind;
  InternshipEnrollment.countDocuments = countDocuments;

  try {
    await fn();
  } finally {
    Candidate.find = originals.candidateFind;
    User.find = originals.userFind;
    InternshipEnrollment.find = originals.enrollmentFind;
    InternshipEnrollment.countDocuments = originals.countDocuments;
  }
};

test("findEnrollments preserves existing Candidate name/contact search and status filter", async () => {
  const candidateQueries = [];
  const enrollmentQueries = [];

  await withMockedEnrollmentModels(
    {
      candidateFind: (query) => {
        candidateQueries.push(query);
        return mockFindChain(query.$or ? [{ _id: "cand-1" }] : []);
      },
      userFind: () => mockFindChain([]),
      enrollmentFind: (query) => {
        enrollmentQueries.push(query);
        return mockEnrollmentFindChain([{ _id: "enroll-1", candidateId: "cand-1" }]);
      },
      countDocuments: async () => 1,
    },
    async () => {
      const result = await findEnrollments({
        search: " Asha ",
        status: "PENDING",
        page: 1,
        limit: 10,
      });

      assert.equal(result.enrollments.length, 1);
      assert.equal(result.totalRecords, 1);
      assert.deepEqual(candidateQueries[0], {
        $or: [
          { firstName: { $regex: "Asha", $options: "i" } },
          { lastName: { $regex: "Asha", $options: "i" } },
          { "personal.contactNumber": { $regex: "Asha", $options: "i" } },
        ],
      });
      assert.deepEqual(enrollmentQueries[0], {
        candidateId: { $in: ["cand-1"] },
        status: "PENDING",
      });
    }
  );
});

test("findEnrollments resolves enrollment via User.studentId -> Candidate.userId independently", async () => {
  const candidateQueries = [];
  const userQueries = [];
  const enrollmentQueries = [];

  await withMockedEnrollmentModels(
    {
      candidateFind: (query) => {
        candidateQueries.push(query);
        return mockFindChain(query.userId ? [{ _id: "cand-2" }] : []);
      },
      userFind: (query) => {
        userQueries.push(query);
        return mockFindChain([{ _id: "user-2" }]);
      },
      enrollmentFind: (query) => {
        enrollmentQueries.push(query);
        return mockEnrollmentFindChain([{ _id: "enroll-2", candidateId: "cand-2" }]);
      },
      countDocuments: async () => 1,
    },
    async () => {
      const result = await findEnrollments({
        search: "HS-STU-2048",
        page: 2,
        limit: 5,
      });

      assert.equal(result.enrollments.length, 1);
      assert.equal(result.totalRecords, 1);
      assert.deepEqual(userQueries[0], {
        $or: [
          { email: { $regex: "HS-STU-2048", $options: "i" } },
          { studentId: { $regex: "HS-STU-2048", $options: "i" } },
        ],
      });
      assert.deepEqual(candidateQueries[1], { userId: { $in: ["user-2"] } });
      assert.deepEqual(enrollmentQueries[0], { candidateId: { $in: ["cand-2"] } });
    }
  );
});

test("findEnrollments returns empty results when Unique ID matches no candidate or user", async () => {
  await withMockedEnrollmentModels(
    {
      candidateFind: () => mockFindChain([]),
      userFind: () => mockFindChain([]),
      enrollmentFind: () => mockEnrollmentFindChain([]),
      countDocuments: async () => 0,
    },
    async () => {
      const result = await findEnrollments({
        search: "NONEXISTENT-ID",
        page: 1,
        limit: 10,
      });

      assert.deepEqual(result.enrollments, []);
      assert.equal(result.totalRecords, 0);
    }
  );
});
