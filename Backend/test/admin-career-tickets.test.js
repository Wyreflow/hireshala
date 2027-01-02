import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import {
  buildTicketRow,
  buildTicketStats,
  deriveLookingFor,
  sortTicketRows,
  ticketCreatedAt,
  ticketStatusFromUi,
  ticketStatusToUi,
} from "../src/modules/admin/career-guidance-management/utils/career-support-tickets.utils.js";
import {
  getCareerSupportTicketsService,
  updateCareerSupportTicketStatusService,
} from "../src/modules/admin/career-guidance-management/services/career-support-tickets.service.js";
import {
  ensureCandidateStudentIds,
  loadCandidatesById,
} from "../src/modules/admin/career-guidance-management/services/candidate-lookup.service.js";
import {
  validateTicketParams,
  validateTicketStatusBody,
} from "../src/modules/admin/career-guidance-management/validations/career-guidance-management.validation.js";
import CareerGuidance from "../src/modules/career-guidance/models/career-guidance.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";

const oid = () => new mongoose.Types.ObjectId();
const hexAt = (iso) => Math.floor(new Date(iso).getTime() / 1000).toString(16).padStart(8, "0") + "0000000000000000";

const candidateDoc = (over = {}) => ({
  _id: oid(),
  userId: { _id: oid(), studentId: "HS000001" },
  firstName: "Asha",
  lastName: "Rao",
  personal: {
    contactNumber: "9000000001",
    currentAddress: { city: "Indore", state: "Madhya Pradesh" },
    permanentAddress: { address: { state: "Rajasthan" } },
  },
  academics: { higherEducation: { degree: "B.Tech", passingYear: 2026, collegeName: "ABC College", collegeState: "Karnataka" } },
  preferences: { preferredJobTypes: ["Full-time", "Internship"], preferredRoles: ["Frontend Developer", "QA"] },
  ...over,
});

const bookingDoc = (candidate, tickets, over = {}) => ({
  _id: oid(),
  candidateId: candidate._id,
  fullName: "Asha Rao",
  mobileNumber: "9876543210",
  emailAddress: "asha@example.com",
  planName: "1 month plan",
  paymentStatus: "SUCCESS",
  tickets,
  ...over,
});

const ticketDoc = (over = {}) => ({
  _id: hexAt("2026-12-02T08:30:00.000Z"),
  ticketId: "HS-2026-4507",
  status: "In Progress",
  topic: "Need help with my resume",
  raisedDate: "02 Dec 2026",
  availability: "10 AM–12 PM",
  summary: "Please review it.",
  completedAt: null,
  ...over,
});

test("a ticket's status is shown as Pending or Closed, and stored the way the student side stores it", () => {
  assert.equal(ticketStatusToUi("In Progress"), "Pending");
  assert.equal(ticketStatusToUi("Completed"), "Closed");
  assert.equal(ticketStatusFromUi("Closed"), "Completed");
  assert.equal(ticketStatusFromUi("Pending"), "In Progress");
});

test("looking for: job, internship or both, from the student's own profile choices, never a guess", () => {
  assert.equal(deriveLookingFor(["Full-time", "Internship"]), "Both");
  assert.equal(deriveLookingFor(["Internship"]), "Internship");
  assert.equal(deriveLookingFor(["Full-time", "Part-time"]), "Job");
  assert.equal(deriveLookingFor([]), "—");
  assert.equal(deriveLookingFor(undefined), "—");
});

test("when a ticket was raised comes from the ticket, or from its id", () => {
  assert.equal(ticketCreatedAt({ createdAt: "2026-12-02T08:30:00.000Z" }).toISOString(), "2026-12-02T08:30:00.000Z");
  assert.equal(ticketCreatedAt({ _id: hexAt("2026-12-02T08:30:00.000Z") }).toISOString(), "2026-12-02T08:30:00.000Z");
  assert.equal(ticketCreatedAt({ _id: "not an id" }), null);
  assert.equal(ticketCreatedAt(undefined), null);
});

