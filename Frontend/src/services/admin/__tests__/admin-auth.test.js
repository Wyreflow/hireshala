import { describe, it, expect, vi, beforeEach } from "vitest";
import PrivateApi from "../../../utils/privateApi";
import { loginWithCredentials } from "../../constants/constantServices";
import { adminLogin } from "../admin-auth";
import { getRoleDashboard, getUserRole } from "../../../routes/authUtils";

vi.mock("../../../utils/privateApi", () => ({
  default: { get: vi.fn() },
}));

vi.mock("../../constants/constantServices", async () => {
  const actual = await vi.importActual("../../constants/constantServices");
  return { ...actual, loginWithCredentials: vi.fn() };
});

describe("adminLogin role-based authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it.each([
    {
      label: "admin",
      user: { email: "admin@hireshala.com", role: "admin" },
      expectedRole: "admin",
      expectedDashboard: "/admin/dashboard",
    },
    {
      label: "manager",
      user: { email: "manager@hireshala.com", role: "manager" },
      expectedRole: "manager",
      expectedDashboard: "/premium-job-manager",
    },
    {
      label: "managed/premium recruiter",
      user: { email: "premium@hireshala.com", role: "recruiter", isManagedHiring: true },
      profile: { email: "premium@hireshala.com", isManagedHiringHr: true },
      expectedRole: "recruiter",
      expectedDashboard: "/premium-hr-recruiter/dashboard",
      expectedPortalMode: "managed_hiring",
    },
  ])("authenticates $label and resolves $expectedDashboard", async ({
    user,
    profile,
    expectedRole,
    expectedDashboard,
    expectedPortalMode,
  }) => {
    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: `${expectedRole}-tok`, user } },
    });
    if (profile) {
      PrivateApi.get.mockResolvedValue({ data: { data: profile } });
    }

    const result = await adminLogin({ email: user.email, password: "Password@123" });

    expect(result.success).toBe(true);
    expect(getUserRole()).toBe(expectedRole);
    expect(getRoleDashboard(getUserRole())).toBe(expectedDashboard);
    if (expectedPortalMode) {
      expect(localStorage.getItem("recruiterPortalMode")).toBe(expectedPortalMode);
    }
  });

  it.each([
    {
      label: "regular non-managed recruiters",
      user: { email: "hr@acme.com", role: "recruiter" },
      profile: { email: "hr@acme.com", isManagedHiringHr: false },
      expectedMessage: /Recruiter Login portal/i,
    },
    {
      label: "candidate accounts",
      user: { email: "student@example.com", role: "candidate" },
      expectedMessage: /restricted to administrator, manager, and premium recruiter/i,
    },
  ])("blocks $label on admin login", async ({ user, profile, expectedMessage }) => {
    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: "blocked-tok", user } },
    });
    if (profile) {
      PrivateApi.get.mockResolvedValue({ data: { data: profile } });
    }

    const result = await adminLogin({ email: user.email, password: "Password@123" });

    expect(result.success).toBe(false);
    expect(result.message).toMatch(expectedMessage);
    expect(localStorage.getItem("userRole")).toBeNull();
  });

  it("rejects staff emails when trusted managed-hiring claims are absent (F-34)", async () => {
    for (const staffEmail of ["recruiter@hireshala.com", "rishab@hireshala.com"]) {
      loginWithCredentials.mockResolvedValue({
        data: { data: { accessToken: "tok", user: { role: "recruiter", email: staffEmail } } },
      });
      PrivateApi.get.mockResolvedValue({
        data: { data: { email: staffEmail, isManagedHiringHr: false } },
      });

      const result = await adminLogin({ email: staffEmail, password: "Password@123" });

      expect(result.success).toBe(false);
      expect(result.message).toMatch(/Recruiter Login portal/i);
      expect(localStorage.getItem("userRole")).toBeNull();
    }
  });
});
