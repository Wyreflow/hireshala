import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Job, JOB_STATUS } = await import(
  "../src/modules/job/models/job.model.js"
);
const { default: Internship, INTERNSHIP_STATUS } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: Notification } = await import(
  "../src/modules/notification/models/notification.model.js"
);
const {
  getAllJobsService,
  getJobByIdService,
  updateJobStatusService,
} = await import(
  "../src/modules/admin/job-management/services/job-management.service.js"
);
const {
  getAdminInternshipListService,
  getAdminInternshipDetailsService,
  updateAdminInternshipStatusService,
} = await import(
  "../src/modules/admin/internship-list/services/internship-list.service.js"
);
const { buildJobQuery } = await import(
  "../src/modules/admin/job-management/utils/job-management.utils.js"
);
const { updateJobService } = await import(
  "../src/modules/job/services/job.service.js"
);
const { updateInternshipService } = await import(
  "../src/modules/internship/services/internship.service.js"
);
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { validateJobBody, validateJobQuery } = await import(
  "../src/modules/admin/job-management/validations/job-management.validation.js"
);
const {
  validateAdminInternshipStatusUpdate,
  validateAdminInternshipListQuery,
} = await import(
  "../src/modules/admin/internship-list/validations/internship-list.validation.js"
);
const { ADMIN_REVIEWABLE_STATUSES } = await import(
  "../src/modules/admin/internship-list/repositories/internship-list.repository.js"
);
const { RECRUITER_LISTING_STATUS_FILTERS } = await import(
  "../src/helpers/recruiterListingQuery.helper.js"
);
const { normalizeExpiredOpportunity } = await import(
  "../src/helpers/opportunityExpiry.helper.js"
);
const { updateJobStatusController } = await import(
  "../src/modules/admin/job-management/controllers/job-management.controller.js"
);
const { updateAdminInternshipStatusController } = await import(
  "../src/modules/admin/internship-list/controllers/internship-list.controller.js"
);
const { subscribeOpportunityEventsController } = await import(
  "../src/modules/job/events/opportunity.events.js"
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

const makeQueryChain = (value) => {
  const chain = {
    populate() {
      return chain;
    },
    select() {
      return chain;
    },
    lean: async () => value,
    then(onFulfilled, onRejected) {
      return Promise.resolve(value).then(onFulfilled, onRejected);
    },
  };
  return chain;
};

const runValidation = (middleware, body) =>
  new Promise((resolve) => {
    const req = { body };
    middleware(req, {}, (err) => resolve({ err, req }));
  });

const mockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(data) {
    this.body = data;
    return this;
  },
});

test("job and internship status validations preserve UNDER_REVIEW and RECHECK separately and require comment on REJECTED", async () => {
  for (const middleware of [validateJobBody, validateAdminInternshipStatusUpdate]) {
    for (const [rawStatus, expectedStatus] of [
      ["UNDER_REVIEW", "UNDER_REVIEW"],
      ["under review", "UNDER_REVIEW"],
      ["RECHECK", "RECHECK"],
      ["recheck", "RECHECK"],
    ]) {
      const parsed = await runValidation(middleware, { status: rawStatus });
      assert.equal(parsed.err, undefined);
      assert.equal(parsed.req.validatedBody.status, expectedStatus);
    }

    const missingReason = await runValidation(middleware, { status: "REJECTED" });
    assert.equal(missingReason.err?.statusCode, 400);

    const shortReason = await runValidation(middleware, {
      status: "REJECTED",
      reason: "bad",
    });
    assert.equal(shortReason.err?.statusCode, 400);

    for (const key of ["reason", "rejectionReason", "comment"]) {
      const valid = await runValidation(middleware, {
        status: "REJECTED",
        [key]: "  Incomplete job description and salary details  ",
      });
      assert.equal(valid.err, undefined);
      assert.equal(
        valid.req.validatedBody[key],
        "Incomplete job description and salary details",
      );
    }
  }
});