test("a row carries the student's profile details next to the ticket", () => {
  const candidate = candidateDoc();
  const ticket = ticketDoc();
  const row = buildTicketRow({ booking: bookingDoc(candidate, [ticket]), ticket, candidate });

  assert.equal(row.ticketId, "HS-2026-4507");
  assert.equal(row.studentName, "Asha Rao");
  assert.equal(row.studentId, "HS000001");
  assert.equal(row.uniqueId, "HS000001");
  assert.equal(row.mobile, "9876543210");
  assert.equal(row.email, "asha@example.com");
  assert.equal(row.availability, "10 AM–12 PM");
  assert.equal(row.subject, "Need help with my resume");
  assert.equal(row.description, "Please review it.");
  assert.equal(row.lookingFor, "Both");
  assert.equal(row.lookingForRole, "Frontend Developer, QA");
  assert.equal(row.passingYear, "2026");
  assert.equal(row.currentState, "Madhya Pradesh");
  assert.equal(row.currentCity, "Indore");
  assert.equal(row.birthplaceState, "Rajasthan");
  assert.equal(row.collegeState, "Karnataka");
  assert.equal(row.degree, "B.Tech");
  assert.equal(row.status, "Pending");
  assert.equal(row.submittedOn, "02 Dec 2026");
  assert.equal(row.raisedAt, "2026-12-02T08:30:00.000Z");
  assert.equal(row.id, ticket._id);
});

test("details the profile does not have are dashes, not made-up values", () => {
  const ticket = ticketDoc({ availability: undefined, summary: "", raisedDate: undefined });
  const row = buildTicketRow({
    booking: bookingDoc({ _id: oid() }, [ticket], { fullName: "", mobileNumber: "", emailAddress: "" }),
    ticket,
    candidate: undefined,
  });

  for (const key of [
    "studentName", "studentId", "uniqueId", "mobile", "email", "availability", "lookingFor", "lookingForRole", "passingYear",
    "currentState", "currentCity", "birthplaceState", "collegeState", "degree", "description",
  ]) {
    assert.equal(row[key], "—", key);
  }
  // The raised date falls back to the time in the ticket's id.
  assert.match(row.submittedOn, /2026/);
});

test("a missing studentId is not replaced with the Mongo user id", () => {
  const candidate = candidateDoc({ userId: { _id: oid() } });
  const ticket = ticketDoc();
  const row = buildTicketRow({ booking: bookingDoc(candidate, [ticket]), ticket, candidate });

  assert.equal(row.studentId, "—");
  assert.equal(row.uniqueId, "—");
});

test("a closed ticket keeps its completion time", () => {
  const ticket = ticketDoc({ status: "Completed", completedAt: "2026-12-03T10:00:00.000Z" });
  const row = buildTicketRow({ booking: bookingDoc(candidateDoc(), [ticket]), ticket, candidate: candidateDoc() });

  assert.equal(row.status, "Closed");
  assert.equal(row.completedAt, "2026-12-03T10:00:00.000Z");
});

test("the totals count today, this month, this year, closed and pending from the real tickets", () => {
  const now = new Date(2026, 11, 2, 15, 0, 0);
  const rows = [
    { status: "Pending", raisedAt: new Date(2026, 11, 2, 9, 0).toISOString() },
    { status: "Closed", raisedAt: new Date(2026, 11, 1, 9, 0).toISOString() },
    { status: "Closed", raisedAt: new Date(2026, 2, 10, 9, 0).toISOString() },
    { status: "Pending", raisedAt: new Date(2025, 11, 2, 9, 0).toISOString() },
    { status: "Pending", raisedAt: null },
  ];

  assert.deepEqual(buildTicketStats(rows, now), {
    totalTickets: 5,
    today: 1,
    thisMonth: 2,
    thisYear: 3,
    closed: 2,
    pending: 3,
  });
});

