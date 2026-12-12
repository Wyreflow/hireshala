import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  toIsoDateString,
  formatDateReadable,
  getEffectiveRecruiterPlan,
  assertMonthlyFreeLimitNotReached,
} = await import("../src/modules/recruiter/helper/recruiterPlan.helper.js");

const { updateRecruiterPlanSchema } = await import(
  "../src/modules/admin/recruiter-management/validations/recruiter-plan.validation.js"
);

const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const { default: Job } = await import(
  "../src/modules/job/models/job.model.js"
);
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);

const {
  getRecruiterPlansController,
  getRecruiterPlanDetailsController,
  updateRecruiterPlanController,
} = await import(
  "../src/modules/admin/recruiter-management/controllers/recruiter-plan.controller.js"
);

const {
  getRecruiterDetailsController,
} = await import(
  "../src/modules/admin/recruiter-management/controllers/recruiter-management.controller.js"
);

const {
  updateRecruiterStatus,
} = await import(
  "../src/modules/admin/recruiter-management/repositories/recruiter-management.repository.js"
);

const {
  getRecruiterOverviewService,
} = await import(
  "../src/modules/admin/recruiter-management/services/recruiter-overview.service.js"
);

const {
  getRecruiterPlanDetailsService,
  updateRecruiterPlanService,
} = await import(
  "../src/modules/admin/recruiter-management/services/recruiter-plan.service.js"
);

const applicationService = (
  await import("../src/modules/application/services/application.service.js")
).default;

const { updateJobService } = await import(
  "../src/modules/job/services/job.service.js"
);
const { updateInternshipService } = await import(
  "../src/modules/internship/services/internship.service.js"
);

const oid = () => new mongoose.Types.ObjectId();

const withStubs = async (stubs, fn) => {
  const originals = stubs.map(([target, key]) => target[key]);
  stubs.forEach(([target, key, impl]) => {
    target[key] = impl;
  });
  try {
    return await fn();
  } finally {
    stubs.forEach(([target, key], i) => {
      target[key] = originals[i];
    });
  }
};

const chainableLean = (value) => ({
  populate() {
    return this;
  },
  select() {
    return this;
  },
  sort() {
    return this;
  },
  lean: async () => value,
});

const mockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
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
   1. recruiterPlan.helper.js
   ========================================================================= */

test("toIsoDateString and formatDateReadable handle valid, empty, and invalid values", () => {
  assert.equal(toIsoDateString(null), "");
  assert.equal(toIsoDateString("invalid-date"), "");
  assert.equal(toIsoDateString("2026-10-05"), "2026-10-05");
  assert.equal(toIsoDateString(new Date("2026-01-15T10:00:00Z")), "2026-01-15");

  assert.equal(formatDateReadable(""), "NA");
  assert.equal(formatDateReadable("2026-10-05"), "05 Oct 2026");
});

