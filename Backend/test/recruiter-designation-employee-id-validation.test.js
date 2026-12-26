import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-recruiter-desig-emp";

const RECRUITER_USER_ID = "6b2523bc93824ceae1ef5501";
const RECRUITER_ID = "6b2523bc93824ceae1ef5502";

const state = {
  recruiterDoc: null,
  lastPatchUpdate: null,
  adminSaved: false,
};

const resetState = (overrides = {}) => {
  state.lastPatchUpdate = null;
  state.adminSaved = false;
  state.recruiterDoc = {
    _id: RECRUITER_ID,
    userId: RECRUITER_USER_ID,
    firstName: "Asha",
    lastName: "Rao",
    companyName: "Acme Inc",
    companyEmail: "asha@acme.com",
    personalEmail: "asha@acme.com",
    contactNumber: "9876543210",
    whatsappNumber: "9876543210",
    designation: "HR Manager",
    employeeId: "EMP-101",
    workLocation: "Bengaluru",
    linkedinUrl: "",
    companyId: null,
    accountStatus: "under_review",
    async save() {
      state.adminSaved = true;
    },
    toObject() {
      return { ...this };
    },
    ...overrides,
  };
};

mock.module("../src/modules/auth/models/user.model.js", {
  defaultExport: {
    findById: (id) => {
      const userObj =
        String(id) === "admin-1"
          ? { _id: "admin-1", email: "admin@hireshala.com", role: "admin", isActive: true }
          : { _id: RECRUITER_USER_ID, email: "asha@acme.com", role: "recruiter", isActive: true };
      return {
        ...userObj,
        select: async () => userObj,
      };
    },
  },
});

mock.module("../src/modules/admin/settings/models/session.model.js", {
  defaultExport: {
    findOne: async () => ({ _id: "sess-1", isActive: true, save: async () => {} }),
  },
});

mock.module(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js",
  {
    namedExports: {
      ACCESS_ACTIONS: {
        BLOCK: "block",
        UNBLOCK: "unblock",
        BLACKLIST: "blacklist",
        UNBLACKLIST: "unblacklist",
        DELETE: "delete",
        REJECT: "reject",
      },
      ACCESS_STATUS: {
        BLOCKED: "blocked",
        BLACKLISTED: "blacklisted",
        DELETED: "deleted",
        ACTIVE: "active",
      },
    },
    defaultExport: {
      findOne: () => ({
        sort: () => ({
          select: () => ({
            lean: async () => null,
          }),
          lean: async () => null,
        }),
      }),
    },
  }
);

mock.module("../src/modules/recruiter/models/recruiter.model.js", {
  defaultExport: {
    findOne: (filter) => {
      const matched =
        filter?.userId === RECRUITER_USER_ID ? state.recruiterDoc : null;
      const chain = {
        ...matched,
        lean: async () => matched,
        select: () => chain,
        then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
      };
      return chain;
    },
    findById: (id) => {
      const matched = String(id) === RECRUITER_ID ? state.recruiterDoc : null;
      return {
        populate: async () => matched,
        then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
      };
    },
    findOneAndUpdate: async (_filter, update) => {
      state.lastPatchUpdate = update.$set;
      state.recruiterDoc = { ...state.recruiterDoc, ...update.$set };
      return {
        ...state.recruiterDoc,
        toObject: () => ({ ...state.recruiterDoc }),
      };
    },
    updateOne: async () => ({ modifiedCount: 0 }),
  },
});

const { default: recruiterRoutes } = await import(
  "../src/modules/recruiter/routes/recruiter.routes.js"
);
const { default: recruiterManagementRoutes } = await import(
  "../src/modules/admin/recruiter-management/routes/recruiter-management.routes.js"
);
const { default: errorHandler } = await import(
  "../src/middlewares/errorHandler.middleware.js"
);
const {
  RECRUITER_DESIGNATION_ERROR_MESSAGE,
  RECRUITER_EMPLOYEE_ID_ERROR_MESSAGE,
} = await import("../src/utils/validation.util.js");

const app = express();
app.use(express.json());
app.use("/api/v1/recruiter", recruiterRoutes);
app.use("/api/v1/admin/recruiter-management", recruiterManagementRoutes);
app.use(errorHandler);

const recruiterToken = jwt.sign(
  { id: RECRUITER_USER_ID, role: "recruiter", email: "asha@acme.com" },
  process.env.JWT_SECRET,
  { expiresIn: "1h" },
);

const adminToken = jwt.sign(
  { id: "admin-1", role: "admin", sessionId: "sess-1" },
  process.env.JWT_SECRET,
  { expiresIn: "1h" },
);

test.beforeEach(() => resetState());

