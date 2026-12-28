import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  CACHE_KEYS,
  getVersionKey,
  getVersionedCacheKey,
  setCacheClientForTests,
  resetCacheStateForTests,
  getCacheMetrics,
  getOrLoadCached,
  invalidatePricingCache,
  invalidateCompanyLogoCaches,
} = await import("../src/utils/responseCache.util.js");

const { default: PricingModel, PRICING_KEYS } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { getProgramPricingController } = await import(
  "../src/modules/premium/controllers/programPricing.controller.js"
);
const {
  createPricingModelController,
  updatePricingModelController,
} = await import(
  "../src/modules/admin/content-management/controllers/content-management.controller.js"
);

const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const {
  getHomepageLogosController,
  getWebsiteLogosController,
} = await import(
  "../src/modules/company/controllers/company.controller.js"
);
const {
  createWebsiteLogoService,
  updateWebsiteLogoService,
  deleteWebsiteLogoService,
  updateWebsiteLogoVisibilityService,
  updateCompanyHomepageVisibilityService,
} = await import(
  "../src/modules/company/services/company.service.js"
);
const {
  getDirectoryCompanies,
  getNotListedCompanies,
} = await import(
  "../src/modules/company/repositories/company.repository.js"
);

const { default: Payment, PAYMENT_MODULES, PAYMENT_STATUSES } = await import(
  "../src/modules/payment/models/payment.model.js"
);
const { default: LaunchpadEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: CareerGuidance } = await import(
  "../src/modules/career-guidance/models/career-guidance.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: User } = await import("../src/modules/auth/models/user.model.js");

const {
  loadAllEnrichedPayments,
  loadPaginatedEnrichedPayments,
  loadPaymentKpiStats,
  loadPaymentAnalyticsData,
  aggregatePaymentKpiStatsFromDb,
} = await import(
  "../src/modules/admin/payment-management/repositories/payment-management.repository.js"
);
const {
  matchesPaymentFilters,
  computePaymentKpiStats,
  computeCollectionTrends,
  computeRevenueByService,
} = await import(
  "../src/modules/admin/payment-management/utils/payment-management.utils.js"
);
const {
  getPaymentsService,
  getPaymentByIdService,
  downloadReceiptService,
} = await import(
  "../src/modules/admin/payment-management/services/payment-management.service.js"
);

const makeFakeRedis = () => {
  const store = new Map();
  return {
    isOpen: true,
    store,
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    async set(key, value, opts = {}) {
      store.set(key, {
        value,
        expiresAt: opts.EX ? Date.now() + opts.EX * 1000 : null,
      });
      return "OK";
    },
    async del(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      let removed = 0;
      for (const k of list) {
        if (store.delete(k)) removed += 1;
      }
      return removed;
    },
    async incr(key) {
      const current = store.get(key);
      const next = (Number.parseInt(current?.value ?? "0", 10) || 0) + 1;
      store.set(key, { value: String(next), expiresAt: null });
      return next;
    },
  };
};

const mockRes = () => {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    set(k, v) {
      this.headers[k] = v;
      return this;
    },
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

/* =========================================================================
   PHASE 5A: Redis Cache Hit / Miss / Expiration / Invalidation / Fallback
   ========================================================================= */

test("Phase 5A: Pricing cache handles miss, hit, expiration, create/update invalidation, and Cache-Control: no-store", async (t) => {
  const fakeRedis = makeFakeRedis();
  setCacheClientForTests(fakeRedis);
  resetCacheStateForTests();
  t.after(() => {
    setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  let dbPricingRows = [
    {
      key: PRICING_KEYS.FREE_JOB_POST,
      name: "Free Job Post",
      jobPostsPerMonth: 5,
      isActive: true,
    },
    {
      key: PRICING_KEYS.PAID_JOB_POST,
      name: "Starter",
      price: 299,
      isActive: true,
    },
  ];
  let dbFindCalls = 0;

  t.mock.method(PricingModel, "find", () => ({
    select: () => ({
      lean: async () => {
        dbFindCalls += 1;
        return structuredClone(dbPricingRows);
      },
    }),
  }));
  t.mock.method(PricingModel, "create", async (body) => ({
    _id: new mongoose.Types.ObjectId(),
    ...body,
  }));
  t.mock.method(PricingModel, "findByIdAndUpdate", async (id, update) => ({
    _id: id,
    ...update.$set,
  }));

  // 1. Cache miss -> queries MongoDB & stores versioned entry in Redis
  const res1 = mockRes();
  await getProgramPricingController({}, res1, () => {});
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.headers["Cache-Control"], "no-store");
  assert.equal(dbFindCalls, 1);
  assert.equal(res1.body.data.length, 2);
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "0")), true);

  // 2. Cache hit -> served from Redis without hitting MongoDB
  const res2 = mockRes();
  await getProgramPricingController({}, res2, () => {});
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.headers["Cache-Control"], "no-store");
  assert.equal(dbFindCalls, 1);
  assert.deepEqual(res2.body.data, res1.body.data);
  assert.equal(getCacheMetrics().hits, 1);

  // 2b. Failed mutation (404/DB error via asyncHandler -> next(err)) does NOT invalidate existing cache
  t.mock.method(PricingModel, "findByIdAndUpdate", async () => null);
  let capturedErr = null;
  await updatePricingModelController(
    { validatedParams: { pricingId: String(new mongoose.Types.ObjectId()) }, validatedBody: { price: 777 } },
    mockRes(),
    (err) => {
      capturedErr = err;
    }
  );
  assert.match(capturedErr?.message || "", /Pricing model not found/);
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "0")), true);
  assert.equal(fakeRedis.store.get(getVersionKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC)), undefined);

  // Restore successful update mock for step 3
  t.mock.method(PricingModel, "findByIdAndUpdate", async (id, update) => ({
    _id: id,
    ...update.$set,
  }));

  // 3. Invalidation after pricing update bumps shared Redis version to "1" and clears v0
  dbPricingRows = [
    { ...dbPricingRows[0], jobPostsPerMonth: 8 },
    { ...dbPricingRows[1], price: 499 },
  ];
  const updRes = mockRes();
  await updatePricingModelController(
    { validatedParams: { pricingId: String(new mongoose.Types.ObjectId()) }, validatedBody: { price: 499 } },
    updRes,
    () => {}
  );
  assert.equal(updRes.statusCode, 200);
  assert.equal(fakeRedis.store.get(getVersionKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC))?.value, "1");
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "0")), false);

  const resAfterUpdate = mockRes();
  await getProgramPricingController({}, resAfterUpdate, () => {});
  assert.equal(dbFindCalls, 2);
  assert.equal(resAfterUpdate.body.data[1].price, 499);
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "1")), true);

  // 4. Invalidation after pricing create bumps version to "2"
  const createRes = mockRes();
  await createPricingModelController(
    { validatedBody: { key: "NEW_KEY", name: "New Model", price: 999 } },
    createRes,
    () => {}
  );
  assert.equal(createRes.statusCode, 201);
  assert.equal(fakeRedis.store.get(getVersionKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC))?.value, "2");
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "1")), false);

  // 5. Cache expiration reloads from MongoDB
  fakeRedis.store.set(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "2"), {
    value: JSON.stringify(dbPricingRows),
    expiresAt: Date.now() - 10,
  });
  const resExpired = mockRes();
  await getProgramPricingController({}, resExpired, () => {});
  assert.equal(dbFindCalls, 3);
});

