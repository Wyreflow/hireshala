import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { getJobApplicantsService } = await import(
  "../src/modules/admin/job-management/services/job-applicants.service.js"
);
const { getJobApplicantsController } = await import(
  "../src/modules/admin/job-management/controllers/job-applicants.controller.js"
);
const {
  toApplicationStatus,
  toInterviewStatus,
  mapJobApplicant,
  summariseApplicants,
} = await import("../src/modules/admin/job-management/utils/job-applicants.utils.js");

const oid = () => new mongoose.Types.ObjectId();

const withStubs = async (stubs, fn) => {
  const originals = stubs.map(([target, key]) => target[key]);
  stubs.forEach(([target, key, impl]) => {
    target[key] = impl;
  });
  try {
    return await fn();
  } finally {
    stubs.forEach(([target, key], i) => {
      target[key] = originals[i];
    });
  }
};

const applicationQuery = (result, calls = {}) => {
  const q = {
    sort: (arg) => ((calls.sort = arg), q),
    populate: (...args) => ((calls.populate = args), q),
    lean: async () => result,
  };
  return q;
};

test("application statuses collapse into Pending / Selected / Rejected", () => {
  for (const s of ["SELECTED", "ACCEPTED", "OFFER_ACCEPTED", "JOINING_PENDING", "JOINED"]) {
    assert.equal(toApplicationStatus(s), "Selected");
  }
  for (const s of ["REJECTED", "WITHDRAWN", "OFFER_DECLINED", "NOT_JOINED"]) {
    assert.equal(toApplicationStatus(s), "Rejected");
  }
  for (const s of ["APPLIED", "UNDER_REVIEW", "ONHOLD", "SHORTLISTED", "INTERVIEW_SCHEDULED"]) {
    assert.equal(toApplicationStatus(s), "Pending");
  }
  assert.equal(toApplicationStatus("NOT_SHORTLISTED"), "Not Shortlisted");
});

test("interview is completed only after it was scheduled and the application moved on", () => {
  const scheduled = { status: "INTERVIEW_SCHEDULED", statusHistory: [{ status: "INTERVIEW_SCHEDULED" }] };
  const moved = { status: "SELECTED", statusHistory: [{ status: "APPLIED" }, { status: "INTERVIEW_SCHEDULED" }] };
  const withdrawn = { status: "WITHDRAWN", statusHistory: [{ status: "INTERVIEW_SCHEDULED" }] };

  assert.equal(toInterviewStatus(scheduled), "Pending");
  assert.equal(toInterviewStatus(moved), "Completed");
  assert.equal(toInterviewStatus(withdrawn), "Pending");
  assert.equal(toInterviewStatus({ status: "APPLIED" }), "Pending");
});

