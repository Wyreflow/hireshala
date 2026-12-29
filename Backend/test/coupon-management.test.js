import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Coupon, CouponCounter } = await import(
  "../src/modules/admin/coupon-management/coupon.model.js"
);
const { default: Payment } = await import(
  "../src/modules/payment/models/payment.model.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { default: paymentService } = await import(
  "../src/modules/payment/services/payment.service.js"
);
const { default: paymentRepository } = await import(
  "../src/modules/payment/repositories/payment.repository.js"
);
const { default: corporateLaunchpadPaymentService } = await import(
  "../src/modules/premium/services/corporateLaunchpadPayment.service.js"
);
const { validateCandidateCouponController } = await import(
  "../src/modules/premium/controllers/candidateCoupon.controller.js"
);
const {
  createCouponSchema,
  validateCandidateCouponSchema,
} = await import(
  "../src/modules/admin/coupon-management/coupon.validation.js"
);
const {
  calculateCouponDiscount,
  createCoupon,
  deleteCoupon,
  getTodayDateString,
  listCoupons,
  redeemCouponForVerifiedPayment,
  resolveEffectiveCouponStatus,
  updateCoupon,
  validateCouponForProgram,
} = await import(
  "../src/modules/admin/coupon-management/coupon.service.js"
);
const {
  assertSubAdminPermission,
  getAccessModules,
} = await import(
  "../src/modules/admin/access-management/services/access-management.service.js"
);

test("coupon validation schemas enforce code format, percentage bounds, and limited fields", () => {
  const valid = createCouponSchema.parse({
    voucherType: "Discount Voucher",
    name: "New Year Offer",
    code: " newyear20 ",
    discountType: "Percentage",
    discountValue: 20,
    applicableProgram: "Both Programs",
    usageType: "Limited",
    usageLimit: 50,
    expiryType: "Limited",
    expiryDate: "2099-12-31",
  });
  assert.equal(valid.code, "NEWYEAR20");
  assert.equal(valid.usageLimit, 50);

  assert.throws(() =>
    createCouponSchema.parse({
      name: "Over 100",
      code: "OVER100",
      discountType: "Percentage",
      discountValue: 120,
      applicableProgram: "Both Programs",
    })
  );

  assert.throws(() =>
    createCouponSchema.parse({
      name: "Missing Limit",
      code: "NOLIMIT",
      discountType: "Fixed Amount",
      discountValue: 500,
      usageType: "Limited",
      usageLimit: 0,
    })
  );

  const candidateParsed = validateCandidateCouponSchema.parse({
    code: " save500 ",
    program: "Internship Program",
  });
  assert.equal(candidateParsed.code, "SAVE500");
});

test("resolveEffectiveCouponStatus distinguishes Active, Inactive, Expired, and Exhausted", () => {
  assert.equal(
    resolveEffectiveCouponStatus(
      { status: "Inactive", expiryType: "Lifetime", usageType: "Unlimited" },
      "2026-12-29"
    ),
    "Inactive"
  );
  assert.equal(
    resolveEffectiveCouponStatus(
      {
        status: "Active",
        expiryType: "Limited",
        expiryDate: "2026-12-28",
        usageType: "Unlimited",
      },
      "2026-12-29"
    ),
    "Expired"
  );
  assert.equal(
    resolveEffectiveCouponStatus(
      {
        status: "Active",
        expiryType: "Lifetime",
        usageType: "Limited",
        usageLimit: 5,
        usedCount: 5,
      },
      "2026-12-29"
    ),
    "Exhausted"
  );
  assert.equal(
    resolveEffectiveCouponStatus(
      {
        status: "Active",
        expiryType: "Limited",
        expiryDate: "2026-12-29",
        usageType: "Limited",
        usageLimit: 5,
        usedCount: 2,
      },
      "2026-12-29"
    ),
    "Active"
  );
});

test("calculateCouponDiscount computes percentage and fixed discounts with Rs 1 minimum floor", () => {
  assert.deepEqual(
    calculateCouponDiscount(
      { discountType: "Percentage", discountValue: 20 },
      1000
    ),
    { baseAmount: 1000, discountAmount: 200, finalAmount: 800 }
  );

  assert.deepEqual(
    calculateCouponDiscount(
      { discountType: "Fixed Amount", discountValue: 500 },
      2000
    ),
    { baseAmount: 2000, discountAmount: 500, finalAmount: 1500 }
  );

  assert.deepEqual(
    calculateCouponDiscount(
      { discountType: "Fixed Amount", discountValue: 5000 },
      500
    ),
    { baseAmount: 500, discountAmount: 499, finalAmount: 1 }
  );
});