test("with no tickets every total is zero, not a sample number", () => {
  assert.deepEqual(buildTicketStats([]), { totalTickets: 0, today: 0, thisMonth: 0, thisYear: 0, closed: 0, pending: 0 });
});

test("the newest ticket comes first, and ones with no known time come last", () => {
  const sorted = sortTicketRows([
    { id: "old", raisedAt: "2026-01-01T00:00:00.000Z" },
    { id: "none", raisedAt: null },
    { id: "new", raisedAt: "2026-12-01T00:00:00.000Z" },
  ]);

  assert.deepEqual(sorted.map((row) => row.id), ["new", "old", "none"]);
});

test("the list service returns only paid students' tickets, with profile details and totals", async () => {
  const candidate = candidateDoc();
  const older = ticketDoc({ _id: hexAt("2026-11-20T08:00:00.000Z"), ticketId: "HS-2026-1111", status: "Completed" });
  const newer = ticketDoc();
  let filterUsed = null;

  const originals = { guidanceFind: CareerGuidance.find, candidateFind: Candidate.find };
  CareerGuidance.find = (filter) => {
    filterUsed = filter;
    return { lean: async () => [bookingDoc(candidate, [older, newer])] };
  };
  Candidate.find = () => ({
    select: () => ({ populate: () => ({ lean: async () => [candidate] }) }),
  });

  try {
    const result = await getCareerSupportTicketsService();

    assert.equal(filterUsed.paymentStatus, "SUCCESS");
    assert.deepEqual(filterUsed["tickets.0"], { $exists: true });
    assert.deepEqual(result.tickets.map((row) => row.ticketId), ["HS-2026-4507", "HS-2026-1111"]);
    assert.equal(result.tickets[0].degree, "B.Tech");
    assert.equal(result.tickets[0].collegeState, "Karnataka");
    assert.equal(result.tickets[0].studentId, "HS000001");
    assert.equal(result.stats.totalTickets, 2);
    assert.equal(result.stats.closed, 1);
    assert.equal(result.stats.pending, 1);
  } finally {
    CareerGuidance.find = originals.guidanceFind;
    Candidate.find = originals.candidateFind;
  }
});

test("with no tickets raised the list is empty and the totals are zero", async () => {
  const originals = { guidanceFind: CareerGuidance.find, candidateFind: Candidate.find };
  CareerGuidance.find = () => ({ lean: async () => [] });
  Candidate.find = () => {
    throw new Error("no candidates should be looked up when there are no tickets");
  };

  try {
    const result = await getCareerSupportTicketsService();

    assert.deepEqual(result.tickets, []);
    assert.equal(result.stats.totalTickets, 0);
  } finally {
    CareerGuidance.find = originals.guidanceFind;
    Candidate.find = originals.candidateFind;
  }
});

const fakeBooking = (candidate, tickets) => {
  const booking = bookingDoc(candidate, tickets);
  booking.tickets = tickets;
  booking.tickets.id = (id) => tickets.find((t) => String(t._id) === String(id));
  booking.saved = 0;
  booking.save = async () => {
    booking.saved += 1;
  };
  booking.toObject = () => ({ ...booking });
  tickets.forEach((t) => {
    t.toObject = () => ({ ...t });
  });
  return booking;
};

const withBooking = async (booking, candidate, run) => {
  const originals = { findOne: CareerGuidance.findOne, candidateFind: Candidate.find };
  CareerGuidance.findOne = async () => booking;
  Candidate.find = () => ({
    select: () => ({ populate: () => ({ lean: async () => [candidate] }) }),
  });
  try {
    return await run();
  } finally {
    CareerGuidance.findOne = originals.findOne;
    Candidate.find = originals.candidateFind;
  }
};

test("closing a ticket marks it Completed with a time, and saves the booking", async () => {
  const candidate = candidateDoc();
  const ticket = ticketDoc();
  const booking = fakeBooking(candidate, [ticket]);

  const row = await withBooking(booking, candidate, () => updateCareerSupportTicketStatusService(ticket._id, "Closed"));

  assert.equal(ticket.status, "Completed");
  assert.ok(ticket.completedAt instanceof Date);
  assert.equal(booking.saved, 1);
  assert.equal(row.status, "Closed");
});

