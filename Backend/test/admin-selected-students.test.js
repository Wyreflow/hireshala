import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);

const {
  buildFilterOptions,
  computeStats,
  getCompensation,
  getJoiningStatus,
  getSelectionDate,
  getSelectionType,
  mapSelection,
  matchesSelectionFilters,
  toIsoDate,
} = await import("../src/modules/admin/selected-students/selected-students.utils.js");
const { SELECTION_TYPE, JOINING_STATUS, SELECTION_STATUSES } = await import(
  "../src/modules/admin/selected-students/selected-students.constants.js"
);
const { getSelectedStudentsService } = await import(
  "../src/modules/admin/selected-students/selected-students.service.js"
);

const oid = "507f1f77bcf86cd799439011";

const withModelStubs = async (applications, fn) => {
  const originalApplicationFind = Application.find;
  const originalCandidateFind = Candidate.find;
  const calls = { applicationFilter: null, candidateFilter: null };

  const query = (result) => {
    const q = {
      populate: () => q,
      select: () => q,
      sort: () => q,
      lean: async () => result,
    };
    return q;
  };

  Application.find = (filter) => {
    calls.applicationFilter = filter;
    return query(applications);
  };
  Candidate.find = (filter) => {
    calls.candidateFilter = filter;
    return query([]);
  };

  try {
    return await fn(calls);
  } finally {
    Application.find = originalApplicationFind;
    Candidate.find = originalCandidateFind;
  }
};

const selectedApplication = (index, overrides = {}) => ({
  _id: `app-${index}`,
  applicationType: "JOB",
  candidateId: { _id: `${oid}${index}`, email: `student${index}@example.com` },
  status: "SELECTED",
  statusHistory: [{ status: "SELECTED", changedAt: new Date("2026-10-28T00:00:00Z") }],
  jobId: {
    title: `Role ${index}`,
    location: { city: "Bhopal" },
    workMode: "HYBRID",
    package: { maxCTC: 420000 },
    companyId: { organizationName: "Acme" },
    recruiterId: { firstName: "Priya", lastName: "Mehta" },
  },
  ...overrides,
});

test("selection date comes from the first selection status event", () => {
  const date = getSelectionDate({
    statusHistory: [
      { status: "APPLIED", changedAt: new Date("2026-01-01T00:00:00Z") },
      { status: "SELECTED", changedAt: new Date("2026-02-03T00:00:00Z") },
      { status: "JOINED", changedAt: new Date("2026-03-01T00:00:00Z") },
    ],
  });
  assert.equal(date.toISOString().slice(0, 10), "2026-02-03");
});

test("selection dates and calendar stats use the India business timezone", () => {
  const now = new Date("2026-12-01T20:00:00Z");
  const lateUtcSelectionDate = toIsoDate(new Date("2026-12-01T20:00:00Z"));
  const rows = [
    { studentId: "HS1", selectionDate: lateUtcSelectionDate },
    { studentId: "HS2", selectionDate: "2026-12-01" },
  ];

  assert.equal(lateUtcSelectionDate, "2026-12-02");
  assert.equal(computeStats(rows, "all", now).todayUnique, 1);
});

test("selection type distinguishes internships, jobs and premium opportunities", () => {
  assert.equal(getSelectionType({ internshipId: {} }), SELECTION_TYPE.INTERNSHIP);
  assert.equal(getSelectionType({ jobId: {} }), SELECTION_TYPE.JOB);
  assert.equal(
    getSelectionType({ jobId: { isManaged: true } }),
    SELECTION_TYPE.PREMIUM
  );
  assert.equal(
    getSelectionType({ internshipId: { postingPlan: "PREMIUM" } }),
    SELECTION_TYPE.PREMIUM
  );
});

test("compensation is derived from the opportunity, never mocked", () => {
  const stipend = getCompensation({ stipend: { min: 12000, max: 18000 } }, "INTERNSHIP");
  assert.equal(stipend.compensationType, "Monthly stipend");
  assert.equal(stipend.compensationAmount, 18000);
  assert.equal(stipend.annualCtc, 216000);
  assert.match(stipend.offeredCompensation, /18,000/);

  const ctc = getCompensation(
    { package: { minCTC: 400000, maxCTC: 600000 } },
    "JOB"
  );
  assert.equal(ctc.compensationType, "Annual CTC");
  assert.equal(ctc.compensationAmount, 600000);
  assert.equal(ctc.annualCtc, 600000);

  assert.equal(getCompensation({}, "JOB").offeredCompensation, "Not disclosed");
});

test("application statuses map to joining statuses", () => {
  assert.equal(getJoiningStatus("SELECTED"), JOINING_STATUS.SELECTED);
  assert.equal(getJoiningStatus("OFFER_ACCEPTED"), JOINING_STATUS.OFFER_RECEIVED);
  assert.equal(getJoiningStatus("JOINED"), JOINING_STATUS.JOINED);
  assert.equal(getJoiningStatus("NOT_JOINED"), JOINING_STATUS.DECLINED);
});