test("admin coupon CRUD enforces uniqueness, usage floor on edit, and redemption deletion guard", async () => {
  const originals = {
    findOne: Coupon.findOne,
    findById: Coupon.findById,
    create: Coupon.create,
    deleteOne: Coupon.deleteOne,
    find: Coupon.find,
    counterUpdate: CouponCounter.findOneAndUpdate,
  };

  try {
    CouponCounter.findOneAndUpdate = async () => ({ sequence: 7 });
    Coupon.findOne = () => ({ lean: async () => null });
    Coupon.create = async (doc) => ({
      ...doc,
      _id: "507f1f77bcf86cd799439011",
      createdAt: new Date("2026-12-29T00:00:00.000Z"),
      toObject() {
        return { ...this };
      },
    });

    const created = await createCoupon({
      voucherType: "Coupon",
      name: "Launch Offer",
      code: "LAUNCH20",
      discountType: "Percentage",
      discountValue: 20,
      applicableProgram: "Both Programs",
      usageType: "Limited",
      usageLimit: 10,
      expiryType: "Limited",
      expiryDate: "2099-12-31",
      status: "Active",
      internalNote: "Promo",
    });
    assert.equal(created.voucherId, "HS-V0007");
    assert.equal(created.code, "LAUNCH20");

    // Duplicate code check
    Coupon.findOne = () => ({ lean: async () => ({ _id: "existing-id" }) });
    await assert.rejects(
      () =>
        createCoupon({
          voucherType: "Discount Voucher",
          name: "Dup",
          code: "LAUNCH20",
          discountType: "Percentage",
          discountValue: 10,
          applicableProgram: "Both Programs",
          usageType: "Unlimited",
          expiryType: "Lifetime",
        }),
      (err) => err.statusCode === 409
    );

    // Edit lower than existing redemptions fails
    Coupon.findById = async () => ({
      _id: "507f1f77bcf86cd799439011",
      usedCount: 5,
      expiryDate: "2099-12-31",
    });
    Coupon.findOne = () => ({ lean: async () => null });
    await assert.rejects(
      () =>
        updateCoupon("507f1f77bcf86cd799439011", {
          voucherType: "Coupon",
          name: "Launch Offer",
          code: "LAUNCH20",
          discountType: "Percentage",
          discountValue: 20,
          applicableProgram: "Both Programs",
          usageType: "Limited",
          usageLimit: 3,
          expiryType: "Lifetime",
        }),
      (err) => err.statusCode === 400
    );

    // Delete with redemptions fails
    await assert.rejects(
      () => deleteCoupon("507f1f77bcf86cd799439011"),
      (err) => err.statusCode === 400 && /redemption history/i.test(err.message)
    );

    // Delete without redemptions succeeds
    let deletedCalled = false;
    Coupon.findById = async () => ({
      _id: "507f1f77bcf86cd799439011",
      code: "LAUNCH20",
      usedCount: 0,
    });
    Coupon.deleteOne = async () => {
      deletedCalled = true;
      return { deletedCount: 1 };
    };
    const delRes = await deleteCoupon("507f1f77bcf86cd799439011");
    assert.equal(deletedCalled, true);
    assert.equal(delRes.code, "LAUNCH20");

    // List computes stats
    Coupon.find = () => ({
      sort: () => ({
        lean: async () => [
          {
            _id: "507f1f77bcf86cd799439012",
            voucherId: "HS-V0001",
            voucherType: "Discount Voucher",
            name: "Active Limited",
            code: "ACT10",
            discountType: "Percentage",
            discountValue: 10,
            applicableProgram: "Internship Program",
            usageType: "Limited",
            usageLimit: 10,
            usedCount: 3,
            expiryType: "Lifetime",
            status: "Active",
          },
          {
            _id: "507f1f77bcf86cd799439013",
            voucherId: "HS-V0002",
            voucherType: "Coupon",
            name: "Expired Code",
            code: "EXP10",
            discountType: "Fixed Amount",
            discountValue: 100,
            applicableProgram: "Both Programs",
            usageType: "Unlimited",
            usedCount: 2,
            expiryType: "Limited",
            expiryDate: "2020-01-01",
            status: "Active",
          },
        ],
      }),
    });
    const listRes = await listCoupons({ status: "Active" });
    assert.equal(listRes.vouchers.length, 1);
    assert.equal(listRes.vouchers[0].code, "ACT10");
    assert.equal(listRes.stats.totalCount, 2);
    assert.equal(listRes.stats.activeCount, 1);
    assert.equal(listRes.stats.totalRedemptions, 5);
    assert.equal(listRes.stats.remainingUses, 7);

    // List attaches appliedCandidates from successful payments
    const origPaymentFind = Payment.find;
    const origCandidateFind = Candidate.find;
    try {
      Payment.find = () => ({
        populate() {
          return this;
        },
        sort() {
          return this;
        },
        lean: async () => [
          {
            _id: "pay-101",
            couponCode: "ACT10",
            moduleType: "InternshipProgram",
            amount: 1799,
            discountAmount: 200,
            paymentDate: new Date("2026-12-29T10:00:00.000Z"),
            payerName: "Tanish",
            payerEmail: "tanish@example.com",
            userId: {
              _id: "507f1f77bcf86cd799439099",
              email: "tanish@example.com",
              studentId: "HS5718EB",
            },
          },
        ],
      });
      Candidate.find = () => ({
        select() {
          return this;
        },
        lean: async () => [
          {
            userId: "507f1f77bcf86cd799439099",
            firstName: "Tanish",
            lastName: "Agrawal",
          },
        ],
      });
      const listWithCandidates = await listCoupons({ status: "Active" });
      assert.equal(listWithCandidates.vouchers[0].appliedCandidates.length, 1);
      assert.deepEqual(listWithCandidates.vouchers[0].appliedCandidates[0], {
        id: "pay-101",
        userId: "507f1f77bcf86cd799439099",
        studentId: "HS5718EB",
        name: "Tanish Agrawal",
        email: "tanish@example.com",
        program: "Internship Program",
        discountAmount: 200,
        paidAmount: 1799,
        appliedAt: "2026-12-29",
      });
    } finally {
      Payment.find = origPaymentFind;
      Candidate.find = origCandidateFind;
    }
  } finally {
    Coupon.findOne = originals.findOne;
    Coupon.findById = originals.findById;
    Coupon.create = originals.create;
    Coupon.deleteOne = originals.deleteOne;
    Coupon.find = originals.find;
    Coupon.findOneAndUpdate = originals.findOneAndUpdate;
    CouponCounter.findOneAndUpdate = originals.counterUpdate;
  }
});

