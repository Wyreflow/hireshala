import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  RECENT_LOGIN_ALL,
  RECENT_LOGIN_1_DAY,
  RECENT_LOGIN_2_DAYS,
  RECENT_LOGIN_3_DAYS,
  RECENT_LOGIN_7_DAYS,
  RECENT_LOGIN_15_DAYS,
  RECENT_LOGIN_30_DAYS,
  RECENT_LOGIN_NEVER,
  isMissingLastLogin,
  parseLastLoginTimestamp,
  matchesRecentLogin,
  normalizeCandidateRecord,
} from "../studentAccountUtils";

describe("studentAccountUtils - Recent Login helpers", () => {
  const FIXED_NOW = new Date("2026-12-06T12:00:00.000Z");

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const justInside24h = { lastLogin: "2026-12-05T12:00:01.000Z" };
  const exactly24h = { lastLogin: "2026-12-05T12:00:00.000Z" };
  const justOutside24h = { lastLogin: "2026-12-05T11:59:59.000Z" };

  const justInside48h = { lastLogin: "2026-12-04T12:00:01.000Z" }; // 47h 59m 59s ago
  const exactly48h = { lastLogin: "2026-12-04T12:00:00.000Z" }; // exact 48h boundary
  const justOutside48h = { lastLogin: "2026-12-04T11:59:59.000Z" }; // 48h + 1s ago
  const within48hTz = { lastLogin: "2026-12-06T15:30:00+05:30" }; // 2026-12-06T10:00:00Z (2h ago)

  const justInside72h = { lastLogin: "2026-12-03T12:00:01.000Z" };
  const exactly72h = { lastLogin: "2026-12-03T12:00:00.000Z" };
  const justOutside72h = { lastLogin: "2026-12-03T11:59:59.000Z" };

  const exactly7d = { lastLogin: "2026-11-29T12:00:00.000Z" }; // exact 7d boundary
  const justOutside7d = { lastLogin: "2026-11-29T11:59:59.000Z" }; // 7d + 1s ago

  const exactly15d = { lastLogin: "2026-11-21T12:00:00.000Z" };
  const justOutside15d = { lastLogin: "2026-11-21T11:59:59.000Z" };

  const exactly30d = { lastLogin: "2026-11-06T12:00:00.000Z" }; // exact 30d boundary
  const justOutside30d = { lastLogin: "2026-11-06T11:59:59.000Z" }; // 30d + 1s ago

  const futureLogin = { lastLogin: "2026-12-06T12:05:00.000Z" }; // 5 minutes in the future

  const nullLogin = { lastLogin: null };
  const missingLogin = {};
  const emptyLogin = { lastLogin: "" };
  const neverStringLogin = { lastLogin: "Never" };
  const naStringLogin = { lastLogin: "N/A" };
  const invalidLogin = { lastLogin: "not-a-valid-date" };

  it("shows all students when All Students or empty filter is selected", () => {
    const all = [exactly48h, justOutside30d, futureLogin, nullLogin, missingLogin, invalidLogin];
    for (const student of all) {
      expect(matchesRecentLogin(student, "")).toBe(true);
      expect(matchesRecentLogin(student, RECENT_LOGIN_ALL)).toBe(true);
    }
  });

  it("filters rolling 24h, 48h, 72h, 7d, 15d, and 30d windows and excludes null/missing/older logins", () => {
    expect(matchesRecentLogin(justInside24h, RECENT_LOGIN_1_DAY)).toBe(true);
    expect(matchesRecentLogin(exactly24h, RECENT_LOGIN_1_DAY)).toBe(true);
    expect(matchesRecentLogin(justOutside24h, RECENT_LOGIN_1_DAY)).toBe(false);
    expect(matchesRecentLogin(nullLogin, RECENT_LOGIN_1_DAY)).toBe(false);

    expect(matchesRecentLogin(justInside48h, RECENT_LOGIN_2_DAYS)).toBe(true);
    expect(matchesRecentLogin(exactly48h, RECENT_LOGIN_2_DAYS)).toBe(true);
    expect(matchesRecentLogin(within48hTz, RECENT_LOGIN_2_DAYS)).toBe(true);
    expect(matchesRecentLogin(justOutside48h, RECENT_LOGIN_2_DAYS)).toBe(false);
    expect(matchesRecentLogin(futureLogin, RECENT_LOGIN_2_DAYS)).toBe(false);
    expect(matchesRecentLogin(nullLogin, RECENT_LOGIN_2_DAYS)).toBe(false);
    expect(matchesRecentLogin(invalidLogin, RECENT_LOGIN_2_DAYS)).toBe(false);

    expect(matchesRecentLogin(justInside72h, RECENT_LOGIN_3_DAYS)).toBe(true);
    expect(matchesRecentLogin(exactly72h, RECENT_LOGIN_3_DAYS)).toBe(true);
    expect(matchesRecentLogin(justOutside72h, RECENT_LOGIN_3_DAYS)).toBe(false);
    expect(matchesRecentLogin(nullLogin, RECENT_LOGIN_3_DAYS)).toBe(false);
    expect(matchesRecentLogin(missingLogin, RECENT_LOGIN_3_DAYS)).toBe(false);
    expect(matchesRecentLogin(neverStringLogin, RECENT_LOGIN_3_DAYS)).toBe(false);

    expect(matchesRecentLogin(exactly15d, RECENT_LOGIN_15_DAYS)).toBe(true);
    expect(matchesRecentLogin(justOutside15d, RECENT_LOGIN_15_DAYS)).toBe(false);
    expect(matchesRecentLogin(nullLogin, RECENT_LOGIN_15_DAYS)).toBe(false);
  });

  it("filters Last 7 Days including exact 7d boundary and excludes future or outside-7d logins", () => {
    expect(matchesRecentLogin(exactly48h, RECENT_LOGIN_7_DAYS)).toBe(true);
    expect(matchesRecentLogin(justOutside48h, RECENT_LOGIN_7_DAYS)).toBe(true);
    expect(matchesRecentLogin(exactly7d, RECENT_LOGIN_7_DAYS)).toBe(true);
    expect(matchesRecentLogin(justOutside7d, RECENT_LOGIN_7_DAYS)).toBe(false);
    expect(matchesRecentLogin(futureLogin, RECENT_LOGIN_7_DAYS)).toBe(false);
    expect(matchesRecentLogin(nullLogin, RECENT_LOGIN_7_DAYS)).toBe(false);
  });

  it("filters Last 30 Days including exact 30d boundary and excludes future or outside-30d logins", () => {
    expect(matchesRecentLogin(exactly7d, RECENT_LOGIN_30_DAYS)).toBe(true);
    expect(matchesRecentLogin(justOutside7d, RECENT_LOGIN_30_DAYS)).toBe(true);
    expect(matchesRecentLogin(exactly30d, RECENT_LOGIN_30_DAYS)).toBe(true);
    expect(matchesRecentLogin(justOutside30d, RECENT_LOGIN_30_DAYS)).toBe(false);
    expect(matchesRecentLogin(futureLogin, RECENT_LOGIN_30_DAYS)).toBe(false);
    expect(matchesRecentLogin(missingLogin, RECENT_LOGIN_30_DAYS)).toBe(false);
  });

  it("filters Never Logged In for null, missing, Never, and N/A values and excludes valid, future, or invalid strings", () => {
    expect(matchesRecentLogin(nullLogin, RECENT_LOGIN_NEVER)).toBe(true);
    expect(matchesRecentLogin(missingLogin, RECENT_LOGIN_NEVER)).toBe(true);
    expect(matchesRecentLogin(emptyLogin, RECENT_LOGIN_NEVER)).toBe(true);
    expect(matchesRecentLogin(neverStringLogin, RECENT_LOGIN_NEVER)).toBe(true);
    expect(matchesRecentLogin(naStringLogin, RECENT_LOGIN_NEVER)).toBe(true);

    expect(matchesRecentLogin(exactly48h, RECENT_LOGIN_NEVER)).toBe(false);
    expect(matchesRecentLogin(justOutside30d, RECENT_LOGIN_NEVER)).toBe(false);
    expect(matchesRecentLogin(futureLogin, RECENT_LOGIN_NEVER)).toBe(false);
    expect(matchesRecentLogin(invalidLogin, RECENT_LOGIN_NEVER)).toBe(false);
  });

  it("handles parseLastLoginTimestamp and isMissingLastLogin edge cases safely", () => {
    expect(isMissingLastLogin(null)).toBe(true);
    expect(isMissingLastLogin(undefined)).toBe(true);
    expect(isMissingLastLogin("  never ")).toBe(true);
    expect(isMissingLastLogin("N/A")).toBe(true);
    expect(isMissingLastLogin("2026-12-05T10:00:00Z")).toBe(false);

    expect(parseLastLoginTimestamp("invalid")).toBeNull();
    expect(parseLastLoginTimestamp(new Date("invalid"))).toBeNull();
    expect(parseLastLoginTimestamp(Number.NaN)).toBeNull();
    expect(parseLastLoginTimestamp(FIXED_NOW)).toBe(FIXED_NOW.getTime());
  });

  it("preserves rawLastLogin in normalizeCandidateRecord", () => {
    const normalized = normalizeCandidateRecord(
      { _id: "abc123", name: "Asha", lastLogin: "2026-12-05T10:00:00.000Z" },
      0,
      1,
      10
    );
    expect(normalized.rawLastLogin).toBe("2026-12-05T10:00:00.000Z");
    expect(normalized.lastLogin).not.toBe("Never");
  });
});
