import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const sessionState = vi.hoisted(() => ({
  token: "expired-student-token",
  role: "student",
  verifiedUser: { role: "student" },
  hydrate: vi.fn(),
}));

vi.mock("../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getToken: () => sessionState.token,
    getPayload: (token) => ({
      valid: true,
      expired: String(token).startsWith("expired-"),
      payload: { role: sessionState.role },
    }),
    getVerifiedUser: () => sessionState.verifiedUser,
  },
}));

vi.mock("../../utils/helper/getTokenForPrivateApi", () => ({
  ensureVerifiedAuthUser: async () => sessionState.verifiedUser,
  hydrateSessionFromCookie: (...args) => sessionState.hydrate(...args),
}));

vi.mock("../../utils/sessionEvents", () => ({
  subscribeSessionRevocation: () => () => {},
}));

vi.mock("../authUtils", () => ({
  isTokenValid: (token) => String(token).startsWith("fresh-"),
  getUserRole: () => sessionState.role,
  getRoleDashboard: () => `/${sessionState.role}/dashboard`,
  hasRequiredRole: () => true,
}));

vi.mock("../../utils/helper/subAdminAccess", () => ({
  canSubAdminAccessAdminPath: () => true,
  getFirstAllowedAdminPath: () => "/admin/dashboard",
  getGrantedFrontendModuleIds: () => [],
  getStoredAuthUser: () => sessionState.verifiedUser,
  hasKnownPermissions: () => false,
  isStoredSubAdmin: () => false,
}));

import ProtectedRoute from "../ProtectedRoute";

describe("ProtectedRoute student session recovery", () => {
  it("refreshes an expired student access token before redirecting", async () => {
    sessionState.token = "expired-student-token";
    sessionState.verifiedUser = { role: "student" };
    sessionState.hydrate.mockImplementation(async () => {
      sessionState.token = "fresh-student-token";
      window.dispatchEvent(new Event("hireshala:auth-set"));
      return { success: true, data: { token: sessionState.token } };
    });

    render(
      <MemoryRouter initialEntries={["/student/dashboard"]}>
        <Routes>
          <Route
            element={
              <ProtectedRoute
                redirectTo="/student-login"
                allowedRoles={["student"]}
              />
            }
          >
            <Route
              path="/student/dashboard"
              element={<div>Student dashboard</div>}
            />
          </Route>
          <Route path="/student-login" element={<div>Student login</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText("Student dashboard")).toBeInTheDocument(),
    );
    expect(sessionState.hydrate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Student login")).not.toBeInTheDocument();
  });

  it("refreshes an expired recruiter or admin access token before redirecting", async () => {
    sessionState.hydrate.mockClear();
    sessionState.token = "expired-recruiter-token";
    sessionState.role = "recruiter";
    sessionState.verifiedUser = { role: "recruiter", profileCompleted: true, companyProfileCompleted: true };
    sessionState.hydrate.mockImplementation(async () => {
      sessionState.token = "fresh-recruiter-token";
      window.dispatchEvent(new Event("hireshala:auth-set"));
      return { success: true, data: { token: sessionState.token } };
    });

    render(
      <MemoryRouter initialEntries={["/recruiter/dashboard"]}>
        <Routes>
          <Route
            element={
              <ProtectedRoute
                redirectTo="/recruiter-login"
                allowedRoles={["recruiter"]}
              />
            }
          >
            <Route
              path="/recruiter/dashboard"
              element={<div>Recruiter dashboard</div>}
            />
          </Route>
          <Route path="/recruiter-login" element={<div>Recruiter login</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText("Recruiter dashboard")).toBeInTheDocument(),
    );
    expect(sessionState.hydrate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Recruiter login")).not.toBeInTheDocument();
  });
});
