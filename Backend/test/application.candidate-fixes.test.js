import test, { mock } from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";
process.env.FRONTEND_URL = "https://hireshala.example";

const emailState = { messages: [], error: null };
const loggerState = { errors: [] };
const sendMail = async (message) => {
  emailState.messages.push(message);
  if (emailState.error) throw emailState.error;
};
const sendWelcomeEmail = async () => {};

const sendOtpEmail = async () => {};

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: { sendMail, sendWelcomeEmail, sendOtpEmail },
  defaultExport: { sendMail, sendWelcomeEmail, sendOtpEmail },
});

mock.module(new URL("../src/config/logger.config.js", import.meta.url).href, {
  defaultExport: {
    error: (...args) => loggerState.errors.push(args),
    warn: () => {},
    info: () => {},
  },
});

const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: Notification } = await import(
  "../src/modules/notification/models/notification.model.js"
);
const applicationRepository = await import(
  "../src/modules/application/repositories/application.repository.js"
);
const { default: paymentRepository } = await import(
  "../src/modules/payment/repositories/payment.repository.js"
);
const { default: managedPaymentService } = await import(
  "../src/modules/managed-payment/services/managed-payment.service.js"
);
const { default: applicationService } = await import(
  "../src/modules/application/services/application.service.js"
);
const { getApplicationDetailsController } = await import(
  "../src/modules/application/controllers/application.controller.js"
);
const { validateCandidateApplicationsQuery } = await import(
  "../src/modules/application/validations/application.validation.js"
);

const queryResult = (value) => ({
  populate() {
    return this;
  },
  select() {
    return this;
  },
  lean: async () => value,
});

const createApplyMocks = ({ candidateProfile, job = null, internship = null }) => {
  const originals = {
    candidateFindOne: Candidate.findOne,
    userFindById: User.findById,
    jobFindOne: Job.findOne,
    internshipFindOne: Internship.findOne,
    notificationCreate: Notification.create,
    findExistingApplication: applicationRepository.default.findExistingApplication,
    createApplication: applicationRepository.default.createApplication,
    findSuccessfulPayment: paymentRepository.findSuccessfulPayment,
    assertPaymentCompleted: managedPaymentService.assertPaymentCompleted,
  };
  const calls = {};
  emailState.messages = [];
  emailState.error = null;
  loggerState.errors = [];

  Candidate.findOne = async () => candidateProfile;
  User.findById = () => ({
    select: async () => ({ email: "student@example.com" }),
  });
  Job.findOne = (filter) => {
    // The first lookup is the public availability check; later ones find the post's recruiter.
    calls.jobFilter ??= filter;
    return queryResult(job);
  };
  Internship.findOne = (filter) => {
    calls.internshipFilter ??= filter;
    return queryResult(internship);
  };
  Notification.create = async (data) => ({ _id: "notification-id", ...data });
  applicationRepository.default.findExistingApplication = async (filter) => {
    calls.duplicateFilter = filter;
    return null;
  };
  applicationRepository.default.createApplication = async (data) => {
    calls.applicationData = data;
    return {
      _id: "application-id",
      applicationCode: "APP-26-01",
      status: "APPLIED",
      ...data,
    };
  };
  managedPaymentService.assertPaymentCompleted = async () => {};
  paymentRepository.findSuccessfulPayment = async () => null;

  return {
    calls,
    restore() {
      Candidate.findOne = originals.candidateFindOne;
      User.findById = originals.userFindById;
      Job.findOne = originals.jobFindOne;
      Internship.findOne = originals.internshipFindOne;
      Notification.create = originals.notificationCreate;
      applicationRepository.default.findExistingApplication = originals.findExistingApplication;
      applicationRepository.default.createApplication = originals.createApplication;
      paymentRepository.findSuccessfulPayment = originals.findSuccessfulPayment;
      managedPaymentService.assertPaymentCompleted = originals.assertPaymentCompleted;
    },
  };
};

const completeCandidateProfile = (overrides = {}) => ({
  firstName: "Ria",
  lastName: "Patel",
  profileCompletionPercentage: 80,
  resume: { url: "https://example.com/resume.pdf" },
  ...overrides,
});