test("mapJobApplicant builds the row from the real candidate profile", () => {
  const candidateId = oid();
  const userId = oid();
  const application = {
    _id: oid(),
    status: "SELECTED",
    appliedAt: new Date("2026-11-20T10:00:00Z"),
    statusHistory: [{ status: "INTERVIEW_SCHEDULED" }],
    candidateId: {
      _id: userId,
      email: "asha@example.com",
      createdAt: new Date("2026-10-01T09:00:00Z"),
      lastLogin: new Date("2026-11-25T14:30:00Z"),
    },
  };
  const candidate = {
    _id: candidateId,
    userId,
    firstName: "Asha",
    lastName: "Rao",
    createdAt: new Date("2026-10-02T10:00:00Z"),
    profileCompleted: true,
    profileCompletionPercentage: 92,
    personal: {
      gender: "Female",
      contactNumber: "9876543210",
      dateOfBirth: new Date("2002-05-12T00:00:00Z"),
      currentAddress: { city: "Pune", state: "Maharashtra" },
      permanentAddress: { address: { state: "Gujarat" } },
    },
    academics: {
      higherEducation: {
        collegeName: "COEP",
        collegeState: "Maharashtra",
        degree: "B.Tech",
        branch: "CSE",
        passingYear: 2025,
      },
      schoolEducation: {
        tenth: { percentageRange: "Above 60%" },
        twelfthOrDiploma: { percentageRange: "Below 60%" },
      },
    },
    preferences: { preferredRoles: ["Backend Developer"], skills: ["Node", "SQL"], openToWork: false },
    experience: {
      hasInternshipExperience: true,
      internshipExperiences: [{}, {}],
      hasFullTimeExperience: true,
      fullTimeExperiences: [{}],
    },
  };

  const row = mapJobApplicant(application, candidate, "SDE");

  assert.equal(row.id, String(application._id));
  assert.equal(row.candidateId, String(candidateId));
  assert.equal(row.userId, String(userId));
  assert.equal(row.uniqueId, `HS${String(userId).slice(-6).toUpperCase()}`);
  assert.equal(row.name, "Asha Rao");
  assert.equal(row.email, "asha@example.com");
  assert.equal(row.education, "B.Tech - CSE");
  assert.equal(row.appStatus, "Selected");
  assert.equal(row.interviewStatus, "Completed");
  assert.equal(row.mobileNo, "9876543210");
  assert.equal(row.appliedDate, "20 Nov 2026");
  assert.equal(row.dob, "12 May 2002");
  assert.equal(row.currentCity, "Pune");
  assert.equal(row.birthplaceState, "Gujarat");
  assert.equal(row.passingYear, "2025");
  assert.equal(row.tenthPercentage, "Above 60%");
  assert.equal(row.twelfthPercentage, "Below 60%");
  assert.equal(row.whichRoleLookingFor, "Backend Developer");
  assert.equal(row.internshipExp, "Yes");
  assert.equal(row.fullTimeExp, "Yes");
  assert.equal(row.totalExp, "1 full-time role");
  assert.equal(row.openToWork, "No");
  assert.equal(row.skills, "Node, SQL");
  assert.equal(row.status, "Complete Profile");
  assert.equal(row.profilePercentage, 92);
  assert.equal(row.profileCompletionPercentage, 92);
  assert.equal(row.currentState, "Maharashtra");
  assert.equal(row.collegeName, "COEP");
  assert.deepEqual(row.createdAt, new Date("2026-10-02T10:00:00Z"));
  assert.deepEqual(row.lastLogin, new Date("2026-11-25T14:30:00Z"));
});

test("mapJobApplicant never invents data when the profile is empty", () => {
  const row = mapJobApplicant(
    { _id: oid(), status: "APPLIED", candidateId: { _id: oid(), firstName: "Sam", lastName: "Lee" } },
    undefined,
    "SDE"
  );

  assert.equal(row.name, "Sam Lee");
  assert.equal(row.email, "Not provided");
  assert.equal(row.education, "Not provided");
  assert.equal(row.phone, "Not provided");
  assert.equal(row.appliedDate, "Not provided");
  assert.equal(row.gender, "Not provided");
  assert.equal(row.whichRoleLookingFor, "SDE");
  assert.equal(row.totalExp, "Fresher");
  assert.equal(row.internshipExp, "No");
  assert.equal(row.openToWork, "Yes");
  assert.equal(row.skills, "Not provided");
  assert.equal(row.status, "Incomplete Profile");
  assert.equal(row.profilePercentage, 0);
});

test("mapJobApplicant falls back for missing names, bad dates and internship-only experience", () => {
  const row = mapJobApplicant(
    { _id: oid(), status: "APPLIED", appliedAt: "not-a-date", candidateId: undefined },
    { experience: { internshipExperiences: [{}] }, personal: { gender: "  " } },
    "SDE"
  );

  assert.equal(row.name, "Candidate");
  assert.equal(row.uniqueId, "HS");
  assert.equal(row.appliedDate, "Not provided");
  assert.equal(row.gender, "Not provided");
  assert.equal(row.totalExp, "1 internship");
  assert.equal(mapJobApplicant({ _id: oid(), candidateId: {} }, { experience: { internshipExperiences: [{}, {}] } }, "SDE").totalExp, "2 internships");
});

