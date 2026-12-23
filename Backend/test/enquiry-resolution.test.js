import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  MS_PER_DAY,
  ENQUIRY_TERMINAL_STATUSES,
  computePendingDays,
  resolveStatusTransition,
  attachEnquiryResolution,
  buildPendingDaysSortPipeline,
  sortEnquiries,
} = await import("../src/helpers/enquiryResolution.helper.js");

const { default: PremiumEnquiry } = await import(
  "../src/modules/premium/models/premiumEnquiry.model.js"
);
const { default: LaunchpadHelpEnquiry } = await import(
  "../src/modules/premium/models/launchpadHelpEnquiry.model.js"
);
const { default: Ticket } = await import(
  "../src/modules/recruiter/models/ticket.model.js"
);
const { default: CollegeEnquiry } = await import(
  "../src/modules/college-enquiry/models/collegeEnquiry.model.js"
);
const { default: ManagedHiringRequest } = await import(
  "../src/modules/managedHiring/models/managed-hiring.model.js"
);

const { default: premiumManagementService } = await import(
  "../src/modules/admin/premium-management/services/premium-management.service.js"
);
const { default: premiumManagementRepository } = await import(
  "../src/modules/admin/premium-management/repositories/premium-management.repository.js"
);
const {
  getTicketsService,
  getTicketByIdService,
  updateTicketStatusService,
} = await import(
  "../src/modules/admin/support-management/services/support-management.service.js"
);
const { validateSupportTicketsQuery } = await import(
  "../src/modules/admin/support-management/validations/support-management.validation.js"
);
const {
  getAllCollegeEnquiriesService,
  updateCollegeEnquiryService,
} = await import(
  "../src/modules/college-enquiry/services/collegeEnquiry.service.js"
);
const {
  getManagedHiringRequestsService,
  getManagedHiringRequestByIdService,
  updateManagedHiringStatusService,
} = await import(
  "../src/modules/managedHiring/services/managed-hiring.service.js"
);
const { validateManagedHiringQuery } = await import(
  "../src/modules/managedHiring/validations/managed-hiring.validation.js"
);
const { backfillEnquiryResolvedAt } = await import(
  "../scripts/backfillEnquiryResolvedAt.mjs"
);

test("all 5 enquiry Mongoose schemas define resolvedAt Date field defaulting to null", () => {
  for (const Model of [
    PremiumEnquiry,
    LaunchpadHelpEnquiry,
    Ticket,
    CollegeEnquiry,
    ManagedHiringRequest,
  ]) {
    const path = Model.schema.path("resolvedAt");
    assert.ok(path, `${Model.modelName} schema should define resolvedAt`);
    assert.equal(path.instance, "Date");
    assert.equal(path.defaultValue, null);
  }
});

