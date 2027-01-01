import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

const { mockToken, mockVerifiedUser } = vi.hoisted(() => ({
  mockToken: { current: "header.payload.sig" },
  mockVerifiedUser: { current: null },
}));

vi.mock("../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getToken: () => mockToken.current,
    getPayload: () => ({
      valid: true,
      expired: false,
      payload: { role: mockVerifiedUser.current?.role || "recruiter" },
    }),
    getVerifiedUser: () => mockVerifiedUser.current,
    setVerifiedUser: (u) => {
      mockVerifiedUser.current = u;
    },
  },
}));

vi.mock("../../utils/helper/getTokenForPrivateApi", () => ({
  ensureVerifiedAuthUser: vi.fn(async () => mockVerifiedUser.current),
}));

vi.mock("../../utils/sessionEvents", () => ({
  subscribeSessionRevocation: () => () => {},
}));

vi.mock("../../routes/authUtils", () => ({
  isTokenValid: () => true,
  getUserRole: () => mockVerifiedUser.current?.role || "recruiter",
  getRoleDashboard: () => "/recruiter/dashboard",
  hasRequiredRole: () => true,
}));

vi.mock("../../utils/helper/subAdminAccess", () => ({
  canSubAdminAccessAdminPath: () => true,
  getFirstAllowedAdminPath: () => "/admin/dashboard",
  getGrantedFrontendModuleIds: () => [],
  getStoredAuthUser: () => mockVerifiedUser.current,
  hasKnownPermissions: () => false,
  isStoredSubAdmin: () => false,
}));

import ProtectedRoute from "../ProtectedRoute";
import RecruiterProfileDropdown from "../../pages/recruiter/Navbar/components/RecruiterProfileDropdown";
import NotificationBell from "../../pages/recruiter/Navbar/components/NotificationBell";

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<ProtectedRoute redirectTo="/recruiter-login" />}>
          <Route path="/recruiter/info" element={<div>Recruiter Info Page</div>} />
          <Route path="/recruiter/company-info" element={<div>Company Info Page</div>} />
          <Route path="/recruiter/dashboard" element={<div>Recruiter Dashboard</div>} />
          <Route path="/recruiter/post-job" element={<div>Post Job Page</div>} />
          <Route path="/premium-hr-recruiter/dashboard" element={<div>Managed Dashboard</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

describe("ProtectedRoute compulsory recruiter profile gate", () => {
  beforeEach(() => {
    mockToken.current = "header.payload.sig";
  });

  it("blocks /recruiter/dashboard and /recruiter/company-info when recruiter info is incomplete", () => {
    mockVerifiedUser.current = {
      id: "r1",
      role: "recruiter",
      profileCompleted: false,
      companyProfileCompleted: false,
    };

    const { unmount } = renderAt("/recruiter/dashboard");
    expect(screen.getByText("Recruiter Info Page")).toBeInTheDocument();
    unmount();

    renderAt("/recruiter/company-info");
    expect(screen.getByText("Recruiter Info Page")).toBeInTheDocument();
  });

  it("blocks /recruiter/dashboard and /recruiter/post-job until company info is also completed", () => {
    mockVerifiedUser.current = {
      id: "r1",
      role: "recruiter",
      profileCompleted: true,
      companyProfileCompleted: false,
    };

    const { unmount } = renderAt("/recruiter/dashboard");
    expect(screen.getByText("Company Info Page")).toBeInTheDocument();
    unmount();

    renderAt("/recruiter/post-job");
    expect(screen.getByText("Company Info Page")).toBeInTheDocument();
  });

  it("allows full platform access once both recruiter and company profiles are completed", () => {
    mockVerifiedUser.current = {
      id: "r1",
      role: "recruiter",
      profileCompleted: true,
      companyProfileCompleted: true,
    };

    renderAt("/recruiter/dashboard");
    expect(screen.getByText("Recruiter Dashboard")).toBeInTheDocument();
  });

  it("disables navbar bell and dropdown links with lock icons while profile setup is incomplete", () => {
    const onBellClick = vi.fn();
    render(
      <MemoryRouter>
        <NotificationBell unreadCount={3} onClick={onBellClick} locked />
        <RecruiterProfileDropdown
          recruiterInfo={{ firstName: "Sogaya", lastName: "Bhai", uniqueId: "HSRED7D7A" }}
          onSignOutClick={vi.fn()}
          locked
        />
      </MemoryRouter>
    );

    const bellButton = screen.getByRole("button", { name: /notifications locked/i });
    expect(bellButton).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /user profile menu/i }));
    for (const label of ["Your Profile", "Plans & Pricing", "Settings"]) {
      const btn = screen.getByRole("button", { name: new RegExp(label, "i") });
      expect(btn).toBeDisabled();
    }
    expect(screen.getAllByLabelText("Locked")).toHaveLength(3);
    expect(screen.getByRole("button", { name: /sign out/i })).not.toBeDisabled();
  });
});