test("updateJobStatusService rejects with comment, notifies recruiter, emits SSE on live reject, and allows recheck", async () => {
  const jobId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const recruiterUserId = new mongoose.Types.ObjectId();
  const adminUserId = new mongoose.Types.ObjectId();

  let currentJob = {
    _id: jobId,
    title: "Backend Developer",
    status: JOB_STATUS.PUBLISHED,
    recruiterId,
  };
  let lastUpdate = null;
  let createdNotification = null;
  const events = [];

  let closeHandler = null;
  subscribeOpportunityEventsController(
    { on: (evt, cb) => { if (evt === "close") closeHandler = cb; } },
    {
      setHeader() {},
      flushHeaders() {},
      flush() {},
      write(chunk) {
        events.push(chunk);
      },
    },
  );

  try {
    await withStubs(
      [
        [Job, "findById", async () => currentJob],
        [
          Job,
          "findByIdAndUpdate",
          (_id, update) => {
            lastUpdate = update;
            return makeQueryChain({ _id: jobId, ...update });
          },
        ],
        [
          Recruiter,
          "findById",
          () => ({
            select: () => ({
              lean: async () => ({ _id: recruiterId, userId: recruiterUserId }),
            }),
          }),
        ],
        [
          Notification,
          "create",
          async (payload) => {
            createdNotification = payload;
            return { _id: new mongoose.Types.ObjectId(), ...payload };
          },
        ],
      ],
      async () => {
        // 1. Missing reason fails defensively in service
        await assert.rejects(
          () => updateJobStatusService(String(jobId), JOB_STATUS.REJECTED, { reason: "no" }),
          (err) => err.statusCode === 400,
        );

        // 2. Reject a PUBLISHED job with comment -> stores reason, notifies recruiter, emits SSE removal
        const rejected = await updateJobStatusService(
          String(jobId),
          JOB_STATUS.REJECTED,
          { reason: "Missing verified company registration", adminUserId: String(adminUserId) },
        );

        assert.equal(rejected.status, JOB_STATUS.REJECTED);
        assert.equal(lastUpdate.rejectionReason, "Missing verified company registration");
        assert.ok(lastUpdate.rejectedAt instanceof Date);
        assert.equal(lastUpdate.rejectedBy, String(adminUserId));
        assert.equal(lastUpdate.publishedAt, null);
        assert.equal(String(createdNotification.recipient), String(recruiterUserId));
        assert.equal(createdNotification.type, "OPPORTUNITY_REJECTED");
        assert.match(createdNotification.message, /Missing verified company registration/);
        assert.ok(events.some((chunk) => chunk.includes(String(jobId))));

        // 3. Recheck from REJECTED -> UNDER_REVIEW clears rejectionReason
        currentJob = {
          _id: jobId,
          title: "Backend Developer",
          status: JOB_STATUS.REJECTED,
          recruiterId,
        };
        const rechecked = await updateJobStatusService(
          String(jobId),
          JOB_STATUS.UNDER_REVIEW,
          { adminUserId: String(adminUserId) },
        );
        assert.equal(rechecked.status, JOB_STATUS.UNDER_REVIEW);
        assert.equal(lastUpdate.rejectionReason, "");
        assert.equal(lastUpdate.rejectedAt, null);
        assert.equal(lastUpdate.rejectedBy, null);
      },
    );
  } finally {
    closeHandler?.();
  }
});

