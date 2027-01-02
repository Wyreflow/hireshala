import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  hydrateSessionFromCookie: vi.fn(),
  hasStoredSessionHint: vi.fn(),
  hasToken: vi.fn(),
  getToken: vi.fn(),
  throwInAdmin: false,
}));

vi.mock("../utils/helper/getTokenForPrivateApi", () => ({
  default: vi.fn(),
  hasStoredSessionHint: mocks.hasStoredSessionHint,
  hydrateSessionFromCookie: mocks.hydrateSessionFromCookie,
}));

vi.mock("../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    hasToken: mocks.hasToken,
    getToken: mocks.getToken,
  },
}));

vi.mock("../routes/PublicRoute", () => ({
  default: () => <div data-testid="public-route">Public Landing Ready</div>,
}));

vi.mock("../routes/AdminRoute", () => ({
  default: function MockAdminRoute() {
    const navigate = useNavigate();
    if (mocks.throwInAdmin) {
      throw new Error("Simulated route crash");
    }
    return (
      <div data-testid="admin-route">
        Admin Ready
        <button type="button" onClick={() => navigate("/admin/users")}>
          Go Users
        </button>
      </div>
    );
  },
}));

vi.mock("../routes/RecruiterRoute", () => ({
  default: () => <div>Recruiter</div>,
}));
vi.mock("../routes/RecruiterManageHiringRoute", () => ({
  default: () => <div>ManageHiring</div>,
}));
vi.mock("../routes/HrManagerRoute", () => ({
  default: () => <div>HrManager</div>,
}));
vi.mock("../routes/StudentPortalRoute", () => ({
  default: () => <div>Student</div>,
}));

import App from "../App";
import API from "../utils/api";
import PrivateApi from "../utils/privateApi";
import {
  attemptChunkRecoveryReload,
  isChunkLoadError,
  registerChunkErrorRecovery,
} from "../utils/chunkRecovery";
import { getPublicProgramPricing } from "../services/programPricing.service";

describe("Frontend rendering resilience & startup waterfall fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mocks.throwInAdmin = false;
    mocks.hasToken.mockReturnValue(false);
    mocks.getToken.mockReturnValue(null);
    mocks.hasStoredSessionHint.mockReturnValue(true);
    mocks.hydrateSessionFromCookie.mockResolvedValue({ success: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders public routes immediately without blocking behind session hydration", async () => {
    let resolveHydration;
    mocks.hydrateSessionFromCookie.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveHydration = resolve;
        }),
    );

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("public-route")).toBeInTheDocument();

    await act(async () => {
      resolveHydration({ success: false });
    });
  });

  it("hydrates protected routes once and does not restart hydration on route change", async () => {
    let resolveHydration;
    mocks.hydrateSessionFromCookie.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveHydration = resolve;
        }),
    );

    const { rerender } = render(
      <MemoryRouter initialEntries={["/admin/dashboard"]}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId("admin-route")).not.toBeInTheDocument();
    expect(mocks.hydrateSessionFromCookie).toHaveBeenCalledTimes(1);

    rerender(
      <MemoryRouter initialEntries={["/admin/users"]}>
        <App />
      </MemoryRouter>,
    );

    expect(mocks.hydrateSessionFromCookie).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveHydration({ success: true, data: { token: "header.payload.sig" } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("admin-route")).toBeInTheDocument();
    });
  });

  it("catches render errors across routes via RouteErrorBoundary", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.hasStoredSessionHint.mockReturnValue(false);
    mocks.throwInAdmin = true;

    render(
      <MemoryRouter initialEntries={["/admin/dashboard"]}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload Page" })).toBeInTheDocument();
  });

  it("configures request timeouts on both API and PrivateApi", () => {
    expect(API.defaults.timeout).toBeGreaterThan(0);
    expect(PrivateApi.defaults.timeout).toBeGreaterThan(0);
  });

  it("detects chunk load errors and guards against reload loops", () => {
    expect(
      isChunkLoadError(new Error("Failed to fetch dynamically imported module: /assets/Foo.js")),
    ).toBe(true);
    expect(isChunkLoadError(new Error("Normal validation error"))).toBe(false);

    const reloadMock = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload: reloadMock });

    expect(attemptChunkRecoveryReload()).toBe(true);
    expect(reloadMock).toHaveBeenCalledTimes(1);

    // Second attempt inside cooldown window should not loop
    expect(attemptChunkRecoveryReload()).toBe(false);
    expect(reloadMock).toHaveBeenCalledTimes(1);

    sessionStorage.clear();
    const unregister = registerChunkErrorRecovery();
    const preloadEvent = new Event("vite:preloadError", { cancelable: true });
    window.dispatchEvent(preloadEvent);
    expect(preloadEvent.defaultPrevented).toBe(true);
    expect(reloadMock).toHaveBeenCalledTimes(2);
    unregister();
  });

  it("coalesces concurrent getPublicProgramPricing requests into one API call", async () => {
    const getSpy = vi.spyOn(API, "get").mockResolvedValueOnce({
      data: { data: [{ key: "INTERNSHIP_PROGRAM", price: 9999 }] },
    });

    const [a, b] = await Promise.all([
      getPublicProgramPricing(),
      getPublicProgramPricing(),
    ]);

    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(a).toEqual([{ key: "INTERNSHIP_PROGRAM", price: 9999 }]);
    expect(b).toEqual(a);
  });
});
