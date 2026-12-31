import { describe, it, expect, vi, beforeEach } from "vitest";
import API from "../../../utils/api";
import PrivateApi from "../../../utils/privateApi";
import { loginWithCredentials } from "../../constants/constantServices";
import {
  getCompanyDirectory,
  recruiterLogin,
  recruiterSignup,
} from "../recruiter-auth";

vi.mock("../../../utils/api", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

vi.mock("../../../utils/privateApi", () => ({
  default: { get: vi.fn() },
}));

vi.mock("../../constants/constantServices", async () => {
  const actual = await vi.importActual("../../constants/constantServices");
  return {
    ...actual,
    loginWithCredentials: vi.fn(),
  };
});

describe("recruiter auth services", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends companyId when a directory company was selected", async () => {
    API.post.mockResolvedValue({ data: { success: true, data: { user: { role: "recruiter" } } } });

    await recruiterSignup({
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Acme Inc",
      companyId: "65b2a1f8c1234567890abcde",
      email: "asha@acme.com",
      password: "Strong@123",
      confirmPassword: "Strong@123",
    });

    expect(API.post).toHaveBeenCalledWith(
      "/recruiter/signup",
      {
        firstName: "Asha",
        lastName: "Rao",
        companyName: "Acme Inc",
        companyId: "65b2a1f8c1234567890abcde",
        email: "asha@acme.com",
        password: "Strong@123",
        confirmPassword: "Strong@123",
      },
      { suppressErrorToast: true },
    );
  });

  it("omits companyId for a custom/unlisted company", async () => {
    API.post.mockResolvedValue({ data: { success: true, data: {} } });

    await recruiterSignup({
      firstName: "Asha",
      lastName: "Rao",
      companyName: "New Co",
      email: "asha@newco.com",
      password: "Strong@123",
      confirmPassword: "Strong@123",
    });

    const payload = API.post.mock.calls[0][1];
    expect(payload).not.toHaveProperty("companyId");
  });

  it("fetches the public company directory with search params", async () => {
    API.get.mockResolvedValue({ data: { success: true, data: { companies: [] } } });

    const result = await getCompanyDirectory({ search: "acme", limit: 20 });

    expect(API.get).toHaveBeenCalledWith("/companies/directory", {
      params: { search: "acme", limit: 20 },
    });
    expect(result.success).toBe(true);
  });

  it("blocks normal recruiters on the managed login portal", async () => {
    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: "tok", user: { role: "recruiter" } } },
    });
    PrivateApi.get.mockResolvedValue({
      data: { data: { email: "hr@acme.com", isManagedHiringHr: false } },
    });

    const result = await recruiterLogin({
      email: "hr@acme.com",
      password: "Password@123",
      portalType: "managed",
    });

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/restricted to admin-assigned recruiters/i);
  });

  it("blocks managed recruiters on the normal recruiter login portal", async () => {
    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: "tok", user: { role: "recruiter" } } },
    });
    PrivateApi.get.mockResolvedValue({
      data: { data: { email: "managed@hireshala.com", isManagedHiringHr: true } },
    });

    const result = await recruiterLogin({
      email: "managed@hireshala.com",
      password: "Password@123",
      portalType: "recruiter",
    });

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Managed Hiring login portal/i);
  });

  it("allows managed recruiters on the managed login portal", async () => {
    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: "tok", user: { role: "recruiter" } } },
    });
    PrivateApi.get.mockResolvedValue({
      data: { data: { email: "managed@hireshala.com", isManagedHiringHr: true } },
    });

    const result = await recruiterLogin({
      email: "managed@hireshala.com",
      password: "Password@123",
      portalType: "managed",
    });

    expect(result.success).toBe(true);
    expect(result.data.isManagedHiring).toBe(true);
  });

  it("does not grant managed-hiring status based on legacy staff emails without trusted claims (F-34)", async () => {
    for (const staffEmail of ["recruiter@hireshala.com", "rishab@hireshala.com"]) {
      loginWithCredentials.mockResolvedValue({
        data: { data: { accessToken: "tok", user: { role: "recruiter", email: staffEmail } } },
      });
      PrivateApi.get.mockResolvedValue({
        data: { data: { email: staffEmail, isManagedHiringHr: false } },
      });

      const result = await recruiterLogin({
        email: staffEmail,
        password: "Password@123",
        portalType: "managed",
      });

      expect(result.success).toBe(false);
      expect(result.message).toMatch(/restricted to admin-assigned recruiters/i);
    }
  });

  it("marks isFirstLogin true only when user.isFirstLogin is true and profileCompleted is false", async () => {
    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: "tok", user: { role: "recruiter", isFirstLogin: true } } },
    });
    PrivateApi.get.mockResolvedValue({
      data: { data: { email: "new@acme.com", profileCompleted: false } },
    });

    const firstRes = await recruiterLogin({
      email: "new@acme.com",
      password: "Password@123",
      portalType: "recruiter",
    });
    expect(firstRes.success).toBe(true);
    expect(firstRes.data.isFirstLogin).toBe(true);

    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: "tok", user: { role: "recruiter", isFirstLogin: false } } },
    });
    const secondRes = await recruiterLogin({
      email: "new@acme.com",
      password: "Password@123",
      portalType: "recruiter",
    });
    expect(secondRes.success).toBe(true);
    expect(secondRes.data.isFirstLogin).toBe(false);

    loginWithCredentials.mockResolvedValue({
      data: { data: { accessToken: "tok", user: { role: "recruiter", isFirstLogin: true } } },
    });
    PrivateApi.get.mockResolvedValue({
      data: { data: { email: "new@acme.com", profileCompleted: true } },
    });
    const completedRes = await recruiterLogin({
      email: "new@acme.com",
      password: "Password@123",
      portalType: "recruiter",
    });
    expect(completedRes.success).toBe(true);
    expect(completedRes.data.isFirstLogin).toBe(false);
  });
});
