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
const { deleteAdminJobService } = await import(
  "../src/modules/admin/job-management/services/job-management.service.js"
);
const { deleteAdminInternshipService } = await import(
  "../src/modules/admin/internship-list/services/internship-list.service.js"
);
const { validateDeleteJobBody } = await import(
  "../src/modules/admin/job-management/validations/job-management.validation.js"
);
const { validateAdminInternshipDelete } = await import(
  "../src/modules/admin/internship-list/validations/internship-list.validation.js"
);
const {
  RECRUITER_LISTING_STATUS_FILTERS,
  buildRecruiterStatusFilter,
} = await import("../src/helpers/recruiterListingQuery.helper.js");
const {
  emitOpportunityRemoved,
  subscribeOpportunityEventsController,
} = await import("../src/modules/job/events/opportunity.events.js");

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

test("delete reason validation rejects missing or short reasons and trims valid ones", async () => {
  for (const middleware of [validateDeleteJobBody, validateAdminInternshipDelete]) {
    const missing = await runValidation(middleware, {});
    assert.equal(missing.err?.statusCode, 400);

    const short = await runValidation(middleware, { reason: "bad" });
    assert.equal(short.err?.statusCode, 400);

    const ok = await runValidation(middleware, { reason: "  Duplicate posting by mistake  " });
    assert.equal(ok.err, undefined);
    assert.equal(ok.req.validatedBody.reason, "Duplicate posting by mistake");
  }
});

test("deleteAdminJobService soft-deletes job with reason, notifies recruiter, and emits SSE removal", async () => {
  const jobId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const recruiterUserId = new mongoose.Types.ObjectId();
  const adminUserId = new mongoose.Types.ObjectId();

  let updatedPayload = null;
  let createdNotification = null;
  const events = [];

  const mockRes = {
    setHeader() {},
    flushHeaders() {},
    flush() {},
    write(chunk) {
      events.push(chunk);
    },
  };
  let closeHandler = null;
  subscribeOpportunityEventsController(
    { on: (evt, cb) => { if (evt === "close") closeHandler = cb; } },
    mockRes,
  );

  try {
    await withStubs(
      [
        [
          Job,
          "findById",
          async () => ({
            _id: jobId,
            title: "Data Analyst",
            status: JOB_STATUS.PUBLISHED,
            recruiterId,
          }),
        ],
        [
          Job,
          "findByIdAndUpdate",
          (_id, update) => {
            updatedPayload = update;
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
        const result = await deleteAdminJobService(
          String(jobId),
          "Misleading salary details",
          String(adminUserId),
        );

        assert.equal(result.status, JOB_STATUS.DELETED);
        assert.equal(updatedPayload.status, JOB_STATUS.DELETED);
        assert.equal(updatedPayload.publishedAt, null);
        assert.equal(updatedPayload.deletionReason, "Misleading salary details");
        assert.ok(updatedPayload.deletedAt instanceof Date);
        assert.equal(updatedPayload.deletedBy, String(adminUserId));

        assert.equal(String(createdNotification.recipient), String(recruiterUserId));
        assert.equal(createdNotification.type, "OPPORTUNITY_DELETED");
        assert.match(createdNotification.message, /Misleading salary details/);

        assert.ok(
          events.some(
            (chunk) =>
              chunk.includes("event: opportunity-removed") &&
              chunk.includes(String(jobId)),
          ),
        );
      },
    );
  } finally {
    closeHandler?.();
  }
});

test("deleteAdminJobService throws 400 when job is already DELETED", async () => {
  await withStubs(
    [
      [
        Job,
        "findById",
        async () => ({
          _id: new mongoose.Types.ObjectId(),
          status: JOB_STATUS.DELETED,
        }),
      ],
    ],
    async () => {
      await assert.rejects(
        () => deleteAdminJobService("j1", "Duplicate listing"),
        (err) => err.statusCode === 400 && /already deleted/i.test(err.message),
      );
    },
  );
});

test("deleteAdminInternshipService soft-deletes internship, emits removal, and notifies recruiter", async () => {
  const internshipId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const recruiterUserId = new mongoose.Types.ObjectId();

  let updateArg = null;
  let notificationPayload = null;
  const emitted = [];

  const mockRes = {
    setHeader() {},
    flushHeaders() {},
    flush() {},
    write(chunk) {
      emitted.push(chunk);
    },
  };
  let closeHandler = null;
  subscribeOpportunityEventsController(
    { on: (evt, cb) => { if (evt === "close") closeHandler = cb; } },
    mockRes,
  );

  try {
    await withStubs(
      [
        [
          Internship,
          "findOne",
          () =>
            makeQueryChain({
              _id: internshipId,
              title: "Product Design Intern",
              status: INTERNSHIP_STATUS.PUBLISHED,
              recruiterId: { _id: recruiterId },
            }),
        ],
        [
          Internship,
          "findOneAndUpdate",
          (_filter, update) => {
            updateArg = update.$set;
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
            notificationPayload = payload;
            return { _id: new mongoose.Types.ObjectId(), ...payload };
          },
        ],
      ],
      async () => {
        const res = await deleteAdminInternshipService(
          String(internshipId),
          "Violates platform policy",
          "admin-1",
        );

        assert.equal(res.status, INTERNSHIP_STATUS.DELETED);
        assert.equal(updateArg.isActive, false);
        assert.equal(updateArg.publishedAt, null);
        assert.equal(updateArg.deletionReason, "Violates platform policy");
        assert.equal(notificationPayload.type, "OPPORTUNITY_DELETED");
        assert.match(notificationPayload.message, /Violates platform policy/);
        assert.ok(emitted.some((chunk) => chunk.includes(String(internshipId))));
      },
    );
  } finally {
    closeHandler?.();
  }
});

test("recruiter listing status filter and SSE close cleanup work properly", () => {
  assert.ok(RECRUITER_LISTING_STATUS_FILTERS.includes("DELETED"));
  assert.deepEqual(
    buildRecruiterStatusFilter({
      status: "DELETED",
      deadlineField: "applicationEndDate",
      allStatuses: Object.values(JOB_STATUS),
    }),
    { status: "DELETED" },
  );

  const writes = [];
  let onClose = null;
  subscribeOpportunityEventsController(
    { on: (evt, cb) => { if (evt === "close") onClose = cb; } },
    {
      setHeader() {},
      flushHeaders() {},
      flush() {},
      write(chunk) {
        writes.push(chunk);
      },
    },
  );
  onClose?.();
  const countAfterClose = writes.length;
  emitOpportunityRemoved({ opportunityType: "JOB", id: "should-not-deliver" });
  assert.equal(writes.length, countAfterClose);
});
