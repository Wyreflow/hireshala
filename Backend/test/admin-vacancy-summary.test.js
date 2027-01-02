import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Application } = await import("../src/modules/application/models/application.model.js");
const {
  buildJobVacancyPipeline,
  buildInternshipVacancyPipeline,
  getVacancySummary,
  getVacanciesList,
} = await import("../src/modules/admin/vacancies/repositories/vacancies.repository.js");
const {
  getVacancySummaryService,
  getVacanciesListService,
} = await import("../src/modules/admin/vacancies/services/vacancies.service.js");
const { adminMiddleware } = await import("../src/middlewares/admin.middleware.js");
const {
  getVacancySummaryController,
  getVacanciesListController,
} = await import("../src/modules/admin/vacancies/controllers/vacancies.controller.js");
const vacanciesRouter = (await import(
  "../src/modules/admin/vacancies/routes/vacancies.routes.js"
)).default;
const { default: adminRouter } = await import("../src/modules/admin/admin.routes.js");
const { default: errorHandler } = await import(
  "../src/middlewares/errorHandler.middleware.js"
);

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

test("job vacancy aggregation excludes drafts, closed posts and expired deadlines", () => {
  const now = new Date("2026-12-02T10:00:00.000Z");
  const pipeline = buildJobVacancyPipeline(now);
  const match = pipeline[0].$match;

  assert.equal(match.status, "PUBLISHED");
  assert.deepEqual(match.$or, [
    { applicationEndDate: null },
    { applicationEndDate: { $exists: false } },
    { applicationEndDate: { $gte: now } },
  ]);
  assert.equal("$match" in pipeline[0], true);
  assert.equal(pipeline[1].$group.totalVacancies.$sum, 1);
  assert.equal(pipeline[1].$group.totalOpenings.$sum, "$numberOfOpenings");
});

test("internship vacancy aggregation excludes closed, inactive and expired records", () => {
  const now = new Date("2026-12-02T10:00:00.000Z");
  const pipeline = buildInternshipVacancyPipeline(now);
  const match = pipeline[0].$match;

  assert.equal(match.status, "PUBLISHED");
  assert.equal(match.isActive, true);
  assert.deepEqual(match.applicationDeadline, { $gte: now });
});

test("premium records are included because aggregation has no premium or managed exclusions", () => {
  const jobPipeline = JSON.stringify(buildJobVacancyPipeline());
  const internshipPipeline = JSON.stringify(buildInternshipVacancyPipeline());

  assert.equal(jobPipeline.includes("postedByType"), false);
  assert.equal(jobPipeline.includes("plan"), false);
  assert.equal(jobPipeline.includes("isPaid"), false);
  assert.equal(internshipPipeline.includes("postedByType"), false);
  assert.equal(internshipPipeline.includes("plan"), false);
  assert.equal(internshipPipeline.includes("isPaid"), false);
});

test("vacancy summary sums postings and openings while missing openings contribute zero", async () => {
  await withStubs(
    [
      [Job, "aggregate", async () => [{ totalOpenings: 12, totalVacancies: 3 }]],
      [Internship, "aggregate", async () => [{ totalOpenings: 8, totalVacancies: 2 }]],
    ],
    async () => {
      assert.deepEqual(await getVacancySummary(), {
        totalOpenings: 20,
        totalVacancies: 5,
      });
    },
  );

  await withStubs(
    [
      [Job, "aggregate", async () => []],
      [Internship, "aggregate", async () => []],
    ],
    async () => {
      assert.deepEqual(await getVacancySummary(), {
        totalOpenings: 0,
        totalVacancies: 0,
      });
    },
  );
});

test("vacancy summary service returns repository totals", async () => {
  await withStubs(
    [
      [Job, "aggregate", async () => [{ totalOpenings: 4, totalVacancies: 2 }]],
      [Internship, "aggregate", async () => [{ totalOpenings: 3, totalVacancies: 1 }]],
    ],
    async () => {
      assert.deepEqual(await getVacancySummaryService(), {
        totalOpenings: 7,
        totalVacancies: 3,
      });
    },
  );
});

test("admin middleware rejects non-admin roles", async () => {
  await assert.rejects(
    () =>
      new Promise((resolve, reject) => {
        adminMiddleware(
          { user: { role: "recruiter" }, baseUrl: "/api/v1/admin/vacancies" },
          {},
          (error) => (error ? reject(error) : resolve()),
        );
      }),
    (error) => error.statusCode === 403,
  );
});

test("admin middleware allows admin and superadmin roles", async () => {
  for (const role of ["admin", "superadmin"]) {
    let nextCalled = false;
    await adminMiddleware(
      { user: { role }, baseUrl: "/api/v1/admin/vacancies" },
      {},
      () => {
        nextCalled = true;
      },
    );
    assert.equal(nextCalled, true);
  }
});