test("enquiryResolution helper computes pendingDays and manages status transitions cleanly", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const createdAt = new Date("2026-12-18T10:00:00Z");
  const resolvedAt = new Date("2026-12-20T18:00:00Z");

  // Pending record counts up to now
  assert.equal(
    computePendingDays({ status: "PENDING", createdAt }, undefined, now),
    5
  );

  // Resolved record freezes at resolvedAt
  assert.equal(
    computePendingDays({ status: "RESOLVED", createdAt, resolvedAt }, undefined, now),
    2
  );

  // Legacy resolved record without resolvedAt falls back to updatedAt || createdAt
  const legacyUpdatedAt = new Date("2026-12-21T12:00:00Z");
  const legacyAttached = attachEnquiryResolution(
    { status: "CLOSED", createdAt, updatedAt: legacyUpdatedAt },
    ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY,
    now
  );
  assert.deepEqual(legacyAttached.resolvedAt, legacyUpdatedAt);
  assert.equal(legacyAttached.pendingDays, 3);

  // First resolution sets now; subsequent terminal updates preserve first resolvedAt
  const firstResolution = new Date("2026-12-20T09:00:00Z");
  assert.deepEqual(
    resolveStatusTransition(
      { status: "PENDING", resolvedAt: null },
      "RESOLVED",
      ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY,
      firstResolution
    ),
    { resolvedAt: firstResolution }
  );
  assert.deepEqual(
    resolveStatusTransition(
      { status: "RESOLVED", resolvedAt: firstResolution },
      "CLOSED",
      ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY,
      now
    ),
    { resolvedAt: firstResolution }
  );

  // Reopening clears resolvedAt to null
  assert.deepEqual(
    resolveStatusTransition(
      { status: "RESOLVED", resolvedAt: firstResolution },
      "IN_PROGRESS",
      ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY,
      now
    ),
    { resolvedAt: null }
  );

  // Global sort pipeline includes $subtract and $ifNull
  const pipeline = buildPendingDaysSortPipeline(
    { status: "PENDING" },
    {
      sortOrder: "asc",
      skip: 10,
      limit: 5,
      terminalStatuses: ENQUIRY_TERMINAL_STATUSES.SUPPORT_TICKET,
    }
  );
  assert.equal(pipeline[0].$match.status, "PENDING");
  assert.ok(pipeline[1].$addFields._elapsedSortMs.$subtract);
  assert.deepEqual(pipeline[2].$sort, { _elapsedSortMs: 1, createdAt: -1 });
  assert.equal(pipeline[3].$skip, 10);
  assert.equal(pipeline[4].$limit, 5);
  assert.equal(pipeline[5].$unset, "_elapsedSortMs");

  // In-memory sortEnquiries sorts by pendingDays asc/desc
  const items = [
    { id: "a", status: "PENDING", createdAt: new Date(now.getTime() - 2 * MS_PER_DAY) },
    { id: "b", status: "PENDING", createdAt: new Date(now.getTime() - 7 * MS_PER_DAY) },
    { id: "c", status: "RESOLVED", createdAt: new Date(now.getTime() - 10 * MS_PER_DAY), resolvedAt: new Date(now.getTime() - 6 * MS_PER_DAY) },
  ];
  assert.deepEqual(
    sortEnquiries(items, { sortBy: "pendingDays", sortOrder: "desc" }, undefined, now).map((i) => i.id),
    ["b", "c", "a"]
  );
  assert.deepEqual(
    sortEnquiries(items, { sortBy: "pendingDays", sortOrder: "asc" }, undefined, now).map((i) => i.id),
    ["a", "c", "b"]
  );
});

