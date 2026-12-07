import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

const mockNavigate = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockAdminLogin = vi.fn();
const mockHandleSignOut = vi.fn();

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("react-hot-toast", () => ({
  default: {
    success: (...args) => mockToastSuccess(...args),
    error: (...args) => mockToastError(...args),
  },
}));

vi.mock("../services/admin/admin-auth", () => ({
  adminLogin: (...args) => mockAdminLogin(...args),
}));

vi.mock("../pages/auth/AdminLogin/components/AdminLeftHero", () => ({
  default: () => <div data-testid="admin-left-hero" />,
}));

vi.mock("../pages/auth/ForgotPassword/ForgotPassword", () => ({
  default: ({ isOpen, onClose }) =>
    isOpen ? (
      <div data-testid="forgot-password-modal">
        <button type="button" onClick={onClose}>
          Close Forgot
        </button>
      </div>
    ) : null,
}));

vi.mock("../components/Common_ui/Logout/LogoutModal", () => ({
  default: ({ isOpen, onClose, onConfirm, panelName }) =>
    isOpen ? (
      <div data-testid="logout-modal" data-panel-name={panelName}>
        <span>{panelName}</span>
        <button type="button" onClick={onConfirm}>
          Confirm Logout
        </button>
        <button type="button" onClick={onClose}>
          Cancel Logout
        </button>
      </div>
    ) : null,
}));

vi.mock("../layouts/PublicLayout", async () => {
  const { Outlet } = await import("react-router-dom");
  return { default: () => <Outlet /> };
});

vi.mock("../pages/landing_page/Home/Home", () => ({
  default: () => <div>Public Home Page</div>,
}));

vi.mock("../pages/landing_page/Internships/InternshipList", () => ({
  default: () => <div>Public Internships Page</div>,
}));

vi.mock("../pages/landing_page/Jobs/JobsList", () => ({
  default: () => <div>Public Jobs Page</div>,
}));

vi.mock("../pages/hrmanagerportal/ManagerDashboard", () => ({
  default: () => (
    <div>
      <div>Premium Job Manager Portal Page</div>
      <div id="dashboard-overview">Overview Section</div>
      <div id="monthly-hr-performance">Monthly Section</div>
    </div>
  ),
}));

vi.mock("../pages/admin/Dashboard/Dashboard", () => ({
  default: () => <div>Admin Overview Page</div>,
}));

vi.mock("../hooks/useLogout", () => ({
  useLogout: () => ({
    isLogoutModalOpen: false,
    openLogoutModal: vi.fn(),
    closeLogoutModal: vi.fn(),
    handleSignOut: mockHandleSignOut,
  }),
}));

import ManagedHiringSidebar from "../components/layout/Sidebar/ManagedHiringSidebar";
import ManagerPortalLayout from "../pages/hrmanagerportal/ManagerPortalLayout";
import AdminHeader from "../components/layout/TopHeader/AdminHeader";
import AdminLogin from "../pages/auth/AdminLogin/AdminLogin";
import AdminRouter from "../routes/AdminRoute";
import HrManagerRoute from "../routes/HrManagerRoute";
import PublicRoute from "../routes/PublicRoute";

const makeJwt = (payloadObj) => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify(payloadObj));
  return `${header}.${payload}.signature`;
};

