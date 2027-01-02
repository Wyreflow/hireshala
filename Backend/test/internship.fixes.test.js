import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Internship, {
  INTERNSHIP_STATUS,
} from "../src/modules/internship/models/internship.model.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import Company from "../src/modules/company/models/company.model.js";
import Application from "../src/modules/application/models/application.model.js";
import PricingModel from "../src/modules/admin/content-management/models/pricing-model.model.js";
import OpportunityView from "../src/modules/analytics/models/opportunity-view.model.js";
import Job from "../src/modules/job/models/job.model.js";
import env from "../src/config/env.config.js";
import {
  createInternshipSchema,
  updateInternshipSchema,
  publicInternshipQuerySchema,
  recruiterInternshipQuerySchema,
  validateInternshipParams,
  validateRecruiterInternshipQuery,
} from "../src/modules/internship/validations/internship.validation.js";
import { normalizeInternshipDeadline } from "../src/modules/internship/utils/internship.utils.js";
import {
  createInternshipService,
  updateInternshipService,
  deleteInternshipService,
  getPublicInternshipByIdService,
  getRecruiterInternshipsService,
  getInternshipDashboardStatsService,
} from "../src/modules/internship/services/internship.service.js";

const oid = () => new mongoose.Types.ObjectId();
const future = () => new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const chain = (result) => {
  const q = { calls: {} };
  for (const m of ["sort", "skip", "limit", "select", "populate"]) {
    q[m] = (...a) => ((q.calls[m] = a), q);
  }
  q.lean = async () => result;
  q.then = (res, rej) => Promise.resolve(result).then(res, rej);
  return q;
};

const full = (extra = {}) => ({
  title: "Backend Intern", workMode: "remote", numberOfOpenings: 2,
  internshipDuration: "3 months", department: "Engineering", category: "Software",
  location: "Pune", applicationDeadline: future(), aboutRole: "About the role",
  rolesAndResponsibilities: "Roles", requirements: "Reqs", eligibility: "Any",
  skills: ["Node.js"], internshipType: "Paid", stipend: { min: 1000, max: 5000 },
  status: "UNDER_REVIEW", ...extra,
});

/* ---------------------------- H1 protected fields --------------------------- */
test("H1: create/update strip ownership and protected fields", () => {
  const evil = { companyId: String(oid()), recruiterId: String(oid()), views: 99999,
    applicationCount: 500, isActive: false, postedByType: "MANAGED_BY_HIRESHALA",
    publishedAt: "2020-01-01" };
  const c = createInternshipSchema.safeParse(full(evil));
  assert.ok(c.success);
  for (const k of Object.keys(evil)) assert.equal(k in c.data, false, `create kept ${k}`);
  const u = updateInternshipSchema.safeParse({ title: "New title", ...evil });
  assert.ok(u.success);
  assert.deepEqual(Object.keys(u.data), ["title"]);
  assert.equal(updateInternshipSchema.safeParse({ ...evil }).success, false); // nothing left to update
});