test("Phase 5A: Redis unavailable, Redis timeout, and concurrent cache stampede + mid-flight invalidation", async (t) => {
  resetCacheStateForTests();
  t.after(() => {
    setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  // 1. Redis unavailable -> falls back to loader
  setCacheClientForTests(null);
  let loads = 0;
  const fallbackVal = await getOrLoadCached("k:down", async () => {
    loads += 1;
    return { ok: true };
  });
  assert.deepEqual(fallbackVal, { ok: true });
  assert.equal(loads, 1);

  // 2. Redis timeout -> recovers cleanly and falls back to loader
  setCacheClientForTests({
    isOpen: true,
    get: () => new Promise(() => {}),
    set: async () => "OK",
    del: async () => 1,
  });
  const timeoutVal = await getOrLoadCached(
    "k:timeout",
    async () => {
      loads += 1;
      return { recovered: true };
    },
    { timeoutMs: 25 }
  );
  assert.deepEqual(timeoutVal, { recovered: true });
  assert.equal(loads, 2);

  // 3. Concurrent cache misses coalesce into 1 DB load
  const fakeRedis = makeFakeRedis();
  setCacheClientForTests(fakeRedis);
  let slowLoads = 0;
  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      getOrLoadCached("k:stampede", async () => {
        slowLoads += 1;
        await new Promise((r) => setTimeout(r, 20));
        return { batch: slowLoads };
      })
    )
  );
  assert.equal(slowLoads, 1);
  assert.equal(results.every((r) => r.batch === 1), true);

  // 4. Mid-flight invalidation prevents stale write-back into Redis
  let releaseLoad;
  const slowPromise = getOrLoadCached(
    CACHE_KEYS.PROGRAM_PRICING_PUBLIC,
    () =>
      new Promise((resolve) => {
        releaseLoad = resolve;
      })
  );
  await invalidatePricingCache();
  releaseLoad([{ price: 100 }]);
  await slowPromise;
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "0")), false);
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "1")), false);

  // 5. Simulated multi-instance race: Instance B invalidates in Redis (ver -> "2") while Instance A
  //    was slow-reading stale DB data; Instance A skips write-back and never poisons v2.
  const verBefore = fakeRedis.store.get(getVersionKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC))?.value;
  assert.equal(verBefore, "1");
  let releaseInstanceA;
  const instanceAPromise = getOrLoadCached(
    CACHE_KEYS.PROGRAM_PRICING_PUBLIC,
    () => new Promise((resolve) => { releaseInstanceA = resolve; })
  );
  // Wait microtask so Instance A has already read ver="1" from Redis
  await new Promise((r) => setTimeout(r, 10));
  // Simulate Instance B invalidating WITHOUT touching Instance A's local keyGenerations Map
  await fakeRedis.incr(getVersionKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC)); // ver is now "2"
  releaseInstanceA([{ price: 111 }]); // stale pre-mutation DB result from Instance A
  await instanceAPromise;
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "1")), false);
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.PROGRAM_PRICING_PUBLIC, "2")), false);
  const freshRead = await getOrLoadCached(
    CACHE_KEYS.PROGRAM_PRICING_PUBLIC,
    async () => [{ price: 999 }]
  );
  assert.deepEqual(freshRead, [{ price: 999 }]);
});