test("vacancy summary route returns the service response", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/admin/vacancies", vacanciesRouter);
  app.use(errorHandler);

  await withStubs(
    [
      [Job, "aggregate", async () => [{ totalOpenings: 5, totalVacancies: 2 }]],
      [Internship, "aggregate", async () => [{ totalOpenings: 7, totalVacancies: 3 }]],
    ],
    async () => {
      const response = await request(app).get("/api/v1/admin/vacancies/summary");

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.statusCode, 200);
      assert.deepEqual(response.body.data, {
        totalOpenings: 12,
        totalVacancies: 5,
      });
    },
  );
});

test("vacancy summary controller sends a successful ApiResponse", async () => {
  await withStubs(
    [
      [Job, "aggregate", async () => [{ totalOpenings: 6, totalVacancies: 2 }]],
      [Internship, "aggregate", async () => [{ totalOpenings: 4, totalVacancies: 1 }]],
    ],
    async () => {
      const response = {
        statusCode: null,
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          this.body = body;
          return this;
        },
      };

      await getVacancySummaryController({}, response, (error) => {
        throw error;
      });

      assert.equal(response.statusCode, null);
      assert.equal(response.body.success, true);
      assert.equal(response.body.statusCode, 200);
      assert.equal(response.body.message, "Vacancy summary fetched successfully");
      assert.deepEqual(response.body.data, {
        totalOpenings: 10,
        totalVacancies: 3,
      });
    },
  );
});

test("repository handles malformed aggregate rows and aggregate failures", async () => {
  await withStubs(
    [
      [Job, "aggregate", async () => [{ totalOpenings: "invalid", totalVacancies: null }]],
      [Internship, "aggregate", async () => [{ totalOpenings: 3, totalVacancies: 1 }]],
    ],
    async () => {
      assert.deepEqual(await getVacancySummary(), {
        totalOpenings: 3,
        totalVacancies: 1,
      });
    },
  );

  await assert.rejects(
    withStubs(
      [
        [Job, "aggregate", async () => { throw new Error("job aggregation failed"); }],
        [Internship, "aggregate", async () => []],
      ],
      () => getVacancySummary(),
    ),
    /job aggregation failed/,
  );
});

test("vacancy controller forwards repository and service errors", async () => {
  await assert.rejects(
    withStubs(
      [
        [Job, "aggregate", async () => { throw new Error("vacancy repository failed"); }],
        [Internship, "aggregate", async () => []],
      ],
      async () =>
        new Promise((resolve, reject) => {
          getVacancySummaryController({}, {}, (error) => {
            if (error) reject(error);
            else resolve();
          });
        }),
    ),
    /vacancy repository failed/,
  );
});

test("admin middleware rejects missing authentication and recruiter access", async () => {
  await assert.rejects(
    () =>
      new Promise((resolve, reject) => {
        adminMiddleware(
          { user: null, baseUrl: "/api/v1/admin/vacancies" },
          {},
          (error) => (error ? reject(error) : resolve()),
        );
      }),
    (error) => error.statusCode === 401,
  );

  await assert.rejects(
    () =>
      new Promise((resolve, reject) => {
        adminMiddleware(
          { user: { role: "candidate" }, baseUrl: "/api/v1/admin/vacancies" },
          {},
          (error) => (error ? reject(error) : resolve()),
        );
      }),
    (error) => error.statusCode === 403,
  );
});

test("mounted admin vacancy route returns 401 without authentication", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/admin", adminRouter);
  app.use(errorHandler);

  const response = await request(app).get("/api/v1/admin/vacancies/summary");

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
});

test("vacancy service forwards repository errors", async () => {
  await assert.rejects(
    withStubs(
      [
        [Job, "aggregate", async () => { throw new Error("service repository failed"); }],
        [Internship, "aggregate", async () => []],
      ],
      () => getVacancySummaryService(),
    ),
    /service repository failed/,
  );
});

const makePopulateChain = (rows) => ({
  populate: () => makePopulateChain(rows),
  lean: async () => rows,
});

