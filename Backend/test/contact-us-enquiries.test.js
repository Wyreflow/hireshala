import test, { mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  defaultExport: {},
});

// 1. Test createNeedHelpSchema validation
const { createNeedHelpSchema } = await import(
  "../src/modules/premium/validations/premium.validation.js"
);

test("createNeedHelpSchema validates and sanitizes a complete contact enquiry", () => {
  const validPayload = {
    fullName: "Tanish Agrawal",
    email: "Tanish@Example.COM",
    whatsappNumber: "+91 98765 43210",
    subject: "Premium Opportunities",
    summary: "Need info about job openings",
    message: "I am looking for details regarding recent hiring drives.",
  };

  const parsed = createNeedHelpSchema.safeParse(validPayload);
  assert.ok(parsed.success);
  assert.equal(parsed.data.email, "tanish@example.com");
  assert.equal(parsed.data.whatsappNumber, "9876543210");
  assert.equal(parsed.data.program, "GENERAL");
  assert.equal(parsed.data.supportSubject, "Premium Opportunities");
  assert.equal(parsed.data.querySummary, "Need info about job openings");
  assert.equal(
    parsed.data.messageDescription,
    "I am looking for details regarding recent hiring drives."
  );
});

test("createNeedHelpSchema rejects invalid phone numbers", () => {
  const invalidPayload = {
    fullName: "Rahul Verma",
    email: "rahul@example.com",
    whatsappNumber: "12345",
    subject: "Support",
    summary: "Inquiry",
    message: "Description message",
  };

  const parsed = createNeedHelpSchema.safeParse(invalidPayload);
  assert.equal(parsed.success, false);
});

test("createNeedHelpSchema rejects invalid email format", () => {
  const invalidEmails = [
    "not-an-email",
    "user..name@example.com",
    ".user@example.com",
    "user.@example.com",
    "user@-example.com",
    "user@example-.com",
    "user@example..com",
    "user@example.123",
    "user@example.c",
    "",
  ];

  for (const email of invalidEmails) {
    const invalidPayload = {
      fullName: "Rahul Verma",
      email,
      whatsappNumber: "9876543210",
      subject: "Support",
      summary: "Inquiry",
      message: "Description message",
    };

    const parsed = createNeedHelpSchema.safeParse(invalidPayload);
    assert.equal(parsed.success, false, `Expected email "${email}" to be rejected`);
  }
});

const { default: PremiumEnquiry } = await import(
  "../src/modules/premium/models/premiumEnquiry.model.js"
);
const { default: premiumEnquiryService } = await import(
  "../src/modules/premium/services/premiumEnquiry.service.js"
);

test("PremiumEnquiry model and service reject invalid email addresses", async () => {
  const doc = new PremiumEnquiry({
    enquiryId: "GEN-2026-0001",
    fullName: "Rahul Verma",
    email: "user@example-.com",
    whatsappNumber: "9876543210",
    supportSubject: "Support",
    querySummary: "Inquiry",
    messageDescription: "Description message",
    program: "GENERAL",
  });

  const validationError = doc.validateSync();
  assert.ok(validationError?.errors?.email);

  await assert.rejects(
    () =>
      premiumEnquiryService.createNeedHelpRequest({
        fullName: "Rahul Verma",
        email: "user..name@example.com",
        whatsappNumber: "9876543210",
        supportSubject: "Support",
        querySummary: "Inquiry",
        messageDescription: "Description message",
        program: "GENERAL",
      }),
    { statusCode: 400, message: "Invalid email format" }
  );
});

// 2. Test updateEnquiryStatusSchema validation
const { updateEnquiryStatusSchema } = await import(
  "../src/modules/admin/premium-management/validations/premium-management.validation.js"
);

test("updateEnquiryStatusSchema accepts valid statuses", () => {
  const validStatuses = ["PENDING", "IN_PROGRESS", "RESOLVED", "CLOSED"];
  for (const status of validStatuses) {
    const result = updateEnquiryStatusSchema.safeParse({ status });
    assert.ok(result.success, `Expected status ${status} to be valid`);
  }
});

test("updateEnquiryStatusSchema rejects invalid statuses", () => {
  const invalidStatuses = ["COMPLETED", "OPEN", "UNKNOWN", ""];
  for (const status of invalidStatuses) {
    const result = updateEnquiryStatusSchema.safeParse({ status });
    assert.equal(result.success, false, `Expected status ${status} to be rejected`);
  }
});

// 3. Test Admin and Sub-Admin role normalizations
const { adminMiddleware } = await import(
  "../src/middlewares/admin.middleware.js"
);
const { requireAccessPermission } = await import(
  "../src/middlewares/sub-admin-access.middleware.js"
);

