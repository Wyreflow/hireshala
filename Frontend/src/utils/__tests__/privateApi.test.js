import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import PrivateApi, { clearPendingLoginRedirect } from "../privateApi";
import getTokenForPrivateApi from "../helper/getTokenForPrivateApi";

vi.mock("../helper/getTokenForPrivateApi", () => ({
  default: vi.fn(),
}));

vi.mock("../session/tokenExpirationHandler", () => ({
  startTokenExpirationWatcher: vi.fn(),
  stopTokenExpirationWatcher: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe("PrivateApi redirect timer safety", () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    clearPendingLoginRedirect();
  });

  afterEach(() => {
    clearPendingLoginRedirect();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("schedules login redirect when no token is available and cancels via clearPendingLoginRedirect", async () => {
    const replaceMock = vi.fn();
    vi.stubGlobal("window", {
      ...window,
      location: { ...originalLocation, pathname: "/admin/sub-admins", replace: replaceMock },
    });
    getTokenForPrivateApi.mockResolvedValue({ success: false, data: null });

    await expect(PrivateApi.get("/admin/sub-admins")).rejects.toThrow(
      "No authentication token found"
    );

    clearPendingLoginRedirect();
    vi.advanceTimersByTime(2000);
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("executes window.location.replace after delay when timer is not cleared", async () => {
    const replaceMock = vi.fn();
    vi.stubGlobal("window", {
      ...window,
      location: { ...originalLocation, pathname: "/admin/sub-admins", replace: replaceMock },
    });
    getTokenForPrivateApi.mockResolvedValue({ success: false, data: null });

    await expect(PrivateApi.get("/admin/sub-admins")).rejects.toThrow(
      "No authentication token found"
    );

    vi.runAllTimers();
    expect(replaceMock).toHaveBeenCalledWith("/hs-secure-root-9874/login");
  });

  it("does not throw if window is undefined when the redirect timer fires", async () => {
    const replaceMock = vi.fn();
    vi.stubGlobal("window", {
      ...window,
      location: { ...originalLocation, pathname: "/admin/sub-admins", replace: replaceMock },
    });
    getTokenForPrivateApi.mockResolvedValue({ success: false, data: null });

    await expect(PrivateApi.get("/admin/sub-admins")).rejects.toThrow(
      "No authentication token found"
    );

    vi.stubGlobal("window", undefined);
    expect(() => vi.advanceTimersByTime(1200)).not.toThrow();
  });

  it("does not clear storage or redirect to login when token refresh fails transiently", async () => {
    const replaceMock = vi.fn();
    localStorage.setItem("userRole", "student");
    vi.stubGlobal("window", {
      ...window,
      location: { ...originalLocation, pathname: "/student/dashboard", replace: replaceMock },
    });
    getTokenForPrivateApi.mockResolvedValue({
      success: false,
      message: "Failed to refresh token",
      error: { code: "REFRESH_FAILED", status: 503 },
    });

    await expect(PrivateApi.get("/candidate/profile")).rejects.toMatchObject({
      code: "REFRESH_FAILED",
    });

    vi.runAllTimers();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(localStorage.getItem("userRole")).toBe("student");
  });
});
