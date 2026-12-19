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
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { getInternshipApplicantsService } = await import(
  "../src/modules/admin/internship-list/services/internship-applicants.service.js"
);
const { getInternshipApplicantsController } = await import(
  "../src/modules/admin/internship-list/controllers/internship-applicants.controller.js"
);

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

const internshipQuery = (result, calls = {}) => {
  const q = {
    select: (fields) => ((calls.select = fields), q),
    lean: async () => result,
  };
  return q;
};

const applicationQuery = (result, calls = {}) => {
  const q = {
    sort: (arg) => ((calls.sort = arg), q),
    populate: (...args) => ((calls.populate = args), q),
    lean: async () => result,
  };
  return q;
};

test("service throws 404 when the internship does not exist", async () => {
  await withStubs([[Internship, "findById", () => internshipQuery(null)]], async () => {
    await assert.rejects(() => getInternshipApplicantsService(String(oid())), {
      statusCode: 404,
    });
  });
});

test("service returns real internship applicants newest first with candidate profiles", async () => {
  const userA = oid();
  const candidateA = oid();
  const userB = oid();
  const calls = {};
  const applications = [
    { _id: oid(), status: "SELECTED", candidateId: { _id: userA, email: "a@x.com", studentId: "HSINT001" } },
    { _id: oid(), status: "APPLIED", candidateId: { _id: userB, email: "b@x.com" } },
  ];
  const candidates = [
    { _id: candidateA, userId: userA, firstName: "Ann", lastName: "Ray", preferences: {} },
  ];
  let candidateFilter;

  const result = await withStubs(
    [
      [Internship, "findById", () => internshipQuery({ title: "Design Intern" })],
      [
        Application,
        "find",
        (filter) => ((calls.filter = filter), applicationQuery(applications, calls)),
      ],
      [
        Candidate,
        "find",
        (filter) => ((candidateFilter = filter), { lean: async () => candidates }),
      ],
    ],
    () => getInternshipApplicantsService("int-1")
  );

  assert.deepEqual(calls.filter, { internshipId: "int-1" });
  assert.deepEqual(calls.sort, { appliedAt: -1 });
  assert.deepEqual(calls.populate, [
    "candidateId",
    "firstName lastName email studentId createdAt lastLogin",
  ]);
  assert.deepEqual(candidateFilter, { userId: { $in: [userA, userB] } });
  assert.equal(result.applicants[0].candidateId, String(candidateA));
  assert.equal(result.applicants[0].userId, String(userA));
  assert.equal(result.applicants[0].uniqueId, "HSINT001");
  assert.equal(result.applicants[0].name, "Ann Ray");
  assert.equal(result.applicants[0].appStatus, "Selected");
  assert.equal(result.applicants[0].whichRoleLookingFor, "Design Intern");
  assert.equal(result.applicants[1].candidateId, null);
  assert.equal(result.applicants[1].userId, String(userB));
  assert.equal(result.applicants[1].uniqueId, `HS${String(userB).slice(-6).toUpperCase()}`);
  assert.equal(result.applicants[1].name, "Candidate");
  assert.deepEqual(result.summary, { total: 2, selected: 1, rejected: 0, pending: 1 });
});

test("service skips the candidate lookup when nobody applied", async () => {
  let candidateQueried = false;

  const result = await withStubs(
    [
      [Internship, "findById", () => internshipQuery({ title: "Design Intern" })],
      [Application, "find", () => applicationQuery([])],
      [Candidate, "find", () => ((candidateQueried = true), { lean: async () => [] })],
    ],
    () => getInternshipApplicantsService("int-1")
  );

  assert.equal(candidateQueried, false);
  assert.deepEqual(result, {
    applicants: [],
    summary: { total: 0, selected: 0, rejected: 0, pending: 0 },
  });
});

test("controller responds with the applicants payload", async () => {
  let status;
  let body;
  const res = {
    status: (code) => ((status = code), res),
    json: (payload) => (body = payload),
  };

  await withStubs(
    [
      [Internship, "findById", () => internshipQuery({ title: "Design Intern" })],
      [Application, "find", () => applicationQuery([])],
    ],
    () =>
      new Promise((resolve, reject) => {
        getInternshipApplicantsController(
          { validatedParams: { id: "int-1" } },
          res,
          (err) => (err ? reject(err) : resolve())
        ).then(resolve, reject);
      })
  );

  assert.equal(status, 200);
  assert.deepEqual(body.data.applicants, []);
});
