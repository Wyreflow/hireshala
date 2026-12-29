import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const candidateProfileHookMock = vi.hoisted(() => ({
  useCandidateProfile: vi.fn(),
}));

vi.mock("../components/ProgramDisabledModal", () => ({ default: () => null }));
vi.mock("../hooks/useCandidateProfile", () => candidateProfileHookMock);

import PostLoginSidebar from "../pages/Candidate/Dashboard/component/PostLoginSidebar";

Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn() }, configurable: true });

describe("PostLoginSidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("candidate-unique-id", "CACHED-ID");
    window.innerWidth = 1024;
    candidateProfileHookMock.useCandidateProfile.mockReturnValue({
      profile: { studentId: "HS-123" },
      isLoading: false,
    });
  });

  it("renders navigation, active state, premium section and backend student id", async () => {
    render(
      <MemoryRouter initialEntries={["/student/go-premium/internship-program"]}>
        <PostLoginSidebar isOpen />
      </MemoryRouter>
    );
    expect(await screen.findByText("HS-123")).toBeInTheDocument();
    expect(screen.queryByAltText("Hireshala")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /premium opportunities/i })).toBeInTheDocument();
    expect(screen.getByText("Premium Program")).toBeInTheDocument();
    expect(screen.queryByText("CACHED-ID")).not.toBeInTheDocument();
    const internshipProgramLink = screen.getByRole("link", { name: /internship program/i });
    expect(internshipProgramLink).toBeInTheDocument();
    expect(internshipProgramLink.className).toContain("text-[#FACC15]");

    // The regular "Internships" nav link should not be active when on "Internship Program"
    const internshipsLink = screen.getByRole("link", { name: /^internships$/i });
    expect(internshipsLink.className).not.toContain("bg-white/20");
  });

  it("checks internshipEnrollment fallback from localStorage", () => {
    localStorage.removeItem("internshipProgramEnrolled");
    localStorage.setItem("internshipEnrollment", "true");
    render(
      <MemoryRouter initialEntries={["/student/go-premium/internship-program"]}>
        <PostLoginSidebar isOpen />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /internship program/i })).toHaveAttribute(
      "href",
      "/student/go-premium/internship-program/enrolled"
    );
  });

  it("supports internal toggle, custom toggle event and clipboard copy", async () => {
    render(
      <MemoryRouter initialEntries={["/student/dashboard"]}>
        <PostLoginSidebar />
      </MemoryRouter>
    );

    // Initially collapsed.
    expect(screen.queryByText("Premium Program")).not.toBeInTheDocument();

    // Trigger the custom sidebar toggle inside act().
    act(() => {
      window.dispatchEvent(new Event("toggle-sidebar"));
    });

    // Copy Student ID from the expanded sidebar.
    await waitFor(() => expect(screen.getByText("HS-123")).toBeInTheDocument());
    fireEvent.click(screen.getByTitle("Copy Student ID"));

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("HS-123");
  });

  it("uses the compact recruiter-style navigation treatment on mobile", () => {
    window.innerWidth = 500;
    render(
      <MemoryRouter initialEntries={["/student/dashboard"]}>
        <PostLoginSidebar isOpen />
      </MemoryRouter>
    );

    const dashboardLink = screen.getByRole("link", { name: /dashboard/i });
    expect(dashboardLink.className).toContain("border-l-[3.5px]");
    expect(dashboardLink.className).toContain("bg-gradient-to-r");
    expect(screen.getByText("Navigation").parentElement).toHaveClass("hidden", "lg:flex");
    expect(screen.getByRole("button", { name: "Close navigation menu" }).parentElement).toHaveClass("flex", "lg:hidden");
  });

  it("calls the provided onToggle callback and closes on mobile and tablet nav click", () => {
    const onToggle = vi.fn();
    window.innerWidth = 500;
    const { rerender } = render(
      <MemoryRouter initialEntries={["/student/applications"]}>
        <PostLoginSidebar isOpen onToggle={onToggle} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("link", { name: /applications/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);

    window.innerWidth = 820;
    rerender(
      <MemoryRouter initialEntries={["/student/applications"]}>
        <PostLoginSidebar isOpen onToggle={onToggle} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("link", { name: /applications/i }));
    expect(onToggle).toHaveBeenCalledTimes(2);
  });
});