test("updateAdminInternshipStatusService rejects with comment, notifies recruiter, emits SSE on live reject, and allows recheck", async () => {
  const internshipId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const recruiterUserId = new mongoose.Types.ObjectId();
  const adminUserId = new mongoose.Types.ObjectId();

  let currentInternship = {
    _id: internshipId,
    title: "Data Science Intern",
    status: INTERNSHIP_STATUS.PUBLISHED,
    recruiterId: { _id: recruiterId },
  };
  let lastSet = null;
  let createdNotification = null;
  const events = [];

  let closeHandler = null;
  subscribeOpportunityEventsController(
    { on: (evt, cb) => { if (evt === "close") closeHandler = cb; } },
    {
      setHeader() {},
      flushHeaders() {},
      flush() {},
      write(chunk) {
        events.push(chunk);
      },
    },
  );

  try {
    await withStubs(
      [
        [Internship, "findOne", () => makeQueryChain(currentInternship)],
        [
          Internship,
          "findOneAndUpdate",
          (_filter, update) => {
            lastSet = update.$set;
            return makeQueryChain({ _id: internshipId, ...update.$set });
          },
        ],
        [
          Recruiter,
          "findById",
          () => ({
            select: () => ({
              lean: async () => ({ _id: recruiterId, userId: recruiterUserId }),
            }),
          }),
        ],
        [
          Notification,
          "create",
          async (payload) => {
            createdNotification = payload;
            return { _id: new mongoose.Types.ObjectId(), ...payload };
          },
        ],
      ],
      async () => {
        const rejected = await updateAdminInternshipStatusService(
          String(internshipId),
          INTERNSHIP_STATUS.REJECTED,
          { reason: "Stipend details violate policy", adminUserId: String(adminUserId) },
        );

        assert.equal(rejected.status, INTERNSHIP_STATUS.REJECTED);
        assert.equal(lastSet.isActive, false);
        assert.equal(lastSet.publishedAt, null);
        assert.equal(lastSet.rejectionReason, "Stipend details violate policy");
        assert.ok(lastSet.rejectedAt instanceof Date);
        assert.equal(lastSet.rejectedBy, String(adminUserId));
        assert.equal(String(createdNotification.recipient), String(recruiterUserId));
        assert.equal(createdNotification.type, "OPPORTUNITY_REJECTED");
        assert.match(createdNotification.message, /Stipend details violate policy/);
        assert.ok(events.some((chunk) => chunk.includes(String(internshipId))));

        // Recheck from REJECTED -> UNDER_REVIEW clears rejection metadata
        currentInternship = {
          _id: internshipId,
          title: "Data Science Intern",
          status: INTERNSHIP_STATUS.REJECTED,
          recruiterId: { _id: recruiterId },
        };
        const rechecked = await updateAdminInternshipStatusService(
          String(internshipId),
          INTERNSHIP_STATUS.UNDER_REVIEW,
          { adminUserId: String(adminUserId) },
        );
        assert.equal(rechecked.status, INTERNSHIP_STATUS.UNDER_REVIEW);
        assert.equal(lastSet.isActive, false);
        assert.equal(lastSet.rejectionReason, "");
        assert.equal(lastSet.rejectedAt, null);
        assert.equal(lastSet.rejectedBy, null);
      },
    );
  } finally {
    closeHandler?.();
  }
});

test("admin status controllers forward comment and adminUserId from validated body", async () => {
  const jobId = new mongoose.Types.ObjectId();
  const internshipId = new mongoose.Types.ObjectId();
  const adminUserId = new mongoose.Types.ObjectId();

  let jobUpdateSet = null;
  let internUpdateSet = null;

  await withStubs(
    [
      [
        Job,
        "findById",
        async () => ({ _id: jobId, title: "QA Lead", status: JOB_STATUS.UNDER_REVIEW }),
      ],
      [
        Job,
        "findByIdAndUpdate",
        (_id, update) => {
          jobUpdateSet = update;
          return makeQueryChain({ _id: jobId, ...update });
        },
      ],
      [
        Internship,
        "findOne",
        () =>
          makeQueryChain({
            _id: internshipId,
            title: "QA Intern",
            status: INTERNSHIP_STATUS.UNDER_REVIEW,
          }),
      ],
      [
        Internship,
        "findOneAndUpdate",
        (_f, update) => {
          internUpdateSet = update.$set;
          return makeQueryChain({ _id: internshipId, ...update.$set });
        },
      ],
    ],
    async () => {
      const jobRes = mockRes();
      await updateJobStatusController(
        {
          validatedParams: { jobId: String(jobId) },
          validatedBody: { status: JOB_STATUS.REJECTED, comment: "Role requirements unclear" },
          user: { id: String(adminUserId) },
        },
        jobRes,
      );
      assert.equal(jobRes.body.data.status, JOB_STATUS.REJECTED);
      assert.equal(jobUpdateSet.rejectionReason, "Role requirements unclear");
      assert.equal(jobUpdateSet.rejectedBy, String(adminUserId));

      const internRes = mockRes();
      await updateAdminInternshipStatusController(
        {
          validatedParams: { id: String(internshipId) },
          validatedBody: {
            status: INTERNSHIP_STATUS.REJECTED,
            rejectionReason: "Invalid application deadline",
          },
          user: { id: String(adminUserId) },
        },
        internRes,
      );
      assert.equal(internRes.body.data.status, INTERNSHIP_STATUS.REJECTED);
      assert.equal(internUpdateSet.rejectionReason, "Invalid application deadline");
      assert.equal(internUpdateSet.rejectedBy, String(adminUserId));
    },
  );
});