test("getEffectiveRecruiterPlan resolves Default, Disabled, and Custom plans", () => {
  const freePricing = { jobPostsPerMonth: 7, applicationsPerJob: 60 };
  const now = new Date("2026-12-02T12:00:00Z");

  const def = getEffectiveRecruiterPlan({}, freePricing, now);
  assert.equal(def.planType, "Default");
  assert.equal(def.monthlyLimit, 7);
  assert.equal(def.applicationLimit, 60);
  assert.equal(def.isQuotaDisabled, false);
  assert.equal(def.customValidityText, "NA");

  const dis = getEffectiveRecruiterPlan(
    { planConfig: { planType: "Disabled" } },
    freePricing,
    now
  );
  assert.equal(dis.planType, "Disabled");
  assert.equal(dis.monthlyLimit, 0);
  assert.equal(dis.isQuotaDisabled, true);
  assert.equal(dis.applicationLimitText, "0 / Disabled");

  const activeUnlimited = getEffectiveRecruiterPlan(
    {
      planConfig: {
        planType: "Custom",
        customFreeLimit: 20,
        customAppLimitType: "Unlimited",
        customValidFrom: "2026-10-01",
        customValidTo: "2027-03-31",
        customStatus: "Active",
      },
    },
    freePricing,
    now
  );
  assert.equal(activeUnlimited.planType, "Custom");
  assert.equal(activeUnlimited.monthlyLimit, 20);
  assert.equal(activeUnlimited.isUnlimitedApplications, true);
  assert.equal(activeUnlimited.applicationLimit, null);
  assert.equal(activeUnlimited.applicationLimitText, "Unlimited");
  assert.equal(activeUnlimited.customStatusText, "Active");

  const expiredByDate = getEffectiveRecruiterPlan(
    {
      planConfig: {
        planType: "Custom",
        customFreeLimit: 15,
        customAppLimitType: "Number",
        customAppLimitNumber: 200,
        customValidFrom: "2026-01-01",
        customValidTo: "2026-11-30",
        customStatus: "Active",
      },
    },
    freePricing,
    now
  );
  assert.equal(expiredByDate.customStatusText, "Expired");
  assert.equal(expiredByDate.isQuotaDisabled, true);
  assert.equal(expiredByDate.monthlyLimit, 0);
  assert.equal(expiredByDate.disabledNote, "Custom plan expired");

  const inactive = getEffectiveRecruiterPlan(
    {
      planConfig: {
        planType: "Custom",
        customStatus: "Inactive",
      },
    },
    freePricing,
    now
  );
  assert.equal(inactive.customStatusText, "Inactive");
  assert.equal(inactive.disabledNote, "Custom plan inactive");

  const futureStart = getEffectiveRecruiterPlan(
    {
      planConfig: {
        planType: "Custom",
        customFreeLimit: 10,
        customValidFrom: "2026-12-20",
        customValidTo: "2027-01-20",
        customStatus: "Active",
      },
    },
    freePricing,
    now
  );
  assert.equal(futureStart.customStatusText, "Inactive");
  assert.equal(futureStart.isQuotaDisabled, true);
  assert.equal(futureStart.monthlyLimit, 0);
});

test("assertMonthlyFreeLimitNotReached enforces disabled, expired, and numeric limits", async () => {
  await assert.doesNotReject(() =>
    assertMonthlyFreeLimitNotReached({
      recruiter: { planConfig: { planType: "Default" } },
      freePricing: { jobPostsPerMonth: 5 },
      usedCount: 4,
    })
  );

  await assert.rejects(
    () =>
      assertMonthlyFreeLimitNotReached({
        recruiter: { planConfig: { planType: "Disabled" } },
        freePricing: { jobPostsPerMonth: 5 },
        usedCount: 0,
      }),
    /Free job posting is disabled/
  );

  await assert.rejects(
    () =>
      assertMonthlyFreeLimitNotReached({
        recruiter: {
          planConfig: { planType: "Custom", customStatus: "Inactive" },
        },
        freePricing: { jobPostsPerMonth: 5 },
        usedCount: 0,
      }),
    /currently inactive/
  );

  await assert.rejects(
    () =>
      assertMonthlyFreeLimitNotReached({
        recruiter: { planConfig: { planType: "Default" } },
        freePricing: { jobPostsPerMonth: 5 },
        usedCount: 5,
      }),
    /Monthly free posting limit reached/
  );
});

/* =========================================================================
   2. recruiter-plan.validation.js
   ========================================================================= */

test("updateRecruiterPlanSchema validates Default, Disabled, and Custom payloads", () => {
  assert.equal(
    updateRecruiterPlanSchema.safeParse({ planType: "Default" }).success,
    true
  );
  assert.equal(
    updateRecruiterPlanSchema.safeParse({ planType: "Disabled" }).success,
    true
  );
  assert.equal(
    updateRecruiterPlanSchema.safeParse({
      planType: "Custom",
      customFreeLimit: 15,
      customValidFrom: "2026-10-01",
      customValidTo: "2027-03-31",
      customAppLimitType: "Unlimited",
      customStatus: "Active",
    }).success,
    true
  );

  const missingDates = updateRecruiterPlanSchema.safeParse({
    planType: "Custom",
    customFreeLimit: 10,
  });
  assert.equal(missingDates.success, false);

  const invertedDates = updateRecruiterPlanSchema.safeParse({
    planType: "Custom",
    customFreeLimit: 10,
    customValidFrom: "2026-12-10",
    customValidTo: "2026-12-01",
    customAppLimitType: "Number",
    customAppLimitNumber: 100,
  });
  assert.equal(invertedDates.success, false);

  const missingAppNum = updateRecruiterPlanSchema.safeParse({
    planType: "Custom",
    customFreeLimit: 10,
    customValidFrom: "2026-12-01",
    customValidTo: "2026-12-10",
    customAppLimitType: "Number",
  });
  assert.equal(missingAppNum.success, false);
});

