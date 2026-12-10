import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { createManagedHrAccountSchema, updateManagedHrAccountSchema } = await import(
  "../src/modules/admin/recruiter-management/validations/managed-hr-management.validation.js"
);
const { validate } = await import("../src/middlewares/validate.middleware.js");

const validPayload = {
  name: "Ananya Sharma",
  email: "ananya@company.com",
  mobile: "9876543210",
  role: "HR Specialist",
  password: "Password123",
  jobPostingLimit: 25,
  portalExpiry: "2027-01-01",
  status: "Active",
};

const runMiddleware = (middleware, req) => {
  let statusCode = 0;
  let payload = null;
  let nextCalled = false;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      payload = body;
      return this;
    },
  };

  middleware(req, res, () => {
    nextCalled = true;
  });

  return { statusCode, payload, nextCalled };
};

test("create managed HR account schema accepts valid Gmail, company, and subdomain emails and trims whitespace", () => {
  for (const email of [
    "hr@gmail.com",
    "recruiter123@gmail.com",
    "company.hr@gmail.com",
    "hr@company.com",
    "recruiter@acme.in",
    "admin@company.co.in",
    "hr@subdomain.company.com",
    "hr@acme.org",
    "  HR.Lead@Company.CO.IN  ",
  ]) {
    const result = createManagedHrAccountSchema.safeParse({
      ...validPayload,
      email,
    });

    assert.equal(result.success, true, `expected "${email}" to be accepted`);
    assert.equal(result.data.email, email.trim().toLowerCase());
  }
});

test("create managed HR account schema rejects invalid and empty email formats", () => {
  for (const email of [
    "nanditha",
    "123456789",
    "hr123456",
    "hr@",
    "@gmail.com",
    "hr@gmail",
    "hr company.com",
    "hr@@gmail.com",
    "hr@gmail..com",
    "hr@gmail-.com",
    ".hr@gmail.com",
    "",
    "   ",
  ]) {
    const result = createManagedHrAccountSchema.safeParse({
      ...validPayload,
      email,
    });

    assert.equal(result.success, false, `expected "${email}" to be rejected`);
    assert.equal(result.error.issues[0].path[0], "email");
    assert.equal(result.error.issues[0].message, "Enter a valid email address");
  }
});

test("create managed HR validation middleware rejects malformed emails with 400", () => {
  const middleware = validate(createManagedHrAccountSchema);
  for (const email of ["not-an-email", "123456789", "hr@gmail", "hr@gmail..com", "   "]) {
    const { statusCode, payload, nextCalled } = runMiddleware(middleware, {
      body: { ...validPayload, email },
    });

    assert.equal(nextCalled, false, `expected "${email}" to stop middleware`);
    assert.equal(statusCode, 400);
    assert.equal(payload.success, false);
    assert.equal(payload.errors[0].field, "email");
    assert.equal(payload.errors[0].message, "Enter a valid email address");
  }
});

test("create managed HR validation middleware accepts a valid email", () => {
  const middleware = validate(createManagedHrAccountSchema);
  const req = { body: { ...validPayload } };
  const { statusCode, nextCalled } = runMiddleware(middleware, req);

  assert.equal(nextCalled, true);
  assert.equal(statusCode, 0);
  assert.equal(req.body.email, "ananya@company.com");
  assert.equal(req.body.jobPostingLimit, 25);
});

test("update managed HR account schema validates and normalizes optional email", () => {
  const validUpdate = updateManagedHrAccountSchema.safeParse({
    params: { recruiterId: "hr-1" },
    body: { email: "  HR@Acme.IO  " },
  });
  assert.equal(validUpdate.success, true);
  assert.equal(validUpdate.data.body.email, "hr@acme.io");

  const invalidUpdate = updateManagedHrAccountSchema.safeParse({
    params: { recruiterId: "hr-1" },
    body: { email: "hr@gmail" },
  });
  assert.equal(invalidUpdate.success, false);
  assert.deepEqual(invalidUpdate.error.issues[0].path, ["body", "email"]);
  assert.equal(invalidUpdate.error.issues[0].message, "Enter a valid email address");
});
