import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  getAccessModules,
  assertSubAdminPermission,
  DEFAULT_ROLE_PERMISSIONS,
} = await import(
  "../src/modules/admin/access-management/services/access-management.service.js"
);
const { createAdminCreatedRecruiterSchema } = await import(
  "../src/modules/admin/recruiter-management/validations/admin-created-recruiter.validation.js"
);
const { createAdminCreatedRecruiterService } = await import(
  "../src/modules/admin/recruiter-management/services/admin-created-recruiter.service.js"
);
const { getPostingEligibility } = await import(
  "../src/modules/recruiter/helper/profileCompletion.helper.js"
);
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { default: Notification } = await import(
  "../src/modules/notification/models/notification.model.js"
);
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);

const buildValidPayload = (overrides = {}) => ({
  firstName: "Neha",
  lastName: "Verma",
  email: "neha@acmecorp.com",
  password: "Password@123",
  confirmPassword: "Password@123",
  contactNumber: "9876543210",
  designation: "Talent Acquisition Lead",
  employeeId: "EMP-101",
  linkedinUrl: "https://linkedin.com/in/neha-verma",
  workLocation: "Bengaluru, India",
  companyName: "Acme Corp",
  registrationNumber: "U72900KA2021PTC123456",
  companySize: "11–50 employees",
  ...overrides,
});

test("admin-created-recruiters is registered in ACCESS_MODULES and enforced for sub-admins", () => {
  const modules = getAccessModules();
  const entry = modules.find((m) => m.key === "admin-created-recruiters");
  assert.ok(entry, "admin-created-recruiters module should be registered");
  assert.equal(entry.label, "Admin Created Recruiters");

  assert.ok(
    DEFAULT_ROLE_PERMISSIONS["Recruiter Admin"].some(
      (p) => p.module === "admin-created-recruiters",
    ),
  );

  assert.doesNotThrow(() =>
    assertSubAdminPermission(
      {
        isActive: true,
        permissions: [
          { module: "admin-created-recruiters", actions: ["view", "edit"] },
        ],
      },
      "admin-created-recruiters",
      "edit",
    ),
  );

  assert.throws(
    () =>
      assertSubAdminPermission(
        {
          isActive: true,
          permissions: [
            { module: "admin-created-recruiters", actions: ["view"] },
          ],
        },
        "admin-created-recruiters",
        "edit",
      ),
    (err) => err.statusCode === 403,
  );
});

test("createAdminCreatedRecruiterSchema validates required fields and password match", () => {
  const valid = createAdminCreatedRecruiterSchema.safeParse(buildValidPayload());
  assert.equal(valid.success, true);

  const mismatched = createAdminCreatedRecruiterSchema.safeParse(
    buildValidPayload({ confirmPassword: "Different@123" }),
  );
  assert.equal(mismatched.success, false);

  const missingCompany = createAdminCreatedRecruiterSchema.safeParse(
    buildValidPayload({ companyName: "" }),
  );
  assert.equal(missingCompany.success, false);
});

test("createAdminCreatedRecruiterService creates an already-verified recruiter and verified company", async () => {
  const originals = {
    userFindOne: User.findOne,
    userCreate: User.create,
    recruiterFindOne: Recruiter.findOne,
    recruiterCreate: Recruiter.createWithRecruiterUniqueId,
    recruiterFindByIdAndUpdate: Recruiter.findByIdAndUpdate,
    companyCreate: Company.create,
    notificationCreate: Notification.create,
    accessActionAggregate: RecruiterAccessAction.aggregate,
  };

  const userId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const companyId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();

  let capturedUserDoc = null;
  let capturedRecruiterDoc = null;
  let capturedCompanyDoc = null;

  try {
    User.findOne = () => ({ select: () => ({ lean: async () => null }) });
    User.create = async (doc) => {
      capturedUserDoc = { _id: userId, ...doc };
      return capturedUserDoc;
    };
    Recruiter.findOne = (query) => {
      if (query?.personalEmail) {
        return { select: () => ({ lean: async () => null }) };
      }
      const saved = {
        ...capturedRecruiterDoc,
        userId: { _id: userId, email: capturedUserDoc.email, isActive: true, isEmailVerified: true, lastLogin: null },
        companyId: capturedCompanyDoc,
        createdAt: new Date("2027-01-02T00:00:00.000Z"),
      };
      return {
        select: () => ({
          populate: () => ({
            populate: () => ({
              lean: async () => saved,
            }),
          }),
        }),
      };
    };
    Recruiter.createWithRecruiterUniqueId = async (doc) => {
      capturedRecruiterDoc = {
        _id: recruiterId,
        recruiterUniqueId: "HSR9999",
        ...doc,
      };
      return capturedRecruiterDoc;
    };
    Recruiter.findByIdAndUpdate = async (_id, update) => {
      Object.assign(capturedRecruiterDoc, update.$set);
      return capturedRecruiterDoc;
    };
    Company.create = async (doc) => {
      capturedCompanyDoc = { _id: companyId, ...doc };
      return capturedCompanyDoc;
    };
    Notification.create = async () => ({});
    RecruiterAccessAction.aggregate = async () => [];

    const created = await createAdminCreatedRecruiterService(
      buildValidPayload(),
      adminId,
    );

    assert.equal(capturedUserDoc.isEmailVerified, true);
    assert.equal(capturedUserDoc.isActive, true);
    assert.equal(capturedUserDoc.role, "recruiter");

    assert.equal(capturedRecruiterDoc.isAdminCreated, true);
    assert.equal(capturedRecruiterDoc.isAdminManaged, false);
    assert.equal(capturedRecruiterDoc.isManagedHiringHr, false);
    assert.equal(capturedRecruiterDoc.accountStatus, "approved");
    assert.equal(capturedRecruiterDoc.isCompanyVerified, true);
    assert.equal(capturedRecruiterDoc.profileCompleted, true);
    assert.equal(capturedRecruiterDoc.employeeId, "EMP-101");
    assert.equal(
      capturedRecruiterDoc.linkedinUrl,
      "https://linkedin.com/in/neha-verma",
    );
    assert.equal(String(capturedRecruiterDoc.createdByAdminId), String(adminId));

    assert.equal(capturedCompanyDoc.verificationStatus, "VERIFIED");
    assert.equal(capturedCompanyDoc.isEmailVerified, true);
    assert.equal(
      capturedCompanyDoc.registrationNumber,
      "U72900KA2021PTC123456",
    );

    const eligibility = getPostingEligibility(
      capturedRecruiterDoc,
      capturedCompanyDoc,
    );
    assert.equal(eligibility.canPost, true);
    assert.equal(eligibility.recruiterCompletion.percentage, 100);
    assert.equal(eligibility.companyCompletion.percentage, 100);

    assert.equal(created.accountStatus, "approved");
    assert.equal(created.isCompanyVerified, true);
    assert.equal(created.isAdminCreated, true);
    assert.equal(created.profileCompletionPercentage, 100);
  } finally {
    User.findOne = originals.userFindOne;
    User.create = originals.userCreate;
    Recruiter.findOne = originals.recruiterFindOne;
    Recruiter.createWithRecruiterUniqueId = originals.recruiterCreate;
    Recruiter.findByIdAndUpdate = originals.recruiterFindByIdAndUpdate;
    Company.create = originals.companyCreate;
    Notification.create = originals.notificationCreate;
    RecruiterAccessAction.aggregate = originals.accessActionAggregate;
  }
});