/* =========================================================================
   3. Controller, Service & Repository
   ========================================================================= */

test("Recruiter plan list, details, and update controllers return expected data", async () => {
  const rec1Id = oid();
  const rec2Id = oid();
  const now = new Date();

  const mockRecruiters = [
    {
      _id: rec1Id,
      firstName: "Neha",
      lastName: "Sharma",
      companyName: "PayPulse",
      accountStatus: "approved",
      createdAt: now,
      deletedOpportunities: [{ deletedAt: now }],
      userId: { email: "neha@paypulse.in", phone: "9820466312" },
      companyId: { organizationName: "PayPulse FinTech", industry: "FinTech" },
      planConfig: {
        planType: "Custom",
        customFreeLimit: 20,
        customAppLimitType: "Unlimited",
        customValidFrom: new Date("2026-01-01"),
        customValidTo: new Date("2028-01-01"),
        customStatus: "Active",
      },
    },
    {
      _id: rec2Id,
      employeeId: "REC-2059",
      firstName: "Manish",
      lastName: "Patel",
      companyName: "Malwa Precision",
      accountStatus: "approved",
      createdAt: now,
      deletedOpportunities: [],
      userId: { email: "manish@malwa.in", phone: "9826191453" },
      companyId: null,
      planConfig: { planType: "Disabled" },
    },
  ];

  await withStubs(
    [
      [RecruiterAccessAction, "aggregate", async () => []],
      [Recruiter, "find", () => chainableLean(mockRecruiters)],
      [Recruiter, "findById", () => chainableLean(mockRecruiters[0])],
      [
        Recruiter,
        "findByIdAndUpdate",
        async () => mockRecruiters[0],
      ],
      [
        PricingModel,
        "findOne",
        () => chainableLean({ jobPostsPerMonth: 5, applicationsPerJob: 50 }),
      ],
      [
        Job,
        "aggregate",
        async () => [
          {
            _id: rec1Id,
            freeTotal: 10,
            freeThisMonth: 2,
            paidTotal: 3,
            paidThisMonth: 1,
          },
        ],
      ],
      [Internship, "aggregate", async () => []],
    ],
    async () => {
      const listRes = mockRes();
      await getRecruiterPlansController(
        { query: { filter: "All", page: "1", limit: "10" } },
        listRes
      );
      assert.equal(listRes.statusCode, 200);
      assert.equal(listRes.body.data.items.length, 2);
      assert.equal(listRes.body.data.kpis.totalRecruiters, 2);
      assert.equal(listRes.body.data.kpis.activeCustomPlans, 1);
      assert.equal(listRes.body.data.kpis.purchasedPaidServices, 1);

      const paidRes = mockRes();
      await getRecruiterPlansController(
        { query: { filter: "PaidServices", search: "neha" } },
        paidRes
      );
      assert.equal(paidRes.body.data.items.length, 1);
      assert.equal(paidRes.body.data.items[0].freeJobsUsedThisMonth, 3);

      const detailRes = mockRes();
      await getRecruiterPlanDetailsController(
        { params: { recruiterId: String(rec1Id) } },
        detailRes
      );
      assert.equal(detailRes.statusCode, 200);
      assert.equal(detailRes.body.data.recruiterName, "Neha Sharma");

      const updateRes = mockRes();
      await updateRecruiterPlanController(
        {
          params: { recruiterId: String(rec1Id) },
          body: {
            planType: "Custom",
            customFreeLimit: 25,
            customValidFrom: "2026-10-01",
            customValidTo: "2027-03-31",
            customAppLimitType: "Number",
            customAppLimitNumber: 200,
            customStatus: "Active",
          },
        },
        updateRes
      );
      assert.equal(updateRes.statusCode, 200);

      await assert.rejects(
        () => getRecruiterPlanDetailsService("invalid-id"),
        /Recruiter not found/
      );
      await assert.rejects(
        () => updateRecruiterPlanService("invalid-id", { planType: "Default" }),
        /Recruiter not found/
      );
    }
  );
});

