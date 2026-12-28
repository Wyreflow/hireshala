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
const { default: Job } = await import(
  "../src/modules/job/models/job.model.js"
);
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: applicationRepository } = await import(
  "../src/modules/application/repositories/application.repository.js"
);
const { default: applicationService } = await import(
  "../src/modules/application/services/application.service.js"
);
const { getRecruiterApplicationStatsController } = await import(
  "../src/modules/application/controllers/application.controller.js"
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

const createFindChain = (result, tracker) => {
  const chain = {
    sort: (arg) => ((tracker.sort = arg), chain),
    skip: (arg) => ((tracker.skip = arg), chain),
    limit: (arg) => ((tracker.limit = arg), chain),
    populate: (path, select) => {
      tracker.populates.push({ path, select });
      return chain;
    },
    select: (fields) => ((tracker.select = fields), chain),
    lean: async () => result,
  };
  return chain;
};

test("getRecruiterApplications populates job/internship compensation and maps candidate mobile and skills", async () => {
  const userJob = oid();
  const userIntern = oid();
  const userUnpaid = oid();
  const userMissing = oid();
  const jobId = oid();
  const internPaidId = oid();
  const internUnpaidId = oid();

  const rawApplications = [
    {
      _id: oid(),
      applicationType: "JOB",
      status: "APPLIED",
      candidateId: {
        _id: userJob,
        firstName: "Asha",
        lastName: "Rao",
        email: "asha@example.com",
      },
      jobId: {
        _id: jobId,
        title: "Backend Engineer",
        department: "Engineering",
        workMode: "REMOTE",
        package: { isNotDisclosed: false, minCTC: 600000, maxCTC: 1000000 },
      },
      internshipId: null,
    },
    {
      _id: oid(),
      applicationType: "INTERNSHIP",
      status: "APPLIED",
      candidateId: {
        _id: userIntern,
        firstName: "Nand",
        lastName: "Sharma",
        email: "nand@example.com",
      },
      jobId: null,
      internshipId: {
        _id: internPaidId,
        title: "Software Engineer",
        department: "Product",
        workMode: "HYBRID",
        internshipType: "Paid",
        stipend: { min: 15000, max: 20000 },
      },
    },
    {
      _id: oid(),
      applicationType: "INTERNSHIP",
      status: "SHORTLISTED",
      candidateId: {
        _id: userUnpaid,
        firstName: "Riya",
        lastName: "Verma",
        email: "riya@example.com",
      },
      jobId: null,
      internshipId: {
        _id: internUnpaidId,
        title: "Design Intern",
        department: "Design",
        workMode: "ONSITE",
        internshipType: "Unpaid",
        stipend: { min: 0, max: 0 },
      },
    },
    {
      _id: oid(),
      applicationType: "JOB",
      status: "APPLIED",
      candidateId: {
        _id: userMissing,
        firstName: "Kabir",
        lastName: "Sen",
        email: "kabir@example.com",
      },
      jobId: {
        _id: jobId,
        title: "QA Engineer",
        department: "Quality",
        workMode: "WORK_FROM_OFFICE",
        package: { isNotDisclosed: true, minCTC: null, maxCTC: null },
      },
      internshipId: null,
    },
  ];

  const candidateDocs = [
    {
      userId: userJob,
      firstName: "Asha",
      lastName: "Rao",
      personal: { contactNumber: "9876543210", whatsappNumber: "9876500000" },
      preferences: { skills: ["Node.js", "MongoDB"] },
      resume: { url: "https://example.com/asha.pdf" },
    },
    {
      userId: userIntern,
      firstName: "Nand",
      lastName: "Sharma",
      personal: { whatsappNumber: "9123456789" },
      preferences: { skills: ["React", "TypeScript"] },
    },
    {
      userId: userUnpaid,
      firstName: "Riya",
      lastName: "Verma",
      personal: {},
      preferences: { skills: [] },
    },
  ];

  const appTracker = { populates: [] };
  const candTracker = { populates: [] };

  const result = await withStubs(
    [
      [Application, "find", () => createFindChain(rawApplications, appTracker)],
      [Application, "countDocuments", async () => rawApplications.length],
      [Candidate, "find", () => createFindChain(candidateDocs, candTracker)],
    ],
    () =>
      applicationRepository.getRecruiterApplications({
        jobIds: [jobId],
        internshipIds: [internPaidId, internUnpaidId],
        page: 1,
        limit: 10,
      })
  );

  // Verify opportunity compensation & department are populated
  const jobPop = appTracker.populates.find((p) => p.path === "jobId");
  const internPop = appTracker.populates.find((p) => p.path === "internshipId");
  assert.ok(jobPop?.select.includes("package"));
  assert.ok(jobPop?.select.includes("department"));
  assert.ok(internPop?.select.includes("stipend"));
  assert.ok(internPop?.select.includes("internshipType"));
  assert.ok(internPop?.select.includes("department"));

  // Verify only preferences.skills is selected on Candidate (not full preferences)
  assert.ok(candTracker.select.includes("preferences.skills"));
  assert.equal(candTracker.select.split(/\s+/).includes("preferences"), false);

  assert.equal(result.applications.length, 4);

  // Applicant 1: Job + contactNumber + preferences.skills
  const [app1, app2, app3, app4] = result.applications;
  assert.equal(app1.candidateId.phone, "9876543210");
  assert.equal(app1.candidateId.personal.contactNumber, "9876543210");
  assert.deepEqual(app1.candidateId.skills, ["Node.js", "MongoDB"]);
  assert.deepEqual(app1.candidateId.preferences, { skills: ["Node.js", "MongoDB"] });
  assert.deepEqual(app1.jobId.package, { isNotDisclosed: false, minCTC: 600000, maxCTC: 1000000 });

  // Applicant 2: Paid Internship + whatsappNumber fallback + preferences.skills
  assert.equal(app2.candidateId.phone, "9123456789");
  assert.deepEqual(app2.candidateId.skills, ["React", "TypeScript"]);
  assert.deepEqual(app2.internshipId.stipend, { min: 15000, max: 20000 });
  assert.equal(app2.internshipId.internshipType, "Paid");

  // Applicant 3: Unpaid Internship + empty optional profile fields
  assert.equal(app3.candidateId.phone, "");
  assert.deepEqual(app3.candidateId.skills, []);
  assert.equal(app3.internshipId.internshipType, "Unpaid");

  // Applicant 4: Missing Candidate profile document + undisclosed job package
  assert.equal(app4.candidateId.phone, "");
  assert.deepEqual(app4.candidateId.skills, []);
  assert.equal(app4.jobId.package.isNotDisclosed, true);
});

test("getCandidateProfile retrieves mobile from personal.contactNumber, skills from preferences.skills, and opportunity compensation", async () => {
  const userId = oid();
  const appId = oid();
  const appTracker = { populates: [] };
  const candTracker = { populates: [] };

  const applicationDoc = {
    _id: appId,
    applicationType: "INTERNSHIP",
    candidateId: { _id: userId, firstName: "Nand", lastName: "Sharma", email: "nand@example.com" },
    jobId: null,
    internshipId: {
      _id: oid(),
      title: "Software Engineer",
      department: "Engineering",
      internshipType: "Paid",
      stipend: { min: 12000, max: 18000 },
    },
    resumeId: null,
  };

  const candidateDoc = {
    userId,
    firstName: "Nand",
    lastName: "Sharma",
    personal: { contactNumber: "9988776655" },
    academics: { higherEducation: { degree: "B.Tech" } },
    experience: { hasInternshipExperience: false },
    preferences: { skills: ["JavaScript", "React"], preferredRoles: ["Frontend"] },
    resume: { url: "https://example.com/resume.pdf" },
  };

  const profile = await withStubs(
    [
      [Application, "findById", () => createFindChain(applicationDoc, appTracker)],
      [Candidate, "findOne", () => createFindChain(candidateDoc, candTracker)],
    ],
    () => applicationRepository.getCandidateProfile(appId)
  );

  const internPop = appTracker.populates.find((p) => p.path === "internshipId");
  const jobPop = appTracker.populates.find((p) => p.path === "jobId");
  assert.ok(internPop?.select.includes("stipend"));
  assert.ok(internPop?.select.includes("internshipType"));
  assert.ok(jobPop?.select.includes("package"));
  assert.ok(candTracker.select.includes("preferences.skills"));

  assert.equal(profile.candidate.phone, "9988776655");
  assert.deepEqual(profile.candidate.skills, ["JavaScript", "React"]);
  assert.deepEqual(profile.candidate.preferences, { skills: ["JavaScript", "React"] });
  assert.deepEqual(profile.internshipId.stipend, { min: 12000, max: 18000 });
});

test("getCandidateProfile handles missing optional candidate profile data without throwing", async () => {
  const userId = oid();
  const appId = oid();
  const appTracker = { populates: [] };
  const candTracker = { populates: [] };

  const applicationDoc = {
    _id: appId,
    applicationType: "JOB",
    candidateId: { _id: userId, firstName: "Sam", lastName: "Lee", email: "sam@example.com" },
    jobId: { _id: oid(), title: "Analyst", package: { isNotDisclosed: true } },
    internshipId: null,
    resumeId: null,
  };

  const profile = await withStubs(
    [
      [Application, "findById", () => createFindChain(applicationDoc, appTracker)],
      [Candidate, "findOne", () => createFindChain(null, candTracker)],
    ],
    () => applicationRepository.getCandidateProfile(appId)
  );

  assert.equal(profile.candidate.name, "Sam Lee");
  assert.equal(profile.candidate.phone, null);
  assert.deepEqual(profile.candidate.skills, []);
});

test("getRecruiterApplicationStats scopes stats to the requested job or internship and computes pendingInterview", async () => {
  const userId = oid();
  const recruiterDocId = oid();
  const job1 = oid();
  const job2 = oid();
  const int1 = oid();
  let capturedMatch = null;

  const selectLeanChain = (result) => ({
    select: () => ({
      lean: async () => result,
    }),
  });

  await withStubs(
    [
      [Recruiter, "findOne", () => selectLeanChain({ _id: recruiterDocId })],
      [Job, "find", () => selectLeanChain([{ _id: job1 }, { _id: job2 }])],
      [Job, "findOne", (q) => selectLeanChain(String(q._id) === String(job1) ? { _id: job1, title: "Backend Dev" } : null)],
      [Internship, "find", () => selectLeanChain([{ _id: int1 }])],
      [Internship, "findOne", (q) => selectLeanChain(String(q._id) === String(int1) ? { _id: int1, title: "Design Intern" } : null)],
      [
        Application,
        "aggregate",
        async (pipeline) => {
          capturedMatch = pipeline[0].$match;
          return [
            { _id: "APPLIED", count: 2 },
            { _id: "INTERVIEW_SCHEDULED", count: 1 },
            { _id: "SHORTLISTED", count: 3 },
            { _id: "ACCEPTED", count: 1 },
            { _id: "JOINED", count: 1 },
            { _id: "REJECTED", count: 1 },
          ];
        },
      ],
    ],
    async () => {
      const jobStats = await applicationService.getRecruiterApplicationStats(userId, {
        jobId: String(job1),
      });

      assert.equal(capturedMatch.$or.length, 1);
      assert.deepEqual(capturedMatch.$or[0].jobId.$in.map(String), [String(job1)]);
      assert.equal(jobStats.opportunityTitle, "Backend Dev");
      assert.equal(jobStats.totalApplications, 9);
      assert.equal(jobStats.pendingInterview, 3);
      assert.equal(jobStats.shortlisted, 3);
      assert.equal(jobStats.selected, 2);

      // Works for an internship ID too
      const intStats = await applicationService.getRecruiterApplicationStats(userId, {
        jobId: String(int1),
      });
      assert.equal(capturedMatch.$or.length, 1);
      assert.deepEqual(capturedMatch.$or[0].internshipId.$in.map(String), [String(int1)]);
      assert.equal(intStats.opportunityTitle, "Design Intern");

      // Unowned post returns zeros without querying aggregate
      capturedMatch = null;
      const unownedStats = await applicationService.getRecruiterApplicationStats(userId, {
        jobId: String(oid()),
      });
      assert.equal(capturedMatch, null);
      assert.equal(unownedStats.totalApplications, 0);
      assert.equal(unownedStats.pendingInterview, 0);
      assert.equal(unownedStats.shortlisted, 0);
      assert.equal(unownedStats.selected, 0);
    }
  );
});

test("getRecruiterApplicationStatsController forwards query jobId to applicationService", async () => {
  const expected = { totalApplications: 4, pendingInterview: 2, shortlisted: 1, selected: 1 };
  let capturedArgs = null;
  const req = { user: { id: "u-1" }, query: { jobId: "job-abc" } };
  let responseStatus = null;
  let responsePayload = null;
  const res = {
    status(code) {
      responseStatus = code;
      return this;
    },
    json(payload) {
      responsePayload = payload;
      return this;
    },
  };

  await withStubs(
    [
      [
        applicationService,
        "getRecruiterApplicationStats",
        async (recId, filters) => {
          capturedArgs = { recId, filters };
          return expected;
        },
      ],
    ],
    async () => {
      await getRecruiterApplicationStatsController(req, res, () => {});
    }
  );

  assert.equal(responseStatus, 200);
  assert.deepEqual(capturedArgs, {
    recId: "u-1",
    filters: { jobId: "job-abc", internshipId: undefined, applicationType: undefined },
  });
  assert.deepEqual(responsePayload.data, expected);
});

test("getRecruiterApplications expands PENDING_INTERVIEW status filter and blocks invalid jobId", async () => {
  const jobId = oid();
  const seenQueries = [];
  const appTracker = { populates: [] };
  const candTracker = { populates: [] };

  await withStubs(
    [
      [
        Application,
        "find",
        (q) => {
          seenQueries.push(q);
          return createFindChain([], appTracker);
        },
      ],
      [Application, "countDocuments", async () => 0],
      [Candidate, "find", () => createFindChain([], candTracker)],
    ],
    async () => {
      await applicationRepository.getRecruiterApplications({
        jobIds: [jobId],
        internshipIds: [],
        jobId: String(jobId),
        status: "PENDING_INTERVIEW",
      });
      await applicationRepository.getRecruiterApplications({
        jobIds: [jobId],
        internshipIds: [],
        jobId: "not-a-valid-id",
      });
    }
  );

  const pendingQuery = JSON.stringify(seenQueries[0]);
  assert.ok(pendingQuery.includes("APPLIED"));
  assert.ok(pendingQuery.includes("UNDER_REVIEW"));
  assert.ok(pendingQuery.includes("INTERVIEW_SCHEDULED"));
  assert.ok(JSON.stringify(seenQueries[1]).includes('"_id":null'));
});

test("NOT_SHORTLISTED is a valid Status enum, normalized by validation, and persisted via updateApplicationStatus", async () => {
  const { Status } = await import("../src/modules/application/models/application.model.js");
  const { validateApplicationStatusBody } = await import(
    "../src/modules/application/validations/application.validation.js"
  );
  const { default: applicationService } = await import(
    "../src/modules/application/services/application.service.js"
  );

  assert.equal(Status.NOT_SHORTLISTED, "NOT_SHORTLISTED");

  // Validation normalizes "Not Shortlisted" -> "NOT_SHORTLISTED"
  let nextCalled = false;
  const req = { body: { status: "Not Shortlisted" } };
  validateApplicationStatusBody(req, { status: () => ({ json: () => {} }) }, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(req.body.status, "NOT_SHORTLISTED");

  // Service persists NOT_SHORTLISTED only from initial screening stages (APPLIED, UNDER_REVIEW, ONHOLD)
  const appId = oid();
  const recruiterId = oid();
  const candidateUserId = oid();
  const jobId = oid();
  let currentStatus = "APPLIED";
  const savedApp = {
    _id: appId,
    candidateId: candidateUserId,
    applicationType: "JOB",
    jobId,
    status: "APPLIED",
    statusHistory: [],
    save: async function () {
      return this;
    },
  };

  await withStubs(
    [
      [
        Application,
        "findById",
        (id) => {
          if (String(id) !== String(appId)) return null;
          return {
            populate: () => ({
              populate: () => ({
                lean: async () => ({ _id: appId, jobId: { recruiterId } }),
              }),
            }),
            then: (resolve, reject) => Promise.resolve(savedApp).then(resolve, reject),
          };
        },
      ],
      [
        Application,
        "findOne",
        () => ({
          populate: () => ({
            populate: () => ({
              lean: async () => ({
                _id: appId,
                candidateId: candidateUserId,
                applicationType: "JOB",
                status: currentStatus,
                jobId: { title: "SDE" },
              }),
            }),
          }),
        }),
      ],
      [
        Recruiter,
        "findOne",
        () => ({
          select: async () => ({ _id: recruiterId }),
        }),
      ],
    ],
    async () => {
      for (const allowedFrom of ["APPLIED", "UNDER_REVIEW", "ONHOLD"]) {
        currentStatus = allowedFrom;
        savedApp.status = allowedFrom;
        const updated = await applicationService.updateApplicationStatus(
          appId,
          recruiterId,
          "NOT_SHORTLISTED",
        );
        assert.equal(updated.status, "NOT_SHORTLISTED");
        assert.equal(updated.statusHistory.at(-1).status, "NOT_SHORTLISTED");
      }

      for (const blockedFrom of [
        "SHORTLISTED",
        "INTERVIEW_SCHEDULED",
        "SELECTED",
        "ACCEPTED",
        "REJECTED",
        "WITHDRAWN",
        "NOT_SHORTLISTED",
      ]) {
        currentStatus = blockedFrom;
        savedApp.status = blockedFrom;
        await assert.rejects(
          () =>
            applicationService.updateApplicationStatus(
              appId,
              recruiterId,
              "NOT_SHORTLISTED",
            ),
          { statusCode: 400, code: "INVALID_STATUS_TRANSITION" },
        );
      }
    }
  );
});
