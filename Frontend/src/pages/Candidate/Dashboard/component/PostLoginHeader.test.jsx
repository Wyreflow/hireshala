import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import PostLoginHeader from "./PostLoginHeader";

/* ───────────── Mocks ───────────── */

vi.mock("../../Notifications/components/NotificationDrawer", () => ({
  default: ({ isOpen, onClose }) =>
    isOpen ? (
      <div data-testid="drawer">
        <button onClick={onClose}>close-drawer</button>
      </div>
    ) : null,
}));

vi.mock("./ContactSupport", () => ({
  default: ({ isOpen, onClose }) =>
    isOpen ? (
      <div data-testid="contact">
        <button onClick={onClose}>close-contact</button>
      </div>
    ) : null,
}));

vi.mock("../../../../components/Common_ui/Logout/LogoutModal", () => ({
  default: ({ isOpen, onClose, onConfirm }) =>
    isOpen ? (
      <div data-testid="logout-modal">
        <button onClick={onClose}>cancel-logout</button>
        <button onClick={onConfirm}>confirm-logout</button>
      </div>
    ) : null,
}));

vi.mock("../../Onboarding/Components/Icons", () => ({
  MailIcon: () => <svg />,
  UserIcon: () => <svg />,
  SettingsIcon: () => <svg />,
  LogoutIcon: () => <svg />,
}));

const logoutMock = vi.hoisted(() => ({
  isLogoutModalOpen: false,
  openLogoutModal: vi.fn(),
  closeLogoutModal: vi.fn(),
  handleSignOut: vi.fn(),
}));
vi.mock("../../../../hooks/useLogout", () => ({ useLogout: () => logoutMock }));

const servicesMock = vi.hoisted(() => ({
  getUnreadNotificationCount: vi.fn(),
}));
vi.mock("../../../../services/candidate/candidateServices", () => servicesMock);

const candidateProfileHookMock = vi.hoisted(() => ({
  useCandidateProfile: vi.fn(),
}));
vi.mock("../../../../hooks/useCandidateProfile", () => candidateProfileHookMock);

/* ───────────── Helpers ───────────── */

const Loc = () => <div data-testid="loc">{useLocation().search}</div>;

const renderHeader = async (props = {}, path = "/student/dashboard") => {
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <PostLoginHeader {...props} />
      <Loc />
    </MemoryRouter>
  );
  await waitFor(() => expect(servicesMock.getUnreadNotificationCount).toHaveBeenCalled());
  return utils;
};

const profileButton = () => screen.getByRole("button", { name: "User profile menu" });
const bellButton = () => screen.getByAltText("Notifications").closest("button");
const hasUnreadDot = () => bellButton().querySelector("span") !== null;

