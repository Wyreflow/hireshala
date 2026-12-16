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

test("findEnrollments preserves existing Candidate name/contact search and status filter", async () => {
  const originalCandidateFind = Candidate.find;
  const originalUserFind = User.find;
  const originalEnrollmentFind = InternshipEnrollment.find;
  const originalCountDocuments = InternshipEnrollment.countDocuments;

  const candidateQueries = [];
  const enrollmentQueries = [];

  Candidate.find = (query) => {
    candidateQueries.push(query);
    return mockFindChain(query.$or ? [{ _id: "cand-1" }] : []);
  };
  User.find = () => mockFindChain([]);
  InternshipEnrollment.find = (query) => {
    enrollmentQueries.push(query);
    return mockEnrollmentFindChain([{ _id: "enroll-1", candidateId: "cand-1" }]);
  };
  InternshipEnrollment.countDocuments = async () => 1;

  try {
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
  } finally {
    Candidate.find = originalCandidateFind;
    User.find = originalUserFind;
    InternshipEnrollment.find = originalEnrollmentFind;
    InternshipEnrollment.countDocuments = originalCountDocuments;
  }
});

test("findEnrollments resolves enrollment via User.studentId -> Candidate.userId independently", async () => {
  const originalCandidateFind = Candidate.find;
  const originalUserFind = User.find;
  const originalEnrollmentFind = InternshipEnrollment.find;
  const originalCountDocuments = InternshipEnrollment.countDocuments;

  const candidateQueries = [];
  const userQueries = [];
  const enrollmentQueries = [];

  Candidate.find = (query) => {
    candidateQueries.push(query);
    if (query.userId) {
      return mockFindChain([{ _id: "cand-2" }]);
    }
    return mockFindChain([]);
  };
  User.find = (query) => {
    userQueries.push(query);
    return mockFindChain([{ _id: "user-2" }]);
  };
  InternshipEnrollment.find = (query) => {
    enrollmentQueries.push(query);
    return mockEnrollmentFindChain([{ _id: "enroll-2", candidateId: "cand-2" }]);
  };
  InternshipEnrollment.countDocuments = async () => 1;

  try {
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
  } finally {
    Candidate.find = originalCandidateFind;
    User.find = originalUserFind;
    InternshipEnrollment.find = originalEnrollmentFind;
    InternshipEnrollment.countDocuments = originalCountDocuments;
  }
});

test("findEnrollments returns empty results when Unique ID matches no candidate or user", async () => {
  const originalCandidateFind = Candidate.find;
  const originalUserFind = User.find;
  const originalEnrollmentFind = InternshipEnrollment.find;
  const originalCountDocuments = InternshipEnrollment.countDocuments;

  Candidate.find = () => mockFindChain([]);
  User.find = () => mockFindChain([]);
  InternshipEnrollment.find = () => mockEnrollmentFindChain([]);
  InternshipEnrollment.countDocuments = async () => 0;

  try {
    const result = await findEnrollments({
      search: "NONEXISTENT-ID",
      page: 1,
      limit: 10,
    });

    assert.deepEqual(result.enrollments, []);
    assert.equal(result.totalRecords, 0);
  } finally {
    Candidate.find = originalCandidateFind;
    User.find = originalUserFind;
    InternshipEnrollment.find = originalEnrollmentFind;
    InternshipEnrollment.countDocuments = originalCountDocuments;
  }
});
