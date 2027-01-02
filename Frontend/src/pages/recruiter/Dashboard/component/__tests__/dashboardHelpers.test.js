import { describe, it, expect, vi, afterEach } from "vitest";
import {
  parseLocationString,
  parseFieldString,
  getItemTimestamp,
  formatTimeAgo,
} from "../dashboardHelpers";

describe("dashboardHelpers", () => {
  describe("parseLocationString", () => {
    it("returns Remote when there is no location", () => {
      expect(parseLocationString(null)).toBe("Remote");
      expect(parseLocationString(undefined)).toBe("Remote");
    });

    it("returns strings unchanged", () => {
      expect(parseLocationString("Pune")).toBe("Pune");
    });

    it("joins city and state", () => {
      expect(parseLocationString({ city: "Agra", state: "UP" })).toBe("Agra, UP");
    });

    it("shows only the city when state is missing", () => {
      expect(parseLocationString({ city: "Agra" })).toBe("Agra");
    });

    it("does not repeat state when it matches the city", () => {
      expect(parseLocationString({ city: "Agartala", state: " agartala " })).toBe("Agartala");
    });

    it("falls back to country, then name, then Remote", () => {
      expect(parseLocationString({ country: "India" })).toBe("India");
      expect(parseLocationString({ name: "HQ" })).toBe("HQ");
      expect(parseLocationString({})).toBe("Remote");
    });

    it("stringifies other types", () => {
      expect(parseLocationString(42)).toBe("42");
    });
  });

  describe("parseFieldString", () => {
    it("returns the default for empty values", () => {
      expect(parseFieldString("", "x")).toBe("x");
      expect(parseFieldString(null)).toBe("");
    });

    it("returns strings and object labels", () => {
      expect(parseFieldString("Eng")).toBe("Eng");
      expect(parseFieldString({ name: "A" })).toBe("A");
      expect(parseFieldString({ title: "B" })).toBe("B");
      expect(parseFieldString({ label: "C" })).toBe("C");
      expect(parseFieldString({}, "d")).toBe("d");
    });

    it("stringifies other types", () => {
      expect(parseFieldString(7)).toBe("7");
    });
  });

  describe("getItemTimestamp", () => {
    it("returns 0 for a missing item", () => {
      expect(getItemTimestamp(null)).toBe(0);
    });

    it("prefers createdAt, then datePosted, then updatedAt", () => {
      const iso = "2026-01-01T00:00:00.000Z";
      const ms = new Date(iso).getTime();
      expect(getItemTimestamp({ createdAt: iso })).toBe(ms);
      expect(getItemTimestamp({ datePosted: iso })).toBe(ms);
      expect(getItemTimestamp({ updatedAt: iso })).toBe(ms);
    });

    it("derives the time from a Mongo ObjectId", () => {
      const id = "507f1f77bcf86cd799439011";
      expect(getItemTimestamp({ _id: id })).toBe(parseInt("507f1f77", 16) * 1000);
    });

    it("returns 0 when nothing is usable", () => {
      expect(getItemTimestamp({ id: "short" })).toBe(0);
    });
  });

  describe("formatTimeAgo", () => {
    afterEach(() => vi.useRealTimers());

    it("handles missing and invalid dates", () => {
      expect(formatTimeAgo(null)).toBe("Recently");
      expect(formatTimeAgo("not-a-date")).toBe("Recently");
    });

    it("formats relative times", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-30T12:00:00Z"));
      const ago = (ms) => new Date(Date.now() - ms).toISOString();
      const MIN = 60 * 1000;
      const HOUR = 60 * MIN;
      const DAY = 24 * HOUR;

      expect(formatTimeAgo(new Date(Date.now() + MIN).toISOString())).toBe("Just now");
      expect(formatTimeAgo(ago(10 * 1000))).toBe("Just now");
      expect(formatTimeAgo(ago(5 * MIN))).toBe("5m ago");
      expect(formatTimeAgo(ago(3 * HOUR))).toBe("3h ago");
      expect(formatTimeAgo(ago(DAY))).toBe("Yesterday");
      expect(formatTimeAgo(ago(3 * DAY))).toBe("3d ago");
      expect(formatTimeAgo(ago(14 * DAY))).toBe("2w ago");
      expect(formatTimeAgo(ago(65 * DAY))).toBe("2mo ago");
    });
  });
});