test("H1: service forces server-side values on create and test auto-publish is non-production only", async () => {
  let saved;
  const origCreate = Internship.create, origFind = Recruiter.findOne, origCount = Internship.countDocuments, origJobCount = Job.countDocuments, origPricing = PricingModel.findOne, origIntFind = Internship.find;
  const originalNodeEnv = env.NODE_ENV;
  const originalAutoPublish = env.AUTO_PUBLISH_INTERNSHIPS;
  Internship.create = async (d) => ((saved = d), d);
  Internship.find = () => chain([]);
  Internship.countDocuments = async () => 0;
  Job.countDocuments = async () => 0;
  PricingModel.findOne = () => ({
    select: () => ({ lean: async () => ({ isActive: true }) }),
    lean: async () => ({ isActive: true }),
  });
  const counterModel = mongoose.models.InternshipCounter;
  const origCounterUpdate = counterModel?.updateOne;
  const origCounterFau = counterModel?.findOneAndUpdate;
  if (counterModel) {
    counterModel.updateOne = async () => ({ acknowledged: true });
    counterModel.findOneAndUpdate = async () => ({ seq: 1, sequence: 1 });
  }
  const rid = oid(), cid = oid();
  const completeRecruiter = {
    _id: rid,
    firstName: "Asha",
    lastName: "Verma",
    companyName: "Acme Corp",
    personalEmail: "asha@acme.com",
    contactNumber: "9876543210",
    whatsappNumber: "9876543210",
    designation: "HR",
    workLocation: "Pune",
  };
  const completeCompany = {
    _id: cid,
    companyName: "Acme Corp",
    officialEmail: "hr@acme.com",
    companyEmail: "hr@acme.com",
    contactNumber: "9876543210",
    industry: "Software",
    companySize: "11-50",
    headquartersLocation: "Pune",
    fullAddress: "Pune, MH",
  };
  Recruiter.findOne = () => ({ select: async () => completeRecruiter });
  try {
    env.NODE_ENV = "development";
    env.AUTO_PUBLISH_INTERNSHIPS = false;
    await createInternshipService({ ...full(), views: 9, isActive: false },
      { id: "u1", role: "recruiter" }, completeCompany);

    assert.equal(saved.isActive, false);
    assert.equal(saved.status, "UNDER_REVIEW");

    Recruiter.findOne = () => ({ select: async () => ({ ...completeRecruiter, isManagedHiringHr: true }) });
    await createInternshipService({ ...full(), views: 9, isActive: false },
      { id: "u1", role: "recruiter" }, completeCompany);
    assert.equal(saved.status, "PUBLISHED");
    assert.ok(saved.publishedAt instanceof Date);

    Recruiter.findOne = () => ({ select: async () => completeRecruiter });
    env.NODE_ENV = "production";
    await createInternshipService({ ...full(), views: 9, isActive: false },
      { id: "u1", role: "recruiter" }, completeCompany);
  } finally {
    Internship.create = origCreate;
    Recruiter.findOne = origFind;
    Internship.find = origIntFind;
    Internship.countDocuments = origCount;
    Job.countDocuments = origJobCount;
    PricingModel.findOne = origPricing;
    if (counterModel) {
      counterModel.updateOne = origCounterUpdate;
      counterModel.findOneAndUpdate = origCounterFau;
    }
    env.NODE_ENV = originalNodeEnv;
    env.AUTO_PUBLISH_INTERNSHIPS = originalAutoPublish;
  }
  assert.equal(String(saved.recruiterId), String(rid));
  assert.equal(String(saved.companyId), String(cid));
  assert.equal(saved.views, 0); assert.equal(saved.plan, "FREE");
  assert.equal(saved.isActive, false); assert.equal(saved.status, "UNDER_REVIEW");
  assert.equal(saved.postedByType, "POSTED_DIRECTLY_BY_COMPANY");
});

/* ------------------------------ H2 public data ------------------------------ */
test("H2: public list and detail never populate or select the recruiter", async () => {
  const origFind = Internship.find, origOne = Internship.findOne, origUpdate = Internship.updateOne, origCount = Internship.countDocuments;
  const q = chain([]);
  Internship.find = () => q; Internship.countDocuments = async () => 0;
  const { getPublicInternships } = await import("../src/modules/internship/services/internship.service.js");
  await getPublicInternships({ page: 1, limit: 10 });
  assert.ok(!q.calls.select[0].split(" ").includes("recruiterId"));
  assert.ok(q.calls.select[0].includes("internshipDuration") && q.calls.select[0].includes("skills")); // M1
  const pop = JSON.stringify(q.calls.populate);
  assert.ok(!pop.includes("recruiterId"));
  assert.ok(pop.includes("companyDescription"));
  const dq = chain({ _id: oid() });
  Internship.findOne = () => dq; Internship.updateOne = () => Promise.resolve();
  await getPublicInternshipByIdService(String(oid()));
  assert.ok(!dq.calls.select[0].split(/\s+/).includes("recruiterId"));
  Internship.find = origFind; Internship.findOne = origOne; Internship.updateOne = origUpdate; Internship.countDocuments = origCount;
});

/* -------------------------------- H3 drafts --------------------------------- */
test("H3: a partial draft is valid; a draft without title gives a clean 400", () => {
  const d = createInternshipSchema.safeParse({ title: "Only a title" });
  assert.ok(d.success);
  const doc = new Internship({ ...d.data, companyId: oid(), recruiterId: oid() });
  assert.equal(doc.validateSync(), undefined);
  assert.equal(createInternshipSchema.safeParse({}).success, false);
  const sub = new Internship({ title: "x", status: "UNDER_REVIEW", companyId: oid(), recruiterId: oid() });
  assert.ok(sub.validateSync().errors.workMode);
});

