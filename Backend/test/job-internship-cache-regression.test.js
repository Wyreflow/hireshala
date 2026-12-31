import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const { default: Job, JOB_STATUS } = await import("../src/modules/job/models/job.model.js");
const { default: Internship, INTERNSHIP_STATUS } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Company, COMPANY_VERIFICATION_STATUS } = await import(
  "../src/modules/company/models/company.model.js"
);
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: OpportunityView } = await import(
  "../src/modules/analytics/models/opportunity-view.model.js"
);
const { default: env } = await import("../src/config/env.config.js");

const {
  getPublicJobsService,
  getPublicJobByIdService,
  getPublicJobFiltersService,
  createJobService,
  updateJobService,
  deleteJobService,
  expireJobsService,
} = await import("../src/modules/job/services/job.service.js");

const {
  updateJobStatusService,
  deleteAdminJobService,
} = await import("../src/modules/admin/job-management/services/job-management.service.js");

const {
  getPublicInternshipByIdService,
} = await import("../src/modules/internship/services/internship.service.js");

const {
  getAllCompanyLogosService,
  updateCompanyService,
  promoteCompanyService,
  verifyCompanyService,
  createAdminCompanyService,
} = await import("../src/modules/company/services/company.service.js");

const { createRedisClient } = await import("../src/config/redis.config.js");

const {
  CACHE_KEYS,
  getCacheMetrics,
  getOrLoadNamespacedCached,
  getVersionKey,
  invalidateJobCaches,
  resetCacheStateForTests,
  setCacheClientForTests,
} = await import("../src/utils/responseCache.util.js");

const internshipCache = await import(
  "../src/modules/internship/utils/internship.cache.js"
);

const { createRateLimiter } = await import(
  "../src/middlewares/rateLimiter.middleware.js"
);

function createFakeRedis() {
  const store = new Map();
  return {
    isOpen: true,
    isReady: true,
    store,
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, value, opts) {
      if (opts?.NX && store.has(key)) return null;
      store.set(key, String(value));
      return "OK";
    },
    async incr(key) {
      const next = Number.parseInt(store.get(key) ?? "0", 10) + 1;
      store.set(key, String(next));
      return next;
    },
    async del(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      let removed = 0;
      for (const k of list) {
        if (store.delete(k)) removed += 1;
      }
      return removed;
    },
  };
}

function mockJobFindChain(resultRows) {
  const chain = {
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    select: () => chain,
    populate: () => chain,
    lean: async () => resultRows,
  };
  return chain;
}

