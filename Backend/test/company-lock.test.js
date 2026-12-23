import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  applyRecruiterCompanyDetails,
  isCompanyLockedForRecruiter,
  updateCompanyService,
  getLockedCompanyFields,
  getMyCompanyService,
} = await import("../src/modules/company/services/company.service.js");
const { default: Company } = await import("../src/modules/company/models/company.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");

const complete = {
  _id: "c1",
  organizationName: "Acme Inc",
  officialEmail: "hr@acme.com",
  contactNumber: "9876543210",
  industry: "Technology",
  companySize: "51-200",
  headquartersLocation: "Pune",
  fullAddress: "MG Road, Pune",
  verificationStatus: "PENDING",
  createdBy: "r1",
  createdByModel: "Recruiter",
};

const typed = {
  officialEmail: "other@acme.com",
  contactNumber: "1111111111",
  companySize: "1-10",
  fullAddress: "New address",
  linkedin: "https://linkedin.com/company/acme",
};

const capture = async (run) => {
  const original = Company.findByIdAndUpdate;
  const updates = [];
  Company.findByIdAndUpdate = async (_id, update) => {
    updates.push(update);
    return { _id, ...update };
  };
  try {
    return await run(updates);
  } finally {
    Company.findByIdAndUpdate = original;
  }
};

test("company is unlocked before admin approval and locked only after admin approves the recruiter", () => {
  assert.equal(isCompanyLockedForRecruiter({ _id: "r1", accountStatus: "under_review" }), false);
  assert.equal(isCompanyLockedForRecruiter({ _id: "r1", accountStatus: "on_hold" }), false);
  assert.equal(isCompanyLockedForRecruiter({ _id: "r1", accountStatus: "rejected" }), false);
  assert.equal(isCompanyLockedForRecruiter({ _id: "r1", accountStatus: "approved" }), true);
  assert.equal(
    isCompanyLockedForRecruiter({ _id: "r1", accountStatus: "approved", isManagedHiringHr: true }),
    false
  );
});

test("an approved recruiter cannot overwrite company details via applyRecruiterCompanyDetails, while an unapproved creator can edit all fields", async () => {
  await capture(async (updates) => {
    const approvedRecruiter = { _id: "r1", accountStatus: "approved" };
    assert.equal(await applyRecruiterCompanyDetails(complete, typed, approvedRecruiter), complete);
    assert.equal(updates.length, 0);

    const pendingRecruiter = { _id: "r1", accountStatus: "under_review" };
    await applyRecruiterCompanyDetails(
      complete,
      { ...typed, verificationStatus: "VERIFIED", createdBy: "someone-else" },
      pendingRecruiter
    );
    assert.equal(updates.length, 1);
    assert.equal(updates[0].officialEmail, "other@acme.com");
    assert.equal(updates[0].companySize, "1-10");
    assert.equal(updates[0].verificationStatus, "PENDING");
    assert.equal("createdBy" in updates[0], false);
  });
});

test("updateCompanyService allows full edits before approval and rejects with 403 COMPANY_LOCKED after approval", async () => {
  const originalFind = Company.findById;
  const originalUpdate = Company.findByIdAndUpdate;
  const originalRecFindOne = Recruiter.findOne;
  const originalRecFindById = Recruiter.findById;

  const updates = [];
  const recruiterId = "507f1f77bcf86cd799439011";
  const ownedCompany = { ...complete, createdBy: recruiterId, createdByModel: "Recruiter" };

  try {
    Company.findById = async () => ownedCompany;
    Company.findByIdAndUpdate = async (_id, update) => {
      updates.push(update);
      return { ...ownedCompany, ...update };
    };

    // Before approval: edits succeed even when all fields were already filled
    Recruiter.findOne = () => ({
      select: () => ({ lean: async () => ({ _id: recruiterId, accountStatus: "under_review" }) }),
    });
    Recruiter.findById = () => ({
      select: () => ({ lean: async () => null }),
    });

    await updateCompanyService("c1", recruiterId, { fullAddress: "Updated Address" });
    assert.equal(updates.length, 1);

    // After approval: edits are blocked with 403 COMPANY_LOCKED
    Recruiter.findOne = () => ({
      select: () => ({ lean: async () => ({ _id: recruiterId, accountStatus: "approved" }) }),
    });

    await assert.rejects(
      () => updateCompanyService("c1", recruiterId, { officialEmail: "new@acme.com" }),
      (error) => {
        assert.equal(error.statusCode, 403);
        assert.equal(error.code, "COMPANY_LOCKED");
        return true;
      }
    );
    assert.equal(updates.length, 1);
  } finally {
    Company.findById = originalFind;
    Company.findByIdAndUpdate = originalUpdate;
    Recruiter.findOne = originalRecFindOne;
    Recruiter.findById = originalRecFindById;
  }
});

const makeRecruiterQuery = (doc) => {
  const promise = Promise.resolve(doc);
  return {
    select: () => Object.assign(Promise.resolve(doc), { lean: async () => doc }),
    lean: async () => doc,
    then: (resolve, reject) => promise.then(resolve, reject),
  };
};

test("getLockedCompanyFields and getMyCompanyService expose approval-based lock per recruiter", async () => {
  const userId = "507f1f77bcf86cd799439012";
  const originalFindOne = Recruiter.findOne;
  const originalFindById = Company.findById;

  try {
    const underReviewRecruiter = { _id: "r1", accountStatus: "under_review", companyId: "c1" };
    assert.deepEqual(getLockedCompanyFields(complete, underReviewRecruiter), []);

    Recruiter.findOne = () => makeRecruiterQuery(underReviewRecruiter);
    Company.findById = async () => complete;
    const unapprovedRes = await getMyCompanyService(userId);
    assert.equal(unapprovedRes.isCompanyLocked, false);
    assert.deepEqual(unapprovedRes.lockedFields, []);

    const approvedRecruiter = { _id: "r1", accountStatus: "approved", companyId: "c1" };
    assert.ok(getLockedCompanyFields(complete, approvedRecruiter).includes("organizationName"));
    assert.ok(getLockedCompanyFields(complete, approvedRecruiter).includes("officialEmail"));

    Recruiter.findOne = () => makeRecruiterQuery(approvedRecruiter);
    const approvedRes = await getMyCompanyService(userId);
    assert.equal(approvedRes.isCompanyLocked, true);
    assert.ok(approvedRes.lockedFields.includes("organizationName"));

    const otherUnapprovedRecruiter = { _id: "r2", accountStatus: "under_review", companyId: "c1" };
    Recruiter.findOne = () => makeRecruiterQuery(otherUnapprovedRecruiter);
    const otherRes = await getMyCompanyService(userId);
    assert.equal(otherRes, null);
  } finally {
    Recruiter.findOne = originalFindOne;
    Company.findById = originalFindById;
  }
});
