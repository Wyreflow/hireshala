import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import {
  buildEnrollmentRow,
  buildEnrollmentStats,
  planLabelFor,
  sortEnrollmentRows,
} from "../src/modules/admin/career-guidance-management/utils/career-support-enrollments.utils.js";
import { getCareerSupportEnrollmentsService } from "../src/modules/admin/career-guidance-management/services/career-support-enrollments.service.js";
import CareerGuidance from "../src/modules/career-guidance/models/career-guidance.model.js";
import { createConsultationSchema } from "../src/modules/career-guidance/validations/career-guidance.validation.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";

const oid = () => new mongoose.Types.ObjectId();

const candidateDoc = (over = {}) => ({
  _id: oid(),
  userId: oid(),
  firstName: "Asha",
  lastName: "Rao",
  personal: { contactNumber: "9000000001" },
  academics: { higherEducation: { collegeName: "ABC College of Engineering" } },
  ...over,
});

const bookingDoc = (candidate, over = {}) => ({
  _id: oid(),
  candidateId: candidate._id,
  fullName: "Asha Rao",
  mobileNumber: "9876543210",
  emailAddress: "asha@example.com",
  planId: "threeMonths",
  planName: "3 months plan",
  planDuration: "3 Months",
  planPrice: 299,
  totalSessions: 5,
  paymentStatus: "SUCCESS",
  paymentDate: new Date(2026, 10, 30, 10, 0, 0),
  tickets: [],
  ...over,
});

const NOW = new Date(2026, 11, 2, 12, 0, 0);

test("plan lengths are named the way the screen's tabs name them", () => {
  assert.equal(planLabelFor(1), "1 Month");
  assert.equal(planLabelFor(3), "3 Months");
  assert.equal(planLabelFor(6), "6 Months");
  assert.equal(planLabelFor(12), "1 Year");
  assert.equal(planLabelFor(9), "9 Months");
});

test("a row carries the student, the plan, the dates and the status", () => {
  const candidate = candidateDoc();
  const row = buildEnrollmentRow({ booking: bookingDoc(candidate), candidate, now: NOW });

  assert.equal(row.uniqueId, String(candidate.userId));
  assert.equal(row.name, "Asha Rao");
  assert.equal(row.email, "asha@example.com");
  assert.equal(row.mobile, "9876543210");
  assert.equal(row.subscriptionPlan, "3 Months");
  assert.equal(row.planName, "3 months plan");
  assert.equal(row.planPrice, 299);
  assert.equal(row.enrollmentDate, "30 Nov 2026");
  assert.equal(row.expiryDate, "28 Feb 2027");
  assert.equal(row.status, "Active");
  assert.equal(row.college, "ABC College of Engineering");
  assert.equal(row.sessionsTotal, 5);
  assert.equal(row.sessionsUsed, 0);
});

test("the plan runs for its length from the day the student paid", () => {
  const candidate = candidateDoc();
  const cases = [
    ["oneMonth", "1 Month", new Date(2026, 0, 31), "28 Feb 2026"],
    ["sixMonths", "6 Months", new Date(2026, 5, 15), "15 Dec 2026"],
    ["oneYear", "12 Months", new Date(2026, 2, 10), "10 Mar 2027"],
  ];

  for (const [planId, planDuration, paid, expected] of cases) {
    const row = buildEnrollmentRow({
      booking: bookingDoc(candidate, { planId, planDuration, paymentDate: paid }),
      candidate,
      now: NOW,
    });
    assert.equal(row.expiryDate, expected, planId);
  }
});

test("a plan is Active until its length has passed, then Expired", () => {
  const candidate = candidateDoc();
  const paid = new Date(2026, 0, 10);

  const stillRunning = buildEnrollmentRow({
    booking: bookingDoc(candidate, { planId: "oneYear", planDuration: "12 Months", paymentDate: paid }),
    candidate,
    now: NOW,
  });
  const ended = buildEnrollmentRow({
    booking: bookingDoc(candidate, { planId: "oneMonth", planDuration: "1 Month", paymentDate: paid }),
    candidate,
    now: NOW,
  });

  assert.equal(stillRunning.status, "Active");
  assert.equal(ended.status, "Expired");
});

test("the day a plan runs out is the first day it is Expired", () => {
  const candidate = candidateDoc();
  const booking = bookingDoc(candidate, { planId: "oneMonth", planDuration: "1 Month", paymentDate: new Date(2026, 10, 2, 12, 0, 0) });

  assert.equal(buildEnrollmentRow({ booking, candidate, now: new Date(2026, 11, 2, 11, 59, 0) }).status, "Active");
  assert.equal(buildEnrollmentRow({ booking, candidate, now: new Date(2026, 11, 2, 12, 0, 0) }).status, "Expired");
});

test("with no payment date, the booking's own date is used, and the row still works", () => {
  const candidate = candidateDoc();
  const row = buildEnrollmentRow({
    booking: bookingDoc(candidate, { paymentDate: undefined, createdAt: new Date(2026, 10, 20) }),
    candidate,
    now: NOW,
  });

  assert.equal(row.enrollmentDate, "20 Nov 2026");
});

test("details that are missing are dashes, not made-up values", () => {
  const row = buildEnrollmentRow({
    booking: bookingDoc({ _id: oid() }, { fullName: "", mobileNumber: "", emailAddress: "", planName: "", planPrice: undefined }),
    candidate: undefined,
    now: NOW,
  });

  for (const key of ["name", "email", "mobile", "planName", "college"]) {
    assert.equal(row[key], "—", key);
  }
  assert.equal(row.planPrice, null);
});