test("internship duration accepts 100 characters and rejects 101 for create/update drafts and publishes", async () => {
  const cases = [
    ["draft create", (internshipDuration) => createInternshipSchema.safeParse({
      title: "Backend Intern",
      status: INTERNSHIP_STATUS.DRAFT,
      internshipDuration,
    })],
    ["publish create", (internshipDuration) => createInternshipSchema.safeParse(
      full({ status: INTERNSHIP_STATUS.PUBLISHED, internshipDuration }),
    )],
    ["draft update", (internshipDuration) => updateInternshipSchema.safeParse({
      status: INTERNSHIP_STATUS.DRAFT,
      internshipDuration,
    })],
    ["publish update", (internshipDuration) => updateInternshipSchema.safeParse({
      status: INTERNSHIP_STATUS.PUBLISHED,
      internshipDuration,
    })],
  ];

  for (const [label, parse] of cases) {
    assert.equal(parse("x".repeat(100)).success, true, `${label} should accept 100 characters`);
    assert.equal(parse("x".repeat(101)).success, false, `${label} should reject 101 characters`);
  }

  for (const [internshipDuration, shouldPass] of [["x".repeat(100), true], ["x".repeat(101), false]]) {
    const internship = new Internship({
      title: "Backend Intern",
      companyId: oid(),
      recruiterId: oid(),
      status: INTERNSHIP_STATUS.DRAFT,
      internshipDuration,
    });
    const validationError = await internship.validate().then(() => undefined, (error) => error);
    assert.equal(Boolean(validationError?.errors?.internshipDuration), !shouldPass);
  }
});

/* ------------------------------ H4 status rules ----------------------------- */
const fakeDoc = (props) => {
  const d = { ...props, set(f) { Object.assign(this, f); }, async save() { return this; } };
  return d;
};
const patchUpdateEnv = (doc, rid) => {
  const o = [Recruiter.findOne, Internship.findById, Internship.countDocuments, Job.countDocuments, PricingModel.findOne];
  Recruiter.findOne = () => ({ select: async () => ({ _id: rid }) });
  Internship.findById = async () => doc;
  Internship.countDocuments = async () => 0;
  Job.countDocuments = async () => 0;
  PricingModel.findOne = () => ({
    select: () => ({ lean: async () => ({ isActive: true }) }),
    lean: async () => ({ isActive: true }),
  });
  const counterModel = mongoose.models.InternshipCounter;
  const origCounterUpdate = counterModel?.updateOne;
  const origCounterFau = counterModel?.findOneAndUpdate;
  if (counterModel) {
    counterModel.updateOne = async () => ({ acknowledged: true });
    counterModel.findOneAndUpdate = async () => ({ seq: 1, sequence: 1 });
  }
  return () => { [Recruiter.findOne, Internship.findById, Internship.countDocuments, Job.countDocuments, PricingModel.findOne] = o; };
};

test("H4: recruiter cannot set CLOSED / ON_HOLD / PUBLISHED / REJECTED", async () => {
  const rid = oid();
  for (const status of ["CLOSED", "ON_HOLD", "PUBLISHED", "REJECTED"]) {
    const restore = patchUpdateEnv(fakeDoc({ recruiterId: rid, status: "DRAFT" }), rid);
    try {
      await assert.rejects(updateInternshipService("i", { status }, "u"), (e) => e.statusCode === 403 && e.code === "INTERNSHIP_STATUS_NOT_ALLOWED");
    } finally { restore(); }
  }
});

test("H4: DRAFT -> UNDER_REVIEW with missing fields gives 400 (model validation)", async () => {
  const rid = oid();
  const real = new Internship({ title: "x", status: "DRAFT", companyId: oid(), recruiterId: rid });
  const restore = patchUpdateEnv(real, rid);
  try {
    await assert.rejects(updateInternshipService("i", { status: "UNDER_REVIEW" }, "u"),
      (e) => e.statusCode === 400 && e.code === "VALIDATION_ERROR" && e.errors.some((x) => x.field === "workMode"));
  } finally { restore(); }
});

