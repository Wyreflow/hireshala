import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  createJobSchema,
  publicJobQuerySchema,
  recruiterJobQuerySchema,
  updateJobSchema,
  validatePublicJobQuery,
  validateRecruiterJobQuery,
} = await import("../src/modules/job/validations/job.validation.js");
const { validateCreateJobBody } = await import("../src/modules/job/validations/job.validation.js");
const { createJobController } = await import("../src/modules/job/controllers/job.controller.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: JobCounter } = await import("../src/modules/job/models/jobCounter.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { findPublicJobs } = await import("../src/modules/job/repositories/job.repository.js");

test("public job query validation applies defaults", () => {
  const result = publicJobQuerySchema.safeParse({});

  assert.equal(result.success, true);
  assert.deepEqual(result.data, {
    page: 1,
    limit: 10,
  });
});

test("job experience accepts 100 characters and rejects 101 for create/update drafts and publishes", async () => {
  const publishedJob = {
    title: "Platform Engineer",
    department: "Engineering",
    category: "Software",
    workMode: "REMOTE",
    location: { city: "Noida", state: "Uttar Pradesh", country: "India" },
    package: { minCTC: 500000, maxCTC: 900000 },
    aboutTheRole: "Build reliable services.",
    roleResponsibilities: ["Build services."],
    eligibility: ["Relevant experience."],
    requirements: ["JavaScript."],
    skills: ["JavaScript"],
    employmentType: "FULL_TIME",
  };
  const cases = [
    ["draft create", (experience) => createJobSchema.safeParse({
      title: "Platform Engineer",
      status: "DRAFT",
      experience,
    })],
    ["publish create", (experience) => createJobSchema.safeParse({
      ...publishedJob,
      status: "PUBLISHED",
      experience,
    })],
    ["draft update", (experience) => updateJobSchema.safeParse({
      status: "DRAFT",
      experience,
    })],
    ["publish update", (experience) => updateJobSchema.safeParse({
      status: "PUBLISHED",
      experience,
    })],
  ];
  const issueMessages = (issues) => issues.flatMap((issue) => [
    issue.message,
    ...(issue.errors ? issue.errors.flatMap(issueMessages) : []),
  ]);

  for (const [label, parse] of cases) {
    assert.equal(parse("x".repeat(100)).success, true, `${label} should accept 100 characters`);
    const result = parse("x".repeat(101));
    assert.equal(result.success, false, `${label} should reject 101 characters`);
    assert.ok(issueMessages(result.error.issues).includes("Experience cannot exceed 100 characters"));
  }

  for (const [experience, shouldPass] of [["x".repeat(100), true], ["x".repeat(101), false]]) {
    const job = new Job({
      companyId: new mongoose.Types.ObjectId(),
      recruiterId: new mongoose.Types.ObjectId(),
      status: "DRAFT",
      experience,
    });
    const validationError = await job.validate().then(() => undefined, (error) => error);
    assert.equal(Boolean(validationError?.errors?.experience), !shouldPass);
  }
});

test("public job query validation treats blank optional query values as omitted", () => {
  const result = publicJobQuerySchema.safeParse({
    page: "",
    limit: " ",
    search: "   ",
    department: "",
    category: " ",
    workMode: "",
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.data, {
    page: 1,
    limit: 10,
  });
});

test("public job query validation accepts department and category filters", () => {
  const result = publicJobQuerySchema.safeParse({
    department: " Engineering ",
    category: " Software Development ",
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.data, {
    page: 1,
    limit: 10,
    department: "Engineering",
    category: "Software Development",
  });
});

test("public job query validation normalizes work mode casing", () => {
  const result = publicJobQuerySchema.safeParse({
    workMode: " remote ",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.workMode, "REMOTE");
});

test("public job query validation rejects invalid pagination and work mode", () => {
  const result = publicJobQuerySchema.safeParse({
    page: "0",
    limit: "51",
    workMode: "onsite",
  });

  assert.equal(result.success, false);
  assert.deepEqual(
    result.error.issues.map((issue) => issue.path.join(".")),
    ["page", "limit", "workMode"]
  );
});

test("job location validation preserves an optional state and omits it for city-only locations", () => {
  const withState = createJobSchema.safeParse({
    status: "DRAFT",
    location: { city: "Pune", state: " Maharashtra ", country: "India" },
  });
  assert.equal(withState.success, true);
  assert.equal(withState.data.location.state, "Maharashtra");

  const cityOnly = updateJobSchema.safeParse({
    location: { city: "Pune", country: "India" },
  });
  assert.equal(cityOnly.success, true);
  assert.equal("state" in cityOnly.data.location, false);
});

test("public job query middleware stores parsed data without replacing Express 5 query", () => {
  const req = {};
  Object.defineProperty(req, "query", {
    get: () => ({
      page: "",
      limit: "",
      workMode: "remote",
    }),
    enumerable: true,
    configurable: true,
  });

  let nextCalled = false;

  assert.doesNotThrow(() => validatePublicJobQuery(req, {}, () => {
    nextCalled = true;
  }));
  assert.equal(nextCalled, true);
  assert.deepEqual(req.query, {
    page: "",
    limit: "",
    workMode: "remote",
  });
  assert.deepEqual(req.validatedQuery, {
    page: 1,
    limit: 10,
    workMode: "REMOTE",
  });
});

test("job creation uses validated values and the validated draft default", async () => {
  const originalCreate = Job.create;
  const originalJobFind = Job.find;
  const originalCounterUpdateOne = JobCounter.updateOne;
  const originalCounterFindOneAndUpdate = JobCounter.findOneAndUpdate;
  const originalRecruiterFindOne = Recruiter.findOne;
  const originalCompanyFindOne = Company.findOne;
  const recruiterId = "recruiter-id";
  const companyId = "company-id";
  let createdJob;

  Job.create = async (data) => {
    createdJob = data;
    return { _id: "job-id", ...data };
  };
  Job.find = () => ({ select: () => ({ lean: async () => [] }) });
  JobCounter.updateOne = async () => ({ acknowledged: true });
  JobCounter.findOneAndUpdate = async () => ({ sequence: 1 });
  Recruiter.findOne = () => ({
    select: async () => ({
      _id: recruiterId,
      personalEmail: "recruiter@example.com",
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Acme Inc",
      contactNumber: "9876543210",
      whatsappNumber: "9876543211",
      designation: "HR Manager",
      workLocation: "Bengaluru",
    }),
  });
  Company.findOne = async () => ({
    _id: companyId,
    organizationName: "Acme Inc",
    officialEmail: "hr@acme.com",
    contactNumber: "9876543210",
    industry: "Technology",
    companySize: "51-200",
    headquartersLocation: "Bengaluru",
    fullAddress: "MG Road, Bengaluru",
  });

  const req = {
    user: { id: "user-id", role: "recruiter" },
    body: {
      title: "Platform Engineer",
      workMode: " remote ",
      numberOfOpenings: "2",
      experience: "1-3 years",
      category: "Engineering",
      department: "Software",
      location: { city: "Noida", state: "Uttar Pradesh", country: "India" },
      package: { minCTC: "500000", maxCTC: "900000" },
      aboutTheRole: "Build reliable services.",
      roleResponsibilities: ["Build services."],
      eligibility: ["Relevant experience."],
      requirements: ["JavaScript."],
      skills: ["JavaScript"],
      employmentType: "FULL_TIME",
    },
  };
  let validationError;
  validateCreateJobBody(req, {}, (error) => {
    validationError = error;
  });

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
  let forwardedError;

  try {
    assert.equal(validationError, undefined);
    await createJobController(req, response, (error) => {
      forwardedError = error;
    });

    assert.equal(forwardedError, undefined);
    assert.equal(response.statusCode, 201);
    assert.equal(createdJob.workMode, "REMOTE");
    assert.equal(createdJob.status, "DRAFT");
  } finally {
    Job.create = originalCreate;
    Job.find = originalJobFind;
    JobCounter.updateOne = originalCounterUpdateOne;
    JobCounter.findOneAndUpdate = originalCounterFindOneAndUpdate;
    Recruiter.findOne = originalRecruiterFindOne;
    Company.findOne = originalCompanyFindOne;
  }
});

test("public job queries exclude expired deadlines without losing location filters", async () => {
  const originalFind = Job.find;
  const startedAt = Date.now();
  let capturedQuery;
  const query = {
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    select() { return this; },
    populate() { return this; },
    lean: async () => [],
  };
  Job.find = (filter) => {
    capturedQuery = filter;
    return query;
  };

  try {
    await findPublicJobs({ page: 1, limit: 10, location: "Pune" });

    assert.equal(capturedQuery.status, "PUBLISHED");
    const deadlineCondition = capturedQuery.$and.find((condition) =>
      condition.$or.some((branch) => Object.hasOwn(branch, "applicationEndDate")),
    );
    assert.deepEqual(deadlineCondition.$or[0], { applicationEndDate: null });
    assert.ok(deadlineCondition.$or[1].applicationEndDate.$gte instanceof Date);
    assert.ok(deadlineCondition.$or[1].applicationEndDate.$gte.getTime() >= startedAt);

    const locationCondition = capturedQuery.$and.find((condition) =>
      condition.$or.some((branch) => Object.keys(branch)[0].startsWith("location.")),
    );
    assert.ok(locationCondition);
  } finally {
    Job.find = originalFind;
  }
});

test("recruiter job query validation accepts all listing statuses case-insensitively and rejects unsupported query params", () => {
  for (const status of [
    "published",
    "ACTIVE",
    "accepted",
    "draft",
    "under_review",
    "on_hold",
    "closed",
    "expired",
    "rejected",
    "pending_payment",
  ]) {
    const parsed = recruiterJobQuerySchema.safeParse({ status });
    assert.equal(parsed.success, true, `Expected ${status} to pass`);
    assert.equal(parsed.data.status, status.toUpperCase());
  }

  assert.equal("status" in recruiterJobQuerySchema.parse({ status: "all" }), false);
  assert.equal(recruiterJobQuerySchema.safeParse({ limit: "100" }).success, true);

  let err;
  validateRecruiterJobQuery(
    { query: { status: "unknown_status", extraParam: "123" } },
    {},
    (e) => {
      err = e;
    },
  );
  assert.equal(err.statusCode, 400);
  assert.equal(err.code, "VALIDATION_ERROR");
  assert.ok(err.errors.some((item) => item.field === "status" && item.message.includes("Invalid status")));
  assert.ok(err.errors.some((item) => item.field === "extraParam" && item.message.includes("Unsupported query parameter 'extraParam'")));
});

test("public job query validation and repository support isManaged and postedByType", async () => {
  const parsed = publicJobQuerySchema.safeParse({
    isManaged: "true",
    postedByType: "managed_by_hireshala",
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.isManaged, true);
  assert.equal(parsed.data.postedByType, "MANAGED_BY_HIRESHALA");

  const originalFind = Job.find;
  let capturedQuery;
  const query = {
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    select() { return this; },
    populate() { return this; },
    lean: async () => [],
  };
  Job.find = (filter) => {
    capturedQuery = filter;
    return query;
  };
  try {
    await findPublicJobs({ page: 1, limit: 10, isManaged: true });
    assert.ok(
      capturedQuery.$and.some(
        (cond) => Array.isArray(cond.$or) && cond.$or.some((branch) => branch.isManaged === true),
      ),
    );
  } finally {
    Job.find = originalFind;
  }
});