test("validateCouponForProgram and redeemCouponForVerifiedPayment enforce eligibility and idempotency", async () => {
  const originals = {
    findOne: Coupon.findOne,
    findOneAndUpdate: Coupon.findOneAndUpdate,
  };

  try {
    Coupon.findOne = () => ({
      lean: async () => ({
        _id: "507f1f77bcf86cd799439021",
        voucherId: "HS-V0003",
        voucherType: "Coupon",
        name: "Intern Only",
        code: "INT250",
        discountType: "Fixed Amount",
        discountValue: 250,
        applicableProgram: "Internship Program",
        usageType: "Limited",
        usageLimit: 5,
        usedCount: 1,
        expiryType: "Limited",
        expiryDate: getTodayDateString(new Date("2099-01-01T00:00:00Z")),
        status: "Active",
      }),
    });

    await assert.rejects(
      () =>
        validateCouponForProgram({
          code: "INT250",
          program: "Corporate Launchpad",
          baseAmount: 2000,
        }),
      (err) => err.statusCode === 400 && err.code === "COUPON_PROGRAM_MISMATCH"
    );

    const validated = await validateCouponForProgram({
      code: "int250",
      program: "Internship Program",
      baseAmount: 1999,
    });
    assert.equal(validated.discountAmount, 250);
    assert.equal(validated.finalAmount, 1749);

    let incCalled = 0;
    const fakePaymentModel = {
      findOneAndUpdate: async (query) =>
        query.couponRedeemed?.$ne === true ? { _id: query._id, couponRedeemed: true } : null,
    };
    Coupon.findOneAndUpdate = async () => {
      incCalled += 1;
      return { usedCount: 2 };
    };

    const firstRedeem = await redeemCouponForVerifiedPayment(
      { _id: "pay-1", couponCode: "INT250", couponRedeemed: false },
      fakePaymentModel
    );
    assert.equal(firstRedeem, true);
    assert.equal(incCalled, 1);

    const secondRedeem = await redeemCouponForVerifiedPayment(
      { _id: "pay-1", couponCode: "INT250", couponRedeemed: true },
      fakePaymentModel
    );
    assert.equal(secondRedeem, false);
    assert.equal(incCalled, 1);
  } finally {
    Coupon.findOne = originals.findOne;
    Coupon.findOneAndUpdate = originals.findOneAndUpdate;
  }
});