test("H4: published listing cannot be edited; non-owner gets 403", async () => {
  const rid = oid();
  let restore = patchUpdateEnv(fakeDoc({ recruiterId: rid, status: "PUBLISHED" }), rid);
  try { await assert.rejects(updateInternshipService("i", { title: "abc" }, "u"), (e) => e.statusCode === 400 && e.code === "INTERNSHIP_NOT_EDITABLE"); } finally { restore(); }
  restore = patchUpdateEnv(fakeDoc({ recruiterId: oid(), status: "DRAFT" }), rid);
  try { await assert.rejects(updateInternshipService("i", { title: "abc" }, "u"), (e) => e.statusCode === 403 && e.code === "INTERNSHIP_NOT_OWNER"); } finally { restore(); }
});

/* --------------------------------- M2 errors -------------------------------- */
test("M2/M12: validation errors are in `errors`, with a proper code", () => {
  let err;
  validateInternshipParams({ params: { id: "bad" } }, {}, (e) => (err = e));
  assert.equal(err.statusCode, 400);
  assert.equal(err.code, "VALIDATION_ERROR");
  assert.deepEqual(err.errors, [{ field: "id", message: "Invalid Object Id" }]);
});

/* ------------------------------ M3/M4 deadline ------------------------------ */
test("M3: past deadline rejected on create and update", () => {
  assert.equal(createInternshipSchema.safeParse(full({ applicationDeadline: "2020-01-01" })).success, false);
  assert.equal(updateInternshipSchema.safeParse({ applicationDeadline: "2020-01-01" }).success, false);
  assert.equal(updateInternshipSchema.safeParse({ applicationDeadline: future() }).success, true);
});

test("M4: date-only deadline means end of that day in India time", () => {
  const end = new Date("2026-11-05T18:29:59.999Z").getTime(); // 23:59:59.999 IST on 5 Nov
  assert.equal(normalizeInternshipDeadline("2026-11-05").getTime(), end);
  assert.equal(normalizeInternshipDeadline(new Date("2026-11-05T00:00:00.000Z")).getTime(), end);
  assert.equal(normalizeInternshipDeadline(new Date("2026-11-04T18:30:00.000Z")).getTime(), end);
  const withTime = new Date("2026-11-05T10:15:00.000Z");
  assert.equal(normalizeInternshipDeadline(withTime).getTime(), withTime.getTime());
});

/* ------------------------------ M5 count filter ----------------------------- */
test("M5: recruiter count uses the same workMode filter as the list", async () => {
  const filters = [];
  const o = [Recruiter.findOne, Internship.find, Internship.countDocuments];
  Recruiter.findOne = () => ({ select: async () => ({ _id: oid() }) });
  Internship.find = (f) => (filters.push(f), chain([]));
  Internship.countDocuments = async (f) => (filters.push(f), 0);
  try { await getRecruiterInternshipsService("u", { workMode: "REMOTE", page: 1, limit: 10 }); }
  finally { [Recruiter.findOne, Internship.find, Internship.countDocuments] = o; }
  assert.equal(filters[0].$or[0].workModes, "REMOTE");
  assert.equal(filters[0].$or[1].workMode.test("ONSITE, REMOTE"), true);
  assert.equal(filters[1].$or[0].workModes, "REMOTE");
  assert.equal(filters[1].$or[1].workMode.test("ONSITE, REMOTE"), true);
  assert.ok(!("isActive" in filters[0])); // M10
});

/* ---------------------------------- M6, M11 --------------------------------- */
const patchDeleteEnv = ({ doc, apps = 0, recruiterId }) => {
  const o = [Recruiter.findOne, Recruiter.updateOne, Internship.findById, Application.countDocuments, Internship.findByIdAndUpdate];
  const calls = { deleted: false, recruiterLookup: false, update: null };
  Recruiter.findOne = () => ({ select: async () => ((calls.recruiterLookup = true), { _id: recruiterId }) });
  Recruiter.updateOne = async () => ({ modifiedCount: 1 });
  Internship.findById = async () => doc;
  Application.countDocuments = async () => apps;
  Internship.findByIdAndUpdate = async (_id, update) => ((calls.deleted = true), (calls.update = update), { ...doc, ...update.$set });
  return { calls, restore: () => ([Recruiter.findOne, Recruiter.updateOne, Internship.findById, Application.countDocuments, Internship.findByIdAndUpdate] = o) };
};