test("Phase 5A: getActiveRedisClient respects isReady while keeping isOpen-only mocks backward-compatible", async (t) => {
  resetCacheStateForTests();
  t.after(() => {
    setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  // 1. isOpen: true, isReady: true -> uses Redis normally
  const readyRedis = makeFakeRedis();
  readyRedis.isReady = true;
  setCacheClientForTests(readyRedis);
  let readyLoads = 0;
  const firstReady = await getOrLoadCached("k:ready-state", async () => {
    readyLoads += 1;
    return { source: "db", count: readyLoads };
  });
  const secondReady = await getOrLoadCached("k:ready-state", async () => {
    readyLoads += 1;
    return { source: "db", count: readyLoads };
  });
  assert.deepEqual(firstReady, { source: "db", count: 1 });
  assert.deepEqual(secondReady, { source: "db", count: 1 });
  assert.equal(readyLoads, 1);
  assert.equal(getCacheMetrics().hits, 1);

  // 2. isOpen: true, isReady: false (reconnecting) -> fails open immediately without calling Redis
  let reconnectingRedisCalls = 0;
  setCacheClientForTests({
    isOpen: true,
    isReady: false,
    async get() {
      reconnectingRedisCalls += 1;
      throw new Error("Should not call get while reconnecting");
    },
    async set() {
      reconnectingRedisCalls += 1;
      throw new Error("Should not call set while reconnecting");
    },
    async incr() {
      reconnectingRedisCalls += 1;
      throw new Error("Should not call incr while reconnecting");
    },
    async del() {
      reconnectingRedisCalls += 1;
      throw new Error("Should not call del while reconnecting");
    },
  });
  let reconnectingLoads = 0;
  const reconnectingVal = await getOrLoadCached("k:reconnecting", async () => {
    reconnectingLoads += 1;
    return { fallback: true };
  });
  await invalidatePricingCache();
  assert.deepEqual(reconnectingVal, { fallback: true });
  assert.equal(reconnectingLoads, 1);
  assert.equal(reconnectingRedisCalls, 0);

  // 3. isOpen: false -> skips Redis and uses fallback
  let closedRedisCalls = 0;
  setCacheClientForTests({
    isOpen: false,
    isReady: false,
    async get() {
      closedRedisCalls += 1;
      return null;
    },
    async set() {
      closedRedisCalls += 1;
      return "OK";
    },
  });
  const closedVal = await getOrLoadCached("k:closed", async () => ({ closedFallback: true }));
  assert.deepEqual(closedVal, { closedFallback: true });
  assert.equal(closedRedisCalls, 0);

  // 4. Mock without isReady property (only isOpen: true) -> backward-compatible normal Redis usage
  const compatRedis = makeFakeRedis();
  assert.equal("isReady" in compatRedis, false);
  setCacheClientForTests(compatRedis);
  let compatLoads = 0;
  await getOrLoadCached("k:compat", async () => {
    compatLoads += 1;
    return { compat: true };
  });
  const compatHit = await getOrLoadCached("k:compat", async () => {
    compatLoads += 1;
    return { compat: false };
  });
  assert.deepEqual(compatHit, { compat: true });
  assert.equal(compatLoads, 1);
});

test("Phase 5A: Homepage & Website logo caches invalidate on all mutations and preserve Cache-Control: no-store", async (t) => {
  const fakeRedis = makeFakeRedis();
  setCacheClientForTests(fakeRedis);
  resetCacheStateForTests();
  t.after(() => {
    setCacheClientForTests(null);
    resetCacheStateForTests();
  });

  const sampleId = new mongoose.Types.ObjectId();
  let dbFindCalls = 0;

  t.mock.method(Company, "find", (query) => {
    dbFindCalls += 1;
    if (query?.showOnWebsite === true) {
      return {
        select: () => ({
          limit: () => ({
            lean: async () => [{ _id: sampleId, organizationName: "Acme", logo: "https://cdn.test/a.png", showOnWebsite: true }],
          }),
        }),
      };
    }
    return {
      sort: () => ({
        lean: async () => [{ _id: sampleId, organizationName: "Acme", logo: "https://cdn.test/a.png", isWebsiteLogo: true, showOnWebsite: true }],
      }),
    };
  });
  t.mock.method(Company, "create", async (doc) => ({ _id: sampleId, ...doc }));
  t.mock.method(Company, "findOneAndUpdate", () => ({
    lean: async () => ({ _id: sampleId, organizationName: "Acme Updated" }),
  }));
  t.mock.method(Company, "findOneAndDelete", () => ({
    lean: async () => ({ _id: sampleId }),
  }));
  t.mock.method(Company, "findByIdAndUpdate", () => ({
    select: () => ({
      lean: async () => ({ _id: sampleId, showOnWebsite: false }),
    }),
  }));
  t.mock.method(Company, "findById", async () => ({ _id: sampleId }));

  const rHome1 = mockRes();
  await getHomepageLogosController({}, rHome1, () => {});
  assert.equal(rHome1.headers["Cache-Control"], "no-store");
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.COMPANY_HOMEPAGE_LOGOS, "0")), true);

  const rWeb1 = mockRes();
  await getWebsiteLogosController({}, rWeb1, () => {});
  assert.equal(rWeb1.headers["Cache-Control"], "no-store");
  assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.COMPANY_WEBSITE_LOGOS, "0")), true);
  assert.equal(dbFindCalls, 2);

  // Subsequent hits come from Redis
  await getHomepageLogosController({}, mockRes(), () => {});
  await getWebsiteLogosController({}, mockRes(), () => {});
  assert.equal(dbFindCalls, 2);

  let expectedVer = 0;
  for (const mutate of [
    () => createWebsiteLogoService({ name: "Beta", logo: "https://cdn.test/b.png" }, null),
    () => updateWebsiteLogoService(String(sampleId), { name: "Beta2" }),
    () => updateWebsiteLogoVisibilityService(String(sampleId), false),
    () => deleteWebsiteLogoService(String(sampleId)),
    () => updateCompanyHomepageVisibilityService(String(sampleId), true),
  ]) {
    // Repopulate caches then verify mutation bumps version and wipes previous versioned entry
    await getHomepageLogosController({}, mockRes(), () => {});
    await getWebsiteLogosController({}, mockRes(), () => {});
    const vStr = String(expectedVer);
    assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.COMPANY_HOMEPAGE_LOGOS, vStr)), true);
    assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.COMPANY_WEBSITE_LOGOS, vStr)), true);
    await mutate();
    expectedVer += 1;
    assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.COMPANY_HOMEPAGE_LOGOS, vStr)), false);
    assert.equal(fakeRedis.store.has(getVersionedCacheKey(CACHE_KEYS.COMPANY_WEBSITE_LOGOS, vStr)), false);
    assert.equal(fakeRedis.store.get(getVersionKey(CACHE_KEYS.COMPANY_HOMEPAGE_LOGOS))?.value, String(expectedVer));
    assert.equal(fakeRedis.store.get(getVersionKey(CACHE_KEYS.COMPANY_WEBSITE_LOGOS))?.value, String(expectedVer));
  }
});

