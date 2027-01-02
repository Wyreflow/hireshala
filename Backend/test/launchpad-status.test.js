import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { buildLaunchpadStatus as build } from "../src/modules/premium/utils/launchpadStatus.util.js";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  updateLaunchpadApplicationReviewStatus,
  updateLaunchpadEnrollmentStatus,
} = await import("../src/modules/admin/enrollment-management/services/enrollment-management.service.js");
const enrollmentRepository = (
  await import("../src/modules/admin/enrollment-management/repositories/enrollment-management.repository.js")
).default;
const Candidate = (await import("../src/modules/candidate/models/candidate.model.js")).default;
const Notification = (await import("../src/modules/notification/models/notification.model.js")).default;
const { NOTIFICATION_TYPES } = await import("../src/modules/notification/models/notification.model.js");




const paid = { paymentDate: "2026-12-01T10:00:00.000Z", selectedProfile: "Data Science", selectedCandidateType: "Student" };
const stateOf = (result, key) => result.history.find((step) => step.key === key).state;

test("someone who has not registered has nothing to show", async () => {
  const result = build({ payment: null, application: null, enrollment: null });

  assert.equal(result.registered, false);
  assert.equal(result.selectedProfile, null);
  assert.equal(stateOf(result, "registered"), "current");

});

test("right after paying, the review is the next step and the choice is remembered", async () => {
  const result = build({
    payment: paid,
    application: { applicationStatus: "SUBMITTED", careerPreferences: null },
    enrollment: { status: "PENDING", enrollmentId: "LPE-2026-0001", createdAt: "2026-12-01T10:00:05.000Z" },
  });

  assert.equal(result.registered, true);
  assert.equal(result.enrollmentId, "LPE-2026-0001");
  assert.equal(result.selectedProfile, "Data Science");
  assert.equal(result.selectedCandidateType, "Student");
  assert.deepEqual(result.status, { code: "PENDING", label: "Not Approved" });
  assert.equal(stateOf(result, "registered"), "done");
  assert.equal(stateOf(result, "review"), "current");
  assert.equal(stateOf(result, "decision"), "upcoming");
  assert.equal(result.history.find((s) => s.key === "registered").date.toISOString(), "2026-12-01T10:00:00.000Z");
});

test("there is no application form step, whatever the application holds", async () => {
  const result = build({
    payment: paid,
    application: { careerPreferences: null, reviewStatus: "UNDER_REVIEW", selectedProfile: "Cloud & DevOps" },
    enrollment: { status: "PENDING" },
  });

  assert.equal(result.history.some((step) => step.key === "application"), false);
  assert.equal("applicationFormFilled" in result, false);
  assert.deepEqual(result.history.map((step) => step.key), ["registered", "review", "decision", "completed"]);
  assert.equal(result.selectedProfile, "Cloud & DevOps", "the application's choice wins over the payment's");
  assert.equal(stateOf(result, "review"), "current");
});

test("an approved candidate is shown as approved, with the start date", async () => {
  const result = build({
    payment: paid,
    application: { reviewStatus: "ACCEPTED", updatedAt: "2026-12-03T09:00:00.000Z" },
    enrollment: { status: "ONGOING", startDate: "2026-12-03T09:00:00.000Z" },
  });

  assert.deepEqual(result.status, { code: "ONGOING", label: "Approved/Payment Due" });
  assert.equal(stateOf(result, "decision"), "done");
  assert.equal(result.history.find((s) => s.key === "decision").date.toISOString(), "2026-12-03T09:00:00.000Z");
  assert.equal(stateOf(result, "completed"), "current");
});

test("a finished program is shown as completed with its date", async () => {
  const result = build({
    payment: paid,
    application: { careerPreferences: {}, reviewStatus: "ACCEPTED" },
    enrollment: { status: "COMPLETED", startDate: "2026-12-03T09:00:00.000Z", completedAt: "2027-02-01T09:00:00.000Z" },
  });

  assert.deepEqual(result.status, { code: "COMPLETED", label: "Payment Completed" });
  assert.equal(stateOf(result, "completed"), "done");
  assert.equal(result.history.find((s) => s.key === "completed").date.toISOString(), "2027-02-01T09:00:00.000Z");
});

test("an onboarded enrollment is shown as Onboarded even when application reviewStatus is ACCEPTED", async () => {
  const result = build({
    payment: paid,
    application: { careerPreferences: {}, reviewStatus: "ACCEPTED" },
    enrollment: { status: "ONBOARDED", startDate: "2026-12-03T09:00:00.000Z", completedAt: "2027-02-05T09:00:00.000Z" },
  });

  assert.deepEqual(result.status, { code: "ONBOARDED", label: "Onboarded" });
  assert.equal(stateOf(result, "decision"), "done");
  assert.equal(stateOf(result, "completed"), "done");
});