test("rejecting EXPIRED posts and approving UNDER_REVIEW posts notify recruiter properly", async () => {
  const jobId = new mongoose.Types.ObjectId();
  const internshipId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const recruiterUserId = new mongoose.Types.ObjectId();
  const adminUserId = new mongoose.Types.ObjectId();

  const notifications = [];
  let jobStatus = JOB_STATUS.EXPIRED;
  let internStatus = "EXPIRED";

  const origJobRepoGetUsers = Job.collection;
  const origUserAggregate = (await import("../src/modules/auth/models/user.model.js")).default.aggregate;
  const User = (await import("../src/modules/auth/models/user.model.js")).default;

  try {
    await withStubs(
      [
        [
          Job,
          "findById",
          async () => ({
            _id: jobId,
            title: "CEO",
            status: jobStatus,
            recruiterId,
          }),
        ],
        [
          Job,
          "findByIdAndUpdate",
          (_id, update) =>
            makeQueryChain({
              _id: jobId,
              ...update,
              toObject() {
                return { _id: jobId, ...update };
              },
            }),
        ],
        [
          Internship,
          "findOne",
          () =>
            makeQueryChain({
              _id: internshipId,
              title: "Growth Intern",
              status: internStatus,
              recruiterId: { _id: recruiterId },
            }),
        ],
        [
          Internship,
          "findOneAndUpdate",
          (_f, update) => makeQueryChain({ _id: internshipId, ...update.$set }),
        ],
        [
          Recruiter,
          "findById",
          () => ({
            accountStatus: "approved",
            select: () => ({
              lean: async () => ({ _id: recruiterId, userId: recruiterUserId }),
            }),
          }),
        ],
        [
          Notification,
          "create",
          async (payload) => {
            notifications.push(payload);
            return { _id: new mongoose.Types.ObjectId(), ...payload };
          },
        ],
        [User, "aggregate", async () => []],
      ],
      async () => {
        // 1. Reject EXPIRED job
        const expiredJobRejected = await updateJobStatusService(
          String(jobId),
          JOB_STATUS.REJECTED,
          { reason: "Incomplete or unclear opportunity details", adminUserId: String(adminUserId) },
        );
        assert.equal(expiredJobRejected.status, JOB_STATUS.REJECTED);

        // 2. Reject EXPIRED internship
        const expiredInternRejected = await updateAdminInternshipStatusService(
          String(internshipId),
          INTERNSHIP_STATUS.REJECTED,
          { reason: "Incomplete or unclear opportunity details", adminUserId: String(adminUserId) },
        );
        assert.equal(expiredInternRejected.status, INTERNSHIP_STATUS.REJECTED);

        // 3. Approve UNDER_REVIEW job -> OPPORTUNITY_APPROVED notification
        jobStatus = JOB_STATUS.UNDER_REVIEW;
        const approvedJob = await updateJobStatusService(
          String(jobId),
          JOB_STATUS.PUBLISHED,
          { adminUserId: String(adminUserId) },
        );
        assert.equal(approvedJob.status, JOB_STATUS.PUBLISHED);

        // 4. Approve UNDER_REVIEW internship -> OPPORTUNITY_APPROVED notification
        internStatus = INTERNSHIP_STATUS.UNDER_REVIEW;
        const approvedIntern = await updateAdminInternshipStatusService(
          String(internshipId),
          INTERNSHIP_STATUS.PUBLISHED,
          { adminUserId: String(adminUserId) },
        );
        assert.equal(approvedIntern.status, INTERNSHIP_STATUS.PUBLISHED);

        assert.equal(notifications.length, 4);
        assert.equal(notifications[0].type, "OPPORTUNITY_REJECTED");
        assert.equal(notifications[1].type, "OPPORTUNITY_REJECTED");
        assert.equal(notifications[2].type, "OPPORTUNITY_APPROVED");
        assert.match(notifications[2].title, /Job post approved by Admin/);
        assert.equal(notifications[3].type, "OPPORTUNITY_APPROVED");
        assert.match(notifications[3].title, /Internship post approved by Admin/);
      },
    );
  } finally {
    User.aggregate = origUserAggregate;
    void origJobRepoGetUsers;
  }
});

