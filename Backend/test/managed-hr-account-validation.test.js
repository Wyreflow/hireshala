import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: User } = await import(
  "../src/modules/auth/models/user.model.js"
);
const {
  createManagedHrAccountSchema,
  updateManagedHrAccountSchema,
} = await import(
  "../src/modules/admin/recruiter-management/validations/managed-hr-management.validation.js"
);
const {
  createManagedHrAccount,
  updateManagedHrAccount,
} = await import(
  "../src/modules/admin/recruiter-management/repositories/managed-hr-management.repository.js"
);
const { default: router } = await import(
  "../src/modules/admin/recruiter-management/routes/recruiter-management.routes.js"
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

test("create managed HR account schema accepts valid Gmail and company .com emails and normalizes casing/whitespace", () => {
  for (const [input, expected] of [
    ["user@gmail.com", "user@gmail.com"],
    ["firstname.lastname@gmail.com", "firstname.lastname@gmail.com"],
    ["  User.Name+1@Gmail.COM  ", "user.name+1@gmail.com"],
    ["hr@company.com", "hr@company.com"],
    ["recruiter@anothercompany.com", "recruiter@anothercompany.com"],
    ["hr.department@company.com", "hr.department@company.com"],
    ["  HR.Department@Company.COM ", "hr.department@company.com"],
  ]) {
    const result = createManagedHrAccountSchema.safeParse({
      ...validPayload,
      email: input,
    });

    assert.equal(result.success, true, `expected "${input}" to be accepted`);
    assert.equal(result.data.email, expected);
  }
});

test("create managed HR account schema rejects plain text, digits-only, typos, unsupported TLDs, and malformed structures", () => {
  for (const email of [
    "",
    "   ",
    "nanditha",
    "123456789",
    "nanditha@mail.cam",
    "nanditha@gmail",
    "nanditha@gmail.con",
    "nanditha@gmial.com",
    "nanditha@gmai.com",
    "nanditha@gmal.com",
    "nanditha@gamil.com",
    "nanditha@company.cmo",
    "nanditha@company.co",
    "nanditha@company.in",
    "nanditha@company.org",
    "nanditha@company.net",
    "@company.com",
    "nanditha@",
    "nanditha@@gmail.com",
    "nanditha@.com",
    "nanditha@company..com",
    "nanditha @gmail.com",
    "nanditha@sub.gmail.com",
    "nanditha@gmail.com.com",
    "nanditha@12345.com",
    "nanditha@sadasd.cam",
    "nanditha@123sdasd.com",
    "user@-domain.com",
    "user@domain-.com",
    ".user@domain.com",
    "user.@domain.com",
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

test("POST /managed-hr/accounts route validation middleware rejects misspelled Gmail and non-.com TLDs", () => {
  const postLayer = router.stack.find(
    (entry) =>
      entry.route?.path === "/managed-hr/accounts" &&
      entry.route.methods?.post
  );
  assert.ok(postLayer, "expected POST /managed-hr/accounts route");
  const validationMiddleware = postLayer.route.stack[0].handle;

  for (const badEmail of [
    "nanditha@gmial.com",
    "nanditha@gmai.com",
    "nanditha@company.in",
    "nanditha@mail.cam",
    "nanditha @gmail.com",
    "123456789",
  ]) {
    const { statusCode, payload, nextCalled } = runMiddleware(validationMiddleware, {
      body: { ...validPayload, email: badEmail },
    });
    assert.equal(nextCalled, false, `expected POST middleware to block "${badEmail}"`);
    assert.equal(statusCode, 400);
    assert.equal(payload.errors[0].field, "email");
    assert.equal(payload.errors[0].message, "Enter a valid email address");
  }
});

test("update managed HR account schema validates optional email, normalizes valid email, and rejects malformed email", () => {
  const partialUpdate = updateManagedHrAccountSchema.safeParse({
    status: "Inactive",
    jobPostingLimit: 30,
  });
  assert.equal(partialUpdate.success, true);

  const validEmailUpdate = updateManagedHrAccountSchema.safeParse({
    email: "  Recruiter@AnotherCompany.COM  ",
  });
  assert.equal(validEmailUpdate.success, true);
  assert.equal(validEmailUpdate.data.email, "recruiter@anothercompany.com");

  for (const badEmail of [
    "plain",
    "12345",
    "nanditha@gmail",
    "nanditha@gmail.cam",
    "nanditha@gmial.com",
    "nanditha@gmai.com",
    "nanditha@gmail.con",
    "nanditha@gmal.com",
    "nanditha@gamil.com",
    "nanditha@company.cmo",
    "nanditha@company.in",
    "@company.com",
    "hr@",
    "hr@@company.com",
    "hr@domain..com",
    "nanditha @gmail.com",
  ]) {
    const invalidUpdate = updateManagedHrAccountSchema.safeParse({
      email: badEmail,
    });
    assert.equal(invalidUpdate.success, false, `expected "${badEmail}" to be rejected on update`);
    assert.equal(invalidUpdate.error.issues[0].path[0], "email");
    assert.equal(invalidUpdate.error.issues[0].message, "Enter a valid email address");
  }
});

test("managed HR PUT and PATCH routes wire validation middleware that blocks invalid emails", () => {
  for (const method of ["put", "patch"]) {
    const layer = router.stack.find(
      (entry) =>
        entry.route?.path === "/managed-hr/accounts/:recruiterId" &&
        entry.route.methods?.[method]
    );
    assert.ok(layer, `expected ${method.toUpperCase()} /managed-hr/accounts/:recruiterId route`);
    assert.ok(
      layer.route.stack.length >= 2,
      `expected validation middleware on ${method.toUpperCase()} /managed-hr/accounts/:recruiterId`
    );

    const validationMiddleware = layer.route.stack[0].handle;
    for (const badEmail of [
      "123456",
      "nanditha@gmial.com",
      "nanditha@gmai.com",
      "nanditha@gmail.cam",
      "nanditha@company.in",
      "nanditha@company.cmo",
    ]) {
      const { statusCode, payload, nextCalled } = runMiddleware(validationMiddleware, {
        body: { email: badEmail },
      });
      assert.equal(nextCalled, false, `expected ${method.toUpperCase()} to block "${badEmail}"`);
      assert.equal(statusCode, 400);
      assert.equal(payload.errors[0].field, "email");
      assert.equal(payload.errors[0].message, "Enter a valid email address");
    }
  }
});

test("repository create and update guards reject invalid emails even if called directly", async () => {
  for (const badEmail of [
    "invalid-email",
    "nanditha@gmial.com",
    "nanditha@company.in",
    "nanditha@123sdasd.com",
  ]) {
    await assert.rejects(
      () => createManagedHrAccount({ ...validPayload, email: badEmail }),
      (err) => err?.statusCode === 400 && err?.message === "Enter a valid email address"
    );
    await assert.rejects(
      () => updateManagedHrAccount("507f1f77bcf86cd799439011", { email: badEmail }),
      (err) => err?.statusCode === 400 && err?.message === "Enter a valid email address"
    );
  }

  await assert.rejects(
    () => updateManagedHrAccount("507f1f77bcf86cd799439011", { email: "12345" }),
    (err) => err?.statusCode === 400 && err?.message === "Enter a valid email address"
  );
});

test("repository createManagedHrAccount rejects duplicate recruiter emails with 409", async () => {
  const originalFindOne = User.findOne;
  User.findOne = async () => ({ _id: "existing-user", email: "user@gmail.com", role: "recruiter" });
  try {
    await assert.rejects(
      () => createManagedHrAccount({ ...validPayload, email: "  User@Gmail.COM  " }),
      (err) => err?.statusCode === 409 && /already registered/i.test(err?.message || "")
    );
  } finally {
    User.findOne = originalFindOne;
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
