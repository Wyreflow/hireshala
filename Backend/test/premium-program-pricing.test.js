import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { getProgramPricingController } = await import(
  "../src/modules/premium/controllers/programPricing.controller.js"
);
const { resetCacheStateForTests } = await import(
  "../src/utils/responseCache.util.js"
);
const { resolveEffectiveProgramPricing } = await import(
  "../src/modules/admin/content-management/helpers/program-pricing.util.js"
);

const run = async (records) => {
  const original = PricingModel.find;
  PricingModel.find = () => ({ select: () => ({ lean: async () => records }) });

  const res = {
    statusCode: 0,
    headers: {},
    body: null,
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  try {
    await getProgramPricingController({}, res, (error) => {
      throw error;
    });
    return res;
  } finally {
    PricingModel.find = original;
  }
};

test("the public pricing list is never cached, so a price the admin changes shows up at once", async () => {
  const res = await run([{ key: "PREMIUM_OPPORTUNITY", price: 211 }]);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Cache-Control"], "no-store");
});

test("the public pricing list carries the current Premium Opportunities price", async () => {
  const res = await run([
    { key: "PAID_JOB_POST", price: 999 },
    { key: "PREMIUM_OPPORTUNITY", price: 211, isActive: true },
    { key: "INTERNSHIP_PROGRAM", price: 5000 },
  ]);

  const premium = res.body.data.find((record) => record.key === "PREMIUM_OPPORTUNITY");

  assert.equal(premium.price, 211);
  assert.deepEqual(
    res.body.data.map((record) => record.key),
    ["INTERNSHIP_PROGRAM", "PREMIUM_OPPORTUNITY", "PAID_JOB_POST"]
  );
});

test("records with an unknown key are listed last instead of being dropped", async () => {
  resetCacheStateForTests();
  const res = await run([{ key: "SOMETHING_NEW", price: 1 }, { key: "CAREER_GUIDANCE", price: 2 }]);

  assert.deepEqual(res.body.data.map((record) => record.key), ["CAREER_GUIDANCE", "SOMETHING_NEW"]);
});

test("public pricing returns discounted price while active and reverts to actual price after expiry", async () => {
  const futureExpiry = new Date(Date.now() + 3 * 86_400_000).toISOString();
  resetCacheStateForTests();
  const activeRes = await run([
    {
      key: "INTERNSHIP_PROGRAM",
      price: 5000,
      discountedPrice: 3000,
      discountDurationDays: 3,
      discountExpiresAt: futureExpiry,
    },
  ]);

  const activeInternship = activeRes.body.data[0];
  assert.equal(activeInternship.price, 3000);
  assert.equal(activeInternship.actualPrice, 5000);
  assert.equal(activeInternship.discountedPrice, 3000);
  assert.equal(activeInternship.discountPercentage, 40);
  assert.equal(activeInternship.hasActiveDiscount, true);

  const pastExpiry = new Date(Date.now() - 60_000).toISOString();
  resetCacheStateForTests();
  const expiredRes = await run([
    {
      key: "INTERNSHIP_PROGRAM",
      price: 5000,
      discountedPrice: 3000,
      discountDurationDays: 3,
      discountExpiresAt: pastExpiry,
    },
  ]);

  const expiredInternship = expiredRes.body.data[0];
  assert.equal(expiredInternship.price, 5000);
  assert.equal(expiredInternship.actualPrice, 5000);
  assert.equal(expiredInternship.discountedPrice, null);
  assert.equal(expiredInternship.hasActiveDiscount, false);

  const resolvedAtExactExpiry = resolveEffectiveProgramPricing(
    {
      price: 5000,
      discountedPrice: 3000,
      discountDurationDays: 3,
      discountExpiresAt: futureExpiry,
    },
    new Date(futureExpiry)
  );
  assert.equal(resolvedAtExactExpiry.effectivePrice, 5000);
  assert.equal(resolvedAtExactExpiry.hasActiveDiscount, false);
  assert.equal(resolvedAtExactExpiry.isDiscountExpired, true);

  resetCacheStateForTests();
  const launchpadRes = await run([
    {
      key: "CAREER_LAUNCHPAD",
      price: 120000,
      discountedPrice: 90000,
      discountDurationDays: 7,
      discountExpiresAt: futureExpiry,
      registrationCharge: 5000,
    },
  ]);

  const activeLaunchpad = launchpadRes.body.data[0];
  assert.equal(activeLaunchpad.price, 90000);
  assert.equal(activeLaunchpad.actualPrice, 120000);
  assert.equal(activeLaunchpad.discountPercentage, 25);
  assert.equal(activeLaunchpad.hasActiveDiscount, true);
  assert.equal(activeLaunchpad.couponCelebrationEnabled, true);

  resetCacheStateForTests();
  const quietRes = await run([
    {
      key: "INTERNSHIP_PROGRAM",
      price: 5000,
      couponCelebrationEnabled: false,
    },
  ]);
  assert.equal(quietRes.body.data[0].couponCelebrationEnabled, false);
});
