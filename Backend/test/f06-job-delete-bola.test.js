import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-f06";

const JOB_OWNER_ID = "507f1f77bcf86cd799439011";
const JOB_MANAGED_HR_ID = "507f1f77bcf86cd799439012";
const JOB_DELETED_ID = "507f1f77bcf86cd799439013";
const JOB_MISSING_ID = "507f1f77bcf86cd799439099";

const RECRUITER_OWNER_ID = "507f191e810c19729de860ea";
const RECRUITER_MANAGED_HR_ID = "507f191e810c19729de860eb";
const RECRUITER_OTHER_ID = "507f191e810c19729de860ec";

const state = {
  usersById: new Map([
    [
      "user-owner",
      { _id: "user-owner", email: "owner@companyA.com", role: "recruiter", isActive: true },
    ],
    [
      "user-managed-hr",
      { _id: "user-managed-hr", email: "hr@hireshala.com", role: "recruiter", isActive: true },
    ],
    [
      "user-other",
      { _id: "user-other", email: "other@companyB.com", role: "recruiter", isActive: true },
    ],
    [
      "user-candidate",
      { _id: "user-candidate", email: "student@hireshala.com", role: "candidate", isActive: true },
    ],
  ]),
  recruitersByUserId: new Map([
    [
      "user-owner",
      {
        _id: RECRUITER_OWNER_ID,
        userId: "user-owner",
        personalEmail: "owner@companyA.com",
        isAdminManaged: false,
        isManagedHiringHr: false,
      },
    ],
    [
      "user-managed-hr",
      {
        _id: RECRUITER_MANAGED_HR_ID,
        userId: "user-managed-hr",
        personalEmail: "hr@hireshala.com",
        isAdminManaged: true,
        isManagedHiringHr: true,
      },
    ],
    [
      "user-other",
      {
        _id: RECRUITER_OTHER_ID,
        userId: "user-other",
        personalEmail: "other@companyB.com",
        isAdminManaged: false,
        isManagedHiringHr: false,
      },
    ],
  ]),
  jobsById: new Map([
    [
      JOB_OWNER_ID,
      {
        _id: JOB_OWNER_ID,
        recruiterId: RECRUITER_OWNER_ID,
        status: "PUBLISHED",
        isDeleted: false,
      },
    ],
    [
      JOB_MANAGED_HR_ID,
      {
        _id: JOB_MANAGED_HR_ID,
        recruiterId: RECRUITER_MANAGED_HR_ID,
        status: "PUBLISHED",
        isDeleted: false,
      },
    ],
    [
      JOB_DELETED_ID,
      {
        _id: JOB_DELETED_ID,
        recruiterId: RECRUITER_OWNER_ID,
        status: "DELETED",
        isDeleted: true,
        deletedByRole: "RECRUITER",
      },
    ],
  ]),
  deleteCalls: [],
  recordedDeletes: [],
};

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserById: async (id) => state.usersById.get(id) || null,
  },
});

mock.module(new URL("../src/modules/admin/settings/models/session.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: async ({ _id, isActive }) =>
      _id === "session-f06" && isActive
        ? { _id, isActive: true, lastActivityAt: null, save: async () => {} }
        : null,
  },
});

mock.module(new URL("../src/modules/recruiter/models/recruiter.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: ({ userId }) => ({
      select: async () => state.recruitersByUserId.get(userId) || null,
    }),
  },
});

mock.module(new URL("../src/modules/job/repositories/job.repository.js", import.meta.url).href, {
  namedExports: {
    findPublicJobs: async () => [],
    countPublicJobs: async () => 0,
    findPublicJobById: async () => null,
    findPublicJobFilterOptions: async () => ({}),
    findPublicJobSuggestions: async () => [],
    findSimilarPublicJobs: async () => [],
    createJob: async (d) => d,
    updateJob: async (_id, d) => d,
    deleteJob: async (jobId, meta) => {
      state.deleteCalls.push({ jobId, meta });
      return { _id: jobId, ...meta };
    },
    findJobById: async (id) => state.jobsById.get(String(id)) || null,
    findRecruiterPostedJobs: async () => [],
    findRecruiterPostedJobById: async () => null,
    countRecruiterPostedJobs: async () => 0,
    getStats: async () => [],
    updateView: async () => null,
    expireJobs: async () => ({ modifiedCount: 0 }),
  },
});

mock.module(
  new URL("../src/modules/recruiter/services/deletedOpportunities.service.js", import.meta.url).href,
  {
    namedExports: {
      recordDeletedOpportunity: async (recruiterId) => {
        state.recordedDeletes.push(String(recruiterId));
      },
      getDeletedThisMonthCount: async () => 0,
    },
  },
);