test("adminMiddleware authorizes normalized admin roles", async () => {
  const rolesToTest = ["ADMIN", "admin", "Admin", "SUPER_ADMIN", "superadmin", "super-admin"];

  for (const role of rolesToTest) {
    const req = {
      user: { _id: "admin-123", role },
      headers: {},
      baseUrl: "/admin/premium-management",
    };
    let nextCalled = false;
    let errorPassed = null;

    await new Promise((resolve) => {
      adminMiddleware(req, {}, (err) => {
        if (err) errorPassed = err;
        else nextCalled = true;
        resolve();
      });
    });

    assert.ok(nextCalled, `Expected next() to be called for role ${role}`);
    assert.equal(errorPassed, null);
  }
});

test("adminMiddleware rejects candidate and unauthorized roles", async () => {
  const req = {
    user: { _id: "user-123", role: "CANDIDATE" },
    headers: {},
    baseUrl: "/admin/premium-management",
  };
  let nextCalled = false;
  let errorPassed = null;

  await new Promise((resolve) => {
    adminMiddleware(req, {}, (err) => {
      if (err) errorPassed = err;
      else nextCalled = true;
      resolve();
    });
  });

  assert.equal(nextCalled, false);
  assert.ok(errorPassed);
  assert.equal(errorPassed.statusCode, 403);
});

test("requireAccessPermission allows admin and superadmin access directly", async () => {
  const middleware = requireAccessPermission("premium-internship-program", "view");

  for (const role of ["ADMIN", "superadmin", "super-admin"]) {
    const req = {
      user: { id: "admin-123", role },
    };
    let nextCalled = false;

    await new Promise((resolve) => {
      middleware(req, {}, (err) => {
        if (!err) nextCalled = true;
        resolve();
      });
    });

    assert.ok(nextCalled, `Expected next() to be called for role ${role}`);
  }
});

// 4. Test premiumManagementService service logic
const { default: premiumManagementService } = await import(
  "../src/modules/admin/premium-management/services/premium-management.service.js"
);
const { default: premiumManagementRepository } = await import(
  "../src/modules/admin/premium-management/repositories/premium-management.repository.js"
);
const { default: premiumEnquiryRepository } = await import(
  "../src/modules/premium/repositories/premiumEnquiry.repository.js"
);
const { default: EnquiryCounter } = await import(
  "../src/modules/premium/models/enquiryCounter.model.js"
);

test("premiumManagementService defines all contact us student enquiry methods", () => {
  assert.equal(typeof premiumManagementService.getContactUsEnquiryStats, "function");
  assert.equal(typeof premiumManagementService.getContactUsEnquiries, "function");
  assert.equal(typeof premiumManagementService.getContactUsEnquiryById, "function");
  assert.equal(typeof premiumManagementService.updateContactUsEnquiryStatus, "function");
  assert.equal(typeof premiumManagementService.exportContactUsEnquiries, "function");
});