/* =========================================================================
   4. application.service.js free application limit enforcement
   ========================================================================= */

test("applyForOpportunity blocks applications when free opportunity reaches recruiter limit", async () => {
  const candidateId = oid();
  const jobId = oid();
  const recruiterId = oid();

  await withStubs(
    [
      [
        Candidate,
        "findOne",
        async () => ({
          _id: oid(),
          userId: candidateId,
          profileCompletionPercentage: 90,
        }),
      ],
      [
        Job,
        "findOne",
        () =>
          chainableLean({
            _id: jobId,
            recruiterId,
            isPaid: false,
            isManaged: false,
            plan: "FREE",
          }),
      ],
      [
        Recruiter,
        "findById",
        () =>
          chainableLean({
            _id: recruiterId,
            isAdminManaged: false,
            planConfig: {
              planType: "Custom",
              customFreeLimit: 10,
              customAppLimitType: "Number",
              customAppLimitNumber: 2,
              customStatus: "Active",
            },
          }),
      ],
      [
        PricingModel,
        "findOne",
        () => chainableLean({ jobPostsPerMonth: 5, applicationsPerJob: 50 }),
      ],
      [Application, "countDocuments", async () => 2],
    ],
    async () => {
      await assert.rejects(
        () =>
          applicationService.applyForOpportunity(candidateId, {
            applicationType: "JOB",
            jobId,
          }),
        /Application limit reached for this opportunity/
      );
    }
  );
});

test("applyForOpportunity falls back to default cap when plan is Disabled", async () => {
  const candidateId = oid();
  const recruiterId = oid();
  const jobId = oid();

  await withStubs(
    [
      [
        Candidate,
        "findOne",
        async () => ({
          _id: oid(),
          userId: candidateId,
          profileCompletionPercentage: 90,
        }),
      ],
      [
        Job,
        "findOne",
        () =>
          chainableLean({
            _id: jobId,
            recruiterId,
            isPaid: false,
            isManaged: false,
            plan: "FREE",
          }),
      ],
      [
        Recruiter,
        "findById",
        () =>
          chainableLean({
            _id: recruiterId,
            isAdminManaged: false,
            planConfig: { planType: "Disabled" },
          }),
      ],
      [
        PricingModel,
        "findOne",
        () => chainableLean({ jobPostsPerMonth: 5, applicationsPerJob: 2 }),
      ],
      [Application, "countDocuments", async () => 2],
    ],
    async () => {
      await assert.rejects(
        () =>
          applicationService.applyForOpportunity(candidateId, {
            applicationType: "JOB",
            jobId,
          }),
        /Application limit reached for this opportunity/
      );
    }
  );
});

test("updateJobService enforces monthly quota (including deletedOpportunities) when publishing DRAFT", async () => {
  const userId = oid();
  const recruiterId = oid();
  const jobId = oid();
  const now = new Date();

  const recruiterDoc = {
    _id: recruiterId,
    isAdminManaged: false,
    isManagedHiringHr: false,
    personalEmail: "hr@company.com",
    companyEmail: "hr@company.com",
    planConfig: { planType: "Default" },
    deletedOpportunities: [{ deletedAt: now }],
  };

  await withStubs(
    [
      [Recruiter, "findOne", () => ({ select: async () => recruiterDoc })],
      [
        Job,
        "findById",
        async () => ({
          _id: jobId,
          recruiterId,
          status: "DRAFT",
          isPaid: false,
          plan: "FREE",
          postingPlan: "free",
        }),
      ],
      [PricingModel, "findOne", async () => ({ jobPostsPerMonth: 5 })],
      [Job, "countDocuments", async () => 4],
      [Internship, "countDocuments", async () => 0],
    ],
    async () => {
      // 4 active + 1 deleted = 5 => limit reached
      await assert.rejects(
        () =>
          updateJobService(
            jobId,
            { status: "UNDER_REVIEW" },
            { id: userId, email: "hr@company.com" }
          ),
        /Monthly free posting limit reached/
      );

      // Non-admin cannot set PUBLISHED directly
      await assert.rejects(
        () =>
          updateJobService(
            jobId,
            { status: "PUBLISHED" },
            { id: userId, email: "hr@company.com" }
          ),
        /Only admin can update this status/
      );
    }
  );

  // Under limit succeeds
  await withStubs(
    [
      [Recruiter, "findOne", () => ({ select: async () => recruiterDoc })],
      [
        Job,
        "findById",
        async () => ({
          _id: jobId,
          recruiterId,
          status: "DRAFT",
          isPaid: false,
          plan: "FREE",
          postingPlan: "free",
        }),
      ],
      [PricingModel, "findOne", async () => ({ jobPostsPerMonth: 5 })],
      [Job, "countDocuments", async () => 2],
      [Internship, "countDocuments", async () => 0],
      [
        Job,
        "findByIdAndUpdate",
        () => ({
          populate: () => ({
            populate: async () => ({ _id: jobId, status: "UNDER_REVIEW" }),
          }),
        }),
      ],
    ],
    async () => {
      const updated = await updateJobService(
        jobId,
        { status: "UNDER_REVIEW" },
        { id: userId, email: "hr@company.com" }
      );
      assert.equal(updated.status, "UNDER_REVIEW");
    }
  );
});