mock.module(new URL("../src/modules/job/events/opportunity.events.js", import.meta.url).href, {
  namedExports: {
    subscribeOpportunityEventsController: (_req, res) => res.status(200).end(),
    notifyManagerOpportunityPosted: async () => {},
    shouldNotifyManagerOnOpportunitySubmit: () => false,
    emitOpportunityRemoved: () => {},
    emitOpportunityStatusChanged: () => {},
  },
});

mock.module(
  new URL(
    "../src/modules/admin/recruiter-management/services/recruiter-access.service.js",
    import.meta.url,
  ).href,
  {
    namedExports: {
      getAccessBlockMessage: async () => null,
      verifyRecruiterPortalExpiry: async () => {},
    },
  },
);

const jwtConfig = (await import("../src/config/jwt.config.js")).default;
const { default: jobRouter } = await import("../src/modules/job/routes/job.routes.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");

const app = express();
app.use(express.json());
app.use("/api/v1/jobs", jobRouter);
app.use(errorHandler);

const makeToken = (id) => {
  const user = state.usersById.get(id);
  return jwt.sign(
    { id: user._id, email: user.email, role: user.role, sessionId: "session-f06" },
    jwtConfig.secret,
    { expiresIn: "15m" },
  );
};

test("F-06: Managed HR recruiter cannot delete another recruiter's job (cross-tenant BOLA)", async () => {
  state.deleteCalls.length = 0;
  state.recordedDeletes.length = 0;

  const res = await request(app)
    .delete(`/api/v1/jobs/${JOB_OWNER_ID}`)
    .set("Authorization", `Bearer ${makeToken("user-managed-hr")}`);

  assert.equal(res.status, 403);
  assert.match(res.body.message, /not the owner/i);
  assert.equal(state.deleteCalls.length, 0);
  assert.equal(state.recordedDeletes.length, 0);
});

test("F-06: Non-owner standard recruiter cannot delete another recruiter's job", async () => {
  state.deleteCalls.length = 0;
  state.recordedDeletes.length = 0;

  const res = await request(app)
    .delete(`/api/v1/jobs/${JOB_OWNER_ID}`)
    .set("Authorization", `Bearer ${makeToken("user-other")}`);

  assert.equal(res.status, 403);
  assert.equal(state.deleteCalls.length, 0);
  assert.equal(state.recordedDeletes.length, 0);
});

test("F-06: Managed HR recruiter can delete a job they own", async () => {
  state.deleteCalls.length = 0;
  state.recordedDeletes.length = 0;

  const res = await request(app)
    .delete(`/api/v1/jobs/${JOB_MANAGED_HR_ID}`)
    .set("Authorization", `Bearer ${makeToken("user-managed-hr")}`);

  assert.equal(res.status, 200);
  assert.equal(state.deleteCalls.length, 1);
  assert.equal(state.deleteCalls[0].jobId, JOB_MANAGED_HR_ID);
  assert.equal(state.deleteCalls[0].meta.deletedBy, "user-managed-hr");
  assert.equal(state.recordedDeletes[0], RECRUITER_MANAGED_HR_ID);
});

test("F-06: Standard recruiter can delete a job they own", async () => {
  state.deleteCalls.length = 0;
  state.recordedDeletes.length = 0;

  const res = await request(app)
    .delete(`/api/v1/jobs/${JOB_OWNER_ID}`)
    .set("Authorization", `Bearer ${makeToken("user-owner")}`);

  assert.equal(res.status, 200);
  assert.equal(state.deleteCalls.length, 1);
  assert.equal(state.deleteCalls[0].jobId, JOB_OWNER_ID);
});

test("F-06: Unauthenticated, non-recruiter, missing, and already-deleted jobs return 401/403/404", async () => {
  const unauth = await request(app).delete(`/api/v1/jobs/${JOB_OWNER_ID}`);
  assert.equal(unauth.status, 401);

  const cand = await request(app)
    .delete(`/api/v1/jobs/${JOB_OWNER_ID}`)
    .set("Authorization", `Bearer ${makeToken("user-candidate")}`);
  assert.equal(cand.status, 403);

  const missing = await request(app)
    .delete(`/api/v1/jobs/${JOB_MISSING_ID}`)
    .set("Authorization", `Bearer ${makeToken("user-owner")}`);
  assert.equal(missing.status, 404);

  const alreadyDeleted = await request(app)
    .delete(`/api/v1/jobs/${JOB_DELETED_ID}`)
    .set("Authorization", `Bearer ${makeToken("user-owner")}`);
  assert.equal(alreadyDeleted.status, 404);
});