/* =========================================================================
   PHASE 5B: Payment Optimization Parity & Edge Cases
   ========================================================================= */

test("Phase 5B: Optimized payment pagination, KPI stats, and analytics match legacy JS calculations on mixed dataset", async (t) => {
  const now = new Date();
  const earlierThisMonth = new Date(now.getFullYear(), now.getMonth(), 1, 10, 0, 0);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15, 14, 0, 0);

  const u1 = new mongoose.Types.ObjectId();
  const c1 = new mongoose.Types.ObjectId();
  const e1 = new mongoose.Types.ObjectId();

  const onlinePayments = [
    {
      _id: new mongoose.Types.ObjectId(),
      userId: u1,
      moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
      referenceId: new mongoose.Types.ObjectId(),
      amount: 1499,
      currency: "INR",
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_cg_1",
      razorpayPaymentId: "pay_cg_1",
      paymentDate: now,
      createdAt: now,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      userId: u1,
      moduleType: PAYMENT_MODULES.RECRUITER_POSTING,
      referenceId: new mongoose.Types.ObjectId(),
      amount: 299,
      currency: "INR",
      paymentStatus: PAYMENT_STATUSES.FAILED,
      razorpayOrderId: "order_fail_1",
      createdAt: earlierThisMonth,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      userId: u1,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      referenceId: c1,
      amount: 5000,
      currency: "INR",
      paymentStatus: PAYMENT_STATUSES.PENDING,
      razorpayOrderId: "order_pend_1",
      createdAt: earlierThisMonth,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      userId: u1,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      referenceId: c1,
      amount: 12000,
      currency: "INR",
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_lp_lastmonth",
      razorpayPaymentId: "pay_lp_lastmonth",
      paymentDate: lastMonth,
      createdAt: lastMonth,
    },
  ];

  const offlineEnrollments = [
    {
      _id: e1,
      enrollmentId: "LPE-2026-9001",
      candidateId: c1,
      createdAt: earlierThisMonth,
      payments: [
        {
          _id: new mongoose.Types.ObjectId(),
          date: earlierThisMonth,
          amount: 8000,
          mode: "UPI",
          verification: "Verified — Receipt confirmed",
          reference: "UTR-OFF-8000",
          isOffline: true,
        },
        {
          _id: new mongoose.Types.ObjectId(),
          date: now,
          amount: 2500,
          mode: "Cash",
          verification: "Pending verification",
          reference: "UTR-OFF-PEND",
          isOffline: true,
        },
      ],
    },
  ];

  const makeChain = (rows) => ({
    sort: () => makeChain(rows),
    select: () => makeChain(rows),
    lean: async () => rows,
  });

  t.mock.method(Payment, "find", () => makeChain(onlinePayments));
  t.mock.method(LaunchpadEnrollment, "find", (q) =>
    makeChain(q?.["payments.0"] ? offlineEnrollments : offlineEnrollments)
  );
  t.mock.method(Candidate, "find", () =>
    makeChain([{ _id: c1, userId: u1, firstName: "Asha", lastName: "Patel", personal: { contactNumber: "9998887776" } }])
  );
  t.mock.method(Recruiter, "find", () => makeChain([]));
  t.mock.method(CareerGuidance, "find", () => makeChain([]));
  t.mock.method(Job, "find", () => makeChain([]));
  t.mock.method(Internship, "find", () => makeChain([]));
  t.mock.method(User, "find", () => makeChain([{ _id: u1, email: "asha@example.com" }]));

  const allEnriched = await loadAllEnrichedPayments();
  const legacyStatsAll = computePaymentKpiStats(allEnriched, { service: "All" }, now);
  const optimizedStatsAll = await loadPaymentKpiStats({ service: "All" }, now);
  assert.deepEqual(optimizedStatsAll, legacyStatsAll);
  // Failed (299) and Pending (5000, 2500) must be excluded: only 1499 + 12000 + 8000 = 21499
  assert.equal(optimizedStatsAll.totalRevenue, 21499);

  const legacyAnalytics = {
    trends: computeCollectionTrends(allEnriched, { period: "week", service: "All" }, now),
    revenueByService: computeRevenueByService(allEnriched, { period: "year" }, now),
  };
  const optimizedAnalytics = await loadPaymentAnalyticsData(
    { trendPeriod: "week", revenuePeriod: "year", service: "All" },
    now
  );
  assert.deepEqual(optimizedAnalytics, legacyAnalytics);

  const page1 = await getPaymentsService({ page: 1, limit: 2 });
  const page2 = await getPaymentsService({ page: 2, limit: 2 });
  assert.equal(page1.payments.length, 2);
  assert.equal(page2.payments.length, 2);
  assert.equal(page1.pagination.totalRecords, 6);
  assert.equal(page1.pagination.totalPages, 3);

  const emptySearch = await getPaymentsService({ search: "no_such_candidate_xyz", page: 1, limit: 10 });
  assert.equal(emptySearch.payments.length, 0);
  assert.equal(emptySearch.pagination.totalRecords, 0);

  // Verify search matches across enriched candidate name, email, mobile, UTR, and hsUniqueId
  for (const q of ["Asha Patel", "asha@example.com", "9998887776", "UTR-OFF-8000", "LPE-2026-9001"]) {
    const searchRes = await getPaymentsService({ search: q, page: 1, limit: 10 });
    assert.ok(searchRes.payments.length >= 1, `search "${q}" must return matching enriched records`);
  }

  // Verify aggregatePaymentKpiStatsFromDb produces identical KPI output to legacy computePaymentKpiStats
  t.mock.method(Payment, "aggregate", async () => [
    { _id: { moduleType: PAYMENT_MODULES.CAREER_GUIDANCE, serviceName: "Career Support", rawStatus: PAYMENT_STATUSES.SUCCESS }, count: 1, totalAmount: 1499, todayAmount: 1499, monthAmount: 1499 },
    { _id: { moduleType: PAYMENT_MODULES.RECRUITER_POSTING, serviceName: "Recruiter Job Post", rawStatus: PAYMENT_STATUSES.FAILED }, count: 1, totalAmount: 299, todayAmount: 0, monthAmount: 299 },
    { _id: { moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM, serviceName: "Internship Program", rawStatus: PAYMENT_STATUSES.PENDING }, count: 1, totalAmount: 5000, todayAmount: 0, monthAmount: 5000 },
    { _id: { moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD, serviceName: "Corporate Launchpad", rawStatus: PAYMENT_STATUSES.SUCCESS }, count: 1, totalAmount: 12000, todayAmount: 0, monthAmount: 0 },
  ]);
  t.mock.method(LaunchpadEnrollment, "aggregate", async () => [
    { _id: { moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD, serviceName: "Corporate Launchpad", rawStatus: PAYMENT_STATUSES.SUCCESS }, count: 1, totalAmount: 8000, todayAmount: 0, monthAmount: 8000 },
    { _id: { moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD, serviceName: "Corporate Launchpad", rawStatus: PAYMENT_STATUSES.PENDING }, count: 1, totalAmount: 2500, todayAmount: 2500, monthAmount: 2500 },
  ]);
  const dbAggStatsAll = await aggregatePaymentKpiStatsFromDb({ service: "All" }, now);
  assert.deepEqual(dbAggStatsAll, legacyStatsAll);
  const dbAggStatsLp = await aggregatePaymentKpiStatsFromDb({ service: "Corporate Launchpad" }, now);
  assert.deepEqual(dbAggStatsLp, computePaymentKpiStats(allEnriched, { service: "Corporate Launchpad" }, now));

  const offlineKey = `lp_${String(e1)}_${String(offlineEnrollments[0].payments[0]._id)}`;
  t.mock.method(LaunchpadEnrollment, "findById", () => ({
    select: () => ({ lean: async () => offlineEnrollments[0] }),
  }));
  const detail = await getPaymentByIdService(offlineKey);
  assert.equal(detail.utrNo, "UTR-OFF-8000");
  const receipt = await downloadReceiptService(offlineKey);
  assert.match(receipt, /UTR-OFF-8000/);
});