test("EXPIRED posts cannot be approved or sent for recheck by admin (both EXPIRED status and past deadline)", async () => {
  const jobId = new mongoose.Types.ObjectId();
  const internshipId = new mongoose.Types.ObjectId();
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

  for (const jobCase of [
    { _id: jobId, title: "Old Job", status: JOB_STATUS.EXPIRED },
    {
      _id: jobId,
      title: "Stale Job",
      status: JOB_STATUS.PUBLISHED,
      applicationEndDate: pastDate,
    },
  ]) {
    await withStubs([[Job, "findById", async () => jobCase]], async () => {
      for (const targetStatus of [
        JOB_STATUS.PUBLISHED,
        JOB_STATUS.UNDER_REVIEW,
        JOB_STATUS.RECHECK,
      ]) {
        await assert.rejects(
          () => updateJobStatusService(String(jobId), targetStatus),
          (err) =>
            err.statusCode === 400 &&
            err.message ===
              "This job is already expired and cannot be approved or sent for recheck.",
        );
      }
    });
  }

  for (const internCase of [
    { _id: internshipId, title: "Old Intern", status: INTERNSHIP_STATUS.EXPIRED },
    {
      _id: internshipId,
      title: "Stale Intern",
      status: INTERNSHIP_STATUS.UNDER_REVIEW,
      applicationDeadline: pastDate,
    },
  ]) {
    await withStubs(
      [[Internship, "findOne", () => makeQueryChain(internCase)]],
      async () => {
        for (const targetStatus of [
          INTERNSHIP_STATUS.PUBLISHED,
          INTERNSHIP_STATUS.UNDER_REVIEW,
          INTERNSHIP_STATUS.RECHECK,
        ]) {
          await assert.rejects(
            () => updateAdminInternshipStatusService(String(internshipId), targetStatus),
            (err) =>
              err.statusCode === 400 &&
              err.message ===
                "This internship is already expired and cannot be approved or sent for recheck.",
          );
        }
      },
    );
  }
});

