import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: service } = await import("../src/modules/admin/premium-management/services/premium-management.service.js");
const { default: repository } = await import("../src/modules/admin/premium-management/repositories/premium-management.repository.js");

const NEW_ID = "64b000000000000000000a11";

const helpRecord = (over = {}) => ({
  _id: NEW_ID,
  fullName: "Asha",
  email: "asha@example.com",
  mobileNumber: "9876543210",
  city: "Bengaluru",
  college: "RV College",
  qualification: "B.Tech / B.E.",
  careerDomain: "Software Development",
  contactMethod: "WhatsApp",
  consentAccepted: true,
  topic: "REFUND_POLICY",
  question: "How does the refund work?",
  status: "NEW",
  createdAt: new Date("2026-12-06T10:00:00Z"),
  ...over,
});

const legacyRecord = (over = {}) => ({
  _id: "64b000000000000000000b22",
  enquiryId: "CLP-000042",
  fullName: "Ravi",
  email: "ravi@example.com",
  whatsappNumber: "9123456780",
  supportSubject: "PROGRAM_DETAILS",
  querySummary: "Short",
  messageDescription: "Tell me more",
  status: "RESOLVED",
  createdAt: new Date("2026-11-20T10:00:00Z"),
  ...over,
});

const withRepo = async (stubs, run) => {
  const overrides = { findStudentIdsByEmails: async () => [], ...stubs };
  const saved = Object.fromEntries(Object.keys(overrides).map((key) => [key, repository[key]]));
  Object.assign(repository, overrides);
  try {
    return await run();
  } finally {
    Object.assign(repository, saved);
  }
};

test("the admin list shows new help-form enquiries and old ones together, newest first, in one shape", async () => {
  const result = await withRepo(
    {
      findEnquiries: async () => ({ enquiries: [legacyRecord()], total: 1 }),
      findLaunchpadHelpEnquiries: async () => [helpRecord()],
      countLaunchpadHelpEnquiries: async () => 1,
    },
    () => service.getCorporateLaunchpadEnquiries(1, 10)
  );

  assert.deepEqual(result.enquiries.map((e) => e.fullName), ["Asha", "Ravi"]);
  assert.equal(result.pagination.totalRecords, 2);

  const [fresh, old] = result.enquiries;
  assert.equal(fresh.mobileNumber, "9876543210");
  assert.equal(fresh.topic, "REFUND_POLICY");
  assert.equal(fresh.question, "How does the refund work?");
  assert.equal(fresh.status, "PENDING", "the help form's NEW reads as Pending");

  // An old enquiry is mapped onto the same fields the page reads.
  assert.equal(old.mobileNumber, "9123456780");
  assert.equal(old.topic, "PROGRAM_DETAILS");
  assert.equal(old.question, "Tell me more");
  assert.equal(old.status, "RESOLVED");
});

test("the list pages through the merged results", async () => {
  const many = Array.from({ length: 3 }, (_, i) =>
    helpRecord({ _id: `64b00000000000000000c0${i}0`, fullName: `N${i}`, createdAt: new Date(2026, 11, 6 - i) })
  );
  const result = await withRepo(
    {
      findEnquiries: async () => ({ enquiries: [], total: 0 }),
      findLaunchpadHelpEnquiries: async () => many,
      countLaunchpadHelpEnquiries: async () => 3,
    },
    () => service.getCorporateLaunchpadEnquiries(2, 2)
  );

  assert.deepEqual(result.enquiries.map((e) => e.fullName), ["N2"]);
  assert.equal(result.pagination.totalPages, 2);
});

test("the three cards add up both places", async () => {
  const stats = await withRepo(
    {
      getEnquiryStats: async () => ({ totalEnquiries: 3, pendingEnquiries: 1, resolvedEnquiries: 2 }),
      getLaunchpadHelpEnquiryStats: async () => ({ totalEnquiries: 4, pendingEnquiries: 3, resolvedEnquiries: 1 }),
    },
    () => service.getCorporateLaunchpadEnquiryStats()
  );
  assert.deepEqual(stats, { totalEnquiries: 7, pendingEnquiries: 4, resolvedEnquiries: 3 });
});

test("changing the status of a new enquiry saves NEW for Pending, and old ones go the old way", async () => {
  const calls = [];
  await withRepo(
    {
      updateLaunchpadHelpEnquiryStatus: async (id, status) => {
        calls.push(["help", id, status]);
        return helpRecord({ status });
      },
      updateEnquiryStatus: async (program, id, status) => {
        calls.push(["legacy", id, status]);
        return legacyRecord({ status });
      },
    },
    async () => {
      const updated = await service.updateCorporateLaunchpadEnquiryStatus(NEW_ID, "PENDING");
      assert.equal(updated.status, "PENDING");
      await service.updateCorporateLaunchpadEnquiryStatus(NEW_ID, "RESOLVED");
      await service.updateCorporateLaunchpadEnquiryStatus("CLP-000042", "CLOSED");
    }
  );

  assert.deepEqual(calls, [
    ["help", NEW_ID, "NEW"],
    ["help", NEW_ID, "RESOLVED"],
    ["legacy", "CLP-000042", "CLOSED"],
  ]);
});

test("details work for a new enquiry id and for an old enquiry id", async () => {
  await withRepo(
    {
      findLaunchpadHelpEnquiryById: async () => helpRecord(),
      findEnquiryByTicketId: async () => legacyRecord(),
    },
    async () => {
      assert.equal((await service.getCorporateLaunchpadEnquiryById(NEW_ID)).fullName, "Asha");
      assert.equal((await service.getCorporateLaunchpadEnquiryById("CLP-000042")).fullName, "Ravi");
    }
  );

  await withRepo(
    { findLaunchpadHelpEnquiryById: async () => null, findEnquiryByTicketId: async () => null },
    () =>
      assert.rejects(service.getCorporateLaunchpadEnquiryById(NEW_ID), (error) => error.statusCode === 404)
  );
});

test("the export includes both, with the mobile number and the question", async () => {
  const csv = await withRepo(
    {
      findAllEnquiriesForExport: async () => [legacyRecord()],
      findLaunchpadHelpEnquiries: async () => [helpRecord()],
    },
    () => service.exportCorporateLaunchpadEnquiries()
  );

  assert.match(csv, /Mobile Number/);
  assert.match(csv, /Current City/);
  assert.match(csv, /College \/ University/);
  assert.match(csv, /Asha/);
  assert.match(csv, /Bengaluru/);
  assert.match(csv, /RV College/);
  assert.match(csv, /9876543210/);
  assert.match(csv, /Ravi/);
  assert.match(csv, /Tell me more/);
});
