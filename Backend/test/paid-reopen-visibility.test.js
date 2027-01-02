import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  attachPaidVisibilityMeta,
  getRemainingPaidDays,
  normalizeExpiredOpportunity,
  resolvePaidExpiresAt,
} from "../src/helpers/opportunityExpiry.helper.js";
import { assertPaidReopenDeadlineWithinWindow } from "../src/modules/recruiter/helper/recruiterPlan.helper.js";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("Paid visibility & reopen remaining days", () => {
  it("does not count down from createdAt while UNDER_REVIEW (publishedAt is null)", () => {
    const tenDaysAgo = new Date(Date.now() - 10 * DAY_MS);
    const record = {
      isPaid: true,
      status: "UNDER_REVIEW",
      createdAt: tenDaysAgo,
      publishedAt: null,
      paidExpiresAt: null,
    };

    assert.equal(resolvePaidExpiresAt(record, 2), null);
    assert.equal(getRemainingPaidDays(record, 2), 2);

    const meta = attachPaidVisibilityMeta(record, 2);
    assert.equal(meta.paidVisibilityDays, 2);
    assert.equal(meta.remainingPaidDays, 2);
    assert.equal(meta.paidExpiresAt, null);

    const adminNorm = normalizeExpiredOpportunity(record, "applicationEndDate", new Date(), 2);
    assert.equal(adminNorm.paidVisibilityDays, 2);
    assert.equal(adminNorm.remainingPaidDays, 2);
    assert.equal(adminNorm.paidExpiresAt, null);
  });

  it("keeps exact remaining days across close and reopen (15 days used, 5 days closed -> 10 days left)", async () => {
    const now = new Date("2027-01-20T06:00:00.000Z"); // Day 20
    const publishedAt = new Date("2027-01-01T06:00:00.000Z"); // Day 1 -> expires Jan 31 (30 days)
    const paidExpiresAt = new Date(publishedAt.getTime() + 30 * DAY_MS);

    const record = {
      isPaid: true,
      status: "CLOSED",
      publishedAt,
      paidVisibilityDays: 30,
      paidExpiresAt,
      closedAt: new Date("2027-01-15T06:00:00.000Z"),
    };

    const remaining = getRemainingPaidDays(record, 30, now);
    assert.equal(remaining, 11); // Jan 31 06:00Z - Jan 20 06:00Z = 11 days

    // Reopen with deadline within remaining window succeeds
    const ok = await assertPaidReopenDeadlineWithinWindow({
      record,
      newDeadline: "2027-01-30",
      paidPricing: { visibilityDuration: 30 },
      now,
    });
    assert.equal(ok.visibilityDays, 30);

    // Reopen with deadline beyond paidExpiresAt fails
    await assert.rejects(
      () =>
        assertPaidReopenDeadlineWithinWindow({
          record,
          newDeadline: "2027-02-02",
          paidPricing: { visibilityDuration: 30 },
          now,
        }),
      /cannot exceed the remaining/i
    );
  });

  it("respects 1-day and 2-day visibilityDuration from paidPricing instead of defaulting to 30", async () => {
    const now = new Date("2027-01-10T04:00:00.000Z"); // 09:30 AM IST on Jan 10
    const publishedAt = new Date("2027-01-10T02:00:00.000Z"); // 07:30 AM IST on Jan 10
    const record1Day = {
      isPaid: true,
      status: "CLOSED",
      publishedAt,
    };

    // 1-day visibility: expires Jan 11 02:00Z (07:30 AM IST)
    const res1 = await assertPaidReopenDeadlineWithinWindow({
      record: record1Day,
      newDeadline: "2027-01-11",
      paidPricing: { visibilityDuration: 1 },
      now,
    });
    assert.equal(res1.visibilityDays, 1);
    assert.equal(res1.remainingDays, 1);
    assert.equal(res1.parsedDeadline.toISOString(), "2027-01-11T02:00:00.000Z");

    // Jan 12 exceeds 1-day window
    await assert.rejects(
      () =>
        assertPaidReopenDeadlineWithinWindow({
          record: record1Day,
          newDeadline: "2027-01-12",
          paidPricing: { visibilityDuration: 1 },
          now,
        }),
      /cannot exceed the remaining 1 day/i
    );

    // 2-day visibility: expires Jan 12 02:00Z
    const res2 = await assertPaidReopenDeadlineWithinWindow({
      record: record1Day,
      newDeadline: "2027-01-12",
      paidPricing: { visibilityDuration: 2 },
      now,
    });
    assert.equal(res2.visibilityDays, 2);
    assert.equal(res2.remainingDays, 2);
    assert.equal(res2.parsedDeadline.toISOString(), "2027-01-12T02:00:00.000Z");
  });

  it("allows reopening on the final expiry day when paidExpiresAt is later that same IST day", async () => {
    const now = new Date("2027-01-10T04:00:00.000Z"); // 09:30 AM IST on Jan 10
    const paidExpiresAt = new Date("2027-01-10T14:00:00.000Z"); // 07:30 PM IST on Jan 10
    const record = {
      isPaid: true,
      status: "CLOSED",
      publishedAt: new Date("2027-01-09T14:00:00.000Z"),
      paidVisibilityDays: 1,
      paidExpiresAt,
    };

    const res = await assertPaidReopenDeadlineWithinWindow({
      record,
      newDeadline: "2027-01-10",
      paidPricing: { visibilityDuration: 1 },
      now,
    });
    assert.equal(res.remainingDays, 1);
    assert.equal(res.parsedDeadline.toISOString(), paidExpiresAt.toISOString());
  });
});