test("updateInternshipService enforces monthly quota (including deletedOpportunities) when publishing DRAFT", async () => {
  const userId = oid();
  const recruiterId = oid();
  const internshipId = oid();
  const now = new Date();

  const recruiterDoc = {
    _id: recruiterId,
    isAdminManaged: false,
    isManagedHiringHr: false,
    personalEmail: "hr@company.com",
    companyEmail: "hr@company.com",
    planConfig: { planType: "Default" },
    deletedOpportunities: [{ deletedAt: now }],
  };

  const makeInternshipDoc = () => ({
    _id: internshipId,
    recruiterId,
    status: "DRAFT",
    isPaid: false,
    plan: "FREE",
    postingPlan: "free",
    set(fields) {
      Object.assign(this, fields);
    },
    async save() {
      return this;
    },
  });

  await withStubs(
    [
      [Recruiter, "findOne", () => ({ select: async () => recruiterDoc })],
      [Internship, "findById", async () => makeInternshipDoc()],
      [PricingModel, "findOne", async () => ({ jobPostsPerMonth: 5 })],
      [Job, "countDocuments", async () => 4],
      [Internship, "countDocuments", async () => 0],
    ],
    async () => {
      await assert.rejects(
        () =>
          updateInternshipService(
            internshipId,
            { status: "UNDER_REVIEW" },
            userId
          ),
        /Monthly free posting limit reached/
      );
    }
  );

  await withStubs(
    [
      [Recruiter, "findOne", () => ({ select: async () => recruiterDoc })],
      [Internship, "findById", async () => makeInternshipDoc()],
      [PricingModel, "findOne", async () => ({ jobPostsPerMonth: 5 })],
      [Job, "countDocuments", async () => 1],
      [Internship, "countDocuments", async () => 0],
    ],
    async () => {
      const updated = await updateInternshipService(
        internshipId,
        { status: "UNDER_REVIEW" },
        userId
      );
      assert.equal(updated.status, "UNDER_REVIEW");
    }
  );
});

