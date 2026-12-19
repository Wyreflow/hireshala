import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  clearPincodeLookupCache,
  doesCityMatchLocations,
  INDIAN_PIN_REGEX,
  lookupIndianPincode,
  mapBackendFieldErrors,
  normalizeStateName,
  resolveIndianStateOption,
  validateAddressPincodeMatch,
  validatePinMatchesStatePrefix,
} from "../pincodeValidation";

describe("pincodeValidation", () => {
  beforeEach(() => {
    clearPincodeLookupCache();
  });

  it("enforces Indian PIN regex (6 digits starting with 1-9) and resolves state aliases", () => {
    expect(INDIAN_PIN_REGEX.test("201301")).toBe(true);
    expect(INDIAN_PIN_REGEX.test("012345")).toBe(false);
    expect(normalizeStateName("NCT of Delhi")).toBe("delhi");
    expect(normalizeStateName("Dadra & Nagar Haveli")).toBe(
      "dadra and nagar haveli and daman and diu"
    );
    expect(resolveIndianStateOption("NCT of Delhi")).toBe("Delhi");
    expect(resolveIndianStateOption("Uttar Pradesh")).toBe("Uttar Pradesh");
    expect(resolveIndianStateOption("Atlantis")).toBe("");
  });

  it("validates state vs PIN prefix including 3-digit UT exclusions", () => {
    expect(validatePinMatchesStatePrefix("Maharashtra", "400001")).toBe("");
    expect(validatePinMatchesStatePrefix("Maharashtra", "403001")).toBe(
      "Pin Code does not match the selected State"
    );
    expect(validatePinMatchesStatePrefix("Goa", "403001")).toBe("");
    expect(validatePinMatchesStatePrefix("West Bengal", "737101")).toBe(
      "Pin Code does not match the selected State"
    );
    expect(validatePinMatchesStatePrefix("Sikkim", "737101")).toBe("");
    expect(validatePinMatchesStatePrefix("Delhi", "560001")).toBe(
      "Pin Code does not match the selected State"
    );
  });

  it("matches cities including aliases and compound district names", () => {
    const bangaloreLocations = ["Bengaluru", "Bengaluru Urban", "Bengaluru North"];
    expect(doesCityMatchLocations("Bangalore", bangaloreLocations)).toBe(true);
    expect(doesCityMatchLocations("Bengaluru", bangaloreLocations)).toBe(true);
    expect(doesCityMatchLocations("Mysore", bangaloreLocations)).toBe(false);
    expect(doesCityMatchLocations("Noida", ["Ghaziabad", "Gautam Buddha Nagar"])).toBe(true);
  });

  it("looks up pincodes via backend service, caches hits, and handles invalid/unavailable states", async () => {
    const backendLookup = vi.fn().mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          valid: true,
          pincode: "201301",
          state: "Uttar Pradesh",
          districts: ["Ghaziabad", "Gautam Buddha Nagar"],
          cities: ["Noida", "Ghaziabad", "Gautam Buddha Nagar"],
        },
      },
    });

    const first = await lookupIndianPincode("201301", backendLookup);
    expect(first).toEqual({
      status: "valid",
      state: "Uttar Pradesh",
      districts: ["Ghaziabad", "Gautam Buddha Nagar"],
      cities: ["Noida", "Ghaziabad", "Gautam Buddha Nagar"],
    });
    const cached = await lookupIndianPincode("201301", backendLookup);
    expect(cached).toEqual(first);
    expect(backendLookup).toHaveBeenCalledTimes(1);

    const invalid = await lookupIndianPincode(
      "999999",
      vi.fn().mockResolvedValueOnce({
        success: true,
        data: { data: { valid: false, state: null, districts: [], cities: [] } },
      })
    );
    expect(invalid.status).toBe("invalid");

    expect((await lookupIndianPincode("012345", backendLookup)).status).toBe("invalid");
    expect((await lookupIndianPincode("400004", null)).status).toBe("unavailable");
    expect(
      (await lookupIndianPincode("400005", vi.fn().mockResolvedValueOnce({ success: false }))).status
    ).toBe("unavailable");
    expect(
      (await lookupIndianPincode("400006", vi.fn().mockRejectedValueOnce(new Error("Network error")))).status
    ).toBe("unavailable");
    expect(
      (await lookupIndianPincode("400007", vi.fn().mockResolvedValueOnce({ success: true, data: { data: {} } }))).status
    ).toBe("unavailable");
  });

  it("checks full address match and maps backend validation field errors", () => {
    const upLookup = {
      status: "valid",
      state: "Uttar Pradesh",
      districts: ["Ghaziabad", "Gautam Buddha Nagar"],
      cities: ["Noida", "Ghaziabad", "Gautam Buddha Nagar"],
    };

    expect(validateAddressPincodeMatch({ state: "Uttar Pradesh", city: "Noida", pin: "012345" })).toBe("");
    expect(validateAddressPincodeMatch({ state: "Uttar Pradesh", city: "Noida", pin: "201301" })).toBe("");
    expect(
      validateAddressPincodeMatch({
        state: "Andhra Pradesh",
        city: "Hyderabad",
        pin: "500001",
        lookupResult: { status: "valid", state: "Telangana", districts: ["Hyderabad"], cities: ["Hyderabad"] },
      })
    ).toBe("Pin Code does not match the selected State");
    expect(
      validateAddressPincodeMatch({
        state: "Uttar Pradesh",
        city: "Noida",
        pin: "201301",
        lookupResult: { status: "unavailable", state: null, districts: [], cities: [] },
      })
    ).toBe("");
    expect(
      validateAddressPincodeMatch({
        state: "Uttar Pradesh",
        city: "Noida",
        pin: "201301",
        lookupResult: upLookup,
      })
    ).toBe("");
    expect(
      validateAddressPincodeMatch({
        state: "Uttar Pradesh",
        city: "Lucknow",
        pin: "201301",
        lookupResult: upLookup,
      })
    ).toBe("Pin Code does not match the entered City");
    expect(
      validateAddressPincodeMatch({
        state: "Maharashtra",
        city: "Mumbai",
        pin: "400000",
        lookupResult: { status: "invalid", state: null, districts: [], cities: [] },
      })
    ).toBe("Enter a valid Indian Pin Code");

    expect(
      mapBackendFieldErrors([
        { field: "currentPin", message: "Pincode 201301 belongs to Uttar Pradesh, not Maharashtra" },
      ])
    ).toEqual({
      currentPin: "Pincode 201301 belongs to Uttar Pradesh, not Maharashtra",
    });
    expect(mapBackendFieldErrors(null)).toEqual({});
  });

  it("accepts valid 6-digit PIN 462021 for Madhya Pradesh / BHOPAL when lookup is unverified and rejects invalid formats/states", async () => {
    expect(INDIAN_PIN_REGEX.test("462021")).toBe(true);
    expect(INDIAN_PIN_REGEX.test("062021")).toBe(false);
    expect(INDIAN_PIN_REGEX.test("46202")).toBe(false);

    const lookup462021 = await lookupIndianPincode(
      "462021",
      vi.fn().mockResolvedValueOnce({
        success: true,
        data: { data: { valid: null, state: null, districts: [], cities: [] } },
      })
    );
    expect(lookup462021.status).toBe("unavailable");

    expect(
      validateAddressPincodeMatch({
        state: "Madhya Pradesh",
        city: "BHOPAL",
        pin: "462021",
        lookupResult: lookup462021,
      })
    ).toBe("");

    expect(
      validateAddressPincodeMatch({
        state: "Maharashtra",
        city: "Mumbai",
        pin: "462021",
        lookupResult: lookup462021,
      })
    ).toBe("Pin Code does not match the selected State");
  });
});