test("putting a ticket back to pending clears its completion time", async () => {
  const candidate = candidateDoc();
  const ticket = ticketDoc({ status: "Completed", completedAt: new Date() });
  const booking = fakeBooking(candidate, [ticket]);

  const row = await withBooking(booking, candidate, () => updateCareerSupportTicketStatusService(ticket._id, "Pending"));

  assert.equal(ticket.status, "In Progress");
  assert.equal(ticket.completedAt, null);
  assert.equal(row.status, "Pending");
});

test("a ticket can't be reopened while the same student has another open one", async () => {
  const candidate = candidateDoc();
  const closed = ticketDoc({ _id: hexAt("2026-11-20T08:00:00.000Z"), status: "Completed", completedAt: new Date() });
  const open = ticketDoc();
  const booking = fakeBooking(candidate, [closed, open]);

  await assert.rejects(
    withBooking(booking, candidate, () => updateCareerSupportTicketStatusService(closed._id, "Pending")),
    (error) => error.statusCode === 409 && error.code === "TICKET_ALREADY_OPEN"
  );
  assert.equal(closed.status, "Completed", "the closed ticket must stay closed");
  assert.equal(booking.saved, 0);
});

test("an unknown ticket is a 404", async () => {
  await assert.rejects(
    withBooking(null, candidateDoc(), () => updateCareerSupportTicketStatusService(String(oid()), "Closed")),
    (error) => error.statusCode === 404 && error.code === "TICKET_NOT_FOUND"
  );
});

const runValidator = (validator, req) =>
  new Promise((resolve) => {
    validator(req, {}, (error) => resolve({ error, req }));
  });

test("only Pending and Closed are accepted as a status", async () => {
  for (const status of ["Pending", "Closed"]) {
    const { error, req } = await runValidator(validateTicketStatusBody, { body: { status } });
    assert.equal(error, undefined);
    assert.equal(req.validatedBody.status, status);
  }

  for (const body of [{ status: "Completed" }, { status: "closed" }, { status: "" }, {}]) {
    const { error } = await runValidator(validateTicketStatusBody, { body });
    assert.ok(error, `should reject ${JSON.stringify(body)}`);
  }
});

test("the ticket id must be a real id", async () => {
  const good = await runValidator(validateTicketParams, { params: { ticketId: String(oid()) } });
  assert.equal(good.error, undefined);

  const bad = await runValidator(validateTicketParams, { params: { ticketId: "../etc/passwd" } });
  assert.ok(bad.error);
});