test("candidate contact-us submissions persist a generated ticket ID", async () => {
  const originalFindExistingRequest = premiumEnquiryRepository.findExistingRequest;
  const originalCreateNeedHelpRequest = premiumEnquiryRepository.createNeedHelpRequest;
  const originalCounterUpdate = EnquiryCounter.findOneAndUpdate;
  const createdEnquiries = [];

  premiumEnquiryRepository.findExistingRequest = async () => null;
  premiumEnquiryRepository.createNeedHelpRequest = async (data) => {
    createdEnquiries.push(data);
    return data;
  };
  EnquiryCounter.findOneAndUpdate = async (filter, update) => {
    assert.ok(["GENERAL", "PREMIUM_INTERNSHIP"].includes(filter.program));
    assert.deepEqual(update, { $inc: { sequence: 1 } });
    return { sequence: 1 };
  };

  try {
    const result = await premiumEnquiryService.createNeedHelpRequest({
      fullName: "Asha Verma",
      email: "asha@example.com",
      whatsappNumber: "9876543210",
      program: "GENERAL",
    });

    const premiumResult = await premiumEnquiryService.createNeedHelpRequest({
      fullName: "Asha Verma",
      email: "asha@example.com",
      whatsappNumber: "9876543210",
      program: "PREMIUM_INTERNSHIP",
    });

    for (const enquiryResult of [result, premiumResult]) {
      assert.match(enquiryResult.ticketId, /^#TK-\d{5}$/);
    }
    assert.deepEqual(
      createdEnquiries.map((enquiry) => enquiry.ticketId),
      [result.ticketId, premiumResult.ticketId]
    );
  } finally {
    premiumEnquiryRepository.findExistingRequest = originalFindExistingRequest;
    premiumEnquiryRepository.createNeedHelpRequest = originalCreateNeedHelpRequest;
    EnquiryCounter.findOneAndUpdate = originalCounterUpdate;
  }
});

test("getContactUsEnquiries returns persisted ticket IDs without inventing legacy IDs", async () => {
  const originalFindEnquiries = premiumManagementRepository.findEnquiries;
  premiumManagementRepository.findEnquiries = async (program, options) => {
    assert.equal(program, "GENERAL");
    assert.deepEqual(options, { page: 1, limit: 100 });
    return {
      enquiries: [
        { _id: "mongo-id-1", enquiryId: "GEN-2026-0001", ticketId: "#TK-12345" },
        { _id: "mongo-id-2" },
      ],
      total: 2,
    };
  };

  try {
    const result = await premiumManagementService.getContactUsEnquiries(1, 100);
    assert.deepEqual(
      result.enquiries.map(({ ticketId }) => ticketId),
      ["#TK-12345", null]
    );
    assert.equal(result.pagination.totalRecords, 2);
  } finally {
    premiumManagementRepository.findEnquiries = originalFindEnquiries;
  }
});

test("getContactUsEnquiries attaches existing studentId via userId and email fallback while preserving enquiry fields", async () => {
  const originalFindEnquiries = premiumManagementRepository.findEnquiries;
  const originalFindStudentIdsByUserIds = premiumManagementRepository.findStudentIdsByUserIds;
  const originalFindStudentIdsByEmails = premiumManagementRepository.findStudentIdsByEmails;

  const createdAt = new Date("2026-12-20T10:00:00.000Z");

  premiumManagementRepository.findEnquiries = async (program, options) => {
    assert.equal(program, "GENERAL");
    assert.deepEqual(options, { page: 1, limit: 100 });
    return {
      enquiries: [
        {
          _id: "enq-1",
          ticketId: "#TK-10001",
          userId: "user-1",
          fullName: "Asha Verma",
          email: "asha@example.com",
          supportSubject: "Profile Issue",
          status: "PENDING",
          createdAt,
        },
        {
          _id: "enq-2",
          ticketId: "#TK-10002",
          fullName: "Rohan Mehta",
          email: "ROHAN@example.com",
          supportSubject: "Application Query",
          status: "IN_PROGRESS",
          createdAt,
        },
        {
          _id: "enq-3",
          ticketId: "#TK-10003",
          fullName: "Guest User",
          email: "guest@example.com",
          supportSubject: "General Query",
          status: "RESOLVED",
          createdAt,
        },
      ],
      total: 3,
    };
  };

  premiumManagementRepository.findStudentIdsByUserIds = async (userIds) => {
    assert.deepEqual(userIds, ["user-1"]);
    return [{ _id: "user-1", studentId: "HS-STU-0001" }];
  };

  premiumManagementRepository.findStudentIdsByEmails = async (emails) => {
    assert.deepEqual(emails, ["asha@example.com", "ROHAN@example.com", "guest@example.com"]);
    return [{ email: "rohan@example.com", studentId: "HS-STU-0002" }];
  };

  try {
    const result = await premiumManagementService.getContactUsEnquiries(1, 100);
    assert.equal(result.pagination.totalRecords, 3);
    assert.equal(result.enquiries.length, 3);

    assert.equal(result.enquiries[0].studentId, "HS-STU-0001");
    assert.equal(result.enquiries[0].ticketId, "#TK-10001");
    assert.equal(result.enquiries[0].fullName, "Asha Verma");
    assert.equal(result.enquiries[0].supportSubject, "Profile Issue");
    assert.equal(typeof result.enquiries[0].pendingDays, "number");

    assert.equal(result.enquiries[1].studentId, "HS-STU-0002");
    assert.equal(result.enquiries[1].ticketId, "#TK-10002");
    assert.equal(result.enquiries[1].fullName, "Rohan Mehta");

    assert.equal(result.enquiries[2].studentId, "");
    assert.equal(result.enquiries[2].ticketId, "#TK-10003");
    assert.equal(result.enquiries[2].fullName, "Guest User");
  } finally {
    premiumManagementRepository.findEnquiries = originalFindEnquiries;
    premiumManagementRepository.findStudentIdsByUserIds = originalFindStudentIdsByUserIds;
    premiumManagementRepository.findStudentIdsByEmails = originalFindStudentIdsByEmails;
  }
});

const { default: app } = await import("../src/app.js");

test("POST /api/v1/premium/need-help rejects invalid email addresses with 400", async () => {
  let serviceCalled = false;
  const originalCreate = premiumEnquiryService.createNeedHelpRequest;
  premiumEnquiryService.createNeedHelpRequest = async () => {
    serviceCalled = true;
    return {};
  };

  try {
    for (const email of [
      "not-an-email",
      "user@example-.com",
      "user..name@example.com",
      ".user@example.com",
      "user@example.123",
    ]) {
      const res = await request(app)
        .post("/api/v1/premium/need-help")
        .send({
          fullName: "Rahul Verma",
          email,
          whatsappNumber: "9876543210",
          supportSubject: "Support",
          querySummary: "Need help with account",
          messageDescription: "Please check my enquiry submission details.",
          program: "GENERAL",
        });

      assert.equal(res.status, 400, `Expected 400 for email "${email}"`);
      assert.equal(res.body?.success, false);
      assert.equal(serviceCalled, false);
    }
  } finally {
    premiumEnquiryService.createNeedHelpRequest = originalCreate;
  }
});