/* =========================================================================
   PHASE 5C: Company Directory Pipeline Order & logo/companyIcon Aliasing
   ========================================================================= */

test("Phase 5C: Company directory paginates before $lookup and maps companyIcon in JS without duplicate BSON $logo projection", async (t) => {
  let capturedPipeline = null;
  let capturedNotListedPipeline = null;

  const mockAggRows = [
    {
      _id: new mongoose.Types.ObjectId(),
      organizationName: "Acme Corp",
      logo: "https://cdn.test/acme.png",
      totalRecruiters: 2,
      totalPost: 4,
      totalSelections: 1,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      organizationName: "Beta LLC",
      logo: "",
      totalRecruiters: 1,
      totalPost: 0,
      totalSelections: 0,
    },
  ];

  t.mock.method(Company, "aggregate", async (pipeline) => {
    if (pipeline.some((s) => s.$sort?.organizationName === 1)) {
      capturedPipeline = pipeline;
      return mockAggRows;
    }
    capturedNotListedPipeline = pipeline;
    return [mockAggRows[0]];
  });

  const dirResult = await getDirectoryCompanies({ page: 2, limit: 10, search: "Acme" });
  assert.ok(capturedPipeline, "directory pipeline should execute");

  const sortIdx = capturedPipeline.findIndex((s) => "$sort" in s);
  const skipIdx = capturedPipeline.findIndex((s) => "$skip" in s);
  const limitIdx = capturedPipeline.findIndex((s) => "$limit" in s);
  const firstLookupIdx = capturedPipeline.findIndex((s) => "$lookup" in s);
  const projectStage = capturedPipeline.find((s) => "$project" in s);

  assert.ok(sortIdx > 0 && sortIdx < firstLookupIdx, "$sort must come before $lookup");
  assert.ok(skipIdx > sortIdx && skipIdx < firstLookupIdx, "$skip must come before $lookup");
  assert.ok(limitIdx > skipIdx && limitIdx < firstLookupIdx, "$limit must come before $lookup");
  assert.equal("$skip" in capturedPipeline[skipIdx] && capturedPipeline[skipIdx].$skip, 10);
  assert.equal(capturedPipeline[limitIdx].$limit, 10);
  assert.equal("companyIcon" in projectStage.$project, false, "companyIcon must not be duplicated in MongoDB $project");
  assert.equal(dirResult[0].logo, "https://cdn.test/acme.png");
  assert.equal(dirResult[0].companyIcon, "https://cdn.test/acme.png");
  assert.equal(dirResult[1].companyIcon, "");

  const notListed = await getNotListedCompanies({ page: 1, limit: 5 });
  assert.ok(capturedNotListedPipeline);
  const nlLimitIdx = capturedNotListedPipeline.findIndex((s) => "$limit" in s);
  const nlFirstLookup = capturedNotListedPipeline.findIndex((s) => "$lookup" in s);
  const nlProject = capturedNotListedPipeline.find((s) => "$project" in s);
  assert.ok(nlLimitIdx < nlFirstLookup, "not-listed pagination must precede $lookup");
  assert.equal("companyIcon" in nlProject.$project, false);
  assert.equal(notListed[0].companyIcon, "https://cdn.test/acme.png");
});