test("mapped selection carries live identity, employer and recruiter data", () => {
  const application = {
    _id: "app1",
    applicationType: "JOB",
    candidateId: { _id: oid, email: "student@example.com" },
    status: "SELECTED",
    statusHistory: [{ status: "SELECTED", changedAt: new Date("2026-10-28T00:00:00Z") }],
    jobId: {
      title: "Frontend Engineer",
      department: "Engineering",
      location: { city: "Bhopal" },
      workMode: "HYBRID",
      package: { maxCTC: 420000 },
      companyId: { organizationName: "Acme" },
      recruiterId: { firstName: "Priya", lastName: "Mehta" },
    },
  };
  const row = mapSelection(application, {
    [oid]: { firstName: "Aarav", lastName: "Sharma", personal: { contactNumber: "9876543210" } },
  });

  assert.equal(row.studentName, "Aarav Sharma");
  assert.equal(row.studentId, `HS${oid.slice(-6)}`);
  assert.equal(row.companyName, "Acme");
  assert.equal(row.recruiterName, "Priya Mehta");
  assert.equal(row.role, "Frontend Engineer");
  assert.equal(row.selectionDate, "2026-10-28");
  assert.equal(row.workMode, "Hybrid");
  assert.equal(row.joiningStatus, "Selected");
  assert.equal(row.annualCtc, 420000);
});

test("stats use the current date and unique students", () => {
  const now = new Date("2026-12-02T10:00:00Z");
  const rows = [
    {
      studentId: "HS1",
      selectionType: SELECTION_TYPE.INTERNSHIP,
      selectionDate: "2026-12-02",
      compensationAmount: 10000,
      compensationType: "Monthly stipend",
      annualCtc: 120000,
    },
    {
      studentId: "HS1",
      selectionType: SELECTION_TYPE.INTERNSHIP,
      selectionDate: "2026-12-02",
      compensationAmount: 20000,
      compensationType: "Monthly stipend",
      annualCtc: 240000,
    },
    {
      studentId: "HS2",
      selectionType: SELECTION_TYPE.JOB,
      selectionDate: "2026-11-01",
      compensationAmount: 500000,
      compensationType: "Annual CTC",
      annualCtc: 500000,
    },
  ];

  const all = computeStats(rows, "all", now);
  assert.equal(all.totalUnique, 2);
  assert.equal(all.todayUnique, 1);
  assert.equal(all.monthUnique, 1);
  assert.equal(all.yearUnique, 2);
  assert.equal(all.avgOfferedAmount, 286667);
  assert.equal(all.avgOffersCount, 3);
  assert.equal(all.avgOfferedBasis, "annualized");

  const internships = computeStats(rows, SELECTION_TYPE.INTERNSHIP, now);
  assert.equal(internships.totalUnique, 1);
  assert.equal(internships.avgOfferedAmount, 15000);
  assert.equal(internships.avgOfferedBasis, "stipend");
});

test("stats count rows with missing student IDs by their distinct row IDs", () => {
  const rows = [
    { id: "selection-1", candidateId: "student-1", selectionDate: "2026-12-02" },
    { id: "selection-2", candidateId: "student-1", selectionDate: "2026-12-02" },
    { id: "selection-3", candidateId: "student-2", selectionDate: "2026-12-02" },
  ];

  assert.equal(computeStats(rows, "all", new Date("2026-12-02T10:00:00Z")).totalUnique, 2);
});

test("filters and distinct option lists are derived from live rows", () => {
  const rows = [
    {
      studentName: "Aarav Sharma",
      studentId: "HS000001",
      mobileNo: "9876543210",
      email: "aarav@example.com",
      companyName: "Acme",
      role: "Engineer",
      recruiterName: "Priya Mehta",
      location: "Bhopal",
      workMode: "Hybrid",
      joiningStatus: "Selected",
      selectionDate: "2026-10-28",
    },
  ];

  assert.equal(matchesSelectionFilters(rows[0], { search: "aarav" }), true);
  assert.equal(matchesSelectionFilters(rows[0], { company: "Other" }), false);
  assert.equal(matchesSelectionFilters(rows[0], { dateFrom: "2026-11-01" }), false);
  assert.deepEqual(buildFilterOptions(rows), {
    companies: ["Acme"],
    locations: ["Bhopal"],
    workModes: ["Hybrid"],
    joiningStatuses: ["Selected"],
    recruiters: ["Priya Mehta"],
  });
});

test("service queries only selected applications and returns live rows, stats and filters", async () => {
  const applications = [selectedApplication(1), selectedApplication(2)];
  await withModelStubs(applications, async (calls) => {
    const result = await getSelectedStudentsService({ page: 1, limit: 10 });
    assert.deepEqual(calls.applicationFilter.status, { $in: SELECTION_STATUSES });
    assert.equal(result.selections.length, 2);
    assert.equal(result.selections[0].studentName, "student1@example.com");
    assert.equal(result.selections[0].companyName, "Acme");
    assert.equal(result.pagination.total, 2);
    assert.equal(result.pagination.uniqueStudents, 2);
    assert.deepEqual(result.filters.companies, ["Acme"]);
    assert.equal(result.stats.totalUnique, 2);
  });
});

test("service applies search filters and exports every matching row", async () => {
  const applications = [
    selectedApplication(1),
    selectedApplication(2, { jobId: { ...selectedApplication(2).jobId, title: "Other Role" } }),
  ];
  await withModelStubs(applications, async () => {
    const paged = await getSelectedStudentsService({ search: "role 1", page: 1, limit: 1 });
    assert.equal(paged.pagination.total, 1);
    assert.equal(paged.selections.length, 1);
    assert.equal(paged.selections[0].role, "Role 1");

    const exported = await getSelectedStudentsService({ page: 1, limit: 1, all: "true" });
    assert.equal(exported.selections.length, 2);
    assert.equal(exported.pagination.totalPages, 1);
  });
});