test("admin list and detail APIs normalize stale past-deadline active posts to EXPIRED and set isExpired", async () => {
  const pastDate = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const jobPastId = new mongoose.Types.ObjectId();
  const jobFutureId = new mongoose.Types.ObjectId();
  const internPastId = new mongoose.Types.ObjectId();
  const internRejectedId = new mongoose.Types.ObjectId();

  const expiredFilter = buildJobQuery({ status: "EXPIRED" });
  assert.ok(Array.isArray(expiredFilter.$or));

  const mockJobs = [
    {
      _id: jobPastId,
      title: "Expired Under Review Job",
      status: JOB_STATUS.UNDER_REVIEW,
      applicationEndDate: pastDate,
      createdAt: new Date(),
    },
    {
      _id: jobFutureId,
      title: "Live Job",
      status: JOB_STATUS.PUBLISHED,
      applicationEndDate: futureDate,
      createdAt: new Date(),
    },
  ];

  const makeJobFindChain = (rows) => ({
    populate() {
      return this;
    },
    sort: async () => rows,
  });

  await withStubs(
    [
      [Job, "find", () => makeJobFindChain(mockJobs)],
      [Job, "findById", () => makeQueryChain(mockJobs[0])],
      [Application, "aggregate", async () => []],
    ],
    async () => {
      const jobsList = await getAllJobsService({});
      assert.equal(jobsList[0].status, JOB_STATUS.EXPIRED);
      assert.equal(jobsList[0].isExpired, true);
      assert.equal(jobsList[1].status, JOB_STATUS.PUBLISHED);
      assert.equal(jobsList[1].isExpired, false);

      const jobDetail = await getJobByIdService(String(jobPastId));
      assert.equal(jobDetail.status, JOB_STATUS.EXPIRED);
      assert.equal(jobDetail.isExpired, true);
    },
  );

  const mockInternships = [
    {
      _id: internPastId,
      title: "Stale Live Intern",
      status: INTERNSHIP_STATUS.PUBLISHED,
      applicationDeadline: pastDate,
    },
    {
      _id: internRejectedId,
      title: "Rejected Past Intern",
      status: INTERNSHIP_STATUS.REJECTED,
      applicationDeadline: pastDate,
    },
  ];

  const makeInternQuery = (rows) => ({
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    populate() {
      return this;
    },
    select() {
      return this;
    },
    lean: async () => rows,
  });

  await withStubs(
    [
      [Internship, "find", () => makeInternQuery(mockInternships)],
      [Internship, "countDocuments", async () => 2],
      [Internship, "aggregate", async () => []],
      [Application, "aggregate", async () => []],
      [Internship, "findOne", () => makeQueryChain(mockInternships[0])],
    ],
    async () => {
      const list = await getAdminInternshipListService({});
      assert.equal(list.internships[0].status, INTERNSHIP_STATUS.EXPIRED);
      assert.equal(list.internships[0].isExpired, true);
      assert.equal(list.internships[1].status, INTERNSHIP_STATUS.REJECTED);
      assert.equal(list.internships[1].isExpired, true);

      const detail = await getAdminInternshipDetailsService(String(internPastId));
      assert.equal(detail.status, INTERNSHIP_STATUS.EXPIRED);
      assert.equal(detail.isExpired, true);
    },
  );
});