test("recruiterPaymentService resolves jobs by ObjectId and custom jobId code without CastError", async () => {
  const { default: recruiterPaymentService } = await import(
    "../src/modules/recruiter/services/recruiterPayment.service.js"
  );
  const { default: paymentService } = await import(
    "../src/modules/payment/services/payment.service.js"
  );

  const userId = oid();
  const recruiterId = oid();
  const jobObjectId = oid();
  const recruiterDoc = {
    _id: recruiterId,
    isAdminManaged: false,
    isManagedHiringHr: false,
    personalEmail: "hr@company.com",
    companyEmail: "hr@company.com",
  };
  const jobDoc = {
    _id: jobObjectId,
    jobId: "HSPJ64",
    recruiterId,
    title: "Software Engineer",
    status: "PENDING_PAYMENT",
    isPaid: false,
  };

  let findByIdCalls = 0;
  let findOneFilter = null;
  let createdOrderArgs = null;

  await withStubs(
    [
      [Recruiter, "findOne", () => ({ select: async () => recruiterDoc })],
      [
        Job,
        "findById",
        async (id) => {
          findByIdCalls += 1;
          return String(id) === String(jobObjectId) ? jobDoc : null;
        },
      ],
      [
        Job,
        "findOne",
        async (filter) => {
          findOneFilter = filter;
          return filter?.jobId === "HSPJ64" ? jobDoc : null;
        },
      ],
      [PricingModel, "findOne", () => ({ lean: async () => ({ price: 2999, currency: "INR", isActive: true }) })],
      [
        paymentService,
        "createPaymentOrder",
        async (args) => {
          createdOrderArgs = args;
          return { id: "order_test_1", amount: 299900, currency: "INR" };
        },
      ],
    ],
    async () => {
      // 1. Custom jobId string ("HSPJ64") resolves via findOne({ jobId }) without calling findById
      const orderFromCustomId = await recruiterPaymentService.createPaymentOrder({
        userId,
        opportunityType: "job",
        opportunityId: "HSPJ64",
      });
      assert.equal(findByIdCalls, 0);
      assert.deepStrictEqual(findOneFilter, { jobId: "HSPJ64" });
      assert.equal(String(createdOrderArgs.referenceId), String(jobObjectId));
      assert.equal(String(orderFromCustomId.opportunityId), String(jobObjectId));
      assert.equal(orderFromCustomId.amountInRupees, 2999);

      // 2. Valid MongoDB ObjectId resolves via findById
      const orderFromObjectId = await recruiterPaymentService.createPaymentOrder({
        userId,
        opportunityType: "job",
        opportunityId: String(jobObjectId),
      });
      assert.equal(findByIdCalls, 1);
      assert.equal(String(orderFromObjectId.opportunityId), String(jobObjectId));

      // 3. Invalid non-ObjectId for internship returns clean 404 ApiError instead of CastError
      await assert.rejects(
        () =>
          recruiterPaymentService.createPaymentOrder({
            userId,
            opportunityType: "internship",
            opportunityId: "HSPI99",
          }),
        (err) => err?.statusCode === 404 && /Internship opportunity not found/i.test(err.message)
      );
    }
  );
});

/* =========================================================================
   5. Custom Credit Plan persistence, details/overview API & isolation
   ========================================================================= */

