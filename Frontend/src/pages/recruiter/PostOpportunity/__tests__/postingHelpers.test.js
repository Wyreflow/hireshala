import { describe, expect, it } from "vitest";
import {
  parseLocationObject,
  resolveFreeActiveDays,
  getMaxFreeDeadlineDate,
  isDeadlineWithinFreeLimit,
  mapWorkModesToFrontend,
  mapWorkModesToBackend,
  toggleWorkModeSelection,
} from "../postingHelpers";
import { parseLocationString } from "../../Dashboard/component/dashboardHelpers";

describe("parseLocationObject", () => {
  it("includes state only when a city and state are entered", () => {
    expect(parseLocationObject(" Pune , Maharashtra ")).toEqual({
      city: "Pune",
      state: "Maharashtra",
      country: "India",
    });
  });

  it("keeps distinct city and state values through display formatting", () => {
    const location = parseLocationObject("Agra, UP");

    expect(location).toEqual({
      city: "Agra",
      state: "UP",
      country: "India",
    });
    expect(parseLocationString(location)).toBe("Agra, UP");
  });

  it("does not duplicate a state that matches the city when editing", () => {
    expect(parseLocationString({ city: "Agartala", state: "Agartala" })).toBe("Agartala");
  });

  it("omits state when only a city is entered", () => {
    expect(parseLocationObject("Pune")).toEqual({
      city: "Pune",
      country: "India",
    });
  });

  it("omits state when the comma is not followed by a value", () => {
    expect(parseLocationObject("Pune, ")).toEqual({
      city: "Pune",
      country: "India",
    });
  });
});

describe("Free plan deadline helpers", () => {
  it("resolves dynamic postLiveDuration and falls back to 30 when missing", () => {
    expect(resolveFreeActiveDays({ postLiveDuration: 15 })).toBe(15);
    expect(resolveFreeActiveDays({ postLiveDuration: 45 })).toBe(45);
    expect(resolveFreeActiveDays({ postLiveDuration: 0 })).toBe(30);
    expect(resolveFreeActiveDays(null)).toBe(30);
  });

  it("computes max deadline date and validates deadlines against dynamic active days", () => {
    const baseDate = new Date(2026, 11, 31); // 2026-12-31
    expect(getMaxFreeDeadlineDate(15, baseDate)).toBe("2027-01-15");
    expect(isDeadlineWithinFreeLimit("2027-01-15", 15, baseDate)).toBe(true);
    expect(isDeadlineWithinFreeLimit("2027-01-16", 15, baseDate)).toBe(false);
    expect(isDeadlineWithinFreeLimit("", 15, baseDate)).toBe(true);
  });
});

describe("Multi-select workMode helpers", () => {
  it("toggles 1, 2, or all 3 work modes in canonical order", () => {
    let selected = ["Remote"];
    selected = toggleWorkModeSelection(selected, "Hybrid");
    expect(selected).toEqual(["Remote", "Hybrid"]);
    selected = toggleWorkModeSelection(selected, "On-site");
    expect(selected).toEqual(["Remote", "On-site", "Hybrid"]);
    selected = toggleWorkModeSelection(selected, "Remote");
    expect(selected).toEqual(["On-site", "Hybrid"]);
  });

  it("keeps at least one work mode selected when attempting to deselect the last mode", () => {
    expect(toggleWorkModeSelection(["On-site"], "On-site")).toEqual(["On-site"]);
    expect(toggleWorkModeSelection(["Remote"], "Remote")).toEqual(["Remote"]);
    expect(toggleWorkModeSelection([], "Hybrid")).toEqual(["Hybrid"]);
  });

  it("maps multiple work modes to backend payloads for jobs and internships", () => {
    expect(mapWorkModesToBackend(["Remote", "Hybrid"], { type: "job" })).toEqual({
      workModes: ["REMOTE", "HYBRID"],
      workMode: "REMOTE, HYBRID",
    });
    expect(
      mapWorkModesToBackend(["Remote", "On-site", "Hybrid"], { type: "internship" }),
    ).toEqual({
      workModes: ["REMOTE", "ONSITE", "HYBRID"],
      workMode: "REMOTE, ONSITE, HYBRID",
    });
  });

  it("parses comma-separated or array backend work modes to frontend labels", () => {
    expect(
      mapWorkModesToFrontend("REMOTE, WORK_FROM_OFFICE, HYBRID"),
    ).toEqual(["Remote", "On-site", "Hybrid"]);
    expect(mapWorkModesToFrontend(null, ["ONSITE", "HYBRID"])).toEqual([
      "On-site",
      "Hybrid",
    ]);
  });
});
