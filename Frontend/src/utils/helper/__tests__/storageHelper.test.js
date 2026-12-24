import { beforeEach, describe, expect, it } from "vitest";
import {
  clearAuthStorage,
  safeSetStoredUser,
  toMinimalStoredUser,
} from "../storageHelper";

describe("storageHelper FE-18 PII minimization and auth cleanup", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("retains allowlisted metadata and strips PII and secrets in toMinimalStoredUser", () => {
    const fullUser = {
      _id: "user-1",
      id: "user-1",
      candidateId: "cand-1",
      uniqueId: "HRS100",
      role: {
        _id: "role-1",
        name: "subadmin",
        internalAuditNote: "secret-note",
      },
      name: "Asha Rao",
      fullName: "Asha Rao",
      firstName: "Asha",
      lastName: "Rao",
      email: "asha@example.com",
      avatar: "https://cdn.example.com/avatar.png",
      profileCompletionPercentage: 85,
      permissions: [{ module: "dashboard", actions: ["view"] }],
      canExportCsv: true,
      isActive: true,
      expiryDate: "2027-01-01",
      companyCompletion: { completed: 1, percentage: 90, address: "Hidden" },
      // Sensitive PII / secrets that must be stripped
      phone: "9876543210",
      whatsapp: "9876543210",
      dob: "2000-01-01",
      dateOfBirth: "2000-01-01",
      currentAddress: "123 Main Street",
      permanentAddress: "456 Home Road",
      idProofType: "PAN",
      governmentIdType: "PAN",
      idNumber: "ABCDE1234F",
      personal: { phone: "9876543210", address: "Secret" },
      academic: [{ college: "IIT" }],
      experience: [{ company: "Acme" }],
      resume: { url: "https://cdn.example.com/resume.pdf" },
      password: "hashed-password",
      refreshToken: "secret-refresh-token",
      otp: "123456",
    };

    const minimal = toMinimalStoredUser(fullUser);

    expect(minimal).toEqual({
      _id: "user-1",
      id: "user-1",
      candidateId: "cand-1",
      uniqueId: "HRS100",
      role: { _id: "role-1", name: "subadmin" },
      name: "Asha Rao",
      fullName: "Asha Rao",
      firstName: "Asha",
      lastName: "Rao",
      email: "asha@example.com",
      avatar: "https://cdn.example.com/avatar.png",
      profileCompletionPercentage: 85,
      permissions: [{ module: "dashboard", actions: ["view"] }],
      canExportCsv: true,
      isActive: true,
      expiryDate: "2027-01-01",
      companyCompletion: { completed: true, percentage: 90 },
    });
  });

  it("returns null from toMinimalStoredUser for non-object values", () => {
    expect(toMinimalStoredUser(null)).toBeNull();
    expect(toMinimalStoredUser(undefined)).toBeNull();
    expect(toMinimalStoredUser([])).toBeNull();
    expect(toMinimalStoredUser("user")).toBeNull();
  });

  it("persists only minimized user data via safeSetStoredUser", () => {
    safeSetStoredUser({
      _id: "rec-1",
      role: "recruiter",
      email: "hr@acme.com",
      phone: "9999999999",
      idNumber: "ABCDE1234F",
      currentAddress: "Secret Address",
    });

    expect(JSON.parse(localStorage.getItem("user"))).toEqual({
      _id: "rec-1",
      role: "recruiter",
      email: "hr@acme.com",
    });

    localStorage.clear();
    expect(safeSetStoredUser(null)).toBe(false);
    expect(localStorage.getItem("user")).toBeNull();
  });

  it("removes newly covered sensitive storage keys in clearAuthStorage", () => {
    localStorage.setItem("candidate_personal_info", JSON.stringify({ phone: "9876543210" }));
    sessionStorage.setItem("candidate_personal_info", JSON.stringify({ phone: "9876543210" }));
    localStorage.setItem("managed_hiring_hr_accounts", JSON.stringify([{ id: "hr-1" }]));
    sessionStorage.setItem("managed_hiring_hr_accounts", JSON.stringify([{ id: "hr-1" }]));
    localStorage.setItem("recruiterFormData", JSON.stringify({ idNumber: "XXXXXX234F" }));
    sessionStorage.setItem("recruiterFormData", JSON.stringify({ idNumber: "XXXXXX234F" }));
    localStorage.setItem("theme", "light");

    clearAuthStorage();

    expect(localStorage.getItem("candidate_personal_info")).toBeNull();
    expect(sessionStorage.getItem("candidate_personal_info")).toBeNull();
    expect(localStorage.getItem("managed_hiring_hr_accounts")).toBeNull();
    expect(sessionStorage.getItem("managed_hiring_hr_accounts")).toBeNull();
    expect(localStorage.getItem("recruiterFormData")).toBeNull();
    expect(sessionStorage.getItem("recruiterFormData")).toBeNull();
    expect(localStorage.getItem("theme")).toBe("light");
  });
});
