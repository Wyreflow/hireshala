import { describe, it, expect } from "vitest";
import { isCompanyLockedForRecruiter, isCompanyFilled } from "../companyLock";

const filled = {
  officialEmail: "hr@acme.com",
  contactNumber: "9876543210",
  industry: "Technology",
  companySize: "51-200",
  headquartersLocation: "Pune",
  fullAddress: "MG Road, Pune",
};

describe("isCompanyLockedForRecruiter", () => {
  it("is false before admin approval even when every field is filled", () => {
    expect(isCompanyLockedForRecruiter(filled)).toBe(false);
    expect(isCompanyLockedForRecruiter({ ...filled, isCompanyLocked: false })).toBe(false);
    expect(isCompanyLockedForRecruiter(filled, { accountStatus: "under_review" })).toBe(false);
    expect(isCompanyLockedForRecruiter(filled, { accountStatus: "on_hold" })).toBe(false);
    expect(isCompanyLockedForRecruiter(filled, { accountStatus: "rejected" })).toBe(false);
  });

  it("is true when backend marks isCompanyLocked: true or recruiter is approved", () => {
    expect(isCompanyLockedForRecruiter({ ...filled, isCompanyLocked: true })).toBe(true);
    expect(isCompanyLockedForRecruiter(filled, { accountStatus: "approved" })).toBe(true);
  });

  it("remains false for managed hiring recruiters", () => {
    expect(
      isCompanyLockedForRecruiter(filled, { accountStatus: "approved", isManagedHiringHr: true })
    ).toBe(false);
  });

  it("keeps isCompanyFilled alias compatible", () => {
    expect(isCompanyFilled({ ...filled, isCompanyLocked: true })).toBe(true);
    expect(isCompanyFilled(null)).toBe(false);
  });
});