test("recruiters can reopen expired jobs and internships only by extending the deadline into the future", async () => {
  const recruiterId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const jobId = new mongoose.Types.ObjectId();
  const internshipId = new mongoose.Types.ObjectId();
  const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

  let updatedJobPayload = null;

  await withStubs(
    [
      [
        Recruiter,
        "findOne",
        () => ({
          select: async () => ({
            _id: recruiterId,
            isAdminManaged: false,
            isManagedHiringHr: false,
            personalEmail: "hr@acme.com",
            companyEmail: "",
          }),
        }),
      ],
      [
        Job,
        "findById",
        async () => ({
          _id: jobId,
          recruiterId,
          status: JOB_STATUS.EXPIRED,
          applicationEndDate: pastDate,
        }),
      ],
      [
        Job,
        "findByIdAndUpdate",
        (_id, update) => {
          updatedJobPayload = update;
          return makeQueryChain({ _id: jobId, ...update });
        },
      ],
    ],
    async () => {
      await assert.rejects(
        () =>
          updateJobService(
            String(jobId),
            { title: "Updated without new deadline" },
            { id: String(userId), email: "hr@acme.com" },
          ),
        (err) => err.statusCode === 400 && /future application deadline/i.test(err.message),
      );

      const reopenedJob = await updateJobService(
        String(jobId),
        { applicationEndDate: futureDate },
        { id: String(userId), email: "hr@acme.com" },
      );
      assert.equal(reopenedJob.status, JOB_STATUS.UNDER_REVIEW);
      assert.equal(updatedJobPayload.rejectionReason, "");
      assert.equal(updatedJobPayload.publishedAt, null);
    },
  );

  const mockInternDoc = {
    _id: internshipId,
    recruiterId,
    status: INTERNSHIP_STATUS.EXPIRED,
    applicationDeadline: pastDate,
    isActive: false,
    publishedAt: null,
    rejectionReason: "Old reason",
    set(fields) {
      Object.assign(this, fields);
    },
    async save() {
      return this;
    },
  };

  await withStubs(
    [
      [
        Recruiter,
        "findOne",
        () => ({
          select: async () => ({
            _id: recruiterId,
            isAdminManaged: false,
            isManagedHiringHr: false,
            companyEmail: "",
            personalEmail: "hr@acme.com",
          }),
        }),
      ],
      [Internship, "findById", async () => mockInternDoc],
    ],
    async () => {
      await assert.rejects(
        () =>
          updateInternshipService(
            String(internshipId),
            { title: "Still expired" },
            String(userId),
          ),
        (err) => err.statusCode === 400 && /future application deadline/i.test(err.message),
      );

      const reopenedIntern = await updateInternshipService(
        String(internshipId),
        { applicationDeadline: futureDate, status: INTERNSHIP_STATUS.DRAFT },
        String(userId),
      );
      assert.equal(reopenedIntern.status, INTERNSHIP_STATUS.DRAFT);
      assert.equal(reopenedIntern.isActive, false);
      assert.equal(reopenedIntern.rejectionReason, "");
    },
  );
});

