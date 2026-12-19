import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { resolveProvisionedPassword } = await import(
  "../src/utils/passwordProvision.util.js"
);
const { saveAdmin } = await import(
  "../src/modules/admin/settings/helpers/seed-admin.helper.js"
);
const { default: User } = await import(
  "../src/modules/auth/models/user.model.js"
);
const { default: AdminProfile } = await import(
  "../src/modules/admin/settings/models/adminProfile.model.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { default: candidateManagementService } = await import(
  "../src/modules/admin/candidate-management/services/candidate-management.service.js"
);
const {
  createManagedHrAccount,
  updateManagedHrAccount,
} = await import(
  "../src/modules/admin/recruiter-management/repositories/managed-hr-management.repository.js"
);

test("F-29: resolveProvisionedPassword generates random passwords when omitted and rejects short passwords with 400", () => {
  const generatedA = resolveProvisionedPassword(undefined);
  const generatedB = resolveProvisionedPassword("");
  const generatedC = resolveProvisionedPassword(null);

  for (const generated of [generatedA, generatedB, generatedC]) {
    assert.equal(typeof generated, "string");
    assert.ok(generated.length >= 16);
    assert.notEqual(generated, "Password@123");
    assert.notEqual(generated, "admin@123");
  }
  assert.notEqual(generatedA, generatedB);

  for (const bad of ["123", "   ", "abc12"]) {
    assert.throws(
      () => resolveProvisionedPassword(bad, { minLength: 6 }),
      (err) => err?.statusCode === 400
    );
  }

  assert.equal(resolveProvisionedPassword("  StrongPass@9  ", { minLength: 8 }), "StrongPass@9");
});

