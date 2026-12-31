import test, { mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { findRecruiterPostedJobs } = await import(
  "../src/modules/job/repositories/job.repository.js"
);
const { getRecruiterInternships } = await import(
  "../src/modules/internship/repositories/internship.repository.js"
);

const id = () => new mongoose.Types.ObjectId();

// Mongoose queries are chainable and resolve on .lean(); this stands in for one.
const fakeQuery = (rows) => {
  const calls = { select: null, skip: null, limit: null };
  const query = {
    sort: () => query,
    skip: (value) => {
      calls.skip = value;
      return query;
    },
    limit: (value) => {
      calls.limit = value;
      return query;
    },
    select: (value) => {
      calls.select = value;
      return query;
    },
    populate: () => query,
    lean: async () => rows,
  };
  return { query, calls };
};

afterEach(() => mock.restoreAll());

test("jobs: adds the application count counted per job", async () => {
  const [a, b] = [id(), id()];
  const { query, calls } = fakeQuery([
    { _id: a, title: "A" },
    { _id: b, title: "B" },
  ]);
  mock.method(Job, "find", () => query);
  const aggregate = mock.method(Application, "aggregate", async () => [
    { _id: a, count: 3 },
  ]);

  const jobs = await findRecruiterPostedJobs(id(), { page: 2, limit: 5 });

  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].applicationCount, 3);
  assert.equal(jobs[1].applicationCount, 0);
  assert.equal(jobs[0].title, "A");
  assert.equal(calls.skip, 5);
  assert.equal(calls.limit, 5);
  assert.match(calls.select, /numberOfOpenings/);

  assert.equal(aggregate.mock.callCount(), 1);
  const [pipeline] = aggregate.mock.calls[0].arguments;
  assert.deepEqual(pipeline[0].$match.jobId.$in, [a, b]);
  assert.equal(pipeline[1].$group._id, "$jobId");
});

test("jobs: skips the count query when there are no jobs", async () => {
  const { query } = fakeQuery([]);
  mock.method(Job, "find", () => query);
  const aggregate = mock.method(Application, "aggregate", async () => []);

  const jobs = await findRecruiterPostedJobs(id());

  assert.deepEqual(jobs, []);
  assert.equal(aggregate.mock.callCount(), 0);
});

test("jobs: applies the active status, deadline, work mode and default paging filters", async () => {
  const { query, calls } = fakeQuery([]);
  const find = mock.method(Job, "find", () => query);

  await findRecruiterPostedJobs(id(), { status: "PUBLISHED", workMode: "REMOTE" });

  const [filter] = find.mock.calls[0].arguments;
  assert.deepEqual(filter.status, { $in: ["PUBLISHED", "ACCEPTED", "ACTIVE"] });
  assert.equal(filter.$and[0].$or[0].applicationEndDate, null);
  assert.ok(filter.$and[0].$or[1].applicationEndDate.$gte instanceof Date);
  assert.equal(filter.$and[1].$or[0].workModes, "REMOTE");
  assert.equal(filter.$and[1].$or[1].workMode.test("REMOTE, HYBRID"), true);
  assert.equal(calls.skip, 0);
  assert.equal(calls.limit, 10);
});

test("jobs: filters CLOSED and EXPIRED listings by status or past applicationEndDate", async () => {
  const { query } = fakeQuery([]);
  const find = mock.method(Job, "find", () => query);

  await findRecruiterPostedJobs(id(), { status: "CLOSED" });

  const [filter] = find.mock.calls[0].arguments;
  assert.deepEqual(filter.$or[0], { status: { $in: ["CLOSED", "EXPIRED"] } });
  assert.ok(filter.$or[1].applicationEndDate.$lt instanceof Date);
});

test("jobs: searches by text when a search term is given", async () => {
  const { query } = fakeQuery([]);
  const find = mock.method(Job, "find", () => query);

  await findRecruiterPostedJobs(id(), { search: "react" });

  const [filter] = find.mock.calls[0].arguments;
  assert.deepEqual(filter.$text, { $search: "react" });
  assert.ok(Array.isArray(filter.status.$in));
});

test("internships: adds the application count counted per internship", async () => {
  const [a, b] = [id(), id()];
  const { query, calls } = fakeQuery([
    { _id: a, title: "A" },
    { _id: b, title: "B" },
  ]);
  mock.method(Internship, "find", () => query);
  const aggregate = mock.method(Application, "aggregate", async () => [
    { _id: b, count: 2 },
  ]);

  const rows = await getRecruiterInternships(id(), { page: 3, limit: 4 });

  assert.equal(rows[0].applicationCount, 0);
  assert.equal(rows[1].applicationCount, 2);
  assert.equal(calls.skip, 8);
  assert.equal(calls.limit, 4);
  assert.match(calls.select, /numberOfOpenings/);
  assert.match(calls.select, /views/);

  const [pipeline] = aggregate.mock.calls[0].arguments;
  assert.deepEqual(pipeline[0].$match.internshipId.$in, [a, b]);
  assert.equal(pipeline[1].$group._id, "$internshipId");
});

test("internships: skips the count query when there are none", async () => {
  const { query } = fakeQuery([]);
  mock.method(Internship, "find", () => query);
  const aggregate = mock.method(Application, "aggregate", async () => []);

  const rows = await getRecruiterInternships(id());

  assert.deepEqual(rows, []);
  assert.equal(aggregate.mock.callCount(), 0);
});

test("internships: applies closed status or past applicationDeadline and preserves search $or", async () => {
  const { query } = fakeQuery([]);
  const find = mock.method(Internship, "find", () => query);
  mock.method(Company, "find", () => ({
    select: () => ({ limit: () => ({ lean: async () => [] }) }),
  }));
  const recruiterId = id();

  await getRecruiterInternships(recruiterId, { status: "CLOSED", workMode: "HYBRID" });

  const [filter] = find.mock.calls[0].arguments;
  assert.deepEqual(filter.$and[0].$or[0], { status: { $in: ["CLOSED", "EXPIRED"] } });
  assert.ok(filter.$and[0].$or[1].applicationDeadline.$lt instanceof Date);
  assert.equal(filter.$and[1].$or[0].workModes, "HYBRID");
  assert.equal(filter.$and[1].$or[1].workMode.test("REMOTE, HYBRID"), true);
  assert.equal(filter.recruiterId, recruiterId);

  await getRecruiterInternships(recruiterId, { status: "ACTIVE", search: "node" });
  const [activeSearchFilter] = find.mock.calls[1].arguments;
  assert.deepEqual(activeSearchFilter.status, { $in: ["PUBLISHED", "ACCEPTED", "ACTIVE"] });
  assert.ok(Array.isArray(activeSearchFilter.$or));
  assert.ok(Array.isArray(activeSearchFilter.$and));
  assert.equal(activeSearchFilter.$and[0].$or[0].applicationDeadline, null);
  assert.ok(activeSearchFilter.$and[0].$or[1].applicationDeadline.$gte instanceof Date);
});