test("RECHECK is a first-class status across enums, queries, transitions, expiry, and recruiter edits", async () => {
  assert.equal(JOB_STATUS.RECHECK, "RECHECK");
  assert.equal(INTERNSHIP_STATUS.RECHECK, "RECHECK");
  assert.ok(ADMIN_REVIEWABLE_STATUSES.includes(INTERNSHIP_STATUS.RECHECK));
  assert.ok(RECRUITER_LISTING_STATUS_FILTERS.includes("RECHECK"));

  // Query validators preserve RECHECK
  for (const queryMiddleware of [validateJobQuery, validateAdminInternshipListQuery]) {
    const req = { query: { status: "recheck" } };
    let err = null;
    queryMiddleware(req, {}, (e) => {
      err = e || null;
    });
    assert.equal(err, null);
    assert.equal(req.validatedQuery.status, "RECHECK");
  }

  // Expiry helper normalizes past-deadline RECHECK posts to EXPIRED
  const pastDate = new Date(Date.now() - 3600 * 1000);
  const expiredRecheckJob = normalizeExpiredOpportunity(
    { _id: "j1", status: JOB_STATUS.RECHECK, applicationEndDate: pastDate },
    "applicationEndDate",
  );
  assert.equal(expiredRecheckJob.status, JOB_STATUS.EXPIRED);
  assert.equal(expiredRecheckJob.isExpired, true);

  const jobId = new mongoose.Types.ObjectId();
  const internshipId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();

  let jobUpdate = null;
  let internUpdate = null;
  let jobStatus = JOB_STATUS.PUBLISHED;
  let internStatus = INTERNSHIP_STATUS.REJECTED;

  await withStubs(
    [
      [
        Job,
        "findById",
        async () => ({
          _id: jobId,
          title: "Platform Engineer",
          status: jobStatus,
          recruiterId,
        }),
      ],
      [
        Job,
        "findByIdAndUpdate",
        (_id, update) => {
          jobUpdate = update;
          return makeQueryChain({
            _id: jobId,
            ...update,
            toObject() {
              return { _id: jobId, ...update };
            },
          });
        },
      ],
      [
        Internship,
        "findOne",
        () =>
          makeQueryChain({
            _id: internshipId,
            title: "Design Intern",
            status: internStatus,
            recruiterId: { _id: recruiterId },
          }),
      ],
      [
        Internship,
        "findOneAndUpdate",
        (_f, update) => {
          internUpdate = update.$set;
          return makeQueryChain({ _id: internshipId, ...update.$set });
        },
      ],
      [
        Recruiter,
        "findOne",
        () => ({
          select: async () => ({
            _id: recruiterId,
            isAdminManaged: false,
            isManagedHiringHr: false,
            personalEmail: "hr@acme.com",
            companyEmail: "",
          }),
        }),
      ],
    ],
    async () => {
      // Admin transitions to RECHECK for Job (from PUBLISHED) & Internship (from REJECTED)
      const recheckJob = await updateJobStatusService(String(jobId), JOB_STATUS.RECHECK);
      assert.equal(recheckJob.status, JOB_STATUS.RECHECK);
      assert.equal(jobUpdate.isActive, false);
      assert.equal(jobUpdate.publishedAt, null);
      assert.equal(jobUpdate.rejectionReason, "");
      assert.equal(jobUpdate.rejectedAt, null);

      const recheckIntern = await updateAdminInternshipStatusService(
        String(internshipId),
        INTERNSHIP_STATUS.RECHECK,
      );
      assert.equal(recheckIntern.status, INTERNSHIP_STATUS.RECHECK);
      assert.equal(internUpdate.isActive, false);
      assert.equal(internUpdate.publishedAt, null);
      assert.equal(internUpdate.rejectionReason, "");
      assert.equal(internUpdate.rejectedAt, null);

      // Admin can transition RECHECK -> UNDER_REVIEW
      jobStatus = JOB_STATUS.RECHECK;
      const backToReviewJob = await updateJobStatusService(
        String(jobId),
        JOB_STATUS.UNDER_REVIEW,
      );
      assert.equal(backToReviewJob.status, JOB_STATUS.UNDER_REVIEW);

      internStatus = INTERNSHIP_STATUS.RECHECK;
      const backToReviewIntern = await updateAdminInternshipStatusService(
        String(internshipId),
        INTERNSHIP_STATUS.UNDER_REVIEW,
      );
      assert.equal(backToReviewIntern.status, INTERNSHIP_STATUS.UNDER_REVIEW);

      // Recruiter can edit & resubmit a RECHECK job -> UNDER_REVIEW
      const resubmittedJob = await updateJobService(
        String(jobId),
        { title: "Updated Platform Engineer", status: JOB_STATUS.UNDER_REVIEW },
        { id: String(userId), email: "hr@acme.com" },
      );
      assert.equal(resubmittedJob.status, JOB_STATUS.UNDER_REVIEW);
    },
  );

  // Recruiter can edit & resubmit a RECHECK internship -> UNDER_REVIEW
  const recheckInternDoc = {
    _id: internshipId,
    recruiterId,
    status: INTERNSHIP_STATUS.RECHECK,
    applicationDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    isActive: false,
    set(fields) {
      Object.assign(this, fields);
    },
    async save() {
      return this;
    },
  };
  await withStubs(
    [
      [
        Recruiter,
        "findOne",
        () => ({
          select: async () => ({
            _id: recruiterId,
            isAdminManaged: false,
            isManagedHiringHr: false,
            personalEmail: "hr@acme.com",
            companyEmail: "",
          }),
        }),
      ],
      [Internship, "findById", async () => recheckInternDoc],
    ],
    async () => {
      const resubmittedIntern = await updateInternshipService(
        String(internshipId),
        { title: "Updated Design Intern", status: INTERNSHIP_STATUS.UNDER_REVIEW },
        String(userId),
      );
      assert.equal(resubmittedIntern.status, INTERNSHIP_STATUS.UNDER_REVIEW);
    },
  );
});