test("PremiumEnquiry (contact-us, premium-internship, corporate-launchpad) tracks resolvedAt, pendingDays, exports, and sorting", async () => {
  const originals = {
    findOne: PremiumEnquiry.findOne,
    findOneAndUpdate: PremiumEnquiry.findOneAndUpdate,
    find: PremiumEnquiry.find,
    aggregate: PremiumEnquiry.aggregate,
    countDocuments: PremiumEnquiry.countDocuments,
    helpFindById: LaunchpadHelpEnquiry.findById,
    helpFindByIdAndUpdate: LaunchpadHelpEnquiry.findByIdAndUpdate,
    helpAggregate: LaunchpadHelpEnquiry.aggregate,
    helpCount: LaunchpadHelpEnquiry.countDocuments,
    findStudentIdsByEmails: premiumManagementRepository.findStudentIdsByEmails,
  };

  try {
    premiumManagementRepository.findStudentIdsByEmails = async () => [];

    const createdAt = new Date(Date.now() - 4 * MS_PER_DAY);
    let storedRecord = {
      enquiryId: "ENQ-STU-1",
      program: "GENERAL",
      fullName: "Aarav",
      email: "aarav@example.com",
      whatsappNumber: "9876543210",
      supportSubject: "Help",
      querySummary: "Summary",
      messageDescription: "Details",
      status: "PENDING",
      createdAt,
      updatedAt: createdAt,
      resolvedAt: null,
    };

    PremiumEnquiry.findOne = () => ({
      select: () => ({ lean: async () => storedRecord }),
      lean: async () => storedRecord,
    });
    PremiumEnquiry.findOneAndUpdate = (_filter, update) => {
      storedRecord = { ...storedRecord, ...update.$set };
      return { lean: async () => storedRecord };
    };
    PremiumEnquiry.find = () => ({
      select: () => ({
        sort: () => ({
          skip: () => ({
            limit: () => ({ lean: async () => [storedRecord] }),
          }),
          lean: async () => [storedRecord],
        }),
      }),
    });
    PremiumEnquiry.countDocuments = async () => 1;

    let capturedAggregate = null;
    PremiumEnquiry.aggregate = async (pipeline) => {
      capturedAggregate = pipeline;
      return [storedRecord];
    };

    // Student enquiry list + sortBy=pendingDays
    const listRes = await premiumManagementService.getContactUsEnquiries(1, 10, {
      sortBy: "pendingDays",
      sortOrder: "desc",
    });
    assert.ok(capturedAggregate);
    assert.equal(listRes.enquiries[0].pendingDays, 4);
    assert.equal(listRes.enquiries[0].resolvedAt, null);

    // Transition to RESOLVED sets resolvedAt; secondary transition to CLOSED preserves first resolvedAt
    const firstResolved = await premiumManagementService.updateContactUsEnquiryStatus(
      "ENQ-STU-1",
      "RESOLVED"
    );
    assert.ok(firstResolved.resolvedAt instanceof Date);
    const savedResolvedAt = firstResolved.resolvedAt;

    const closed = await premiumManagementService.updateContactUsEnquiryStatus(
      "ENQ-STU-1",
      "CLOSED"
    );
    assert.equal(closed.resolvedAt.getTime(), savedResolvedAt.getTime());

    // Transition back to PENDING clears resolvedAt
    const reopened = await premiumManagementService.updateContactUsEnquiryStatus(
      "ENQ-STU-1",
      "PENDING"
    );
    assert.equal(reopened.resolvedAt, null);

    // Internship enquiry detail + CSV export include pendingDays & resolvedAt
    const detail = await premiumManagementService.getPremiumInternshipEnquiryById("ENQ-STU-1");
    assert.equal(detail.pendingDays, 4);
    const csv = await premiumManagementService.exportPremiumInternshipEnquiries();
    assert.match(csv, /Pending Days/);
    assert.match(csv, /Resolved At/);

    // Corporate Launchpad LaunchpadHelpEnquiry status update & list sort
    const helpId = new mongoose.Types.ObjectId().toString();
    let storedHelp = {
      _id: helpId,
      fullName: "Neha",
      email: "neha@example.com",
      mobileNumber: "9988776655",
      topic: "REFUND_POLICY",
      question: "Refund question",
      status: "NEW",
      createdAt: new Date(Date.now() - 2 * MS_PER_DAY),
      resolvedAt: null,
    };
    LaunchpadHelpEnquiry.findById = () => ({
      select: () => ({ lean: async () => storedHelp }),
    });
    LaunchpadHelpEnquiry.findByIdAndUpdate = (_id, update) => {
      storedHelp = { ...storedHelp, ...update.$set };
      return { select: () => ({ lean: async () => storedHelp }) };
    };
    LaunchpadHelpEnquiry.aggregate = async () => [storedHelp];
    LaunchpadHelpEnquiry.countDocuments = async () => 1;

    const resolvedHelp = await premiumManagementService.updateCorporateLaunchpadEnquiryStatus(
      helpId,
      "RESOLVED"
    );
    assert.ok(resolvedHelp.resolvedAt instanceof Date);
    assert.equal(typeof resolvedHelp.pendingDays, "number");

    const launchpadList = await premiumManagementService.getCorporateLaunchpadEnquiries(
      1,
      10,
      { sortBy: "pendingDays", sortOrder: "asc" }
    );
    assert.equal(launchpadList.enquiries.length, 2);
  } finally {
    PremiumEnquiry.findOne = originals.findOne;
    PremiumEnquiry.findOneAndUpdate = originals.findOneAndUpdate;
    PremiumEnquiry.find = originals.find;
    PremiumEnquiry.aggregate = originals.aggregate;
    PremiumEnquiry.countDocuments = originals.countDocuments;
    LaunchpadHelpEnquiry.findById = originals.helpFindById;
    LaunchpadHelpEnquiry.findByIdAndUpdate = originals.helpFindByIdAndUpdate;
    LaunchpadHelpEnquiry.aggregate = originals.helpAggregate;
    LaunchpadHelpEnquiry.countDocuments = originals.helpCount;
    premiumManagementRepository.findStudentIdsByEmails = originals.findStudentIdsByEmails;
  }
});