test("M6: admin can delete without a recruiter profile", async () => {
  const { calls, restore } = patchDeleteEnv({ doc: { _id: oid(), recruiterId: oid() } });
  try { await deleteInternshipService("i", { id: "a", role: "admin" }); } finally { restore(); }
  assert.ok(calls.deleted && !calls.recruiterLookup);
  assert.equal(calls.update.$set.deletedByRole, "ADMIN");
  assert.equal(calls.update.$set.status, INTERNSHIP_STATUS.DELETED);
});

test("M11: listing with applications is soft-deleted instead of rejected or hard-deleted", async () => {
  const rid = oid();
  const { calls, restore } = patchDeleteEnv({ doc: { _id: oid(), recruiterId: rid }, apps: 3, recruiterId: rid });
  try { await deleteInternshipService("i", { id: "u", role: "recruiter" }); } finally { restore(); }
  assert.equal(calls.deleted, true);
  assert.equal(calls.update.$set.status, INTERNSHIP_STATUS.DELETED);
  assert.equal(calls.update.$set.isDeleted, true);
  assert.equal(calls.update.$set.deletedByRole, "RECRUITER");
});

test("delete: other recruiter's listing is 403, owner can delete", async () => {
  const rid = oid();
  let env = patchDeleteEnv({ doc: { _id: oid(), recruiterId: oid() }, recruiterId: rid });
  try { await assert.rejects(deleteInternshipService("i", { id: "u", role: "recruiter" }), (e) => e.statusCode === 403); } finally { env.restore(); }
  env = patchDeleteEnv({ doc: { _id: oid(), recruiterId: rid }, recruiterId: rid });
  try { await deleteInternshipService("i", { id: "u", role: "recruiter" }); } finally { env.restore(); }
  assert.ok(env.calls.deleted);
});

/* ---------------------------------- M7 views -------------------------------- */
test("M7: public detail increments views", async () => {
  const o = [Internship.findOne, Internship.updateOne, OpportunityView.updateOne];
  let inc;
  Internship.findOne = () => chain({ _id: oid() });
  Internship.updateOne = (f, u) => ((inc = u), Promise.resolve());
  OpportunityView.updateOne = async () => ({ upsertedCount: 1 });
  try {
    await getPublicInternshipByIdService(String(oid()));
    await new Promise((r) => setTimeout(r, 20));
  } finally { [Internship.findOne, Internship.updateOne, OpportunityView.updateOne] = o; }
  assert.deepEqual(inc, { $inc: { views: 1, uniqueViews: 1 } });
});

/* ---------------------------------- M8 search ------------------------------- */
test("M8: search covers skills and company name, with partial words", async () => {
  let filter;
  const o = [Internship.find, Internship.countDocuments, Company.find];
  Company.find = () => ({ select: () => ({ limit: () => ({ lean: async () => [{ _id: "c1" }] }) }) });
  Internship.find = (f) => ((filter ??= f), chain([]));
  Internship.countDocuments = async () => 0;
  const { getPublicInternships } = await import("../src/modules/internship/services/internship.service.js");
  try { await getPublicInternships({ search: "pyth(", page: 1, limit: 10 }); } finally { [Internship.find, Internship.countDocuments, Company.find] = o; }
  const keys = filter.$or.map((c) => Object.keys(c)[0]);
  assert.ok(keys.includes("skills") && keys.includes("companyId"));
  assert.ok(filter.$or[0].title.test("Python Intern") === false); // "pyth(" is escaped, not a regex
  assert.ok(filter.$or[0].title.test("learn pyth( now"));
  assert.ok(!("$text" in filter));
});

/* ------------------------------- M9 input limits ---------------------------- */
test("M9: upper limits on skills, perks, openings, stipend", () => {
  const bad = [
    full({ skills: Array.from({ length: 21 }, (_, i) => `s${i}`) }),
    full({ perks: Array.from({ length: 21 }, (_, i) => `p${i}`) }),
    full({ numberOfOpenings: 1000000 }),
    full({ stipend: { min: 0, max: 99999999 } }),
  ];
  for (const b of bad) assert.equal(createInternshipSchema.safeParse(b).success, false);
  assert.ok(createInternshipSchema.safeParse(full()).success);
});