const assertOpenJobQuery = (query, jobId) => {
  assert.equal(query._id, jobId);
  assert.equal(query.status, "PUBLISHED");
  const deadlineCondition = query.$and.find((condition) =>
    condition.$or.some((branch) => Object.hasOwn(branch, "applicationEndDate")),
  );
  assert.ok(deadlineCondition);
  assert.deepEqual(deadlineCondition.$or[0], { applicationEndDate: null });
  assert.ok(deadlineCondition.$or[1].applicationEndDate.$gte instanceof Date);
};

test("CAND-06: complete candidate profile proceeds to application creation", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile(),
    job: {
      _id: "job-id",
      title: "Software Engineer",
      companyId: { organizationName: "Example Corp" },
      postedByType: "RECRUITER",
      applicationEndDate: new Date(Date.now() + 60_000),
    },
  });

  try {
    const application = await applicationService.applyForOpportunity("candidate-id", {
      applicationType: "JOB",
      jobId: "job-id",
    });

    assert.equal(application._id, "application-id");
    assert.equal(mocks.calls.applicationData.candidateId, "candidate-id");
    assert.equal(emailState.messages.length, 1);
    assert.equal(emailState.messages[0].to, "student@example.com");
    assert.match(emailState.messages[0].html, /Software Engineer/);
    assert.match(emailState.messages[0].html, /Example Corp/);
    assert.match(emailState.messages[0].html, /Application ID: APP-26-01/);
    assert.match(emailState.messages[0].html, /this Job opportunity/);
    assert.match(
      emailState.messages[0].html,
      /href="https:\/\/hireshala\.example\/student\/applications"/,
    );
  } finally {
    mocks.restore();
  }
});

test("CAND-06: incomplete candidate profile keeps the existing completion error", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile({ profileCompletionPercentage: 79 }),
  });

  try {
    await assert.rejects(
      () => applicationService.applyForOpportunity("candidate-id", {
        applicationType: "JOB",
        jobId: "job-id",
      }),
      (error) => error.statusCode === 400 && /profile completion is 79%/.test(error.message),
    );
    assert.equal(mocks.calls.applicationData, undefined);
    assert.equal(mocks.calls.jobFilter, undefined);
  } finally {
    mocks.restore();
  }
});

test("CAND-06: missing candidate profile is rejected before application creation", async () => {
  const mocks = createApplyMocks({ candidateProfile: null });

  try {
    await assert.rejects(
      () => applicationService.applyForOpportunity("candidate-id", {
        applicationType: "JOB",
        jobId: "job-id",
      }),
      (error) => error.statusCode === 404 && error.message === "Candidate profile not found.",
    );
    assert.equal(mocks.calls.applicationData, undefined);
    assert.equal(mocks.calls.duplicateFilter, undefined);
  } finally {
    mocks.restore();
  }
});

test("CAND-07: published job with no expired deadline proceeds", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile(),
    job: { _id: "job-id", applicationEndDate: new Date(Date.now() + 60_000) },
  });

  try {
    await applicationService.applyForOpportunity("candidate-id", {
      applicationType: "JOB",
      jobId: "job-id",
    });

    assertOpenJobQuery(mocks.calls.jobFilter, "job-id");
    assert.equal(mocks.calls.applicationData.jobId, "job-id");
  } finally {
    mocks.restore();
  }
});

test("CAND-07: missing or non-public job is rejected", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile(),
    job: null,
  });

  try {
    await assert.rejects(
      () => applicationService.applyForOpportunity("candidate-id", {
        applicationType: "JOB",
        jobId: "job-id",
      }),
      (error) => error.statusCode === 400 && error.code === "JOB_NOT_OPEN",
    );
    assertOpenJobQuery(mocks.calls.jobFilter, "job-id");
    assert.equal(mocks.calls.applicationData, undefined);
  } finally {
    mocks.restore();
  }
});

test("CAND-07: job whose application deadline has passed is rejected", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile(),
    job: { _id: "job-id", applicationEndDate: new Date(Date.now() - 1) },
  });

  try {
    await assert.rejects(
      () => applicationService.applyForOpportunity("candidate-id", {
        applicationType: "JOB",
        jobId: "job-id",
      }),
      (error) => error.statusCode === 400 && error.code === "JOB_NOT_OPEN",
    );
    assert.equal(mocks.calls.applicationData, undefined);
  } finally {
    mocks.restore();
  }
});

