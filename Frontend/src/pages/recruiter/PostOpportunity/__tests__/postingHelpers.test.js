import { describe, expect, it } from "vitest";
import { parseLocationObject } from "../postingHelpers";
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