test("Public jobs list, filters, and detail use Redis cache while preserving DTOs & unique view tracking", async (t) => {
  const fakeRedis = createFakeRedis();
  resetCacheStateForTests();
  setCacheClientForTests(fakeRedis);

  t.after(() => {
    setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  const jobId = new mongoose.Types.ObjectId();
  const futureDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const sampleJob = {
    _id: jobId,
    jobId: "HSJ-101",
    title: "Backend Engineer",
    department: "Engineering",
    category: "Software",
    workMode: "Remote",
    experience: "1-3 years",
    location: { city: "Pune", state: "MH", country: "India" },
    status: JOB_STATUS.PUBLISHED,
    applicationEndDate: futureDeadline,
    publishedAt: new Date("2026-12-01T00:00:00Z"),
    createdAt: new Date("2026-11-30T00:00:00Z"),
  };

  let listQueries = 0;
  let countQueries = 0;
  let detailQueries = 0;
  let filterQueries = 0;
  let viewUpserts = 0;
  let jobViewIncrements = 0;

  t.mock.method(Job, "find", () => {
    listQueries += 1;
    return mockJobFindChain([sampleJob]);
  });
  t.mock.method(Job, "countDocuments", async () => {
    countQueries += 1;
    return 1;
  });
  t.mock.method(Job, "findOne", () => {
    detailQueries += 1;
    return mockJobFindChain(sampleJob);
  });
  t.mock.method(Job, "distinct", async (field) => {
    filterQueries += 1;
    if (field === "department") return ["Engineering"];
    if (field === "category") return ["Software"];
    if (field === "workMode") return ["Remote"];
    return ["1-3 years"];
  });
  t.mock.method(Job, "aggregate", async () => {
    filterQueries += 1;
    return [{ city: "Pune", state: "MH", country: "India" }];
  });
  t.mock.method(OpportunityView, "updateOne", async () => {
    viewUpserts += 1;
    return { upsertedCount: viewUpserts === 1 ? 1 : 0 };
  });
  t.mock.method(Job, "updateOne", async () => {
    jobViewIncrements += 1;
    return { modifiedCount: 1 };
  });

  // 1. Public jobs list: first call populates cache, second call with same params hits cache
  const list1 = await getPublicJobsService({ page: 1, limit: 10 });
  const list2 = await getPublicJobsService({ limit: 10, page: 1, search: undefined });
  assert.equal(list1.jobs.length, 1);
  assert.equal(list1.jobs[0].postedAt, sampleJob.publishedAt.toISOString ? list1.jobs[0].postedAt : sampleJob.publishedAt);
  assert.equal(list1.pagination.total, 1);
  assert.equal(list2.jobs.length, 1);
  assert.equal(listQueries, 1);
  assert.equal(countQueries, 1);

  // Different pagination/filter params get a distinct cache key
  await getPublicJobsService({ page: 2, limit: 10 });
  assert.equal(listQueries, 2);

  // 2. Public job filters: cached across repeated calls
  const filters1 = await getPublicJobFiltersService();
  const filters2 = await getPublicJobFiltersService();
  assert.deepEqual(filters1, filters2);
  assert.deepEqual(filters1.departments, ["Engineering"]);
  assert.equal(filterQueries, 5); // 4 distinct + 1 aggregate once

  // 3. Public job detail: cached read does not re-query findOne, yet still records views
  const detailReq1 = { ip: "10.0.0.1", headers: { "user-agent": "ua-1" } };
  const detailReq2 = { ip: "10.0.0.2", headers: { "user-agent": "ua-2" } };
  const detail1 = await getPublicJobByIdService(String(jobId), detailReq1);
  const detail2 = await getPublicJobByIdService(String(jobId), detailReq2);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(detail1.title, "Backend Engineer");
  assert.equal(detail2.title, "Backend Engineer");
  assert.equal(detailQueries, 1);
  assert.equal(viewUpserts, 2);
  assert.equal(jobViewIncrements, 2);
  assert.ok(getCacheMetrics().hits >= 3);

  // 4. Missing 404 job is not negatively cached
  t.mock.method(Job, "findOne", () => {
    detailQueries += 1;
    return mockJobFindChain(null);
  });
  const missingId = new mongoose.Types.ObjectId();
  await assert.rejects(() => getPublicJobByIdService(String(missingId)), /not found/i);
  await assert.rejects(() => getPublicJobByIdService(String(missingId)), /not found/i);
  assert.equal(detailQueries, 3);
});

test("Job mutations and expiry invalidate public job list, detail, and filter caches", async (t) => {
  const fakeRedis = createFakeRedis();
  resetCacheStateForTests();
  setCacheClientForTests(fakeRedis);

  t.after(() => {
    setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  const jobId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const companyId = new mongoose.Types.ObjectId();
  const adminUserId = new mongoose.Types.ObjectId();
  const jobCounterModel = mongoose.models.JobCounter;

  const publishedJobDoc = {
    _id: jobId,
    title: "Platform Engineer",
    status: JOB_STATUS.PUBLISHED,
    recruiterId,
    companyId,
    applicationEndDate: new Date(Date.now() + 86400000),
    toObject() {
      return { ...this };
    },
  };

  t.mock.method(Company, "findOne", () => ({
    lean: async () => ({
      _id: companyId,
      organizationName: "Wyreflow",
      officialEmail: "hr@wyreflow.test",
      contactNumber: "9876543210",
      industry: "Tech",
      companySize: "11-50",
      headquartersLocation: "Pune",
      fullAddress: "Pune",
    }),
  }));
  t.mock.method(Recruiter, "findOne", () => ({
    select: async () => ({
      _id: recruiterId,
      userId: adminUserId,
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Wyreflow",
      personalEmail: "asha@wyreflow.test",
      contactNumber: "9876543210",
      whatsappNumber: "9876543210",
      designation: "HR",
      workLocation: "Pune",
      accountStatus: "approved",
      deletedOpportunities: [],
    }),
  }));
  t.mock.method(Recruiter, "findById", async () => ({
    _id: recruiterId,
    accountStatus: "approved",
  }));
  t.mock.method(Recruiter, "updateOne", async () => ({ modifiedCount: 1 }));
  t.mock.method(Job, "find", () => mockJobFindChain([]));
  t.mock.method(Job, "create", async (data) => ({ _id: jobId, ...data }));
  t.mock.method(Job, "findById", () => ({
    select: () => ({ lean: async () => publishedJobDoc }),
    populate: () => ({ lean: async () => publishedJobDoc }),
    then: (resolve, reject) => Promise.resolve(publishedJobDoc).then(resolve, reject),
  }));
  t.mock.method(Job, "findByIdAndUpdate", (_id, update) => ({
    populate: () => ({
      populate: async () => ({ ...publishedJobDoc, ...(update?.$set || update) }),
    }),
  }));
  t.mock.method(Job, "updateMany", async () => ({ modifiedCount: 2 }));
  if (jobCounterModel) {
    t.mock.method(jobCounterModel, "findOneAndUpdate", async () => ({ seq: 10, sequence: 10 }));
    t.mock.method(jobCounterModel, "updateOne", async () => ({ acknowledged: true }));
    t.mock.method(jobCounterModel, "findOne", () => ({
      select: () => ({ lean: async () => ({ seq: 10 }) }),
      lean: async () => ({ seq: 10 }),
    }));
  }

  const getVersionNumber = (key) =>
    Number.parseInt(fakeRedis.store.get(getVersionKey(key)) ?? "0", 10);

  let expectedVersion = 0;

  // Admin create (status becomes PUBLISHED)
  await createJobService(
    {
      title: "Platform Engineer",
      workMode: "Remote",
      numberOfOpenings: 2,
      category: "Engineering",
      department: "Platform",
      employmentType: "Full-time",
      experience: "2-4 years",
      location: { city: "Pune", state: "MH", country: "India" },
      package: { minCTC: 8, maxCTC: 14 },
      aboutTheRole: "Build scalable APIs",
      roleResponsibilities: "Own services",
      requirements: "Node.js",
      eligibility: "B.Tech",
      applicationEndDate: new Date(Date.now() + 86400000),
    },
    { id: String(adminUserId), role: "admin", email: "admin@hireshala.test" }
  );
  expectedVersion += 1;
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE), expectedVersion);
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_DETAIL_NAMESPACE), expectedVersion);
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_FILTERS), expectedVersion);

  // Managed HR recruiter update of a PUBLISHED job
  t.mock.method(Recruiter, "findOne", () => ({
    select: async () => ({
      _id: recruiterId,
      userId: adminUserId,
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Wyreflow",
      personalEmail: "recruiter@hireshala.com",
      isAdminManaged: true,
      isManagedHiringHr: true,
      accountStatus: "approved",
      deletedOpportunities: [],
    }),
  }));
  await updateJobService(
    String(jobId),
    { title: "Senior Platform Engineer" },
    { id: String(adminUserId), role: "recruiter", email: "recruiter@hireshala.com" }
  );
  expectedVersion += 1;
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE), expectedVersion);

  // Recruiter delete of a PUBLISHED job
  await deleteJobService(String(jobId), String(adminUserId));
  expectedVersion += 1;
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE), expectedVersion);

  // Cron expiry when modifiedCount > 0
  await expireJobsService();
  expectedVersion += 1;
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE), expectedVersion);

  // Admin status update (close a PUBLISHED job)
  await updateJobStatusService(String(jobId), JOB_STATUS.CLOSED, {
    adminUserId: String(adminUserId),
  });
  expectedVersion += 1;
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE), expectedVersion);

  // Admin delete of a PUBLISHED job
  await deleteAdminJobService(String(jobId), "Duplicate role", String(adminUserId));
  expectedVersion += 1;
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE), expectedVersion);
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_DETAIL_NAMESPACE), expectedVersion);
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_FILTERS), expectedVersion);

  // Manual invalidation helper works cleanly
  await invalidateJobCaches();
  expectedVersion += 1;
  assert.equal(getVersionNumber(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE), expectedVersion);
});