test("CAND: notification failure does not turn a saved application into a failed response", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile(),
    job: { _id: "job-id", applicationEndDate: new Date(Date.now() + 60_000) },
  });
  Notification.create = async () => {
    throw new Error("notification store unavailable");
  };

  try {
    const application = await applicationService.applyForOpportunity("candidate-id", {
      applicationType: "JOB",
      jobId: "job-id",
    });

    assert.equal(application._id, "application-id");
    assert.equal(mocks.calls.applicationData.jobId, "job-id");
  } finally {
    mocks.restore();
  }
});

test("CAND: email delivery failure does not turn a saved application into a failed response", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile(),
    job: {
      _id: "job-id",
      title: "Premium Analyst",
      companyId: { organizationName: "HireShala" },
      postedByType: "MANAGED_BY_HIRESHALA",
      isManaged: true,
    },
  });
  emailState.error = new Error("SMTP unavailable");

  try {
    const application = await applicationService.applyForOpportunity("candidate-id", {
      applicationType: "JOB",
      jobId: "job-id",
    });

    assert.equal(application._id, "application-id");
    assert.match(emailState.messages[0].html, /Hireshala Premium Opportunities/);
    assert.equal(loggerState.errors.length, 1);
  } finally {
    mocks.restore();
  }
});

test("CAND: invalid application IDs return a structured not-found error", async () => {
  let forwardedError;

  await getApplicationDetailsController(
    { user: { id: "candidate-id" }, params: { applicationId: "not-an-object-id" } },
    {},
    (error) => {
      forwardedError = error;
    },
  );

  assert.equal(forwardedError?.statusCode, 404);
  assert.equal(forwardedError?.message, "Application not found.");
  assert.equal(forwardedError?.code, "APPLICATION_NOT_FOUND");
});

test("CAND-07: internship applications keep their existing public availability check", async () => {
  const mocks = createApplyMocks({
    candidateProfile: completeCandidateProfile(),
    internship: {
      _id: "internship-id",
      title: "Product Design Intern",
      companyId: { organizationName: "Example Studio" },
    },
  });

  try {
    const application = await applicationService.applyForOpportunity("candidate-id", {
      applicationType: "INTERNSHIP",
      internshipId: "internship-id",
    });

    assert.equal(application._id, "application-id");
    assert.equal(mocks.calls.jobFilter, undefined);
    assert.equal(mocks.calls.internshipFilter.status, "PUBLISHED");
    assert.equal(mocks.calls.internshipFilter.isActive, true);
    assert.equal(mocks.calls.applicationData.internshipId, "internship-id");
    assert.match(emailState.messages[0].html, /this Internship opportunity/);
    assert.match(emailState.messages[0].html, /Product Design Intern/);
  } finally {
    mocks.restore();
  }
});

const runCandidateQueryValidation = (query) => {
  const req = { query };
  let response;
  let nextCalled = false;
  validateCandidateApplicationsQuery(
    req,
    {
      status(statusCode) {
        response = { statusCode };
        return this;
      },
      json(body) {
        response.body = body;
      },
    },
    () => {
      nextCalled = true;
    },
  );
  return { req, response, nextCalled };
};

test("CAND-11: omitted candidate application pagination defaults to page 1 and limit 10", () => {
  const result = runCandidateQueryValidation({});

  assert.equal(result.nextCalled, true);
  assert.deepEqual(result.req.validatedQuery, { page: 1, limit: 10 });
});

test("CAND-11: valid candidate application filters and pagination are validated", () => {
  const result = runCandidateQueryValidation({ type: "JOB", page: "3", limit: "25" });

  assert.equal(result.nextCalled, true);
  assert.deepEqual(result.req.validatedQuery, { type: "JOB", page: 3, limit: 25 });
});

test("CAND-11: invalid or excessive page and limit values return the normal validation response", () => {
  const invalidQueries = [
    { page: "0" },
    { limit: "0" },
    { page: "-1" },
    { limit: "-2" },
    { page: "abc" },
    { limit: "abc" },
    { limit: "101" },
  ];

  for (const query of invalidQueries) {
    const result = runCandidateQueryValidation(query);
    assert.equal(result.nextCalled, false, JSON.stringify(query));
    assert.equal(result.response.statusCode, 400, JSON.stringify(query));
    assert.equal(result.response.body.message, "Validation failed");
    assert.ok(result.response.body.errors.length > 0);
  }
});

