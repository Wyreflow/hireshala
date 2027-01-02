import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { fillMissingCompanyDetails, createCompanyService } = await import(
  "../src/modules/company/services/company.service.js"
);
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");

const withUpdateCapture = async (run) => {
  const original = Company.findByIdAndUpdate;
  const calls = [];
  Company.findByIdAndUpdate = async (_id, update) => {
    calls.push(update);
    return { _id, ...update };
  };
  try {
    return await run(calls);
  } finally {
    Company.findByIdAndUpdate = original;
  }
};

test("fills only the empty fields and keeps existing values", async () => {
  const company = { _id: "c1", industry: "Technology", officialEmail: "", contactNumber: undefined };

  await withUpdateCapture(async (calls) => {
    await fillMissingCompanyDetails(company, {
      industry: "Retail",
      officialEmail: " hr@acme.com ",
      contactNumber: "9876543210",
      companySize: "51-200",
    });

    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], {
      officialEmail: "hr@acme.com",
      contactNumber: "9876543210",
      companySize: "51-200",
    });
    assert.equal("industry" in calls[0], false, "an existing value must not be overwritten");
  });
});

test("fills the optional company details the form sends (socials, registration, year)", async () => {
  await withUpdateCapture(async (calls) => {
    await fillMissingCompanyDetails(
      { _id: "c1", linkedin: "https://linkedin.com/company/old" },
      {
        whatsappNumber: "9876543210",
        linkedin: "https://linkedin.com/company/new",
        instagram: "https://instagram.com/acme",
        twitter: "https://x.com/acme",
        facebook: "https://facebook.com/acme",
        registrationNumber: "REG123",
        cinNumber: "U12345MH2020PTC123456",
        yearFounded: 2015,
      },
    );

    assert.equal(calls[0].linkedin, undefined, "an existing LinkedIn page is kept");
    assert.equal(calls[0].whatsappNumber, "9876543210");
    assert.equal(calls[0].instagram, "https://instagram.com/acme");
    assert.equal(calls[0].twitter, "https://x.com/acme");
    assert.equal(calls[0].facebook, "https://facebook.com/acme");
    assert.equal(calls[0].registrationNumber, "REG123");
    assert.equal(calls[0].cinNumber, "U12345MH2020PTC123456");
    assert.equal(calls[0].yearFounded, 2015);
  });
});

test("never changes the verification status or other fields", async () => {
  await withUpdateCapture(async (calls) => {
    await fillMissingCompanyDetails(
      { _id: "c1", officialEmail: "" },
      { officialEmail: "a@b.com", verificationStatus: "REJECTED", organizationName: "Other" },
    );

    assert.deepEqual(Object.keys(calls[0]), ["officialEmail"]);
  });
});

test("makes no update when nothing is missing or nothing was typed", async () => {
  await withUpdateCapture(async (calls) => {
    const full = { _id: "c1", officialEmail: "x@y.com", fullAddress: "Road 1" };
    assert.equal(await fillMissingCompanyDetails(full, { officialEmail: "z@y.com" }), full);
    assert.equal(await fillMissingCompanyDetails({ _id: "c2" }, { officialEmail: "  " }).then((c) => c._id), "c2");
    assert.equal(calls.length, 0);
  });
});

test("a recruiter joining a verified company creates an isolated PENDING company without mutating the verified company", async () => {
  const originals = {
    companyFindOne: Company.findOne,
    companyCreate: Company.create,
    recruiterFindOne: Recruiter.findOne,
    recruiterUpdate: Recruiter.findByIdAndUpdate,
  };
  const verified = { _id: "g1", organizationName: "Google", verificationStatus: "VERIFIED", industry: "Technology" };
  let createdDoc = null;

  Company.findOne = async (filter) => (filter.verificationStatus === "VERIFIED" ? verified : null);
  Company.create = async (doc) => {
    createdDoc = { ...doc, _id: "pending-c1" };
    return createdDoc;
  };
  Recruiter.findOne = async () => ({ _id: "r1", accountStatus: "under_review" });
  Recruiter.findByIdAndUpdate = async () => ({ _id: "r1" });

  try {
    await withUpdateCapture(async (calls) => {
      const result = await createCompanyService(
        { organizationName: "Google", officialEmail: "hr@google.com", fullAddress: "Pune" },
        "507f1f77bcf86cd799439012",
      );

      assert.equal(calls.length, 0);
      assert.equal(createdDoc.verificationStatus, "PENDING");
      assert.equal(result.officialEmail, "hr@google.com");
    });
  } finally {
    Company.findOne = originals.companyFindOne;
    Company.create = originals.companyCreate;
    Recruiter.findOne = originals.recruiterFindOne;
    Recruiter.findByIdAndUpdate = originals.recruiterUpdate;
  }
});
