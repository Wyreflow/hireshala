import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { createAdminCompanyService, findExistingCompanyByName, promoteCompanyService } = await import(
  "../src/modules/company/services/company.service.js"
);
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");

const withCompanyStubs = async ({ stored = [] }, run) => {
  const originals = {
    findOne: Company.findOne,
    create: Company.create,
    update: Company.findByIdAndUpdate,
  };
  const calls = { created: [], updated: [] };

  Company.findOne = async (filter) =>
    stored.find(
      (company) =>
        filter.organizationName.$regex.test(company.organizationName) &&
        company.verificationStatus === filter.verificationStatus,
    ) || null;
  Company.create = async (doc) => {
    calls.created.push(doc);
    return { _id: "new-company", ...doc };
  };
  Company.findByIdAndUpdate = async (_id, update) => {
    calls.updated.push({ _id, update });
    const base = stored.find((company) => company._id === _id) || {};
    return { ...base, _id, ...update };
  };

  try {
    return await run(calls);
  } finally {
    Company.findOne = originals.findOne;
    Company.create = originals.create;
    Company.findByIdAndUpdate = originals.update;
  }
};

test("name lookup ignores case and extra spaces, prefers verified, skips rejected", async () => {
  const stored = [
    { _id: "pending", organizationName: "Acme  Inc", verificationStatus: "PENDING" },
    { _id: "verified", organizationName: "ACME INC", verificationStatus: "VERIFIED" },
    { _id: "rejected", organizationName: "Beta Ltd", verificationStatus: "REJECTED" },
  ];

  await withCompanyStubs({ stored }, async () => {
    assert.equal((await findExistingCompanyByName("  acme   inc "))._id, "verified");
    assert.equal(await findExistingCompanyByName("Beta Ltd"), null);
    assert.equal(await findExistingCompanyByName(""), null);
  });
});

test("regex characters in a company name are matched literally", async () => {
  const stored = [{ _id: "dots", organizationName: "A.B Corp", verificationStatus: "VERIFIED" }];

  await withCompanyStubs({ stored }, async () => {
    assert.equal(await findExistingCompanyByName("AxB Corp"), null);
    assert.equal((await findExistingCompanyByName("a.b corp"))._id, "dots");
  });
});

test("admin add company reuses an existing company instead of storing a second one", async () => {
  const stored = [
    { _id: "g1", organizationName: "Google", verificationStatus: "VERIFIED", industry: "Technology" },
  ];

  await withCompanyStubs({ stored }, async (calls) => {
    const result = await createAdminCompanyService(
      { organizationName: "google", industry: "Retail", officialEmail: "hr@google.com" },
      "admin-1",
    );

    assert.equal(calls.created.length, 0, "no second record may be created");
    assert.equal(result._id, "g1");
    // An admin may change details that are already set.
    assert.deepEqual(calls.updated[0].update, { industry: "Retail", officialEmail: "hr@google.com" });
  });
});

test("admin add company verifies an existing pending company when asked to", async () => {
  const stored = [{ _id: "g2", organizationName: "Google", verificationStatus: "PENDING" }];

  await withCompanyStubs({ stored }, async (calls) => {
    const result = await createAdminCompanyService(
      { organizationName: "Google", verificationStatus: "VERIFIED" },
      "admin-1",
    );

    assert.equal(calls.created.length, 0);
    assert.equal(result._id, "g2");
    assert.ok(calls.updated.some((call) => call.update.verificationStatus === "VERIFIED"));
  });
});

test("admin add company still creates a company when the name is new", async () => {
  await withCompanyStubs({ stored: [] }, async (calls) => {
    await createAdminCompanyService({ organizationName: "Brand New Co" }, "admin-1");

    assert.equal(calls.created.length, 1);
    assert.equal(calls.created[0].createdByModel, "Admin");
  });
});

test("admin-created directory company validates without officialEmail or contactNumber", async () => {
  const doc = new Company({
    organizationName: "Dropdown Partner Co",
    website: "https://dropdown.example.com",
    companyType: "MNC",
    verificationStatus: "VERIFIED",
    createdBy: "507f1f77bcf86cd799439011",
    createdByModel: "Admin",
    showInDirectory: true,
  });

  await doc.validate();
});

test("promoteCompanyService allows editing an already-verified company with the same name", async () => {
  const targetId = "507f1f77bcf86cd799439055";
  const originals = {
    findById: Company.findById,
    findOne: Company.findOne,
    findByIdAndUpdate: Company.findByIdAndUpdate,
    recruiterUpdateMany: Recruiter.updateMany,
  };

  let findOneCalled = false;
  Company.findById = async () => ({
    _id: targetId,
    organizationName: "HireShala Managed Hiring",
    website: "https://hireshala.com",
    companyType: "MNC",
    logo: "",
    industry: "Technology",
    location: "India",
    verificationStatus: "VERIFIED",
  });
  Company.findOne = async () => {
    findOneCalled = true;
    return { _id: "507f1f77bcf86cd799439066", organizationName: "HireShala Managed Hiring" };
  };
  Company.findByIdAndUpdate = async (_id, update) => ({
    _id,
    ...update.$set,
  });
  Recruiter.updateMany = async () => ({ modifiedCount: 0 });

  try {
    const updated = await promoteCompanyService(
      targetId,
      { organizationName: "HireShala Managed Hiring", companyType: "Enterprise" },
      "507f1f77bcf86cd799439011",
    );
    assert.equal(findOneCalled, false);
    assert.equal(updated.companyType, "Enterprise");
  } finally {
    Company.findById = originals.findById;
    Company.findOne = originals.findOne;
    Company.findByIdAndUpdate = originals.findByIdAndUpdate;
    Recruiter.updateMany = originals.recruiterUpdateMany;
  }
});