test("CAND-11: candidate application queries stay scoped to the authenticated candidate", async () => {
  const originals = {
    applicationFind: Application.find,
    applicationCount: Application.countDocuments,
    candidateFindOne: Candidate.findOne,
  };
  let findFilter;
  let countFilter;
  let skip;
  let limit;
  Application.find = (filter) => {
    findFilter = filter;
    return {
      sort() { return this; },
      skip(value) { skip = value; return this; },
      limit(value) { limit = value; return this; },
      populate() { return this; },
      lean: async () => [],
    };
  };
  Application.countDocuments = async (filter) => {
    countFilter = filter;
    return 0;
  };
  Candidate.findOne = (filter) => ({
    select() { return this; },
    lean: async () => (filter.userId === "candidate-id" ? null : null),
  });

  try {
    const result = await applicationService.getApplications("candidate-id", "JOB", 3, 25);

    assert.deepEqual(findFilter, { candidateId: "candidate-id", applicationType: "JOB" });
    assert.deepEqual(countFilter, findFilter);
    assert.equal(skip, 50);
    assert.equal(limit, 25);
    assert.equal(result.pagination.page, 3);
    assert.equal(result.pagination.limit, 25);
  } finally {
    Application.find = originals.applicationFind;
    Application.countDocuments = originals.applicationCount;
    Candidate.findOne = originals.candidateFindOne;
  }
});

test("student applications populate jobId.status and internshipId.status in list and detail queries", async () => {
  const originals = {
    applicationFind: Application.find,
    applicationFindOne: Application.findOne,
    applicationCount: Application.countDocuments,
    candidateFindOne: Candidate.findOne,
  };

  const listPopulates = [];
  const detailPopulates = [];

  Application.find = () => {
    const chain = {
      sort: () => chain,
      skip: () => chain,
      limit: () => chain,
      populate(arg) {
        listPopulates.push(arg);
        return chain;
      },
      lean: async () => [],
    };
    return chain;
  };
  Application.findOne = () => {
    const chain = {
      populate(arg) {
        detailPopulates.push(arg);
        return chain;
      },
      lean: async () => null,
    };
    return chain;
  };
  Application.countDocuments = async () => 0;
  Candidate.findOne = () => ({
    select() { return this; },
    lean: async () => null,
  });

  try {
    await applicationRepository.default.getCandidateApplications("candidate-id", undefined, 1, 10);
    await applicationRepository.default.getApplicationById("app-id");

    const listJobPop = listPopulates.find((p) => typeof p === "object" && p.path === "jobId");
    const listInternPop = listPopulates.find((p) => typeof p === "object" && p.path === "internshipId");
    assert.match(listJobPop.select, /\bstatus\b/);
    assert.match(listInternPop.select, /\bstatus\b/);

    const detailJobPop = detailPopulates.find((p) => typeof p === "object" && p.path === "jobId");
    const detailInternPop = detailPopulates.find((p) => typeof p === "object" && p.path === "internshipId");
    assert.match(detailJobPop.select, /\bstatus\b/);
    assert.match(detailInternPop.select, /\bstatus\b/);
  } finally {
    Application.find = originals.applicationFind;
    Application.findOne = originals.applicationFindOne;
    Application.countDocuments = originals.applicationCount;
    Candidate.findOne = originals.candidateFindOne;
  }
});

