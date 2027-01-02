import { describe, it, expect } from "vitest";
import {
  applyEnquiryStatusChange,
  calculatePendingDays,
  COLLEGE_TPO_TERMINAL_STATUSES,
  extractServerEnquiryRecord,
  formatPendingDays,
  getNextPendingDaysSortOrder,
  PENDING_DAYS_SORT_VALUES,
  sortByPendingDays,
} from "../enquiryPendingDays";

describe("enquiryPendingDays utility", () => {
  const createdAt = "2026-12-10T00:00:00.000Z";

  it("increments pending days for open enquiries based on current time", () => {
    const day3Ms = new Date("2026-12-13T00:00:00.000Z").getTime();
    const day8Ms = new Date("2026-12-18T12:00:00.000Z").getTime();

    const enquiry = { createdAt, status: "Pending" };
    expect(calculatePendingDays(enquiry, { nowMs: day3Ms })).toBe(3);
    expect(calculatePendingDays(enquiry, { nowMs: day8Ms })).toBe(8);
  });

  it("keeps pending days constant once resolved using resolvedAt even as time advances", () => {
    const resolvedAt = "2026-12-12T06:00:00.000Z";
    const farFutureMs = new Date("2026-12-30T00:00:00.000Z").getTime();

    const enquiry = {
      createdAt,
      resolvedAt,
      updatedAt: "2026-12-20T00:00:00.000Z",
      status: "Resolved",
    };

    expect(calculatePendingDays(enquiry, { nowMs: farFutureMs })).toBe(2);
    expect(calculatePendingDays({ createdAt, status: "Resolved" })).toBeNull();
    expect(
      extractServerEnquiryRecord({ data: { enquiry: { resolvedAt: "2026-12-12" } } })
    ).toEqual({ resolvedAt: "2026-12-12" });
  });

  it("prefers numeric pendingDays provided by the backend", () => {
    expect(
      calculatePendingDays({
        createdAt,
        status: "Pending",
        pendingDays: 14,
      })
    ).toBe(14);
  });

  it("freezes pendingDays on status update to terminal and supports College TPO Contacted", () => {
    const updated = applyEnquiryStatusChange(
      { id: "1", createdAt, status: "Pending", pendingDays: 5 },
      "Resolved"
    );
    expect(updated.status).toBe("Resolved");
    expect(updated.resolvedAt).toBeTruthy();
    expect(updated.pendingDays).toBe(5);

    const tpo = applyEnquiryStatusChange(
      { id: "2", createdAt, status: "New", pendingDays: 4 },
      "Contacted",
      null,
      { terminalStatuses: COLLEGE_TPO_TERMINAL_STATUSES }
    );
    expect(tpo.resolvedAt).toBeTruthy();
    expect(tpo.pendingDays).toBe(4);
  });

  it("cycles sort order and formats day labels cleanly while sorting increasing or decreasing", () => {
    expect(getNextPendingDaysSortOrder(PENDING_DAYS_SORT_VALUES.DEFAULT)).toBe(
      PENDING_DAYS_SORT_VALUES.ASC
    );
    expect(getNextPendingDaysSortOrder(PENDING_DAYS_SORT_VALUES.ASC)).toBe(
      PENDING_DAYS_SORT_VALUES.DESC
    );
    expect(getNextPendingDaysSortOrder(PENDING_DAYS_SORT_VALUES.DESC)).toBe(
      PENDING_DAYS_SORT_VALUES.DEFAULT
    );
    expect(formatPendingDays(0)).toBe("0 Days");
    expect(formatPendingDays(1)).toBe("1 Day");
    expect(formatPendingDays(6)).toBe("6 Days");
    expect(formatPendingDays(null)).toBe("—");

    const list = [
      { id: "a", pendingDays: 5 },
      { id: "b", pendingDays: 1 },
      { id: "c", pendingDays: 9 },
    ];

    expect(sortByPendingDays(list, PENDING_DAYS_SORT_VALUES.ASC).map((i) => i.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(sortByPendingDays(list, PENDING_DAYS_SORT_VALUES.DESC).map((i) => i.id)).toEqual([
      "c",
      "a",
      "b",
    ]);
  });
});