test("sessions used counts the closed tickets", () => {
  const candidate = candidateDoc();
  const row = buildEnrollmentRow({
    booking: bookingDoc(candidate, { tickets: [{ status: "Completed" }, { status: "Completed" }, { status: "In Progress" }] }),
    candidate,
    now: NOW,
  });

  assert.equal(row.sessionsUsed, 2);
  assert.equal(row.sessionsTotal, 5);
});

test("the totals count today, this month and this year from the payment dates", () => {
  const rows = [
    { enrolledAt: new Date(2026, 11, 2, 9, 0).toISOString() },
    { enrolledAt: new Date(2026, 11, 1, 9, 0).toISOString() },
    { enrolledAt: new Date(2026, 2, 10, 9, 0).toISOString() },
    { enrolledAt: new Date(2025, 11, 2, 9, 0).toISOString() },
    { enrolledAt: null },
  ];

  assert.deepEqual(buildEnrollmentStats(rows, NOW), { totalEnrollments: 5, today: 1, thisMonth: 2, thisYear: 3 });
});

test("with no enrollments every total is zero, not a sample number", () => {
  assert.deepEqual(buildEnrollmentStats([]), { totalEnrollments: 0, today: 0, thisMonth: 0, thisYear: 0 });
});

test("the newest enrollment comes first, and ones with no date come last", () => {
  const sorted = sortEnrollmentRows([
    { id: "old", enrolledAt: "2026-01-01T00:00:00.000Z" },
    { id: "none", enrolledAt: null },
    { id: "new", enrolledAt: "2026-11-30T00:00:00.000Z" },
  ]);

  assert.deepEqual(sorted.map((row) => row.id), ["new", "old", "none"]);
});

test("the service lists only students who have paid, with their details and totals", async () => {
  const first = candidateDoc();
  const second = candidateDoc({ firstName: "Vikram", lastName: "Nair" });
  let filterUsed = null;

  const originals = { guidanceFind: CareerGuidance.find, candidateFind: Candidate.find };
  CareerGuidance.find = (filter) => {
    filterUsed = filter;
    return {
      lean: async () => [
        bookingDoc(first, { fullName: "Asha Rao", paymentDate: new Date(2026, 10, 1) }),
        bookingDoc(second, { fullName: "Vikram Nair", paymentDate: new Date() }),
      ],
    };
  };
  Candidate.find = () => ({ select: () => ({ lean: async () => [first, second] }) });

  try {
    const result = await getCareerSupportEnrollmentsService();

    assert.deepEqual(filterUsed, { paymentStatus: "SUCCESS" });
    assert.deepEqual(result.enrollments.map((row) => row.name), ["Vikram Nair", "Asha Rao"]);
    assert.equal(result.enrollments[0].college, "ABC College of Engineering");
    assert.equal(result.stats.totalEnrollments, 2);
    assert.equal(result.stats.today, 1);
  } finally {
    CareerGuidance.find = originals.guidanceFind;
    Candidate.find = originals.candidateFind;
  }
});

test("with nobody enrolled the list is empty and no student lookup is made", async () => {
  const originals = { guidanceFind: CareerGuidance.find, candidateFind: Candidate.find };
  CareerGuidance.find = () => ({ lean: async () => [] });
  Candidate.find = () => {
    throw new Error("no candidates should be looked up when nobody is enrolled");
  };

  try {
    const result = await getCareerSupportEnrollmentsService();

    assert.deepEqual(result.enrollments, []);
    assert.equal(result.stats.totalEnrollments, 0);
  } finally {
    CareerGuidance.find = originals.guidanceFind;
    Candidate.find = originals.candidateFind;
  }
});

test("buildEnrollmentRow maps all new enrollment form fields", () => {
  const candidate = candidateDoc();
  const row = buildEnrollmentRow({
    booking: bookingDoc(candidate, {
      candidateType: "College Student",
      qualification: "B.Tech / B.E.",
      preferredDomain: "Software Development",
      careerStatus: "Looking for Internship",
      supportNeeded: "Resume Building",
      preferredContactMethod: "WhatsApp",
      goalsAndChallenges: "Looking to crack product internships.",
      termsAccepted: true,
    }),
    candidate,
    now: NOW,
  });

  assert.equal(row.candidateType, "College Student");
  assert.equal(row.qualification, "B.Tech / B.E.");
  assert.equal(row.preferredDomain, "Software Development");
  assert.equal(row.careerStatus, "Looking for Internship");
  assert.equal(row.supportNeeded, "Resume Building");
  assert.equal(row.preferredContactMethod, "WhatsApp");
  assert.equal(row.goalsAndChallenges, "Looking to crack product internships.");
  assert.equal(row.termsAccepted, true);
});

test("createConsultationSchema validates new fields and allows optional goals", () => {
  const valid = createConsultationSchema.safeParse({
    fullName: "Asha Rao",
    mobileNumber: "9876543210",
    emailAddress: "asha@example.com",
    candidateType: "Fresher",
    qualification: "BCA / MCA",
    preferredDomain: "Web Development",
    careerStatus: "Looking for Fresher Job",
    supportNeeded: "Mock Interviews",
    preferredContactMethod: "Email",
    termsAccepted: true,
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.goalsAndChallenges, "");

  const invalidMobile = createConsultationSchema.safeParse({
    ...valid.data,
    mobileNumber: "1234567890",
  });
  assert.equal(invalidMobile.success, false);

  const missingTerms = createConsultationSchema.safeParse({
    ...valid.data,
    termsAccepted: false,
  });
  assert.equal(missingTerms.success, false);
});
