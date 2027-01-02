import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const mockGetUnreadCount = vi.fn();

vi.mock("../../../../services/recruiter/recruiter-notification", () => ({
  getRecruiterNotifications: vi.fn().mockResolvedValue({
    success: true,
    data: { data: { notifications: [], pagination: { total: 0 } } },
  }),
  getRecruiterUnreadNotificationCount: (...args) => mockGetUnreadCount(...args),
  markRecruiterNotificationAsRead: vi.fn().mockResolvedValue({ success: true }),
  markRecruiterAllNotificationsAsRead: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("../../../../services/recruiter/recruiter-profile", () => ({
  recruiterProfile: vi.fn().mockResolvedValue({
    success: true,
    data: { data: { firstName: "Priya", lastName: "Sharma", email: "priya@hireshala.com" } },
  }),
}));

vi.mock("../../../../hooks/useLogout", () => ({
  useLogout: () => ({
    isLogoutModalOpen: false,
    openLogoutModal: vi.fn(),
    closeLogoutModal: vi.fn(),
    handleSignOut: vi.fn(),
  }),
}));

vi.mock("../../../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getToken: () => "header.payload.signature",
    getVerifiedUser: () => null,
    getRecruiterUniqueId: () => "HSR-101",
    getRecruiterSignupInfo: () => ({
      firstName: "Priya",
      lastName: "Sharma",
      email: "priya@hireshala.com",
    }),
  },
}));

vi.mock("../../../../routes/ProtectedRoute", async () => {
  const { Outlet } = await import("react-router-dom");
  return { default: () => <Outlet /> };
});

vi.mock("../../../../layouts/RecruiterManageHiringLayout", async () => {
  const { Outlet } = await import("react-router-dom");
  return { default: () => <Outlet /> };
});

vi.mock("../../Dashboard/component/RecruiterDashboard", () => ({
  default: () => <div>Premium Dashboard</div>,
}));

import ManagedRecruiterNavbar from "../RecruiterNavbar";
import SharedRecruiterNavbar from "../../../recruiter/Navbar/RecruiterNavbar";
import RecruiterManageHiringRoute from "../../../../routes/RecruiterManageHiringRoute";

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location-path">{location.pathname}</div>;
}

describe("Premium Recruiter Portal notification removal", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockGetUnreadCount.mockResolvedValue({
      success: true,
      data: { data: { unreadCount: 3 } },
    });
  });

  it("omits the notification icon and unread-count fetch in the managed hiring navbar", () => {
    render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/dashboard"]}>
        <ManagedRecruiterNavbar />
      </MemoryRouter>
    );

    expect(screen.queryByRole("button", { name: /notifications/i })).not.toBeInTheDocument();
    const profileTrigger = screen.getByRole("button", { name: /user profile menu/i });
    expect(profileTrigger).toBeInTheDocument();
    expect(profileTrigger.querySelector("img")).toBeNull();
    expect(profileTrigger.querySelector(".bg-emerald-400, .bg-emerald-500")).toBeNull();
    expect(screen.getByText("PS")).toBeInTheDocument();
    expect(screen.getByText("Priya Sharma")).toBeInTheDocument();
    expect(screen.getByText("Recruiter Account")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /hireshala logo/i })).toHaveAttribute(
      "href",
      "/premium-hr-recruiter/dashboard"
    );
    expect(mockGetUnreadCount).not.toHaveBeenCalled();
  });

  it.each([
    "/premium-hr-recruiter/post-job",
    "/recruiter-manage-hiring/post-internship",
  ])("hides the notification icon in shared recruiter navbar on %s", (pathname) => {
    render(
      <MemoryRouter initialEntries={[pathname]}>
        <SharedRecruiterNavbar />
      </MemoryRouter>
    );

    expect(screen.queryByRole("button", { name: /notifications/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /user profile menu/i })).toBeInTheDocument();
    expect(mockGetUnreadCount).not.toHaveBeenCalled();
  });

  it("keeps the notification icon and drawer active in the standard recruiter portal", async () => {
    render(
      <MemoryRouter initialEntries={["/recruiter/dashboard"]}>
        <SharedRecruiterNavbar />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockGetUnreadCount).toHaveBeenCalledTimes(1);
    });

    const bellButton = await screen.findByRole("button", { name: /view notifications \(3 unread\)/i });
    expect(bellButton).toBeInTheDocument();

    expect(screen.getByText("HSR-101")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /user profile menu/i }));
    expect(await screen.findByText("ID: HSR-101")).toBeInTheDocument();
    expect(screen.getByText("priya@hireshala.com")).toBeInTheDocument();

    fireEvent.click(bellButton);
    expect(await screen.findByText(/All \(/i)).toBeInTheDocument();
  });

  it("redirects /premium-hr-recruiter/notifications to dashboard", async () => {
    render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/notifications"]}>
        <LocationDisplay />
        <Routes>
          <Route path="/premium-hr-recruiter/*" element={<RecruiterManageHiringRoute />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Premium Dashboard")).toBeInTheDocument();
    expect(screen.getByTestId("location-path")).toHaveTextContent(
      "/premium-hr-recruiter/dashboard"
    );
  });
});