test("Recruiter support tickets endpoint supports resolvedAt, pendingDays, and global sortBy=pendingDays", async () => {
  const originals = {
    aggregate: Ticket.aggregate,
    populate: Ticket.populate,
    countDocuments: Ticket.countDocuments,
    findById: Ticket.findById,
  };

  try {
    // Query validation allows sortBy=pendingDays&sortOrder=asc while staying strict on unknown params
    const validReq = { query: { sortBy: "pendingDays", sortOrder: "ASC", page: "1", limit: "10" } };
    let validErr;
    validateSupportTicketsQuery(validReq, {}, (err) => {
      validErr = err;
    });
    assert.equal(validErr, undefined);
    assert.equal(validReq.validatedQuery.sortBy, "pendingDays");
    assert.equal(validReq.validatedQuery.sortOrder, "asc");

    const ticketCreated = new Date(Date.now() - 6 * MS_PER_DAY);
    let capturedPipeline = null;
    const rawTicket = {
      _id: "tkt-1",
      ticketNumber: "TKT-101",
      status: "OPEN",
      createdAt: ticketCreated,
      resolvedAt: null,
      activityLogs: [],
      async save() {
        return this;
      },
      toObject() {
        return { ...this };
      },
    };

    Ticket.aggregate = async (pipeline) => {
      capturedPipeline = pipeline;
      return [rawTicket];
    };
    Ticket.populate = async (docs) => docs;
    Ticket.countDocuments = async () => 1;

    const listResult = await getTicketsService({
      sortBy: "pendingDays",
      sortOrder: "desc",
      page: 1,
      limit: 10,
    });
    assert.ok(capturedPipeline);
    assert.equal(listResult.tickets[0].pendingDays, 6);
    assert.equal(listResult.tickets[0].resolvedAt, null);

    Ticket.findById = (id) => ({
      populate: () => ({ lean: async () => (id === "tkt-1" ? rawTicket : null) }),
      then: (resolve) => resolve(rawTicket),
    });

    const detail = await getTicketByIdService("tkt-1");
    assert.equal(detail.pendingDays, 6);

    const resolved = await updateTicketStatusService("tkt-1", {
      status: "RESOLVED",
      adminId: "admin-1",
    });
    assert.ok(resolved.resolvedAt instanceof Date);
    const preservedTime = resolved.resolvedAt.getTime();

    const closed = await updateTicketStatusService("tkt-1", {
      status: "CLOSED",
      adminId: "admin-1",
    });
    assert.equal(closed.resolvedAt.getTime(), preservedTime);

    const reopened = await updateTicketStatusService("tkt-1", {
      status: "OPEN",
      adminId: "admin-1",
    });
    assert.equal(reopened.resolvedAt, null);
    assert.equal(reopened.pendingDays, 6);
  } finally {
    Ticket.aggregate = originals.aggregate;
    Ticket.populate = originals.populate;
    Ticket.countDocuments = originals.countDocuments;
    Ticket.findById = originals.findById;
  }
});

test("College enquiries manage resolvedAt on status vs internalNotes updates and return pendingDays", async () => {
  const originals = {
    findById: CollegeEnquiry.findById,
    findByIdAndUpdate: CollegeEnquiry.findByIdAndUpdate,
    aggregate: CollegeEnquiry.aggregate,
  };

  try {
    const createdAt = new Date(Date.now() - 3 * MS_PER_DAY);
    const updatedAt = new Date(Date.now() - 1 * MS_PER_DAY);
    let stored = {
      _id: "col-1",
      collegeName: "IIT Test",
      status: "NEW",
      internalNotes: "",
      createdAt,
      updatedAt: createdAt,
      resolvedAt: null,
    };

    CollegeEnquiry.aggregate = async () => [stored];
    CollegeEnquiry.findById = () => ({
      select: () => ({ lean: async () => stored }),
    });
    CollegeEnquiry.findByIdAndUpdate = (_id, update) => {
      stored = { ...stored, ...update.$set, updatedAt };
      return { lean: async () => stored };
    };

    const list = await getAllCollegeEnquiriesService({
      sortBy: "pendingDays",
      sortOrder: "desc",
    });
    assert.equal(list[0].pendingDays, 3);
    assert.equal(list[0].resolvedAt, null);
    assert.deepEqual(list[0].updatedAt, createdAt);

    // Contacted is terminal for College TPO and sets resolvedAt
    const contacted = await updateCollegeEnquiryService("col-1", { status: "CONTACTED" });
    assert.ok(contacted.resolvedAt instanceof Date);
    assert.deepEqual(contacted.updatedAt, updatedAt);
    const firstResolvedTime = contacted.resolvedAt.getTime();

    // Completing preserves first resolvedAt
    const completed = await updateCollegeEnquiryService("col-1", { status: "COMPLETED" });
    assert.equal(completed.resolvedAt.getTime(), firstResolvedTime);

    // Updating internalNotes alone preserves resolvedAt
    const notesUpdated = await updateCollegeEnquiryService("col-1", {
      internalNotes: "Followed up with TPO",
    });
    assert.equal(notesUpdated.resolvedAt.getTime(), firstResolvedTime);

    // Reopening to IN_PROGRESS clears resolvedAt
    const reopened = await updateCollegeEnquiryService("col-1", {
      status: "IN_PROGRESS",
    });
    assert.equal(reopened.resolvedAt, null);
    assert.equal(reopened.pendingDays, 3);
  } finally {
    CollegeEnquiry.findById = originals.findById;
    CollegeEnquiry.findByIdAndUpdate = originals.findByIdAndUpdate;
    CollegeEnquiry.aggregate = originals.aggregate;
  }
});

