import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const {
  getAdminInternships,
  countAdminInternships,
  getAdminInternshipById,
  getAdminInternshipStats,
  ADMIN_REVIEWABLE_STATUSES,
} = await import(
  "../src/modules/admin/internship-list/repositories/internship-list.repository.js"
);

const oid = () => new mongoose.Types.ObjectId();

// Chainable stand-in for a Mongoose query that records how it was built.
const queryRecorder = (result) => {
  const calls = { populate: [], select: null, skip: null, limit: null };
  const q = {
    sort: () => q,
    skip: (n) => ((calls.skip = n), q),
    limit: (n) => ((calls.limit = n), q),
    populate: (arg) => (calls.populate.push(arg), q),
    select: (fields) => ((calls.select = fields), q),
    lean: async () => result,
  };
  return { q, calls };
};

const withStubs = async (stubs, fn) => {
  const originals = stubs.map(([target, name]) => target[name]);
  stubs.forEach(([target, name, stub]) => (target[name] = stub));
  try {
    return await fn();
  } finally {
    stubs.forEach(([target, name], i) => (target[name] = originals[i]));
  }
};

test("admin internship list returns the recruiter, location, plan and deadline the table needs", async () => {
  const id = oid();
  const { q, calls } = queryRecorder([
    { _id: id, title: "Frontend Intern", status: "UNDER_REVIEW" },
  ]);

  const result = await withStubs(
    [
      [Internship, "find", () => q],
      [Application, "aggregate", async () => [{ _id: id, count: 3 }]],
    ],
    () => getAdminInternships({ page: 2, limit: 20 }),
  );

  const selected = calls.select.split(" ");
  for (const field of [
    "internshipId",
    "recruiterId",
    "location",
    "postedByType",
    "applicationDeadline",
    "internshipType",
    "numberOfOpenings",
    "plan",
    "isPaid",
    "title",
    "status",
  ]) {
    assert.ok(selected.includes(field), `"${field}" should be selected`);
  }

  const recruiterPopulate = calls.populate.find((p) => p.path === "recruiterId");
  assert.ok(recruiterPopulate, "recruiterId should be populated");
  assert.match(recruiterPopulate.select, /firstName/);
  assert.match(recruiterPopulate.select, /personalEmail/);
  assert.match(recruiterPopulate.select, /contactNumber/);

  assert.equal(calls.skip, 20);
  assert.equal(calls.limit, 20);
  assert.equal(result[0].applicationCount, 3);
});

test("admin internship list returns an empty page without counting applications", async () => {
  const { q } = queryRecorder([]);
  let aggregateCalled = false;

  const result = await withStubs(
    [
      [Internship, "find", () => q],
      [
        Application,
        "aggregate",
        async () => {
          aggregateCalled = true;
          return [];
        },
      ],
    ],
    () => getAdminInternships({}),
  );

  assert.deepEqual(result, []);
  assert.equal(aggregateCalled, false);
});

// Captures the filter an admin query is built with.
const capturedFind = (result = []) => {
  const seen = { query: null };
  const { q } = queryRecorder(result);
  return { seen, find: (query) => ((seen.query = query), q) };
};

test("admin list includes internships that are not live yet (under review)", async () => {
  const { seen, find } = capturedFind([]);

  await withStubs([[Internship, "find", find]], () => getAdminInternships({}));

  assert.equal(seen.query.isActive, undefined, "must not filter on isActive");
  assert.ok(seen.query.status.$in.includes("UNDER_REVIEW"));
  assert.ok(seen.query.status.$in.includes("PUBLISHED"));
  assert.ok(seen.query.status.$in.includes("CLOSED"));
  assert.deepEqual(seen.query.postedByType, { $ne: "MANAGED_BY_HIRESHALA" });
});

test("admin list keeps drafts and unpaid posts out unless asked for them", async () => {
  assert.equal(ADMIN_REVIEWABLE_STATUSES.includes("DRAFT"), false);
  assert.equal(ADMIN_REVIEWABLE_STATUSES.includes("PENDING_PAYMENT"), false);

  const { seen, find } = capturedFind([]);
  await withStubs([[Internship, "find", find]], () =>
    getAdminInternships({ status: "DRAFT" }),
  );

  assert.equal(seen.query.status, "DRAFT", "an explicit status filter wins");
});

test("admin count uses the same filter as the list", async () => {
  let countQuery = null;

  await withStubs(
    [[Internship, "countDocuments", async (query) => ((countQuery = query), 0)]],
    () => countAdminInternships({ workMode: "REMOTE" }),
  );

  assert.equal(countQuery.isActive, undefined);
  assert.ok(countQuery.status.$in.includes("UNDER_REVIEW"));
  assert.equal(countQuery.$or[0].workModes, "REMOTE");
  assert.equal(countQuery.$or[1].workMode.test("ONSITE, REMOTE"), true);
});

test("admin can open and update an internship that is not live yet", async () => {
  let filter = null;
  const { q } = queryRecorder({ _id: "i1", status: "UNDER_REVIEW", isActive: false });

  const found = await withStubs(
    [[Internship, "findOne", (query) => ((filter = query), q)]],
    () => getAdminInternshipById("i1"),
  );

  assert.equal(filter._id, "i1");
  assert.equal(filter.isActive, undefined, "must not require isActive");
  assert.equal(found.status, "UNDER_REVIEW");
});

test("admin internship detail selects internshipId and admin search matches internshipId", async () => {
  const { q: detailQ, calls: detailCalls } = queryRecorder({
    _id: "i1",
    internshipId: "HSPI01",
    status: "PUBLISHED",
  });
  const found = await withStubs(
    [[Internship, "findOne", () => detailQ]],
    () => getAdminInternshipById("i1"),
  );
  assert.ok(detailCalls.select.split(" ").includes("internshipId"));
  assert.equal(found.internshipId, "HSPI01");

  const { seen, find } = capturedFind([]);
  await withStubs(
    [
      [Internship, "find", find],
      [Company, "find", () => ({ select: () => ({ lean: async () => [] }) })],
    ],
    () => getAdminInternships({ search: "HSPI01" }),
  );
  assert.ok(
    seen.query.$or.some((branch) => branch.internshipId instanceof RegExp && branch.internshipId.test("HSPI01")),
  );
});

test("admin stats count under-review internships instead of ignoring them", async () => {
  let pipeline = null;

  const stats = await withStubs(
    [[Internship, "aggregate", async (stages) => ((pipeline = stages), [])]],
    () => getAdminInternshipStats(),
  );

  const match = pipeline[0].$match;
  assert.equal(match.isActive, undefined);
  assert.ok(match.status.$in.includes("UNDER_REVIEW"));
  assert.deepEqual(match.postedByType, { $ne: "MANAGED_BY_HIRESHALA" });
  assert.deepEqual(stats, {
    totalInternships: 0,
    approved: 0,
    pendingReview: 0,
    rejected: 0,
  });
});
