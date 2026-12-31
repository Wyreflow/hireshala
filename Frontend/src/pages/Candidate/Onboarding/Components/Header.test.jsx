import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Header from "./Header";

const candidateProfileHookMock = vi.hoisted(() => ({
  useCandidateProfile: vi.fn(),
}));

vi.mock("../../../../hooks/useCandidateProfile", () => candidateProfileHookMock);
vi.mock("../../../../hooks/useLogout", () => ({
  useLogout: () => ({
    isLogoutModalOpen: false,
    openLogoutModal: vi.fn(),
    closeLogoutModal: vi.fn(),
    handleSignOut: vi.fn(),
  }),
}));
vi.mock("../../Dashboard/component/ContactSupport", () => ({ default: () => null }));
vi.mock("../../../../components/Common_ui/Logout/LogoutModal", () => ({
  default: () => null,
}));
vi.mock("../../../../components/Common_ui/Avatar/UserAvatar", () => ({
  default: () => <span>Avatar</span>,
}));

describe("onboarding header student ID", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: {
        firstName: "Bina",
        lastName: "Shah",
        email: "bina@example.com",
        studentId: "BACKEND-STUDENT-ID",
      },
      isLoading: false,
    });
  });

  it("shows the backend student ID instead of the cached ID", async () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const triggerBtn = screen.getByRole("button");
    expect(triggerBtn.querySelector(".bg-emerald-400")).toBeNull();
    fireEvent.click(triggerBtn);

    expect(await screen.findByText("ID: BACKEND-STUDENT-ID")).toBeInTheDocument();
    expect(screen.queryByText("ID: CACHED-ID")).not.toBeInTheDocument();
    expect(screen.getByText("Bina Shah")).toBeInTheDocument();
    expect(screen.getByText("bina@example.com")).toBeInTheDocument();
  });

  it("shows loading instead of cached identity while the profile is pending", () => {
    localStorage.setItem("candidate-firstName", "Stale");
    localStorage.setItem("candidate-unique-id", "CACHED-ID");
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: {},
      isLoading: true,
    });

    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const triggerBtn = screen.getByRole("button");
    expect(triggerBtn.querySelector(".bg-emerald-400")).toBeNull();
    fireEvent.click(triggerBtn);
    expect(screen.getByText("ID: Loading...")).toBeInTheDocument();
    expect(screen.queryByText("Stale")).not.toBeInTheDocument();
  });

  it("redirects to candidate home (/student/dashboard) when clicking the Hireshala logo", () => {
    render(
      <MemoryRouter initialEntries={["/personal-info"]}>
        <Routes>
          <Route path="/personal-info" element={<Header />} />
          <Route path="/student/dashboard" element={<div>Candidate Home</div>} />
        </Routes>
      </MemoryRouter>
    );

    const logoLink = screen.getByRole("link", { name: /go to candidate dashboard/i });
    expect(logoLink).toHaveAttribute("href", "/student/dashboard");

    fireEvent.click(logoLink);
    expect(screen.getByText("Candidate Home")).toBeInTheDocument();
  });

});