test("F-29: saveAdmin skips when seed env vars are unset or password is under 8 chars, and succeeds with explicit env vars", async () => {
  const origCountDocuments = User.countDocuments;
  const origFindOne = User.findOne;
  const origCreate = User.create;
  const origProfileFindOne = AdminProfile.findOne;
  const origProfileCreate = AdminProfile.create;

  const savedEnv = {
    SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  };

  try {
    delete process.env.SEED_ADMIN_EMAIL;
    delete process.env.ADMIN_EMAIL;
    delete process.env.SEED_ADMIN_PASSWORD;
    delete process.env.ADMIN_PASSWORD;

    User.countDocuments = async () => 0;
    let createCalled = false;
    User.create = async () => {
      createCalled = true;
      return { _id: new mongoose.Types.ObjectId() };
    };

    const missingEnvResult = await saveAdmin();
    assert.equal(missingEnvResult.created, false);
    assert.equal(createCalled, false);

    process.env.SEED_ADMIN_EMAIL = "ops-admin@wyreflow.com";
    process.env.SEED_ADMIN_PASSWORD = "short";
    const shortPassResult = await saveAdmin();
    assert.equal(shortPassResult.created, false);
    assert.equal(createCalled, false);

    process.env.SEED_ADMIN_PASSWORD = "ExplicitStrongAdmin#2026";
    const adminId = new mongoose.Types.ObjectId();
    let createdPayload = null;
    User.findOne = async () => null;
    User.create = async (doc) => {
      createdPayload = doc;
      return { _id: adminId, email: doc.email, role: doc.role };
    };
    AdminProfile.findOne = async () => null;
    AdminProfile.create = async (doc) => doc;

    const okResult = await saveAdmin();
    assert.equal(okResult.created, true);
    assert.equal(okResult.email, "ops-admin@wyreflow.com");
    assert.equal(createdPayload.password, "ExplicitStrongAdmin#2026");
  } finally {
    User.countDocuments = origCountDocuments;
    User.findOne = origFindOne;
    User.create = origCreate;
    AdminProfile.findOne = origProfileFindOne;
    AdminProfile.create = origProfileCreate;

    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("F-29: createStudentManually generates a random password when omitted and rejects short passwords with 400", async () => {
  const origFindOne = User.findOne;
  const origCreateStudent = User.createStudentAccount;
  const origCandCreate = Candidate.create;

  try {
    await assert.rejects(
      () =>
        candidateManagementService.createStudentManually({
          email: "student@example.com",
          firstName: "Aarav",
          lastName: "Mehta",
          password: "123",
        }),
      (err) => err?.statusCode === 400
    );

    let capturedUserDoc = null;
    const uid = new mongoose.Types.ObjectId();
    User.findOne = async () => null;
    User.createStudentAccount = async (doc) => {
      capturedUserDoc = doc;
      return { _id: uid, email: doc.email };
    };
    Candidate.create = async (doc) => ({
      _id: new mongoose.Types.ObjectId(),
      userId: uid,
      firstName: doc.firstName,
      lastName: doc.lastName,
    });

    const created = await candidateManagementService.createStudentManually({
      email: "student@example.com",
      firstName: "Aarav",
      lastName: "Mehta",
      contactNumber: "9876543210",
    });

    assert.equal(created.email, "student@example.com");
    assert.ok(capturedUserDoc.password.length >= 16);
    assert.notEqual(capturedUserDoc.password, "Password@123");
  } finally {
    User.findOne = origFindOne;
    User.createStudentAccount = origCreateStudent;
    Candidate.create = origCandCreate;
  }
});

test("F-29: createManagedHrAccount and updateManagedHrAccount reject short passwords with 400 and never use Password@123", async () => {
  const origUserFindOne = User.findOne;
  const origUserFindById = User.findById;
  const origRecruiterFindOne = Recruiter.findOne;
  const origRecruiterFindById = Recruiter.findById;
  const origRecruiterCreate = Recruiter.createWithRecruiterUniqueId;
  const origCompanyFindOne = Company.findOne;
  const origDbDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, "db");

  try {
    await assert.rejects(
      () =>
        createManagedHrAccount({
          name: "Priya Nair",
          email: "priya@company.com",
          mobile: "9876543210",
          password: "123",
        }),
      (err) => err?.statusCode === 400
    );

    const insertedUserId = new mongoose.Types.ObjectId();
    let insertedPasswordHash = null;
    User.findOne = async () => null;
    Recruiter.findOne = async () => null;
    Object.defineProperty(mongoose.connection, "db", {
      configurable: true,
      value: {
        collection: () => ({
          insertOne: async (doc) => {
            insertedPasswordHash = doc.password;
            return { insertedId: insertedUserId };
          },
          updateOne: async () => ({ modifiedCount: 1 }),
        }),
      },
    });
    User.findById = async () => ({
      _id: insertedUserId,
      email: "priya@company.com",
      isActive: true,
      isEmailVerified: true,
    });
    Recruiter.createWithRecruiterUniqueId = async (doc) => ({
      _id: new mongoose.Types.ObjectId(),
      ...doc,
    });
    Company.findOne = async () => ({
      verificationStatus: "VERIFIED",
      save: async () => {},
    });

    const createdHr = await createManagedHrAccount({
      name: "Priya Nair",
      email: "priya@company.com",
      mobile: "9876543210",
    });

    assert.equal(createdHr.email, "priya@company.com");
    assert.ok(insertedPasswordHash);
    assert.equal(await bcrypt.compare("Password@123", insertedPasswordHash), false);

    Recruiter.findById = async () => ({
      _id: new mongoose.Types.ObjectId(),
      userId: insertedUserId,
      personalEmail: "priya@company.com",
      save: async () => {},
      toObject() {
        return { ...this };
      },
    });

    await assert.rejects(
      () =>
        updateManagedHrAccount(new mongoose.Types.ObjectId().toString(), {
          password: "123",
        }),
      (err) => err?.statusCode === 400
    );
  } finally {
    User.findOne = origUserFindOne;
    User.findById = origUserFindById;
    Recruiter.findOne = origRecruiterFindOne;
    Recruiter.findById = origRecruiterFindById;
    Recruiter.createWithRecruiterUniqueId = origRecruiterCreate;
    Company.findOne = origCompanyFindOne;
    if (origDbDescriptor) {
      Object.defineProperty(mongoose.connection, "db", origDbDescriptor);
    } else {
      delete mongoose.connection.db;
    }
  }
});
