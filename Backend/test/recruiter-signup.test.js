import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { isRegistrationVerified } = await import(
  "../src/modules/recruiter/services/signup.service.js"
);
const { recruiterSignupSchema } = await import(
  "../src/modules/recruiter/validations/signup.valdiation.js"
);
const { validate } = await import(
  "../src/middlewares/validate.middleware.js"
);

const buildValidPayload = (overrides = {}) => ({
  firstName: "Asha",
  lastName: "Rao",
  companyName: "Amazon",
  email: "asha@amazon.com",
  password: "Password@123",
  confirmPassword: "Password@123",
  ...overrides,
});

const runValidateMiddleware = (body) => {
  let statusCode = null;
  let jsonBody = null;
  let nextCalled = false;

  const req = { body };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      jsonBody = payload;
      return this;
    },
  };
  const next = () => {
    nextCalled = true;
  };

  validate(recruiterSignupSchema)(req, res, next);
  return { statusCode, jsonBody, nextCalled, sanitizedBody: req.body };
};

test("registration OTP counts as verified only after OTP check", () => {
  assert.equal(isRegistrationVerified(null), false);
  assert.equal(isRegistrationVerified({ isVerified: false }), false);
  assert.equal(isRegistrationVerified({ isVerified: true }), true);
});

test("recruiterSignupSchema accepts valid alphabetic and alphanumeric company names", () => {
  for (const companyName of [
    "Amazon",
    "Google",
    "Infosys",
    "Google123",
    "Acme & Co.",
    "Johnson & Johnson",
    "O'Reilly Media",
    "Acme Inc.",
    "3M",
  ]) {
    const result = recruiterSignupSchema.safeParse(
      buildValidPayload({ companyName })
    );
    assert.equal(result.success, true, `Expected ${companyName} to pass`);
  }
});

test("recruiterSignupSchema rejects numeric-only and empty company names", () => {
  for (const companyName of ["12345", "33333", "123456", "99999", "---"]) {
    const result = recruiterSignupSchema.safeParse(
      buildValidPayload({ companyName })
    );
    assert.equal(result.success, false, `Expected ${companyName} to fail`);
    assert.equal(
      result.error.issues[0].message,
      "Please enter a valid company name."
    );
  }

  for (const companyName of ["", "   "]) {
    const result = recruiterSignupSchema.safeParse(
      buildValidPayload({ companyName })
    );
    assert.equal(result.success, false, "Expected empty companyName to fail");
    assert.equal(result.error.issues[0].path.join("."), "companyName");
  }
});

test("recruiterSignupSchema accepts personal and corporate email domains", () => {
  for (const email of [
    "name@gmail.com",
    "name@yahoo.com",
    "name@outlook.com",
    "name@hotmail.com",
    "name@icloud.com",
    "name@proton.me",
    "name@amazon.com",
    "name@google.com",
    "name@microsoft.com",
    "name@infosys.com",
    "employee@company.org",
    "talent@newstartup.io",
  ]) {
    const result = recruiterSignupSchema.safeParse(
      buildValidPayload({ email })
    );
    assert.equal(result.success, true, `Expected ${email} to pass`);
  }
});

test("recruiterSignupSchema rejects malformed email addresses", () => {
  const invalidEmails = [
    "33333",
    "123456",
    "name@",
    "@company.com",
    "name@company",
    "name@company..com",
    "name@-company.com",
  ];

  for (const email of invalidEmails) {
    const result = recruiterSignupSchema.safeParse(
      buildValidPayload({ email })
    );
    assert.equal(result.success, false, `Expected ${email} to fail`);
    assert.equal(
      result.error.issues[0].message,
      "Please enter a valid email address."
    );
  }
});

test("validate middleware returns 400 validation errors for bypassed API requests and passes valid signup", () => {
  const invalidRes = runValidateMiddleware(
    buildValidPayload({ companyName: "12345", email: "name@company" })
  );

  assert.equal(invalidRes.nextCalled, false);
  assert.equal(invalidRes.statusCode, 400);
  assert.equal(invalidRes.jsonBody.success, false);
  assert.equal(invalidRes.jsonBody.message, "Validation Error");
  assert.deepEqual(
    invalidRes.jsonBody.errors.map((e) => ({
      field: e.field,
      message: e.message,
    })),
    [
      { field: "companyName", message: "Please enter a valid company name." },
      {
        field: "email",
        message: "Please enter a valid email address.",
      },
    ]
  );

  const validCorporateRes = runValidateMiddleware(
    buildValidPayload({
      companyName: "  Google123  ",
      email: "  Recruiter@Company.ORG  ",
    })
  );

  assert.equal(validCorporateRes.nextCalled, true);
  assert.equal(validCorporateRes.statusCode, null);
  assert.equal(validCorporateRes.sanitizedBody.companyName, "Google123");
  assert.equal(validCorporateRes.sanitizedBody.email, "recruiter@company.org");

  const validPersonalRes = runValidateMiddleware(
    buildValidPayload({
      companyName: "  Acme & Co.  ",
      email: "  Name@Gmail.com  ",
    })
  );

  assert.equal(validPersonalRes.nextCalled, true);
  assert.equal(validPersonalRes.statusCode, null);
  assert.equal(validPersonalRes.sanitizedBody.companyName, "Acme & Co.");
  assert.equal(validPersonalRes.sanitizedBody.email, "name@gmail.com");
});