test("getVacanciesList maps live jobs, internships, and premium opportunities accurately", async () => {
  const jobRegularId = "67a000000000000000000101";
  const jobPremiumId = "67a000000000000000000102";
  const internId = "67a000000000000000000201";

  const mockJobs = [
    {
      _id: jobRegularId,
      jobId: "JOB-LIVE-101",
      title: "Backend Engineer",
      experience: "2-4 Years",
      numberOfOpenings: 3,
      package: { isNotDisclosed: false, minCTC: 800000, maxCTC: 1200000 },
      workMode: "WORK_FROM_OFFICE",
      location: { city: "Pune", state: "Maharashtra" },
      preferredQualifications: [],
      eligibility: ["B.Tech CS"],
      skills: ["Node.js", "MongoDB"],
      isPaid: false,
      plan: "FREE",
      postingPlan: "free",
      publishedAt: new Date("2026-12-03T10:00:00.000Z"),
      applicationEndDate: new Date("2026-12-25T00:00:00.000Z"),
      companyId: {
        organizationName: "Acme Soft",
        companyType: "Startup",
        officialEmail: "hr@acme.example",
        website: "https://acme.example",
      },
      recruiterId: {
        _id: "65f1234567890abcde439011",
        recruiterUniqueId: "HSR439011",
        firstName: "Riya",
        lastName: "Sen",
        employeeId: "EMP-11",
        personalEmail: "riya@acme.example",
        contactNumber: "+91 90000 11111",
      },
    },
    {
      _id: jobPremiumId,
      jobId: "JOB-LIVE-102",
      title: "Lead Architect",
      experience: "5+ Years",
      numberOfOpenings: 2,
      package: { isNotDisclosed: false, minCTC: 24, maxCTC: 30 },
      workMode: "HYBRID",
      location: { city: "Bengaluru", state: "Karnataka" },
      isPaid: true,
      postingPlan: "premium",
      publishedAt: new Date("2026-12-04T10:00:00.000Z"),
      companyId: { organizationName: "Cloud Nine" },
      recruiterId: {
        _id: "65f1234567890abcde439022",
        recruiterUniqueId: "HSR439022",
        firstName: "Arjun",
        lastName: "Rao",
        employeeId: "EMP-CHANGED",
        managedHiringHrId: "HR-9022",
      },
    },
  ];

  const mockInternships = [
    {
      _id: internId,
      title: "Product Design Intern",
      numberOfOpenings: 4,
      stipend: { min: 15000, max: 20000 },
      internshipType: "Paid",
      workMode: "REMOTE",
      location: "Remote",
      isPaid: false,
      plan: "FREE",
      publishedAt: new Date("2026-12-02T10:00:00.000Z"),
      applicationDeadline: new Date("2026-12-20T00:00:00.000Z"),
      companyId: { organizationName: "Design Hub", industry: "Design" },
      recruiterId: { firstName: "Meera", lastName: "Joshi" },
    },
  ];

  await withStubs(
    [
      [Job, "find", () => makePopulateChain(mockJobs)],
      [Internship, "find", () => makePopulateChain(mockInternships)],
      [
        Application,
        "aggregate",
        async () => [
          { _id: jobRegularId, count: 14 },
          { _id: internId, count: 9 },
        ],
      ],
    ],
    async () => {
      const result = await getVacanciesList(new Date("2026-12-05T00:00:00.000Z"));
      assert.deepEqual(result.summary, { totalOpenings: 9, totalVacancies: 3 });
      assert.deepEqual(result.stats, {
        totalOpenings: 9,
        totalVacancies: 3,
        jobOpenings: 3,
        internshipOpenings: 4,
        premiumOpenings: 2,
        activeJobs: 1,
        activeInternships: 1,
        activePremium: 1,
      });

      assert.equal(result.vacancies.length, 3);
      assert.equal(result.vacancies[0].jobId, "JOB-LIVE-102");
      assert.equal(result.vacancies[0].category, "Premium Opportunity");
      assert.equal(result.vacancies[0].ctc, "24 - 30 LPA");

      assert.equal(result.vacancies[1].jobId, "JOB-LIVE-101");
      assert.equal(result.vacancies[1].ctc, "8 - 12 LPA");
      assert.equal(result.vacancies[1].ctcVal, 8);
      assert.equal(result.vacancies[1].freshersOrExperienced, "Only experienced");
      assert.equal(result.vacancies[1].minExpNum, 2);
      assert.equal(result.vacancies[1].maxExpNum, 4);
      assert.equal(result.vacancies[1].totalApplications, 14);
      assert.equal(result.vacancies[1].qualification, "B.Tech CS");
      assert.equal(result.vacancies[1].recruiterId, "HSR439011");
      assert.equal(result.vacancies[1].employeeId, "EMP-11");

      assert.equal(result.vacancies[2].category, "Internship");
      assert.equal(result.vacancies[2].opportunityKind, "INTERNSHIP");
      assert.equal(result.vacancies[2].ctcVal, null);
      assert.equal(result.vacancies[2].freshersOrExperienced, "Freshers can apply");
      assert.equal(result.vacancies[2].totalApplications, 9);
    },
  );
});

test("getVacanciesListService and getVacanciesListController return empty state cleanly", async () => {
  await withStubs(
    [
      [Job, "find", () => makePopulateChain([])],
      [Internship, "find", () => makePopulateChain([])],
      [Application, "aggregate", async () => []],
    ],
    async () => {
      const servicePayload = await getVacanciesListService();
      assert.deepEqual(servicePayload.summary, { totalOpenings: 0, totalVacancies: 0 });
      assert.deepEqual(servicePayload.vacancies, []);

      const response = { body: null, json(payload) { this.body = payload; return this; } };
      await getVacanciesListController({}, response, (err) => { throw err; });
      assert.equal(response.body.success, true);
      assert.equal(response.body.statusCode, 200);
      assert.deepEqual(response.body.data.vacancies, []);
    },
  );
});
