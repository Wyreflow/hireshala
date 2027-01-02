import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-recruiter-company";

const RECRUITER_ID = "6b2523bc93824ceae1ef54c7";
const COMPANY_ID = "6b2523bc93824ceae1ef54c8";

const state = {
  recruiterDoc: null,
  companyDoc: null,
  recruiterSaved: false,
  companyUpdates: [],
};

const resetState = () => {
  state.recruiterSaved = false;
  state.companyUpdates = [];
  state.recruiterDoc = {
    _id: RECRUITER_ID,
    companyId: COMPANY_ID,
    companyName: "Old Corp",
    companyEmail: "old@corp.com",
    website: "https://old.corp",
    companySize: "10-50",
    location: "Delhi",
    async save() {
      state.recruiterSaved = true;
    },
    toObject() {
      return { ...this };
    },
  };
  state.companyDoc = {
    _id: COMPANY_ID,
    recruiterId: RECRUITER_ID,
    organizationName: "Old Corp",
    officialEmail: "old@corp.com",
    contactNumber: "1111111111",
    website: "https://old.corp",
    headquartersLocation: "Delhi",
  };
};

mock.module("../src/modules/auth/models/user.model.js", {
  defaultExport: {
    findById: () => ({
      select: async () => ({
        _id: "admin-1",
        email: "admin@hireshala.com",
        role: "admin",
        isActive: true,
      }),
    }),
  },
});

mock.module("../src/modules/admin/settings/models/session.model.js", {
  defaultExport: {
    findOne: async () => ({ _id: "sess-1", isActive: true, save: async () => {} }),
  },
});

mock.module("../src/modules/recruiter/models/recruiter.model.js", {
  defaultExport: {
    findById: async (id) => (String(id) === RECRUITER_ID ? state.recruiterDoc : null),
  },
});

mock.module("../src/modules/company/models/company.model.js", {
  namedExports: {
    COMPANY_VERIFICATION_STATUS: {
      PENDING: "PENDING",
      VERIFIED: "VERIFIED",
      REJECTED: "REJECTED",
    },
  },
  defaultExport: {
    findById: (id) => ({
      lean: async () => (String(id) === COMPANY_ID ? state.companyDoc : null),
    }),
    findOne: () => ({
      lean: async () => state.companyDoc,
    }),
    findByIdAndUpdate: (id, update) => ({
      lean: async () => {
        state.companyUpdates.push({ id, update });
        state.companyDoc = { ...state.companyDoc, ...(update.$set || {}) };
        return state.companyDoc;
      },
    }),
  },
});

const { default: recruiterManagementRouter } = await import(
  "../src/modules/admin/recruiter-management/routes/recruiter-management.routes.js"
);
const { default: errorHandler } = await import(
  "../src/middlewares/errorHandler.middleware.js"
);

const app = express();
app.use(express.json());
app.use("/api/v1/admin/recruiter-management", recruiterManagementRouter);
app.use(errorHandler);

const adminToken = jwt.sign(
  { id: "admin-1", role: "admin", sessionId: "sess-1" },
  process.env.JWT_SECRET,
  { expiresIn: "1h" },
);

test.beforeEach(() => resetState());

test("PATCH /:recruiterId/company persists allowed company fields to Company and Recruiter", async () => {
  const res = await request(app)
    .patch(`/api/v1/admin/recruiter-management/${RECRUITER_ID}/company`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      organizationName: "New Corp",
      officialEmail: "hr@newcorp.com",
      contactNumber: "9876543210",
      website: "https://newcorp.com",
      headquartersLocation: "Bengaluru",
      fullAddress: "MG Road, Bengaluru",
    });

  assert.equal(res.status, 200);
  assert.equal(state.companyUpdates.length, 1);
  assert.equal(state.recruiterSaved, true);
  assert.equal(state.recruiterDoc.companyName, "New Corp");
  assert.equal(state.recruiterDoc.companyEmail, "hr@newcorp.com");
  assert.equal(res.body.data.company.name, "New Corp");
  assert.equal(res.body.data.company.officialEmail, "hr@newcorp.com");
  assert.equal(res.body.data.company.headquarters, "Bengaluru");
});

test("PATCH /:recruiterId/company rejects unexpected fields and unsafe URLs with 400", async () => {
  const badField = await request(app)
    .patch(`/api/v1/admin/recruiter-management/${RECRUITER_ID}/company`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      organizationName: "New Corp",
      officialEmail: "hr@newcorp.com",
      verificationStatus: "VERIFIED",
    });
  assert.equal(badField.status, 400);

  const badUrl = await request(app)
    .patch(`/api/v1/admin/recruiter-management/${RECRUITER_ID}/company`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      organizationName: "New Corp",
      officialEmail: "hr@newcorp.com",
      website: "javascript:alert(1)",
    });
  assert.equal(badUrl.status, 400);
  assert.equal(state.companyUpdates.length, 0);
});