test("studentId, birthplaceState, and collegeState map cleanly per student or fall back to dashes", async () => {
  for (const blank of [undefined, null, "", "   "]) {
    const candidate = candidateDoc({
      personal: {
        contactNumber: "9000000001",
        currentAddress: { city: "Indore", state: "Madhya Pradesh" },
        permanentAddress: { sameAsCurrent: false, address: { country: "India" } },
      },
      academics: { higherEducation: { degree: "B.Tech", collegeLocation: "Bengaluru", collegeState: blank } },
    });
    const row = buildTicketRow({ booking: bookingDoc(candidate, [ticketDoc()]), ticket: ticketDoc(), candidate });
    assert.equal(row.collegeState, "—");
    assert.equal(row.currentState, "Madhya Pradesh");
    assert.equal(row.birthplaceState, "—");
  }

  const sameAsCurrentCandidate = candidateDoc({
    personal: {
      contactNumber: "9000000002",
      currentAddress: { city: "Bengaluru", state: "Karnataka" },
      permanentAddress: { sameAsCurrent: true, address: { country: "India" } },
    },
  });
  const sameRow = buildTicketRow({
    booking: bookingDoc(sameAsCurrentCandidate, [ticketDoc()]),
    ticket: ticketDoc(),
    candidate: sameAsCurrentCandidate,
  });
  assert.equal(sameRow.birthplaceState, "Karnataka");
  assert.equal(sameRow.currentState, "Karnataka");

  const first = candidateDoc({ _id: oid(), firstName: "Asha" });
  const second = candidateDoc({
    _id: oid(),
    userId: { _id: oid(), studentId: "HS000002" },
    firstName: "Vikram",
    personal: {
      contactNumber: "9000000003",
      currentAddress: { city: "Pune", state: "Maharashtra" },
      permanentAddress: { sameAsCurrent: false, address: { state: "Gujarat" } },
    },
    academics: { higherEducation: { degree: "MBA", passingYear: 2025, collegeState: "Tamil Nadu" } },
  });
  const third = candidateDoc({
    _id: oid(),
    userId: { _id: oid() },
    firstName: "Neha",
    personal: {
      contactNumber: "9000000004",
      currentAddress: { city: "Jaipur", state: "Rajasthan" },
      permanentAddress: { sameAsCurrent: false, address: { country: "India" } },
    },
    academics: { higherEducation: { degree: "B.Sc", passingYear: 2024 } },
  });
  const t1 = ticketDoc({ _id: hexAt("2026-11-23T08:00:00.000Z"), ticketId: "HS-2026-0001" });
  const t2 = ticketDoc({ _id: hexAt("2026-11-22T08:00:00.000Z"), ticketId: "HS-2026-0002" });
  const t3 = ticketDoc({ _id: hexAt("2026-11-21T08:00:00.000Z"), ticketId: "HS-2026-0003" });

  const originals = { guidanceFind: CareerGuidance.find, candidateFind: Candidate.find };
  CareerGuidance.find = () => ({
    lean: async () => [bookingDoc(first, [t1]), bookingDoc(second, [t2]), bookingDoc(third, [t3])],
  });
  Candidate.find = () => ({
    select: () => ({ populate: () => ({ lean: async () => [first, second, third] }) }),
  });

  try {
    const result = await getCareerSupportTicketsService();
    assert.deepEqual(
      result.tickets.map((r) => [r.ticketId, r.studentId, r.currentState, r.birthplaceState, r.collegeState]),
      [
        ["HS-2026-0001", "HS000001", "Madhya Pradesh", "Rajasthan", "Karnataka"],
        ["HS-2026-0002", "HS000002", "Maharashtra", "Gujarat", "Tamil Nadu"],
        ["HS-2026-0003", "—", "Rajasthan", "—", "—"],
      ]
    );
  } finally {
    CareerGuidance.find = originals.guidanceFind;
    Candidate.find = originals.candidateFind;
  }
});

test("ensureCandidateStudentIds persists and attaches studentId for legacy student accounts", async () => {
  const uid = oid();
  const expectedId = `HS${String(uid).slice(-6).toUpperCase()}`;
  const candidates = [{ _id: oid(), userId: { _id: uid, role: "student" } }];
  const mockUserModel = {
    async findById(id) {
      assert.equal(id, String(uid));
      return { _id: uid, role: "student" };
    },
    async saveStudentAccount(doc) {
      return { ...doc, studentId: expectedId };
    },
  };

  await ensureCandidateStudentIds(candidates, { UserModel: mockUserModel, isDbConnected: true });
  assert.equal(candidates[0].userId.studentId, expectedId);

  const originalFind = Candidate.find;
  let capturedFilter = null;
  Candidate.find = (filter) => {
    capturedFilter = filter;
    return { select: () => ({ populate: () => ({ lean: async () => candidates }) }) };
  };
  try {
    const map = await loadCandidatesById([null, candidates[0]._id, undefined], "userId", { populateUserStudentId: true });
    assert.equal(capturedFilter.$or[0]._id.$in.length, 1);
    assert.equal(map.get(String(candidates[0]._id))?.userId?.studentId, expectedId);
    assert.equal(map.get(String(uid))?.userId?.studentId, expectedId);
  } finally {
    Candidate.find = originalFind;
  }
});