/* --------------------------- M10 stats / closed ----------------------------- */
test("M10: stats include closed listings (no isActive filter)", async () => {
  let pipeline;
  const o = [Recruiter.findOne, Internship.aggregate];
  Recruiter.findOne = () => ({ select: async () => ({ _id: oid() }) });
  Internship.aggregate = async (p) => ((pipeline = p), [{ _id: "CLOSED", count: 4 }, { _id: "PUBLISHED", count: 1 }]);
  let r;
  try { r = await getInternshipDashboardStatsService("u"); } finally { [Recruiter.findOne, Internship.aggregate] = o; }
  assert.ok(!("isActive" in pipeline[0].$match));
  assert.equal(r.closedInternships, 4); assert.equal(r.totalListings, 5);
});

/* ------------------------------- L1, L3, L4 --------------------------------- */
test("L1: plan values are normalised; bad value is not accepted from client", () => {
  const doc = new Internship({ postingPlan: "premium" });
  assert.equal(doc.postingPlan, "PREMIUM");
  assert.equal(new Internship({}).postingPlan, "FREE");
  assert.equal(new Internship({ postingPlan: "gold" }).validateSync()?.errors?.postingPlan?.kind, "enum");
});

test("L3: page is capped; list sorts by createdAt then _id", async () => {
  assert.equal(publicInternshipQuerySchema.safeParse({ page: "1e15" }).success, false);
  assert.ok(publicInternshipQuerySchema.safeParse({ page: "10000" }).success);
  const q = chain([]); const o = [Internship.find, Internship.countDocuments];
  Internship.find = () => q; Internship.countDocuments = async () => 0;
  const { getPublicInternships } = await import("../src/modules/internship/services/internship.service.js");
  try { await getPublicInternships({ page: 1, limit: 10 }); } finally { [Internship.find, Internship.countDocuments] = o; }
  assert.deepEqual(q.calls.sort[0], { createdAt: -1, _id: -1 });
});

test("L4: public queries hide listings past their deadline", async () => {
  let f; const o = [Internship.find, Internship.countDocuments];
  Internship.find = (x) => ((f = x), chain([])); Internship.countDocuments = async () => 0;
  const { getPublicInternships } = await import("../src/modules/internship/services/internship.service.js");
  try { await getPublicInternships({ page: 1, limit: 10 }); } finally { [Internship.find, Internship.countDocuments] = o; }
  const deadlineOr = f.$and?.find((c) => Array.isArray(c.$or))?.$or || f.$or || [];
  const hasNullOption = deadlineOr.some((c) => c.applicationDeadline === null);
  const gteClause = deadlineOr.find((c) => c.applicationDeadline?.$gte instanceof Date);
  assert.ok(hasNullOption);
  assert.ok(gteClause?.applicationDeadline?.$gte instanceof Date);
  assert.equal(f.status, INTERNSHIP_STATUS.PUBLISHED);
});

/* ------------------------------ L2 logging ---------------------------------- */
test("L2: expected 4xx answers are not logged as errors", async () => {
  const { default: logger } = await import("../src/config/logger.config.js");
  const orig = logger.error; let logged = 0;
  logger.error = () => { logged++; };
  const o = Internship.findOne;
  Internship.findOne = () => chain(null);
  try { await assert.rejects(getPublicInternshipByIdService(String(oid())), (e) => e.statusCode === 404 && e.code === "INTERNSHIP_NOT_FOUND"); }
  finally { logger.error = orig; Internship.findOne = o; }
  assert.equal(logged, 0);
});

test("recruiter internship query validation accepts all listing statuses and rejects unsupported params with field-level errors", () => {
  for (const status of [
    "published",
    "active",
    "ACCEPTED",
    "draft",
    "under_review",
    "on_hold",
    "closed",
    "expired",
    "rejected",
    "pending_payment",
  ]) {
    const parsed = recruiterInternshipQuerySchema.safeParse({ status });
    assert.equal(parsed.success, true, `Expected ${status} to pass`);
    assert.equal(parsed.data.status, status.toUpperCase());
  }

  let err;
  validateRecruiterInternshipQuery(
    { query: { status: "bogus", badParam: "foo" } },
    {},
    (e) => {
      err = e;
    },
  );
  assert.equal(err.statusCode, 400);
  assert.equal(err.code, "VALIDATION_ERROR");
  assert.ok(err.errors.some((item) => item.field === "status" && item.message.includes("Invalid status")));
  assert.ok(err.errors.some((item) => item.field === "badParam" && item.message.includes("Unsupported query parameter 'badParam'")));
});