test("summariseApplicants counts each bucket", () => {
  const summary = summariseApplicants([
    { appStatus: "Selected" },
    { appStatus: "Rejected" },
    { appStatus: "Rejected" },
    { appStatus: "Pending" },
  ]);

  assert.deepEqual(summary, { total: 4, selected: 1, rejected: 2, pending: 1 });
});

test("service throws 404 when the job does not exist", async () => {
  await withStubs([[Job, "findById", () => ({ then: (resolve) => resolve(null) })]], async () => {
    await assert.rejects(() => getJobApplicantsService(String(oid())), { statusCode: 404 });
  });
});

test("service returns real applicants newest first, joined with candidate profiles", async () => {
  const userA = oid();
  const candidateA = oid();
  const userB = oid();
  const calls = {};
  const applications = [
    { _id: oid(), status: "APPLIED", candidateId: { _id: userA, email: "a@x.com", studentId: "HS000111" } },
    { _id: oid(), status: "REJECTED", candidateId: { _id: userB, email: "b@x.com" } },
  ];
  const candidates = [{ _id: candidateA, userId: userA, firstName: "Ann", lastName: "Ray" }];
  let candidateFilter;

  const result = await withStubs(
    [
      [Job, "findById", () => ({ then: (resolve) => resolve({ title: "SDE" }) })],
      [Application, "find", (filter) => ((calls.filter = filter), applicationQuery(applications, calls))],
      [
        Candidate,
        "find",
        (filter) => ((candidateFilter = filter), { lean: async () => candidates }),
      ],
    ],
    () => getJobApplicantsService("job-1")
  );

  assert.deepEqual(calls.filter, { jobId: "job-1" });
  assert.deepEqual(calls.sort, { appliedAt: -1 });
  assert.deepEqual(candidateFilter, { userId: { $in: [userA, userB] } });
  assert.equal(result.applicants.length, 2);
  assert.equal(result.applicants[0].candidateId, String(candidateA));
  assert.equal(result.applicants[0].userId, String(userA));
  assert.equal(result.applicants[0].uniqueId, "HS000111");
  assert.equal(result.applicants[0].name, "Ann Ray");
  assert.equal(result.applicants[1].candidateId, null);
  assert.equal(result.applicants[1].userId, String(userB));
  assert.equal(result.applicants[1].uniqueId, `HS${String(userB).slice(-6).toUpperCase()}`);
  assert.equal(result.applicants[1].name, "Candidate");
  assert.deepEqual(result.summary, { total: 2, selected: 0, rejected: 1, pending: 1 });
});

test("service returns an empty result without querying candidates when nobody applied", async () => {
  let candidateQueried = false;

  const result = await withStubs(
    [
      [Job, "findById", () => ({ then: (resolve) => resolve({ title: "SDE" }) })],
      [Application, "find", () => applicationQuery([])],
      [Candidate, "find", () => ((candidateQueried = true), { lean: async () => [] })],
    ],
    () => getJobApplicantsService("job-1")
  );

  assert.equal(candidateQueried, false);
  assert.deepEqual(result, {
    applicants: [],
    summary: { total: 0, selected: 0, rejected: 0, pending: 0 },
  });
});

test("controller responds with the applicants payload", async () => {
  let body;
  const res = { json: (payload) => (body = payload) };

  await withStubs(
    [
      [Job, "findById", () => ({ then: (resolve) => resolve({ title: "SDE" }) })],
      [Application, "find", () => applicationQuery([])],
    ],
    () => new Promise((resolve, reject) =>
      getJobApplicantsController({ validatedParams: { jobId: "job-1" } }, res, (err) =>
        err ? reject(err) : resolve()
      ).then(resolve, reject)
    )
  );

  assert.equal(body.statusCode, 200);
  assert.deepEqual(body.data.applicants, []);
});