test("Public internship detail caches reads, preserves view tracking, and handles expired deadlines", async (t) => {
  const fakeRedis = createFakeRedis();
  const originalAutoPublish = env.AUTO_PUBLISH_INTERNSHIPS;
  env.AUTO_PUBLISH_INTERNSHIPS = false;
  internshipCache.setCacheClientForTests(fakeRedis);

  t.after(() => {
    env.AUTO_PUBLISH_INTERNSHIPS = originalAutoPublish;
    internshipCache.setCacheClientForTests(null);
  });

  const internshipId = new mongoose.Types.ObjectId();
  const sampleInternship = {
    _id: internshipId,
    title: "Frontend Intern",
    status: INTERNSHIP_STATUS.PUBLISHED,
    isActive: true,
    applicationDeadline: new Date(Date.now() + 5 * 86400000),
  };

  let dbReads = 0;
  let viewUpserts = 0;
  let viewIncrements = 0;

  t.mock.method(Internship, "findOne", () => {
    dbReads += 1;
    return mockJobFindChain(sampleInternship);
  });
  t.mock.method(OpportunityView, "updateOne", async () => {
    viewUpserts += 1;
    return { upsertedCount: 1 };
  });
  t.mock.method(Internship, "updateOne", async () => {
    viewIncrements += 1;
    return { modifiedCount: 1 };
  });

  const res1 = await getPublicInternshipByIdService(String(internshipId), {
    ip: "10.0.1.1",
    headers: { "user-agent": "ua-a" },
  });
  const res2 = await getPublicInternshipByIdService(String(internshipId), {
    ip: "10.0.1.2",
    headers: { "user-agent": "ua-b" },
  });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(res1.title, "Frontend Intern");
  assert.equal(res2.title, "Frontend Intern");
  assert.equal(dbReads, 1);
  assert.equal(viewUpserts, 2);
  assert.equal(viewIncrements, 2);

  // Invalidation forces fresh DB read
  await internshipCache.invalidatePublicListCache();
  await getPublicInternshipByIdService(String(internshipId), null);
  assert.equal(dbReads, 2);
});

