import { describe, expect, it } from "vitest";
import { maskGovernmentIdNumber } from "../governmentIdValidator";

describe("maskGovernmentIdNumber", () => {
  it("masks Aadhaar using standard 4-4-4 formatting", () => {
    expect(maskGovernmentIdNumber("Aadhaar", "123456789012")).toBe("XXXX XXXX 9012");
    expect(maskGovernmentIdNumber("Aadhaar Card", "1234 5678 9012")).toBe("XXXX XXXX 9012");
  });

  it("masks non-Aadhaar government IDs before client storage", () => {
    expect(maskGovernmentIdNumber("PAN", "ABCDE1234F")).toBe("XXXXXX234F");
    expect(maskGovernmentIdNumber("Passport", "A1234567")).toBe("XXXX4567");
    expect(maskGovernmentIdNumber("Voter ID", "ABC1234567")).toBe("XXXXXX4567");
    expect(maskGovernmentIdNumber("Driving License", "BR7678767875446")).toBe("XXXXXXXXXXX5446");
  });

  it("handles short and empty government ID values safely", () => {
    expect(maskGovernmentIdNumber("PAN", "")).toBe("");
    expect(maskGovernmentIdNumber("PAN", "AB")).toBe("XX");
    expect(maskGovernmentIdNumber("PAN", "ABCD")).toBe("XXCD");
  });
});