test("PATCH /api/v1/recruiter/profile enforces Designation rules and trims valid values", async () => {
  for (const [input, expected] of [
    ["HR Manager", "HR Manager"],
    ["  Senior Manager  ", "Senior Manager"],
    ["Talent Acquisition Manager", "Talent Acquisition Manager"],
    ["HR", "HR"],
    ["A".repeat(100), "A".repeat(100)],
  ]) {
    const res = await request(app)
      .patch("/api/v1/recruiter/profile")
      .set("Authorization", `Bearer ${recruiterToken}`)
      .send({ designation: input });

    assert.equal(res.status, 200, `Expected 200 for designation "${input}"`);
    assert.equal(state.lastPatchUpdate.designation, expected);
  }

  for (const bad of ["", "   ", "H", "A".repeat(101), "Manager123", "HR@Manager", "HR-Manager", "12345", "@#$%"]) {
    const res = await request(app)
      .patch("/api/v1/recruiter/profile")
      .set("Authorization", `Bearer ${recruiterToken}`)
      .send({ designation: bad });

    assert.equal(res.status, 400, `Expected 400 for designation "${bad}"`);
    assert.ok(
      res.body.errors.some(
        (err) => err.field === "designation" && err.message === RECRUITER_DESIGNATION_ERROR_MESSAGE
      )
    );
  }
});

test("PATCH /api/v1/recruiter/profile enforces Employee ID rules and preserves optional empty behavior", async () => {
  for (const [input, expected] of [
    ["EMP10245", "EMP10245"],
    ["  emp10245  ", "emp10245"],
    ["IND-HR-2026-001", "IND-HR-2026-001"],
    ["EMP_10245", "EMP_10245"],
    ["HR/2026/001", "HR/2026/001"],
    ["E".repeat(50), "E".repeat(50)],
    ["   ", ""],
    ["", ""],
  ]) {
    const res = await request(app)
      .patch("/api/v1/recruiter/profile")
      .set("Authorization", `Bearer ${recruiterToken}`)
      .send({ employeeId: input });

    assert.equal(res.status, 200, `Expected 200 for employeeId "${input}"`);
    assert.equal(state.lastPatchUpdate.employeeId, expected);
  }

  for (const bad of ["EMP@10245", "EMP 10245", "E".repeat(51)]) {
    const res = await request(app)
      .patch("/api/v1/recruiter/profile")
      .set("Authorization", `Bearer ${recruiterToken}`)
      .send({ employeeId: bad });

    assert.equal(res.status, 400, `Expected 400 for employeeId "${bad}"`);
    assert.ok(
      res.body.errors.some(
        (err) => err.field === "employeeId" && err.message === RECRUITER_EMPLOYEE_ID_ERROR_MESSAGE
      )
    );
  }
});

test("PATCH /api/v1/admin/recruiter-management/:recruiterId/profile enforces same rules and trims inputs", async () => {
  const invalidRes = await request(app)
    .patch(`/api/v1/admin/recruiter-management/${RECRUITER_ID}/profile`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ designation: "Manager123", employeeId: "EMP@10245" });

  assert.equal(invalidRes.status, 400);
  assert.equal(state.adminSaved, false);

  const validRes = await request(app)
    .patch(`/api/v1/admin/recruiter-management/${RECRUITER_ID}/profile`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ designation: "  Lead Talent Partner  ", employeeId: "  HR/2026/001  " });

  assert.equal(validRes.status, 200);
  assert.equal(state.adminSaved, true);
  assert.equal(state.recruiterDoc.designation, "Lead Talent Partner");
  assert.equal(state.recruiterDoc.employeeId, "HR/2026/001");
});

test("Backward compatibility: legacy Designation and Employee ID remain readable and preserved on unrelated updates", async () => {
  resetState({
    designation: "HR-Lead 1",
    employeeId: "EMP @LEGACY",
  });

  const getRes = await request(app)
    .get("/api/v1/recruiter/profile")
    .set("Authorization", `Bearer ${recruiterToken}`);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body.data.designation, "HR-Lead 1");
  assert.equal(getRes.body.data.employeeId, "EMP @LEGACY");

  const recruiterUnrelated = await request(app)
    .patch("/api/v1/recruiter/profile")
    .set("Authorization", `Bearer ${recruiterToken}`)
    .send({ workLocation: "Mumbai" });
  assert.equal(recruiterUnrelated.status, 200);
  assert.equal(state.recruiterDoc.designation, "HR-Lead 1");
  assert.equal(state.recruiterDoc.employeeId, "EMP @LEGACY");

  const adminUnrelated = await request(app)
    .patch(`/api/v1/admin/recruiter-management/${RECRUITER_ID}/profile`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ firstName: "Updated" });
  assert.equal(adminUnrelated.status, 200);
  assert.equal(state.recruiterDoc.designation, "HR-Lead 1");
  assert.equal(state.recruiterDoc.employeeId, "EMP @LEGACY");
});