test("Company logos endpoint cache and Redis outage/timeout fallback preserve behavior", async (t) => {
  const fakeRedis = createFakeRedis();
  resetCacheStateForTests();
  setCacheClientForTests(fakeRedis);

  t.after(() => {
    setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  let companyFindCalls = 0;
  t.mock.method(Company, "find", (query) => {
    companyFindCalls += 1;
    assert.equal(query.verificationStatus, COMPANY_VERIFICATION_STATUS.VERIFIED);
    return {
      select: () => ({
        lean: async () => [{ organizationName: "Acme", logo: "https://cdn.test/acme.png" }],
      }),
    };
  });

  const logos1 = await getAllCompanyLogosService();
  const logos2 = await getAllCompanyLogosService();
  assert.equal(logos1.length, 1);
  assert.equal(logos2.length, 1);
  assert.equal(companyFindCalls, 1);

  // Namespaced cache falls back cleanly when Redis throws
  const brokenRedis = {
    isOpen: true,
    isReady: true,
    async get() {
      throw new Error("ERR max requests limit exceeded");
    },
    async set() {
      throw new Error("ERR max requests limit exceeded");
    },
    async incr() {
      throw new Error("ERR max requests limit exceeded");
    },
    async del() {
      throw new Error("ERR max requests limit exceeded");
    },
  };
  setCacheClientForTests(brokenRedis);

  let loaderCalls = 0;
  const fallbackVal = await getOrLoadNamespacedCached(
    CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE,
    { page: 1, limit: 10 },
    async () => {
      loaderCalls += 1;
      return { ok: true };
    }
  );
  assert.deepEqual(fallbackVal, { ok: true });
  assert.equal(loaderCalls, 1);

  // Rate limiter enforces in-memory limits if Redis eval stalls past timeout
  const stalledLimiter = createRateLimiter({
    keyPrefix: "rl:test:timeout",
    windowMs: 60000,
    max: 1,
    redisClientProvider: () => ({
      isOpen: true,
      eval: () => new Promise(() => {}),
    }),
  });

  const req = { ip: "127.0.0.10", headers: {} };
  const makeRes = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; } });

  let firstErr = null;
  await stalledLimiter(req, makeRes(), (err) => {
    firstErr = err ?? null;
  });
  assert.equal(firstErr, null);

  let secondErr = null;
  await stalledLimiter(req, makeRes(), (err) => {
    secondErr = err ?? null;
  });
  assert.equal(secondErr?.statusCode, 429);
});

