import test from "node:test";
import assert from "node:assert/strict";

import { buildLaunchpadFees, buildLaunchpadStatus } from "../src/modules/premium/utils/launchpadStatus.util.js";

const enrollment = (extra = {}) => ({ status: "ONGOING", totalFee: 120000, payments: [], ...extra });

test("no enrollment means no fee breakdown", () => {
  assert.equal(buildLaunchpadFees({ payment: { amount: 1000 }, enrollment: null }), null);
  // A missing fee falls back to the default program fee, like the admin view.
  const fallback = buildLaunchpadFees({ payment: { amount: 5000 }, enrollment: enrollment({ totalFee: undefined }) });
  assert.equal(fallback.total, 120000);
  assert.equal(fallback.remaining, 115000);
});

test("only the registration payment so far", () => {
  const fees = buildLaunchpadFees({ payment: { amount: 5000 }, enrollment: enrollment() });
  assert.deepEqual(fees, {
    currency: "INR",
    total: 120000,
    paid: 5000,
    remaining: 115000,
    registrationPaid: 5000,
    installmentsPaid: 0,
  });
});

test("verified offline installments count, unverified ones do not", () => {
  const fees = buildLaunchpadFees({
    payment: { amount: 5000 },
    enrollment: enrollment({
      payments: [
        { amount: 20000, isOffline: true, verification: "Verified" },
        { amount: 30000, isOffline: true, verification: "Pending" },
      ],
    }),
  });
  assert.equal(fees.installmentsPaid, 20000);
  assert.equal(fees.paid, 25000);
  assert.equal(fees.remaining, 95000);
});

test("remaining never goes below zero", () => {
  const fees = buildLaunchpadFees({
    payment: { amount: 5000 },
    enrollment: enrollment({ payments: [{ amount: 200000, isOffline: true, verification: "verified" }] }),
  });
  assert.equal(fees.remaining, 0);
});

test("status response carries the fees", () => {
  const status = buildLaunchpadStatus({
    payment: { amount: 5000 },
    application: null,
    enrollment: enrollment(),
    currentProgramFee: 135000,
  });
  assert.equal(status.fees.remaining, 115000);
  assert.equal(status.currentProgramFee, 135000);
  assert.equal(status.fees.total, 120000, "current pricing must not rewrite enrollment history");
  assert.equal(buildLaunchpadStatus({ payment: { amount: 5000 } }).fees, null);
});
