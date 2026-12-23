import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const sessionState = vi.hoisted(() => ({
  token: "expired-student-token",
  verifiedUser: { role: "student" },
  hydrate: vi.fn(),
}));

vi.mock("../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getToken: () => sessionState.token,
    getPayload: (token) => ({
      valid: true,
      expired: token === "expired-student-token",
      payload: { role: "student" },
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
  isTokenValid: (token) => token === "fresh-student-token",
  getUserRole: () => "student",
  getRoleDashboard: () => "/student/dashboard",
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
});