describe("Premium Job Manager portal, sidebar, login, and routing", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe("ManagedHiringSidebar", () => {
    it("renders all 6 section items, supports section selection, collapse toggle, and mobile close", () => {
      const onSelectSection = vi.fn();
      const onToggleCollapse = vi.fn();
      const onCloseMobile = vi.fn();

      const { rerender } = render(
        <ManagedHiringSidebar
          isCollapsed={false}
          onToggleCollapse={onToggleCollapse}
          isMobileOpen={true}
          onCloseMobile={onCloseMobile}
          activeSection="dashboard-overview"
          onSelectSection={onSelectSection}
        />
      );

      expect(screen.getAllByText("Job Manager").length).toBeGreaterThan(0);

      fireEvent.click(screen.getAllByRole("button", { name: /hr team performance/i })[0]);
      expect(onSelectSection).toHaveBeenCalledWith("monthly-hr-performance");
      expect(onCloseMobile).toHaveBeenCalled();

      fireEvent.click(screen.getAllByRole("button", { name: /collapse sidebar/i })[0]);
      expect(onToggleCollapse).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole("button", { name: /close sidebar backdrop/i }));
      expect(onCloseMobile).toHaveBeenCalledTimes(2);

      // Collapsed view hides labels and renders expand button
      rerender(
        <ManagedHiringSidebar
          isCollapsed={true}
          onToggleCollapse={onToggleCollapse}
          isMobileOpen={false}
          onCloseMobile={onCloseMobile}
          activeSection="hr-leaderboard"
          onSelectSection={onSelectSection}
        />
      );

      expect(screen.getAllByRole("button", { name: /expand sidebar/i }).length).toBeGreaterThan(0);
      expect(screen.queryByText("HR Team Performance")).not.toBeInTheDocument();
    });
  });

  describe("ManagerPortalLayout", () => {
    it("shows logged-in manager details, works with sidebar sections & notifications, and signs out cleanly", async () => {
      localStorage.setItem("token", makeJwt({ role: "manager", exp: Math.floor(Date.now() / 1000) + 3600 }));
      localStorage.setItem("userRole", "manager");
      localStorage.setItem(
        "user",
        JSON.stringify({
          fullName: "Priya Nair",
          email: "priya@hireshala.com",
          managerID: "HSMG-007",
        })
      );

      Element.prototype.scrollTo = vi.fn();

      render(
        <MemoryRouter initialEntries={["/premium-job-manager"]}>
          <Routes>
            <Route path="/premium-job-manager" element={<ManagerPortalLayout />}>
              <Route
                index
                element={
                  <div>
                    <div id="dashboard-overview">Overview</div>
                    <div id="monthly-hr-performance">Monthly Performance</div>
                  </div>
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText("Priya Nair")).toBeInTheDocument();
      expect(screen.getByText("HSMG-007")).toBeInTheDocument();

      // Sidebar section click
      fireEvent.click(screen.getAllByRole("button", { name: /hr team performance/i })[0]);
      expect(Element.prototype.scrollTo).toHaveBeenCalled();

      // Desktop sidebar collapse toggle
      fireEvent.click(screen.getAllByRole("button", { name: /collapse sidebar/i })[0]);
      expect(screen.getAllByRole("button", { name: /expand sidebar/i }).length).toBeGreaterThan(0);

      // Notifications drawer
      fireEvent.click(screen.getByRole("button", { name: /view notifications/i }));
      expect(screen.getByText("Notifications")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /mark all as read/i }));
      expect(mockToastSuccess).toHaveBeenCalledWith("All notifications marked as read");
      fireEvent.click(screen.getByRole("button", { name: /^close$/i }));

      // Profile dropdown & Sign Out confirmation
      fireEvent.click(screen.getByRole("button", { name: /user profile menu/i }));
      expect(screen.getByText("priya@hireshala.com")).toBeInTheDocument();
      expect(screen.getByText("HSMG-007 · Job Manager")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /sign out/i }));

      expect(
        screen.getByText("Are you sure you want to exit Job Manager Portal?")
      ).toBeInTheDocument();
      const signOutButtons = screen.getAllByRole("button", { name: /^sign out$/i });
      fireEvent.click(signOutButtons[signOutButtons.length - 1]);

      expect(localStorage.getItem("token")).toBeNull();
      expect(localStorage.getItem("userRole")).toBeNull();
      expect(mockNavigate).toHaveBeenCalledWith("/hs-secure-root-9874/login", {
        replace: true,
      });
    });

    it("falls back cleanly when user localStorage JSON is invalid", () => {
      localStorage.setItem("user", "{bad-json");

      render(
        <MemoryRouter initialEntries={["/premium-job-manager"]}>
          <Routes>
            <Route path="/premium-job-manager" element={<ManagerPortalLayout />}>
              <Route index element={<div>Child Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getAllByText("Job Manager").length).toBeGreaterThan(0);
    });
  });

  describe("AdminHeader", () => {
    it("displays admin identity and menu items", () => {
      localStorage.setItem("userRole", "admin");
      // The header shows the name and email of the signed-in user.
      localStorage.setItem(
        "user",
        JSON.stringify({ name: "Shekhar Malhotra", email: "shekharmalhotra21@gmail.com" })
      );

      render(
        <MemoryRouter initialEntries={["/admin/dashboard"]}>
          <AdminHeader toggleSidebar={vi.fn()} />
        </MemoryRouter>
      );

      expect(screen.getByText("Admin")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /admin/i }));

      expect(screen.getByText("Shekhar Malhotra")).toBeInTheDocument();
      expect(screen.getByText("shekharmalhotra21@gmail.com")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /your profile/i })).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /sub-admin management/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /pricing management/i })
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /settings/i })).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole("button", { name: /close profile dropdown backdrop/i })
      );
      expect(screen.queryByText("Shekhar Malhotra")).not.toBeInTheDocument();
    });
  });

  describe("AdminLogin", () => {
    it("validates fields, toggles password & forgot modal, and navigates back", () => {
      render(
        <MemoryRouter>
          <AdminLogin />
        </MemoryRouter>
      );

      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
      expect(screen.getByText("Email address is required")).toBeInTheDocument();
      expect(screen.getByText("Password is required")).toBeInTheDocument();

      const emailInput = screen.getByLabelText(/email address/i);
      const passwordInput = screen.getByLabelText(/^password$/i);
      const form = emailInput.closest("form");

      fireEvent.change(emailInput, { target: { value: "invalid-email" } });
      fireEvent.change(passwordInput, { target: { value: "123" } });
      fireEvent.submit(form);
      expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
      expect(
        screen.getByText("Password must be at least 6 characters")
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /show password/i }));
      expect(passwordInput).toHaveAttribute("type", "text");
      fireEvent.click(screen.getByRole("button", { name: /hide password/i }));
      expect(passwordInput).toHaveAttribute("type", "password");

      fireEvent.click(screen.getByRole("button", { name: /forgot password\?/i }));
      expect(screen.getByTestId("forgot-password-modal")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /close forgot/i }));
      expect(
        screen.queryByTestId("forgot-password-modal")
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /go back/i }));
      expect(mockNavigate).toHaveBeenCalled();
    });

    it("redirects manager role to /premium-job-manager after login and handles errors", async () => {
      mockAdminLogin.mockImplementation(async () => {
        localStorage.setItem("userRole", "manager");
        return { success: true };
      });

      render(
        <MemoryRouter>
          <AdminLogin />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByLabelText(/email address/i), {
        target: { value: "manager@hireshala.com" },
      });
      fireEvent.change(screen.getByLabelText(/^password$/i), {
        target: { value: "Password@123" },
      });
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith("/premium-job-manager");
      });
      expect(mockToastSuccess).toHaveBeenCalled();

      mockAdminLogin.mockResolvedValueOnce({
        success: false,
        error: { message: "Account expired" },
      });
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith("Account expired");
      });

      mockAdminLogin.mockRejectedValueOnce(new Error("Network failure"));
      fireEvent.click(screen.getByRole("button", { name: /log in/i }));
      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          "An unexpected error occurred. Please try again."
        );
      });
    });
  });

  describe("HrManagerRoute, AdminRouter & PublicRoute role guards", () => {
    it("protects /premium-job-manager, allows manager & admin, and blocks manager from /admin/dashboard", async () => {
      // Unauthenticated user redirects to admin login
      const { unmount } = render(
        <MemoryRouter initialEntries={["/premium-job-manager"]}>
          <Routes>
            <Route path="/premium-job-manager/*" element={<HrManagerRoute />} />
            <Route
              path="/hs-secure-root-9874/login"
              element={<div>Admin Login Page</div>}
            />
          </Routes>
        </MemoryRouter>
      );
      expect(await screen.findByText("Admin Login Page")).toBeInTheDocument();
      unmount();

      // Authenticated manager accesses /premium-job-manager
      const managerToken = makeJwt({
        role: "manager",
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      localStorage.setItem("token", managerToken);
      localStorage.setItem("userRole", "manager");

      const mgrView = render(
        <MemoryRouter initialEntries={["/premium-job-manager"]}>
          <Routes>
            <Route path="/premium-job-manager/*" element={<HrManagerRoute />} />
          </Routes>
        </MemoryRouter>
      );
      expect(
        await screen.findByText("Premium Job Manager Portal Page")
      ).toBeInTheDocument();
      mgrView.unmount();

      // Manager attempting strict admin route should redirect to /premium-job-manager
      render(
        <MemoryRouter initialEntries={["/admin/dashboard"]}>
          <Routes>
            <Route path="/admin/*" element={<AdminRouter />} />
            <Route
              path="/premium-job-manager"
              element={<div>Redirected Manager Portal</div>}
            />
          </Routes>
        </MemoryRouter>
      );

      expect(
        await screen.findByText("Redirected Manager Portal")
      ).toBeInTheDocument();
    });

    it("redirects logged-in manager, admin, recruiter, and candidate from PublicRouteGuard", async () => {
      const renderPublic = (role, initialPath = "/") => {
        const token = makeJwt({
          role,
          exp: Math.floor(Date.now() / 1000) + 3600,
        });
        localStorage.setItem("token", token);
        localStorage.setItem("userRole", role);

        return render(
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/*" element={<PublicRoute />} />
              <Route
                path="/premium-job-manager"
                element={<div>Redirected Manager</div>}
              />
              <Route
                path="/admin/dashboard"
                element={<div>Redirected Admin</div>}
              />
              <Route
                path="/recruiter/dashboard"
                element={<div>Redirected Recruiter</div>}
              />
              <Route
                path="/student/dashboard"
                element={<div>Redirected Student</div>}
              />
              <Route
                path="/student/opportunities/internship"
                element={<div>Redirected Student Internships</div>}
              />
              <Route
                path="/student/opportunities/job"
                element={<div>Redirected Student Jobs</div>}
              />
            </Routes>
          </MemoryRouter>
        );
      };

      let view = renderPublic("manager", "/");
      expect(await screen.findByText("Redirected Manager")).toBeInTheDocument();
      view.unmount();

      view = renderPublic("premium-job-manager", "/");
      expect(await screen.findByText("Redirected Manager")).toBeInTheDocument();
      view.unmount();

      view = renderPublic("subadmin", "/");
      expect(await screen.findByText("Redirected Admin")).toBeInTheDocument();
      view.unmount();

      view = renderPublic("recruiter", "/");
      expect(await screen.findByText("Redirected Recruiter")).toBeInTheDocument();
      view.unmount();

      view = renderPublic("candidate", "/");
      expect(await screen.findByText("Redirected Student")).toBeInTheDocument();
      view.unmount();

      view = renderPublic("student", "/internships");
      expect(
        await screen.findByText("Redirected Student Internships")
      ).toBeInTheDocument();
      view.unmount();

      view = renderPublic("student", "/jobs");
      expect(
        await screen.findByText("Redirected Student Jobs")
      ).toBeInTheDocument();
      view.unmount();

      localStorage.clear();
      render(
        <MemoryRouter initialEntries={["/"]}>
          <PublicRoute />
        </MemoryRouter>
      );
      expect(await screen.findByText("Public Home Page")).toBeInTheDocument();
    });
  });
});