test("updateRecruiterPlanSchema validates customVisibilityDays, customPlanPrice, autoDowngrade and rejects invalid values", () => {
  const valid = updateRecruiterPlanSchema.safeParse({
    planType: "Custom",
    customFreeLimit: 18,
    customAppLimitType: "Number",
    customAppLimitNumber: 150,
    customVisibilityDays: 45,
    customPlanPrice: 4999,
    customValidFrom: "2026-12-01",
    customValidTo: "2027-06-30",
    customStatus: "Active",
    autoDowngrade: false,
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.customVisibilityDays, 45);
  assert.equal(valid.data.customPlanPrice, 4999);
  assert.equal(valid.data.autoDowngrade, false);

  const zeroPriceValid = updateRecruiterPlanSchema.safeParse({
    planType: "Custom",
    customFreeLimit: 10,
    customAppLimitType: "Number",
    customAppLimitNumber: 100,
    customVisibilityDays: 30,
    customPlanPrice: 0,
    customValidFrom: "2026-12-01",
    customValidTo: "2027-01-31",
  });
  assert.equal(zeroPriceValid.success, true);

  assert.equal(
    updateRecruiterPlanSchema.safeParse({
      planType: "Custom",
      customFreeLimit: 10,
      customAppLimitType: "Number",
      customAppLimitNumber: 100,
      customVisibilityDays: 0,
      customValidFrom: "2026-12-01",
      customValidTo: "2027-01-31",
    }).success,
    false
  );

  assert.equal(
    updateRecruiterPlanSchema.safeParse({
      planType: "Custom",
      customFreeLimit: 10,
      customAppLimitType: "Number",
      customAppLimitNumber: 100,
      customPlanPrice: -50,
      customValidFrom: "2026-12-01",
      customValidTo: "2027-01-31",
    }).success,
    false
  );
});

test("Custom Credit Plan save persists only to targeted recruiter, survives details/overview refetch, preserves on status update, and supports switching back to Default", async () => {
  const recAId = oid();
  const recBId = oid();

  const db = new Map([
    [
      String(recAId),
      {
        _id: recAId,
        firstName: "Aarav",
        lastName: "Sharma",
        companyName: "Acme Corp",
        accountStatus: "approved",
        createdAt: new Date("2026-10-01"),
        deletedOpportunities: [],
        userId: { email: "aarav@acme.com", phone: "9999999999", lastLogin: null },
        companyId: null,
        planConfig: { planType: "Default" },
      },
    ],
    [
      String(recBId),
      {
        _id: recBId,
        firstName: "Neha",
        lastName: "Patel",
        companyName: "Beta Tech",
        accountStatus: "approved",
        createdAt: new Date("2026-10-01"),
        deletedOpportunities: [],
        userId: { email: "neha@beta.com", phone: "8888888888", lastLogin: null },
        companyId: null,
        planConfig: { planType: "Default" },
      },
    ],
  ]);

  const applyDotSet = (doc, setObj) => {
    for (const [pathKey, val] of Object.entries(setObj || {})) {
      const parts = pathKey.split(".");
      let cursor = doc;
      for (let i = 0; i < parts.length - 1; i += 1) {
        if (!cursor[parts[i]] || typeof cursor[parts[i]] !== "object") {
          cursor[parts[i]] = {};
        }
        cursor = cursor[parts[i]];
      }
      cursor[parts[parts.length - 1]] = val;
    }
  };

  const CompanyModel = (await import("../src/modules/company/models/company.model.js")).default;

  await withStubs(
    [
      [
        Recruiter,
        "findById",
        (id) => chainableLean(db.get(String(id)) || null),
      ],
      [
        Recruiter,
        "findByIdAndUpdate",
        (id, update) => {
          const doc = db.get(String(id));
          if (!doc) return chainableLean(null);
          applyDotSet(doc, update.$set);
          return chainableLean(doc);
        },
      ],
      [
        PricingModel,
        "findOne",
        () => chainableLean({ jobPostsPerMonth: 5, applicationsPerJob: 50, postLiveDuration: 30, price: 0 }),
      ],
      [Job, "aggregate", async () => []],
      [Internship, "aggregate", async () => []],
      [CompanyModel, "findById", () => chainableLean(null)],
      [CompanyModel, "findOne", () => chainableLean(null)],
      [Job, "find", () => chainableLean([])],
      [Internship, "find", () => chainableLean([])],
      [Application, "countDocuments", async () => 0],
      [Application, "find", () => chainableLean([])],
      [Candidate, "find", () => chainableLean([])],
      [RecruiterAccessAction, "aggregate", async () => []],
    ],
    async () => {
      // 1. Save Custom Credit Plan for Recruiter A
      const saveRes = mockRes();
      await updateRecruiterPlanController(
        {
          params: { recruiterId: String(recAId) },
          body: {
            planType: "Custom",
            customFreeLimit: 25,
            customAppLimitType: "Number",
            customAppLimitNumber: 250,
            customVisibilityDays: 60,
            customPlanPrice: 5999,
            customValidFrom: "2026-12-01",
            customValidTo: "2027-06-30",
            customStatus: "Active",
            autoDowngrade: false,
          },
        },
        saveRes
      );

      assert.equal(saveRes.statusCode, 200);
      assert.equal(saveRes.body.data.planType, "Custom");
      assert.equal(saveRes.body.data.customFreeLimit, 25);
      assert.equal(saveRes.body.data.customAppLimitNumber, 250);
      assert.equal(saveRes.body.data.customVisibilityDays, 60);
      assert.equal(saveRes.body.data.customPlanPrice, 5999);
      assert.equal(saveRes.body.data.customValidFrom, "2026-12-01");
      assert.equal(saveRes.body.data.customValidTo, "2027-06-30");
      assert.equal(saveRes.body.data.autoDowngrade, false);
      assert.equal(saveRes.body.data.hasCustomPlan, true);

      // 2. Recruiter B remains unaffected on Default Free Plan
      const recBPlan = mockRes();
      await getRecruiterPlanDetailsController(
        { params: { recruiterId: String(recBId) } },
        recBPlan
      );
      assert.equal(recBPlan.body.data.planType, "Default");
      assert.equal(recBPlan.body.data.hasCustomPlan, false);

      // 3. Unrelated recruiter profile/status update preserves Custom Credit Plan
      await updateRecruiterStatus(String(recAId), "under_review");
      assert.equal(db.get(String(recAId)).planConfig.planType, "Custom");
      assert.equal(db.get(String(recAId)).planConfig.customFreeLimit, 25);

      // 4. Recruiter account details API returns persisted Custom Credit Plan
      const detailsRes = mockRes();
      await getRecruiterDetailsController(
        { params: { recruiterId: String(recAId) } },
        detailsRes
      );
      assert.equal(detailsRes.statusCode, 200);
      assert.equal(detailsRes.body.data.planConfig.planType, "Custom");
      assert.equal(detailsRes.body.data.plan.planType, "Custom");
      assert.equal(detailsRes.body.data.plan.customFreeLimit, 25);
      assert.equal(detailsRes.body.data.plan.customVisibilityDays, 60);
      assert.equal(detailsRes.body.data.plan.customPlanPrice, 5999);

      // 5. Recruiter overview API returns persisted Custom Credit Plan
      const overview = await getRecruiterOverviewService(String(recAId));
      assert.equal(overview.plan.planType, "Custom");
      assert.equal(overview.plan.customFreeLimit, 25);
      assert.equal(overview.plan.customAppLimitNumber, 250);
      assert.equal(overview.plan.customVisibilityDays, 60);
      assert.equal(overview.plan.customPlanPrice, 5999);
      assert.equal(overview.plan.autoDowngrade, false);

      // 6. Switching back to Free Plan ("Default") persists cleanly
      const freeRes = mockRes();
      await updateRecruiterPlanController(
        {
          params: { recruiterId: String(recAId) },
          body: { planType: "Default", autoDowngrade: true },
        },
        freeRes
      );
      assert.equal(freeRes.statusCode, 200);
      assert.equal(freeRes.body.data.planType, "Default");
      assert.equal(freeRes.body.data.autoDowngrade, true);
    }
  );
});

test("recruiter getPlans formats unlimited and numeric custom application caps", async () => {
  const { getPlans } = await import(
    "../src/modules/recruiter/controllers/recruiter.controller.js"
  );

  await withStubs(
    [
      [
        Recruiter,
        "findOne",
        () => ({
          select: async () => ({
            isAdminManaged: false,
            planConfig: {
              planType: "Custom",
              customFreeLimit: 12,
              customAppLimitType: "Unlimited",
              customValidFrom: new Date("2026-01-01"),
              customValidTo: new Date("2028-01-01"),
              customStatus: "Active",
            },
          }),
        }),
      ],
      [
        PricingModel,
        "findOne",
        async ({ key }) =>
          key === "FREE_JOB_POST"
            ? { jobPostsPerMonth: 5, postLiveDuration: 30, applicationsPerJob: 50 }
            : { price: 2999, visibilityDuration: 30, applicationsPerJob: "unlimited" },
      ],
    ],
    async () => {
      const resUnlimited = mockRes();
      await getPlans({ user: { id: String(oid()) } }, resUnlimited);
      assert.equal(resUnlimited.statusCode, 200);
      const freePlanUnlimited = resUnlimited.body.data.find((p) => p.id === "free");
      assert.ok(freePlanUnlimited.features.includes("Unlimited applications per post"));
    }
  );

  await withStubs(
    [
      [
        Recruiter,
        "findOne",
        () => ({
          select: async () => ({
            isAdminManaged: false,
            planConfig: {
              planType: "Custom",
              customFreeLimit: 8,
              customAppLimitType: "Number",
              customAppLimitNumber: 150,
              customValidFrom: new Date("2026-01-01"),
              customValidTo: new Date("2028-01-01"),
              customStatus: "Active",
            },
          }),
        }),
      ],
      [
        PricingModel,
        "findOne",
        async ({ key }) =>
          key === "FREE_JOB_POST"
            ? { jobPostsPerMonth: 5, postLiveDuration: 30, applicationsPerJob: 50 }
            : { price: 2999, visibilityDuration: 30, applicationsPerJob: "unlimited" },
      ],
    ],
    async () => {
      const resNumeric = mockRes();
      await getPlans({ user: { id: String(oid()) } }, resNumeric);
      assert.equal(resNumeric.statusCode, 200);
      const freePlanNumeric = resNumeric.body.data.find((p) => p.id === "free");
      assert.ok(freePlanNumeric.features.includes("Up to 150 applications per post"));
    }
  );
});