test("Managed hiring enquiries support sortBy=pendingDays and manage resolvedAt on status updates", async () => {
  const originals = {
    aggregate: ManagedHiringRequest.aggregate,
    countDocuments: ManagedHiringRequest.countDocuments,
    findById: ManagedHiringRequest.findById,
    findByIdAndUpdate: ManagedHiringRequest.findByIdAndUpdate,
  };

  try {
    const queryReq = { query: { sortBy: "pendingDays", sortOrder: "asc" } };
    let queryErr;
    await new Promise((resolve) => {
      validateManagedHiringQuery(queryReq, {}, (err) => {
        queryErr = err;
        resolve();
      });
    });
    assert.equal(queryErr, undefined);
    assert.equal(queryReq.validatedQuery.sortBy, "pendingDays");
    assert.equal(queryReq.validatedQuery.sortOrder, "asc");

    const createdAt = new Date(Date.now() - 5 * MS_PER_DAY);
    let stored = {
      _id: "mh-1",
      status: "NEW",
      createdAt,
      resolvedAt: null,
    };

    ManagedHiringRequest.aggregate = async () => [stored];
    ManagedHiringRequest.countDocuments = async () => 1;
    ManagedHiringRequest.findById = () => ({
      select: () => ({ lean: async () => stored }),
      lean: async () => stored,
    });
    ManagedHiringRequest.findByIdAndUpdate = (_id, update) => {
      stored = { ...stored, ...update.$set };
      return { lean: async () => stored };
    };

    const list = await getManagedHiringRequestsService({
      sortBy: "pendingDays",
      sortOrder: "asc",
    });
    assert.equal(list.enquiries[0].pendingDays, 5);

    const detail = await getManagedHiringRequestByIdService("mh-1");
    assert.equal(detail.pendingDays, 5);

    const completed = await updateManagedHiringStatusService("mh-1", "COMPLETED");
    assert.ok(completed.resolvedAt instanceof Date);
    const firstResolvedTime = completed.resolvedAt.getTime();

    const cancelled = await updateManagedHiringStatusService("mh-1", "CANCELLED");
    assert.equal(cancelled.resolvedAt.getTime(), firstResolvedTime);

    const reopened = await updateManagedHiringStatusService("mh-1", "CONTACTED");
    assert.equal(reopened.resolvedAt, null);
  } finally {
    ManagedHiringRequest.aggregate = originals.aggregate;
    ManagedHiringRequest.countDocuments = originals.countDocuments;
    ManagedHiringRequest.findById = originals.findById;
    ManagedHiringRequest.findByIdAndUpdate = originals.findByIdAndUpdate;
  }
});

test("backfillEnquiryResolvedAt counts in dry-run and updates missing resolvedAt using updatedAt || createdAt", async () => {
  const calls = [];
  const fakeModels = ["PremiumEnquiry", "Ticket"].map((name) => ({
    name,
    terminalStatuses: ["RESOLVED", "CLOSED"],
    model: {
      async countDocuments(filter) {
        calls.push({ op: "count", name, filter });
        return 3;
      },
      async updateMany(filter, pipeline) {
        calls.push({ op: "update", name, filter, pipeline });
        return { modifiedCount: 3 };
      },
    },
  }));

  const dryRunResult = await backfillEnquiryResolvedAt({
    dryRun: true,
    connect: async () => {},
    close: async () => {},
    log: () => {},
    models: fakeModels,
  });
  assert.equal(dryRunResult.total, 6);
  assert.deepEqual(dryRunResult.summary, { PremiumEnquiry: 3, Ticket: 3 });

  const applyResult = await backfillEnquiryResolvedAt({
    dryRun: false,
    connect: async () => {},
    close: async () => {},
    log: () => {},
    models: fakeModels,
  });
  assert.equal(applyResult.total, 6);
  const updateCalls = calls.filter((c) => c.op === "update");
  assert.equal(updateCalls.length, 2);
  assert.deepEqual(updateCalls[0].pipeline[0].$set.resolvedAt, {
    $ifNull: ["$updatedAt", "$createdAt"],
  });
});