test("registerRecruiter returns role-specific 409 messages when email belongs to another account type or verified recruiter", async (t) => {
  const { registerRecruiter } = await import(
    "../src/modules/recruiter/services/signup.service.js"
  );
  const { default: User } = await import(
    "../src/modules/auth/models/user.model.js"
  );
  const { ROLES } = await import("../src/constants/roles.constant.js");

  let mockUser = null;
  t.mock.method(User, "findOne", async () => mockUser);

  mockUser = { role: ROLES.STUDENT, isEmailVerified: true };
  await assert.rejects(
    () => registerRecruiter(buildValidPayload()),
    (err) =>
      err.statusCode === 409 &&
      err.message ===
        "This email is already registered as a student account. Please use a different email for recruiter registration."
  );

  mockUser = { role: ROLES.ADMIN, isEmailVerified: true };
  await assert.rejects(
    () => registerRecruiter(buildValidPayload()),
    (err) =>
      err.statusCode === 409 &&
      err.message ===
        "This email is already registered under another account type. Please use a different email."
  );

  mockUser = { role: ROLES.RECRUITER, isEmailVerified: true };
  await assert.rejects(
    () => registerRecruiter(buildValidPayload()),
    (err) => err.statusCode === 409 && err.message === "Email already exists"
  );

  mockUser = { role: ROLES.CANDIDATE, isEmailVerified: true };
  await assert.rejects(
    () => registerRecruiter(buildValidPayload()),
    (err) =>
      err.statusCode === 409 &&
      err.message ===
        "This email is already registered as a student account. Please use a different email for recruiter registration."
  );
});

test("registerRecruiter rolls back newly created User and Recruiter when OTP delivery fails and maps E11000 to 409", async (t) => {
  const { registerRecruiter } = await import(
    "../src/modules/recruiter/services/signup.service.js"
  );
  const { default: User } = await import(
    "../src/modules/auth/models/user.model.js"
  );
  const { default: Recruiter } = await import(
    "../src/modules/recruiter/models/recruiter.model.js"
  );
  const { default: Company } = await import(
    "../src/modules/company/models/company.model.js"
  );
  const { getRedisClient } = await import("../src/config/redis.config.js");

  t.mock.method(User, "findOne", async () => null);
  t.mock.method(User, "create", async () => {
    const dupErr = new Error("E11000 duplicate key error collection: users index: email_1");
    dupErr.code = 11000;
    throw dupErr;
  });

  await assert.rejects(
    () => registerRecruiter(buildValidPayload()),
    (err) => err.statusCode === 409 && err.message === "Email already exists"
  );

  const deletedUsers = [];
  const deletedRecruiters = [];
  const deletedCompanies = [];
  t.mock.method(User, "create", async (doc) => ({ _id: "u-new-1", isActive: true, ...doc }));
  t.mock.method(User, "deleteOne", async (q) => (deletedUsers.push(q), { deletedCount: 1 }));
  t.mock.method(Recruiter, "createWithRecruiterUniqueId", async (doc) => ({ _id: "r-new-1", ...doc }));
  t.mock.method(Recruiter, "findByIdAndUpdate", async (_id, u) => ({ _id: "r-new-1", ...u.$set }));
  t.mock.method(Recruiter, "deleteOne", async (q) => (deletedRecruiters.push(q), { deletedCount: 1 }));
  t.mock.method(Company, "create", async (doc) => ({ _id: "c-new-1", ...doc }));
  t.mock.method(Company, "deleteOne", async (q) => (deletedCompanies.push(q), { deletedCount: 1 }));

  // Ensure Redis client is unavailable so sendOtp fails and triggers rollback
  assert.equal(getRedisClient(), null);
  await assert.rejects(
    () => registerRecruiter(buildValidPayload()),
    (err) => err.statusCode === 503
  );
  assert.deepEqual(deletedCompanies, [{ _id: "c-new-1" }]);
  assert.deepEqual(deletedRecruiters, [{ _id: "r-new-1" }]);
  assert.deepEqual(deletedUsers, [{ _id: "u-new-1" }]);
});

test("registerRecruiter recovers missing recruiter profile on unverified recruiter retry", async (t) => {
  const { registerRecruiter } = await import(
    "../src/modules/recruiter/services/signup.service.js"
  );
  const { default: User } = await import(
    "../src/modules/auth/models/user.model.js"
  );
  const { default: Recruiter } = await import(
    "../src/modules/recruiter/models/recruiter.model.js"
  );
  const { default: Company } = await import(
    "../src/modules/company/models/company.model.js"
  );
  const { ROLES } = await import("../src/constants/roles.constant.js");

  let savedPassword = false;
  const mockExistingUser = {
    _id: "u-unverified-1",
    email: "asha@amazon.com",
    role: ROLES.RECRUITER,
    isEmailVerified: false,
    isActive: true,
    save: async () => {
      savedPassword = true;
    },
  };

  let storedRecruiter = null;
  let createdRecruiterPayload = null;
  t.mock.method(User, "findOne", async () => mockExistingUser);
  t.mock.method(Recruiter, "findOne", async () => storedRecruiter);
  t.mock.method(Recruiter, "createWithRecruiterUniqueId", async (doc) => {
    createdRecruiterPayload = doc;
    storedRecruiter = { _id: "r-recovered-1", ...doc };
    return storedRecruiter;
  });
  t.mock.method(Recruiter, "findByIdAndUpdate", async (_id, update) => {
    storedRecruiter = { ...storedRecruiter, ...update.$set };
    return storedRecruiter;
  });
  t.mock.method(Company, "create", async (doc) => ({ _id: "c-rec-1", ...doc }));

  // Repaired profile is visible to sendOtp, which only stops at Redis unavailability (503) in this unit test
  await assert.rejects(
    () => registerRecruiter(buildValidPayload()),
    (err) => err.statusCode === 503
  );
  assert.equal(savedPassword, true);
  assert.equal(createdRecruiterPayload.companyName, "Amazon");
  assert.equal(createdRecruiterPayload.firstName, "Asha");
  assert.equal(storedRecruiter.companyId, "c-rec-1");
});
