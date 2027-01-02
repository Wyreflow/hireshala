import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { createCompanyService } = await import(
  "../src/modules/company/services/company.service.js"
);
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");

const query = (value) => Object.assign(Promise.resolve(value), { select: () => Promise.resolve(value) });

const USER_ID = "507f1f77bcf86cd799439012";
const COMPANY_ID = "507f1f77bcf86cd799439013";

const withModels = async (stubs, run) => {
  const originals = {
    companyFindOne: Company.findOne,
    companyFindById: Company.findById,
    companyCreate: Company.create,
    companyUpdate: Company.findByIdAndUpdate,
    recruiterFindOne: Recruiter.findOne,
    recruiterUpdate: Recruiter.findByIdAndUpdate,
  };
  const updates = [];
  const createdDocs = [];
  const recruiterLinks = [];

  Company.findOne = stubs.companyFindOne ?? (() => query(null));
  Company.findById = stubs.companyFindById ?? (() => query(null));
  Company.create = async (doc) => {
    const saved = { _id: "new-pending-comp-id", ...doc };
    createdDocs.push(saved);
    return saved;
  };
  Company.findByIdAndUpdate = async (_id, update) => {
    updates.push(update);
    return { ...(stubs.companyBase || {}), _id, ...update };
  };
  Recruiter.findOne = stubs.recruiterFindOne ?? (() => query(null));
  Recruiter.findByIdAndUpdate = async (_id, update) => {
    recruiterLinks.push(update);
    return { _id: "r1" };
  };

  try {
    return await run({ updates, createdDocs, recruiterLinks });
  } finally {
    Company.findOne = originals.companyFindOne;
    Company.findById = originals.companyFindById;
    Company.create = originals.companyCreate;
    Company.findByIdAndUpdate = originals.companyUpdate;
    Recruiter.findOne = originals.recruiterFindOne;
    Recruiter.findByIdAndUpdate = originals.recruiterUpdate;
  }
};

test("Option A: unapproved recruiter joining with a verified directory company gets their own PENDING company without mutating the verified company", async () => {
  const verifiedDirectoryCompany = {
    _id: COMPANY_ID,
    organizationName: "Acme Inc",
    verificationStatus: "VERIFIED",
    industry: "Technology",
    createdBy: "admin-1",
    createdByModel: "Admin",
  };

  await withModels(
    {
      recruiterFindOne: () => query({ _id: "r1", accountStatus: "under_review", companyId: COMPANY_ID }),
      companyFindById: () => query(verifiedDirectoryCompany),
    },
    async ({ updates, createdDocs, recruiterLinks }) => {
      const result = await createCompanyService(
        {
          companyId: COMPANY_ID,
          organizationName: "Acme Inc",
          officialEmail: "new-hr@acme.com",
          industry: "Retail",
        },
        USER_ID
      );

      assert.equal(updates.length, 0, "verified directory company must not be modified");
      assert.equal(createdDocs.length, 1, "creates recruiter-owned PENDING company");
      assert.equal(createdDocs[0].verificationStatus, "PENDING");
      assert.equal(createdDocs[0].createdBy, "r1");
      assert.equal(createdDocs[0].officialEmail, "new-hr@acme.com");
      assert.equal(createdDocs[0].industry, "Retail");
      assert.equal(result._id, "new-pending-comp-id");
      assert.equal(recruiterLinks.length, 1);
    }
  );
});

test("unapproved recruiter with their own PENDING company can freely update all fields", async () => {
  const ownPending = {
    _id: COMPANY_ID,
    organizationName: "Acme Inc",
    officialEmail: "old@acme.com",
    verificationStatus: "PENDING",
    createdBy: "r1",
    createdByModel: "Recruiter",
  };

  await withModels(
    {
      recruiterFindOne: () => query({ _id: "r1", accountStatus: "under_review", companyId: COMPANY_ID }),
      companyFindById: () => query(ownPending),
      companyBase: ownPending,
    },
    async ({ updates, createdDocs }) => {
      const result = await createCompanyService(
        { organizationName: "Acme Updated", officialEmail: "hr@acme.com", companySize: "11-50" },
        USER_ID
      );

      assert.equal(createdDocs.length, 0);
      assert.equal(updates.length, 1);
      assert.equal(updates[0].organizationName, "Acme Updated");
      assert.equal(updates[0].officialEmail, "hr@acme.com");
      assert.equal(updates[0].verificationStatus, "PENDING");
      assert.equal(result.organizationName, "Acme Updated");
    }
  );
});

test("approved recruiter cannot create or overwrite company details via createCompanyService", async () => {
  await withModels(
    {
      recruiterFindOne: () => query({ _id: "r1", accountStatus: "approved", companyId: COMPANY_ID }),
    },
    async () => {
      await assert.rejects(
        () => createCompanyService({ organizationName: "Acme Updated", officialEmail: "hr@acme.com" }, USER_ID),
        (err) => err?.statusCode === 403 && err?.code === "COMPANY_LOCKED"
      );
    }
  );
});