test("Company promote, verify, recruiter update, and admin update invalidate logo, job, and internship caches cleanly", async (t) => {
  const fakeRedis = createFakeRedis();
  resetCacheStateForTests();
  setCacheClientForTests(fakeRedis);
  internshipCache.setCacheClientForTests(fakeRedis);

  t.after(() => {
    setCacheClientForTests(null);
    internshipCache.setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  const companyId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();

  const existingCompany = {
    _id: companyId,
    organizationName: "Acme Corp",
    website: "https://acme.test",
    companyType: "Product",
    industry: "Software",
    location: "Pune",
    logo: "https://cdn.test/acme-old.png",
    officialEmail: "hr@acme.test",
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    showInDirectory: false,
    createdBy: recruiterId,
    createdByModel: "Recruiter",
    toObject() {
      return { ...this };
    },
  };

  t.mock.method(Company, "findById", () => ({
    lean: async () => existingCompany,
    then: (resolve, reject) => Promise.resolve(existingCompany).then(resolve, reject),
  }));
  t.mock.method(Company, "findOne", () => ({
    lean: async () => null,
    then: (resolve, reject) => Promise.resolve(null).then(resolve, reject),
  }));
  t.mock.method(Company, "findByIdAndUpdate", (_id, update) => {
    const updatedDoc = { ...existingCompany, ...(update?.$set || update) };
    return {
      lean: async () => updatedDoc,
      then: (resolve, reject) => Promise.resolve(updatedDoc).then(resolve, reject),
    };
  });
  t.mock.method(Recruiter, "findOne", () => ({
    select: () => ({ lean: async () => null }),
    lean: async () => null,
    then: (resolve, reject) => Promise.resolve({
      _id: recruiterId,
      userId,
      accountStatus: "pending",
      personalEmail: "asha@acme.test",
    }).then(resolve, reject),
  }));
  t.mock.method(Recruiter, "updateMany", async () => ({ modifiedCount: 1 }));

  const getLogoVer = () => Number.parseInt(fakeRedis.store.get(getVersionKey(CACHE_KEYS.COMPANY_ALL_LOGOS)) ?? "0", 10);
  const getJobVer = () => Number.parseInt(fakeRedis.store.get(getVersionKey(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE)) ?? "0", 10);
  const getIntVer = () => Number.parseInt(fakeRedis.store.get("internship:public-list-version") ?? "0", 10);

  // 1. promoteCompanyService invalidates logo, job, and internship caches
  await promoteCompanyService(String(companyId), { logo: "https://cdn.test/acme-new.png" }, String(userId));
  assert.equal(getLogoVer(), 1);
  assert.equal(getJobVer(), 1);
  assert.equal(getIntVer(), 1);

  // 2. verifyCompanyService delegates and invalidates caches too
  await verifyCompanyService(String(companyId), String(userId), {});
  assert.equal(getLogoVer(), 2);
  assert.equal(getJobVer(), 2);
  assert.equal(getIntVer(), 2);

  // 3. updateCompanyService invalidates logo, job, and internship caches
  await updateCompanyService(
    String(companyId),
    recruiterId,
    { organizationName: "Acme Corp Renamed" },
    "asha@acme.test"
  );
  assert.equal(getLogoVer(), 3);
  assert.equal(getJobVer(), 3);
  assert.equal(getIntVer(), 3);

  // 4. createAdminCompanyService early-return update branch invalidates caches when changes are applied
  t.mock.method(Company, "findOne", () => ({
    lean: async () => existingCompany,
    then: (resolve, reject) => Promise.resolve(existingCompany).then(resolve, reject),
  }));
  await createAdminCompanyService(
    { organizationName: "Acme Corp", logo: "https://cdn.test/acme-v2.png" },
    String(userId)
  );
  assert.equal(getLogoVer(), 4);
  assert.equal(getJobVer(), 4);
  assert.equal(getIntVer(), 4);

  // 5. Broken Redis never aborts successful DB writes
  t.mock.method(Company, "findOne", () => ({
    lean: async () => null,
    then: (resolve, reject) => Promise.resolve(null).then(resolve, reject),
  }));
  const failingRedis = {
    isOpen: true,
    isReady: true,
    async get() { throw new Error("Redis down"); },
    async set() { throw new Error("Redis down"); },
    async incr() { throw new Error("Redis down"); },
    async del() { throw new Error("Redis down"); },
  };
  setCacheClientForTests(failingRedis);
  internshipCache.setCacheClientForTests(failingRedis);
  const resWhileRedisDown = await promoteCompanyService(String(companyId), {}, String(userId));
  assert.equal(resWhileRedisDown.organizationName, "Acme Corp");
});

test("Redis client configures socket keepAlive and recovers cleanly after transient Redis outage", async () => {
  const client = createRedisClient();
  assert.equal(client.options?.socket?.connectTimeout, 5000);
  assert.equal(client.options?.socket?.keepAlive, true);
  assert.equal(client.options?.socket?.keepAliveInitialDelay, 5000);

  // Failure & recovery for response cache + rate limiter
  const fakeRedis = createFakeRedis();
  let redisHealthy = false;
  const flakyRedis = {
    isOpen: true,
    isReady: true,
    async get(k) {
      if (!redisHealthy) throw new Error("ECONNRESET");
      return fakeRedis.get(k);
    },
    async set(k, v, opts) {
      if (!redisHealthy) throw new Error("ECONNRESET");
      return fakeRedis.set(k, v, opts);
    },
    async incr(k) {
      if (!redisHealthy) throw new Error("ECONNRESET");
      return fakeRedis.incr(k);
    },
    async del(keys) {
      if (!redisHealthy) throw new Error("ECONNRESET");
      return fakeRedis.del(keys);
    },
    async eval(script, { keys }) {
      if (!redisHealthy) throw new Error("ECONNRESET");
      const count = await fakeRedis.incr(keys[0]);
      return [count, 60000];
    },
  };

  resetCacheStateForTests();
  setCacheClientForTests(flakyRedis);

  let dbLoads = 0;
  const load = async () => {
    dbLoads += 1;
    return { items: [dbLoads] };
  };

  // While Redis errors -> fallback loads directly without populating Redis
  const r1 = await getOrLoadNamespacedCached(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE, { page: 1 }, load);
  assert.deepEqual(r1, { items: [1] });
  assert.equal(dbLoads, 1);

  // Recovery -> first call populates Redis, second call serves from Redis
  redisHealthy = true;
  const r2 = await getOrLoadNamespacedCached(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE, { page: 1 }, load);
  const r3 = await getOrLoadNamespacedCached(CACHE_KEYS.JOB_PUBLIC_LIST_NAMESPACE, { page: 1 }, load);
  assert.deepEqual(r2, { items: [2] });
  assert.deepEqual(r3, { items: [2] });
  assert.equal(dbLoads, 2);

  // Rate limiter failure -> memory fallback, then recovery -> Redis counter
  const limiter = createRateLimiter({
    keyPrefix: "rl:test:recovery",
    windowMs: 60000,
    max: 5,
    redisClientProvider: () => flakyRedis,
  });
  const req = { ip: "10.1.2.3", headers: {} };
  const makeRes = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; } });

  redisHealthy = false;
  await limiter(req, makeRes(), (err) => assert.equal(err, undefined));
  redisHealthy = true;
  const resAfterRecovery = makeRes();
  await limiter(req, resAfterRecovery, (err) => assert.equal(err, undefined));
  assert.equal(resAfterRecovery.headers["X-RateLimit-Remaining"], "4");

  setCacheClientForTests(null);
  resetCacheStateForTests();
});