test("CAND-12: application summary counts managed job and internship applications under managedHiringApplications", async () => {
  const originals = {
    aggregate: Application.aggregate,
  };
  let seenPipeline;
  const candidateId = "507f1f77bcf86cd799439011";

  Application.aggregate = async (pipeline) => {
    seenPipeline = pipeline;
    return [
      {
        applicationType: "JOB",
        job: { isManaged: false, postedByType: "POSTED_DIRECTLY_BY_COMPANY", badge: "Posted Directly by Company" },
      },
      {
        applicationType: "JOB",
        job: { isManaged: true, postedByType: "MANAGED_BY_HIRESHALA", badge: "Managed by Hireshala" },
      },
      {
        applicationType: "INTERNSHIP",
        internship: { isManaged: true, postedByType: "MANAGED_BY_HIRESHALA", badge: "Posted Directly by Company" },
      },
      {
        applicationType: "INTERNSHIP",
        internship: { isManaged: false, postedByType: "POSTED_DIRECTLY_BY_COMPANY", badge: "Posted Directly by Company" },
      },
      {
        applicationType: "INTERNSHIP",
        internship: { badge: "Managed by Hireshala" },
      },
    ];
  };

  try {
    const emptySummary = await applicationService.getApplicationSummary("not-an-id");
    assert.deepEqual(emptySummary, {
      totalApplications: 0,
      jobApplications: 0,
      internshipApplications: 0,
      managedHiringApplications: 0,
    });

    const summary = await applicationService.getApplicationSummary(candidateId);

    assert.equal(String(seenPipeline[0].$match.candidateId), candidateId);
    assert.equal(seenPipeline[1].$lookup.from, "jobs");
    assert.equal(seenPipeline[2].$lookup.from, "internships");
    assert.deepEqual(summary, {
      totalApplications: 5,
      jobApplications: 1,
      internshipApplications: 1,
      managedHiringApplications: 3,
    });
  } finally {
    Application.aggregate = originals.aggregate;
  }
});

test("CAND-12: getApplications populates managed opportunity fields and exposes isManaged flag", async () => {
  const originals = {
    applicationFind: Application.find,
    applicationCount: Application.countDocuments,
    candidateFindOne: Candidate.findOne,
  };
  const populateArgs = [];
  Application.find = () => ({
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    populate(arg) {
      populateArgs.push(arg);
      return this;
    },
    lean: async () => [
      {
        _id: "app-managed-job",
        applicationType: "JOB",
        jobId: {
          _id: "job-1",
          title: "Premium Engineer",
          isManaged: true,
          postedByType: "MANAGED_BY_HIRESHALA",
          badge: "Managed by Hireshala",
        },
      },
      {
        _id: "app-direct-intern",
        applicationType: "INTERNSHIP",
        internshipId: {
          _id: "int-1",
          title: "Direct Intern",
          isManaged: false,
          postedByType: "POSTED_DIRECTLY_BY_COMPANY",
        },
      },
    ],
  });
  Application.countDocuments = async () => 2;
  Candidate.findOne = () => ({
    select() { return this; },
    lean: async () => null,
  });

  try {
    const result = await applicationService.getApplications("candidate-id", undefined, 1, 100);

    assert.match(populateArgs[1].select, /\bisManaged\b/);
    assert.match(populateArgs[1].select, /\bpostedByType\b/);
    assert.match(populateArgs[2].select, /\bisManaged\b/);
    assert.match(populateArgs[2].select, /\bpostedByType\b/);
    assert.equal(result.applications[0].isManaged, true);
    assert.equal(result.applications[1].isManaged, false);
  } finally {
    Application.find = originals.applicationFind;
    Application.countDocuments = originals.applicationCount;
    Candidate.findOne = originals.candidateFindOne;
  }
});

test("populates recruiterId and resolves non-placeholder companyName when companyId is HireShala or absent", async () => {
  const originals = {
    applicationFindOne: Application.findOne,
  };
  const detailPopulates = [];

  Application.findOne = () => {
    const chain = {
      populate(arg) {
        detailPopulates.push(arg);
        return chain;
      },
      lean: async () => ({
        _id: "app-amazon-1",
        applicationCode: "APP-26-09",
        applicationType: "JOB",
        companyName: "HireShala",
        jobId: {
          _id: "job-amazon-1",
          title: "AI",
          companyId: { organizationName: "HireShala", logo: "" },
          recruiterId: { companyName: "Amazon" },
        },
      }),
    };
    return chain;
  };

  try {
    const detail = await applicationRepository.default.getApplicationById("app-amazon-1");
    const detailJobPop = detailPopulates.find((p) => typeof p === "object" && p.path === "jobId");
    assert.match(detailJobPop.select, /\brecruiterId\b/);
    assert.equal(detail.companyName, "Amazon");
    assert.equal(detail.applicationCode, "APP-26-09");
  } finally {
    Application.findOne = originals.applicationFindOne;
  }
});
