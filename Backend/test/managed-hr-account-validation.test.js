import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { createManagedHrAccountSchema } = await import(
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

test("create managed HR account schema accepts a valid email", () => {
  const result = createManagedHrAccountSchema.safeParse(validPayload);

  assert.equal(result.success, true);
  assert.equal(result.data.email, "ananya@company.com");
});

test("create managed HR account schema rejects invalid email formats", () => {
  for (const email of [
    "plainaddress",
    "user@domain",
    "user@@domain.com",
    "user name@domain.com",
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

test("create managed HR validation middleware rejects an invalid email with 400", () => {
  const middleware = validate(createManagedHrAccountSchema);
  const { statusCode, payload, nextCalled } = runMiddleware(middleware, {
    body: { ...validPayload, email: "not-an-email" },
  });

  assert.equal(nextCalled, false);
  assert.equal(statusCode, 400);
  assert.equal(payload.success, false);
  assert.equal(payload.errors[0].field, "email");
  assert.equal(payload.errors[0].message, "Enter a valid email address");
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