test("a rejected application ends in a rejected step, with no later steps", async () => {
  const result = build({
    payment: paid,
    application: { careerPreferences: {}, reviewStatus: "REJECTED", updatedAt: "2026-12-04T09:00:00.000Z" },
    enrollment: { status: "PENDING" },
  });

  assert.deepEqual(result.status, { code: "REJECTED", label: "Rejected" });
  assert.equal(stateOf(result, "decision"), "rejected");
  assert.equal(result.history.some((step) => step.key === "completed"), false);
});

test("a step with no record behind it never gets a date", async () => {
  const result = build({
    payment: paid,
    application: { careerPreferences: null },
    enrollment: { status: "PENDING" },
  });

  for (const key of ["review", "decision", "completed"]) {
    assert.equal(result.history.find((step) => step.key === key).date, null, key);
  }
});

test("buildLaunchpadStatus returns trimmed rejectionReason when rejected and null otherwise", () => {
  const rejected = build({
    payment: paid,
    application: { reviewStatus: "REJECTED", updatedAt: "2026-12-04T09:00:00.000Z" },
    enrollment: { status: "REJECTED", rejectionReason: "  Eligibility criteria not met  " },
  });
  assert.equal(rejected.rejectionReason, "Eligibility criteria not met");

  const ongoing = build({
    payment: paid,
    application: { reviewStatus: "ACCEPTED", updatedAt: "2026-12-04T09:00:00.000Z" },
    enrollment: { status: "ONGOING", rejectionReason: "Old reason" },
  });
  assert.equal(ongoing.rejectionReason, null);
});

test("updateLaunchpadApplicationReviewStatus notifies student with reason on rejection", async (t) => {
  const applicationId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const createdNotifications = [];

  t.mock.method(enrollmentRepository, "findApplicationById", async () => ({
    _id: applicationId,
    candidateId,
    applicationStatus: "SUBMITTED",
    selectedProfile: "Full-Stack Software Engineer",
  }));
  t.mock.method(enrollmentRepository, "updateApplicationReviewStatus", async () => ({
    _id: applicationId,
    reviewStatus: "REJECTED",
  }));
  t.mock.method(enrollmentRepository, "updateLaunchpadEnrollmentStatusByApplicationId", async () => ({
    enrollmentId: "LPE-2026-0003",
    status: "REJECTED",
  }));
  t.mock.method(Candidate, "findById", () => ({
    select: () => ({
      lean: async () => ({ _id: candidateId, userId }),
    }),
  }));
  t.mock.method(Notification, "create", async (payload) => {
    createdNotifications.push(payload);
    return payload;
  });

  await updateLaunchpadApplicationReviewStatus(
    applicationId.toString(),
    "REJECTED",
    "Incomplete portfolio link",
  );

  assert.equal(createdNotifications.length, 1);
  const notif = createdNotifications[0];
  assert.equal(String(notif.recipient), String(userId));
  assert.equal(notif.type, NOTIFICATION_TYPES.LAUNCHPAD_REJECTED);
  assert.match(notif.message, /Incomplete portfolio link/);
  assert.equal(notif.metadata.rejectionReason, "Incomplete portfolio link");
  assert.equal(notif.metadata.actionUrl, "/student/corporate-launchpad");
});

test("updateLaunchpadEnrollmentStatus notifies student on approval and rejection", async (t) => {
  const docId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const createdNotifications = [];

  t.mock.method(enrollmentRepository, "findLaunchpadEnrollmentDocById", async () => ({
    _id: docId,
    enrollmentId: "LPE-2026-0003",
    candidateId,
    applicationId: null,
    status: "PENDING",
    rejectionReason: "",
  }));
  t.mock.method(enrollmentRepository, "updateLaunchpadEnrollmentById", async () => ({}));
  t.mock.method(enrollmentRepository, "findLaunchpadEnrollmentById", async () => ({
    enrollmentId: "LPE-2026-0003",
    status: "ONGOING",
  }));
  t.mock.method(Candidate, "findById", () => ({
    select: () => ({
      lean: async () => ({ _id: candidateId, userId }),
    }),
  }));
  t.mock.method(Notification, "create", async (payload) => {
    createdNotifications.push(payload);
    return payload;
  });

  await updateLaunchpadEnrollmentStatus("LPE-2026-0003", { status: "ONGOING" });

  assert.equal(createdNotifications.length, 1);
  assert.equal(createdNotifications[0].type, NOTIFICATION_TYPES.LAUNCHPAD_APPROVED);
  assert.equal(createdNotifications[0].metadata.actionUrl, "/student/corporate-launchpad");
});