test("coupon-management is registered in ACCESS_MODULES and enforced for sub-admins", () => {
  const keys = getAccessModules().map((m) => m.key);
  assert.ok(keys.includes("coupon-management"));

  assert.doesNotThrow(() =>
    assertSubAdminPermission(
      {
        isActive: true,
        permissions: [{ module: "coupon-management", actions: ["view", "edit"] }],
      },
      "coupon-management",
      "edit"
    )
  );

  assert.throws(
    () =>
      assertSubAdminPermission(
        {
          isActive: true,
          permissions: [{ module: "coupon-management", actions: ["view"] }],
        },
        "coupon-management",
        "edit"
      ),
    (err) => err.statusCode === 403
  );
});

test("Corporate Launchpad applies coupon/voucher discount to remainingFee only, keeping initial registration amount unchanged", async () => {
  const originals = {
    pricingFindOne: PricingModel.findOne,
    couponFindOne: Coupon.findOne,
    candidateFindOne: Candidate.findOne,
    findSuccessfulPayment: paymentRepository.findSuccessfulPayment,
    createPaymentOrder: paymentService.createPaymentOrder,
  };

  try {
    PricingModel.findOne = () => ({
      lean: async () => ({
        key: "CAREER_LAUNCHPAD",
        price: 120000,
        registrationCharge: 1000,
        currency: "INR",
        deploymentCommitment: 60,
      }),
    });
    Coupon.findOne = () => ({
      lean: async () => ({
        _id: "507f1f77bcf86cd799439031",
        voucherId: "HS-V0010",
        voucherType: "Discount Voucher",
        name: "Launchpad Remaining Offer",
        code: "LP10K",
        discountType: "Fixed Amount",
        discountValue: 10000,
        applicableProgram: "Corporate Launchpad",
        usageType: "Unlimited",
        expiryType: "Lifetime",
        status: "Active",
      }),
    });

    // 1. Validation endpoint quotes discount against remainingFee (119000), not registrationCharge (1000)
    const req = { body: { code: "lp10k", program: "Corporate Launchpad" } };
    let responsePayload = null;
    const res = {
      status() {
        return this;
      },
      json(body) {
        responsePayload = body;
        return this;
      },
    };
    await validateCandidateCouponController(req, res, () => {});
    assert.equal(responsePayload.data.appliesTo, "REMAINING_FEE");
    assert.equal(responsePayload.data.initialRegistrationFee, 1000);
    assert.equal(responsePayload.data.remainingFeeBeforeDiscount, 119000);
    assert.equal(responsePayload.data.discountAmount, 10000);
    assert.equal(responsePayload.data.remainingFeeAfterDiscount, 109000);

    // 2. Order creation still charges 1000 (initial registration) on Razorpay, storing 10000 discount on remaining fee
    Candidate.findOne = () => ({
      lean: async () => ({ _id: "cand-lp-1", userId: "user-lp-1" }),
    });
    paymentRepository.findSuccessfulPayment = async () => null;
    let capturedOrderInput = null;
    paymentService.createPaymentOrder = async (input) => {
      capturedOrderInput = input;
      return { id: "order_lp_1", amount: input.amount * 100, currency: "INR" };
    };

    const orderResult = await corporateLaunchpadPaymentService.createOrder("user-lp-1", {
      couponCode: "LP10K",
    });

    assert.equal(capturedOrderInput.amount, 1000);
    assert.equal(capturedOrderInput.couponCode, "LP10K");
    assert.equal(capturedOrderInput.discountAmount, 10000);
    assert.equal(capturedOrderInput.originalAmount, 119000);
    assert.equal(orderResult.amountInRupees, 1000);
    assert.equal(orderResult.remainingFeeAfterDiscount, 109000);
  } finally {
    PricingModel.findOne = originals.pricingFindOne;
    Coupon.findOne = originals.couponFindOne;
    Candidate.findOne = originals.candidateFindOne;
    paymentRepository.findSuccessfulPayment = originals.findSuccessfulPayment;
    paymentService.createPaymentOrder = originals.createPaymentOrder;
  }
});