describe("PostLoginHeader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: {},
      isLoading: false,
    });
    servicesMock.getUnreadNotificationCount.mockResolvedValue({ success: false });
    logoutMock.isLogoutModalOpen = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /* ── Title and theme ── */

  it("shows the default and a custom title", async () => {
    const { unmount } = await renderHeader();
    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    unmount();

    await renderHeader({ title: "My Jobs" });
    expect(screen.getByRole("heading", { name: "My Jobs" })).toBeInTheDocument();
  });

  it("uses the full-width blue brand header", async () => {
    const { container } = await renderHeader();
    expect(container.querySelector("header")).toHaveClass("bg-[#012C95]");
    expect(screen.getByAltText("Hireshala Logo")).toBeInTheDocument();
  });

  it("shows the Corporate Launchpad title and premium theme", async () => {
    const { container } = await renderHeader({}, "/student/corporate-launchpad");
    expect(screen.getByRole("heading", { name: "Corporate Launchpad" })).toBeInTheDocument();
    expect(container.querySelector("header")).toHaveClass("bg-[#06328A]");
  });

  it("shows the Internship Program title", async () => {
    await renderHeader({}, "/student/internship-program");
    expect(screen.getByRole("heading", { name: "Internship Program" })).toBeInTheDocument();
  });

  /* ── Sidebar toggle ── */

  it("keeps the hamburger navigation button visible below lg for mobile and tablet views", async () => {
    await renderHeader();
    const toggleBtn = screen.getByRole("button", { name: "Toggle Navigation Menu" });
    expect(toggleBtn).toHaveClass("lg:hidden");
    expect(toggleBtn).not.toHaveClass("md:hidden");
  });

  it("calls onToggle when provided", async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    await renderHeader({ onToggle });
    await user.click(screen.getByRole("button", { name: "Toggle Navigation Menu" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("dispatches toggle-sidebar when no onToggle is given", async () => {
    const handler = vi.fn();
    window.addEventListener("toggle-sidebar", handler);
    const user = userEvent.setup();
    await renderHeader();
    await user.click(screen.getByRole("button", { name: "Toggle Navigation Menu" }));
    expect(handler).toHaveBeenCalledTimes(1);
    window.removeEventListener("toggle-sidebar", handler);
  });

  it("does not render a search bar in the global header on the applications page", async () => {
    await renderHeader({}, "/student/applications");
    expect(screen.queryByPlaceholderText("Search by role, locations, company..."))
      .not.toBeInTheDocument();
  });

  /* ── Profile identity ── */

  it("shows candidate identity in the profile trigger and menu", async () => {
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: {
        firstName: "Priya",
        lastName: "S",
        email: "p@x.com",
        studentId: "U1",
      },
      isLoading: false,
    });
    const user = userEvent.setup();
    await renderHeader();

    const profileTrigger = screen.getByRole("button", { name: "User profile menu" });
    expect(profileTrigger).toHaveAttribute("aria-haspopup", "menu");
    expect(screen.queryByTestId("avatar")).not.toBeInTheDocument();
    expect(profileTrigger.querySelector("img")).toBeNull();
    expect(profileTrigger.querySelector(".bg-emerald-400")).toBeNull();
    expect(screen.getByText("Student Account")).toBeInTheDocument();
    expect(screen.getByText("U1")).toBeInTheDocument();

    await user.click(profileButton());

    expect(screen.getAllByText("Priya S").length).toBeGreaterThan(0);
    expect(screen.getByText("p@x.com")).toBeInTheDocument();
    expect(screen.getByText("ID: U1")).toBeInTheDocument();
  });

  it("does not substitute cached values while the profile is loading", async () => {
    localStorage.setItem("candidate-firstName", "Stale");
    localStorage.setItem("candidate-unique-id", "STALE-ID");
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: {},
      isLoading: true,
    });
    const user = userEvent.setup();
    await renderHeader();

    await user.click(profileButton());

    expect(screen.getAllByText("Loading profile...").length).toBeGreaterThan(0);
    expect(screen.queryByText(/ID: STALE-ID/)).not.toBeInTheDocument();
    expect(screen.queryByText("Stale")).not.toBeInTheDocument();
  });

  it("shows unavailable identity when the profile omits those fields", async () => {
    const user = userEvent.setup();
    await renderHeader();

    await user.click(profileButton());

    expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);
    expect(screen.getByText("ID: Unavailable")).toBeInTheDocument();
  });

  /* ── Unread notifications ── */

  it.each([
    ["data.data.count", { data: { data: { count: 2 } } }],
    ["data.data.unreadCount", { data: { data: { unreadCount: 2 } } }],
    ["data.count", { data: { count: 2 } }],
    ["data.unreadCount", { data: { unreadCount: 2 } }],
  ])("shows the unread badge when the count is in %s", async (_label, payload) => {
    servicesMock.getUnreadNotificationCount.mockResolvedValue({ success: true, ...payload });
    await renderHeader();
    await waitFor(() => expect(hasUnreadDot()).toBe(true));
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("caps a large notification badge and labels the unread count", async () => {
    servicesMock.getUnreadNotificationCount.mockResolvedValue({
      success: true,
      data: { count: 120 },
    });
    await renderHeader();

    await waitFor(() => expect(screen.getByText("99+")).toBeInTheDocument());
    expect(
      screen.getByRole("button", { name: "View notifications (120 unread)" })
    ).toBeInTheDocument();
  });

  it("hides the unread dot when the count is zero", async () => {
    servicesMock.getUnreadNotificationCount.mockResolvedValue({ success: true, data: {} });
    await renderHeader();
    expect(hasUnreadDot()).toBe(false);
  });

  it("logs an unread count failure", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    servicesMock.getUnreadNotificationCount.mockRejectedValue(new Error("fail"));
    await renderHeader();
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(
        "Failed to fetch unread notification count:",
        expect.any(Error)
      )
    );
  });

  it("refetches on the notification-updated event and stops after unmount", async () => {
    const { unmount } = await renderHeader();
    expect(servicesMock.getUnreadNotificationCount).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new Event("notification-updated"));
    });
    await waitFor(() =>
      expect(servicesMock.getUnreadNotificationCount).toHaveBeenCalledTimes(2)
    );

    unmount();
    window.dispatchEvent(new Event("notification-updated"));
    expect(servicesMock.getUnreadNotificationCount).toHaveBeenCalledTimes(2);
  });

  it("opens and closes the notification drawer", async () => {
    const user = userEvent.setup();
    await renderHeader();

    await user.click(bellButton());
    expect(screen.getByTestId("drawer")).toBeInTheDocument();
    await waitFor(() =>
      expect(servicesMock.getUnreadNotificationCount).toHaveBeenCalledTimes(2)
    );

    await user.click(screen.getByText("close-drawer"));
    expect(screen.queryByTestId("drawer")).not.toBeInTheDocument();

    await user.click(bellButton());
    await user.click(bellButton());
    expect(screen.queryByTestId("drawer")).not.toBeInTheDocument();
  });

  /* ── Profile dropdown ── */

  it("shows menu links with the right destinations", async () => {
    const user = userEvent.setup();
    await renderHeader();
    await user.click(profileButton());

    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/student/dashboard");
    expect(screen.getByRole("link", { name: "Your Profile" })).toHaveAttribute("href", "/student/profile");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/candidate/settings");
  });

  it("closes the dropdown after clicking a link", async () => {
    const user = userEvent.setup();
    await renderHeader();
    await user.click(profileButton());
    await user.click(screen.getByRole("link", { name: "Your Profile" }));
    expect(screen.queryByText("Sign Out")).not.toBeInTheDocument();
  });

  it("closes the dropdown from the overlay and the toggle button", async () => {
    const user = userEvent.setup();
    await renderHeader();

    await user.click(profileButton());
    await user.click(screen.getByRole("button", { name: "Close profile menu" }));
    expect(screen.queryByText("Sign Out")).not.toBeInTheDocument();

    await user.click(profileButton());
    expect(screen.getByText("Sign Out")).toBeInTheDocument();
    await user.click(profileButton());
    expect(screen.queryByText("Sign Out")).not.toBeInTheDocument();
  });

  it("opens and closes Contact Us from the menu", async () => {
    const user = userEvent.setup();
    await renderHeader();
    await user.click(profileButton());

    await user.click(screen.getByRole("button", { name: /contact us/i }));
    expect(screen.getByTestId("contact")).toBeInTheDocument();
    expect(screen.queryByText("Sign Out")).not.toBeInTheDocument();

    await user.click(screen.getByText("close-contact"));
    expect(screen.queryByTestId("contact")).not.toBeInTheDocument();
  });

  /* ── Logout ── */

  it("Sign Out opens the logout modal and closes the dropdown", async () => {
    const user = userEvent.setup();
    await renderHeader();
    await user.click(profileButton());

    await user.click(screen.getByRole("button", { name: /sign out/i }));

    expect(logoutMock.openLogoutModal).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Sign Out")).not.toBeInTheDocument();
  });

  it("links the mobile Hireshala logo to /student/dashboard without overlapping the notification icon", async () => {
    await renderHeader({}, "/student/opportunities/internship");
    const logoLink = screen.getByRole("link", { name: /go to candidate dashboard/i });
    expect(logoLink).toHaveAttribute("href", "/student/dashboard");
    expect(logoLink.className).not.toContain("absolute");
    expect(logoLink.parentElement).toHaveClass("flex", "min-w-0", "flex-1");
    expect(bellButton().closest("div").parentElement).toHaveClass("flex", "shrink-0", "items-center");
  });

  it("wires the logout modal cancel and confirm actions", async () => {
    logoutMock.isLogoutModalOpen = true;
    const user = userEvent.setup();
    await renderHeader();

    await user.click(screen.getByText("cancel-logout"));
    expect(logoutMock.closeLogoutModal).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText("confirm-logout"));
    expect(logoutMock.handleSignOut).toHaveBeenCalledTimes(1);
  });
});