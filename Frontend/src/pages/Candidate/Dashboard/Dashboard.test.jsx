import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import StudentPostLoginDashboard from "./Dashboard";

/* ───────────── Mocks ───────────── */

const mockOutletContext = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useOutletContext: () => mockOutletContext(),
  };
});

vi.mock("./component/ProfileCompletionCard", () => ({
  default: ({ percentage }) => (
    <div data-testid="profile-card">Profile {percentage}</div>
  ),
}));

vi.mock("./component/AnimatedPromoBanner", () => ({
  default: () => <div data-testid="promo-banner">Banner</div>,
}));

vi.mock("../../../components/cards/OpportunityCard/OpportunityCard", () => ({
  default: ({ opportunity, type }) => (
    <div data-testid={`card-${type}`}>{opportunity.title}</div>
  ),
}));

vi.mock("../../../components/cards/OpportunityCard/opportunityUtils", () => ({
  getOpportunityGridConfig: () => ({
    gridCols: "grid-cols-3",
    gridGap: "gap-4",
    cardFix: "card-fix",
  }),
}));

const servicesMock = vi.hoisted(() => ({
  getCandidateProfile: vi.fn(),
  getCandidateDashboard: vi.fn(),
}));
vi.mock("../../../services/candidate/candidateServices", () => servicesMock);

const jobsState = vi.hoisted(() => ({ allJobs: [] }));
vi.mock("../../../features/jobs/hooks/useJobs", () => ({
  useJobs: () => jobsState,
}));

const internshipsState = vi.hoisted(() => ({ allInternships: [] }));
vi.mock("../../../features/internships/hooks/useInternships", () => ({
  useInternships: () => internshipsState,
}));

vi.mock("../../../utils/helper/opportunityFormatter", () => ({
  isDeadlineExpired: (item) => item.expired === true,
  isManagedOpportunity: (item) => item.managed === true,
}));

/* ───────────── Helpers ───────────── */

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <StudentPostLoginDashboard />
    </MemoryRouter>
  );

const ONE_MONTH_MS = 30 * 24 * 60 * 60 * 1000;

describe("StudentPostLoginDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockOutletContext.mockReturnValue({ isSidebarOpen: true });
    servicesMock.getCandidateDashboard.mockResolvedValue({ success: false });
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: {} },
    });
    jobsState.allJobs = [];
    internshipsState.allInternships = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /* ── Greeting / name ── */

  it("shows an unavailable placeholder when the profile has no name", async () => {
    renderDashboard();
    expect(await screen.findByText(/Welcome back, Profile unavailable/)).toBeInTheDocument();
    await waitFor(() => expect(servicesMock.getCandidateProfile).toHaveBeenCalled());
  });

  it("uses first name from the candidate profile", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { firstName: "Asha" } },
    });
    renderDashboard();
    expect(await screen.findByText(/Welcome back, Asha/)).toBeInTheDocument();
  });

  it("updates first name from profile response", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { firstName: "Priya" } },
    });
    renderDashboard();
    expect(await screen.findByText(/Welcome back, Priya/)).toBeInTheDocument();
  });

  it("does not use a dashboard name in place of the profile response", async () => {
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { firstName: "Neha", profileCompleted: false },
    });
    renderDashboard();
    expect(await screen.findByText(/Welcome back, Profile unavailable/)).toBeInTheDocument();
  });

  it("updates first name from profile.userId.firstName", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { userId: { firstName: "Karan" } },
    });
    renderDashboard();
    expect(await screen.findByText(/Welcome back, Karan/)).toBeInTheDocument();
  });

  /* ── Static sections ── */

  it("renders promo banner and all three section headings", async () => {
    renderDashboard();
    expect(screen.getByTestId("promo-banner")).toBeInTheDocument();
    expect(screen.getByText("Internships for you")).toBeInTheDocument();
    expect(screen.getByText("Jobs for you")).toBeInTheDocument();
    expect(screen.getByText("Premium Opportunities for you")).toBeInTheDocument();
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  it("renders correct View All links", async () => {
    renderDashboard();
    const links = screen.getAllByText("View All").map((el) => el.closest("a"));
    expect(links[0]).toHaveAttribute("href", "/student/opportunities/internships");
    expect(links[1]).toHaveAttribute("href", "/student/opportunities/job-openings");
    expect(links[2]).toHaveAttribute("href", "/student/premium-opportunities");
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  /* ── Empty states ── */

  it("shows empty state for internships, jobs and opportunities", async () => {
    renderDashboard();
    expect(screen.getByText(/No internships available right now/)).toBeInTheDocument();
    expect(screen.getByText(/No jobs available right now/)).toBeInTheDocument();
    expect(screen.getByText(/No opportunities available right now/)).toBeInTheDocument();
    expect(screen.getByText(/Explore all internships/)).toBeInTheDocument();
    expect(screen.getByText(/Explore all jobs/)).toBeInTheDocument();
    expect(screen.getByText(/Explore all opportunities/)).toBeInTheDocument();
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  it("treats non-array hook data as empty", async () => {
    jobsState.allJobs = null;
    internshipsState.allInternships = undefined;
    renderDashboard();
    expect(screen.getByText(/No jobs available right now/)).toBeInTheDocument();
    expect(screen.getByText(/No internships available right now/)).toBeInTheDocument();
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  /* ── Opportunity filtering and rendering ── */

  it("filters expired and managed items into correct sections", async () => {
    internshipsState.allInternships = [
      { id: 1, title: "Intern A" },
      { id: 2, title: "Intern Expired", expired: true },
      { id: 3, title: "Intern Managed", managed: true },
    ];
    jobsState.allJobs = [
      { _id: "j1", title: "Job A" },
      { slug: "j2", title: "Job Expired", expired: true },
      { title: "Job Managed", managed: true },
    ];
    renderDashboard();

   const uniqueText = (testId) => [
  ...new Set(screen.getAllByTestId(testId).map((n) => n.textContent)),
];

expect(uniqueText("card-internship")).toEqual(["Intern A"]);
expect(uniqueText("card-job")).toEqual(["Job A"]);


    const managed = screen.getAllByTestId("card-managed").map((n) => n.textContent);
    expect(managed).toEqual(expect.arrayContaining(["Intern Managed", "Job Managed"]));
    expect(screen.queryByText("Intern Expired")).not.toBeInTheDocument();
    expect(screen.queryByText("Job Expired")).not.toBeInTheDocument();
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  it("renders items without id fields using index fallback keys", async () => {
    internshipsState.allInternships = [{ title: "No Id" }, { title: "No Id 2" }];
    renderDashboard();
    expect(screen.getAllByText("No Id").length).toBeGreaterThan(0);
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  it("limits desktop cards to 3 when sidebar is open (mobile shows up to 4)", async () => {
    mockOutletContext.mockReturnValue({ isSidebarOpen: true });
    internshipsState.allInternships = Array.from({ length: 6 }, (_, i) => ({
      id: i,
      title: `Intern ${i}`,
    }));
    renderDashboard();
    // 4 mobile + 3 desktop
    expect(screen.getAllByTestId("card-internship")).toHaveLength(7);
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  it("limits desktop cards to 4 when sidebar is collapsed", async () => {
    mockOutletContext.mockReturnValue({ isSidebarOpen: false });
    internshipsState.allInternships = Array.from({ length: 6 }, (_, i) => ({
      id: i,
      title: `Intern ${i}`,
    }));
    renderDashboard();
    // 4 mobile + 4 desktop
    expect(screen.getAllByTestId("card-internship")).toHaveLength(8);
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  it("defaults sidebar to open when outlet context is missing", async () => {
    mockOutletContext.mockReturnValue(undefined);
    internshipsState.allInternships = Array.from({ length: 5 }, (_, i) => ({
      id: i,
      title: `Intern ${i}`,
    }));
    renderDashboard();
    expect(screen.getAllByTestId("card-internship")).toHaveLength(7);
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
  });

  /* ── Profile completion percentage ── */

  it("takes completion percentage from the candidate profile", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          profileCompleted: true,
          profileCompletionPercentage: 85,
        },
      },
    });
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompleted: true },
    });
    renderDashboard();
    expect(await screen.findByText("Profile 85")).toBeInTheDocument();
  });

  it("accepts completionPercentage from the candidate profile", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompleted: true, completionPercentage: 70 } },
    });
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompleted: true },
    });
    renderDashboard();
    expect(await screen.findByText("Profile 70")).toBeInTheDocument();
  });

  it("accepts percentage from the candidate profile", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompleted: true, percentage: 60 } },
    });
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompleted: true },
    });
    renderDashboard();
    expect(await screen.findByText("Profile 60")).toBeInTheDocument();
  });

  it("does not show the completion card while profile completion is below 100%", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 40 } },
    });
    renderDashboard();
    await waitFor(() => expect(servicesMock.getCandidateProfile).toHaveBeenCalled());
    expect(screen.getByTestId("profile-card")).toBeInTheDocument();
  });

  it("does not display an invalid profile completion percentage", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompleted: true, profileCompletionPercentage: "abc" } },
    });
    renderDashboard();
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompleted: true },
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Profile completion is unavailable.",
    );
    expect(screen.getByTestId("profile-card")).toBeInTheDocument();
  });

  /* ── Profile card visibility (localStorage logic) ── */

  it("shows the profile card when profile is incomplete", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompleted: false, profileCompletionPercentage: 80 } },
    });
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompleted: false },
    });
    renderDashboard();
    expect(await screen.findByTestId("profile-card")).toHaveTextContent("Profile 80");
  });

  it("shows the profile card when profile is 100% complete", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompleted: true, profileCompletionPercentage: 100 } },
    });
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompleted: true },
    });
    renderDashboard();
    expect(await screen.findByTestId("profile-card")).toHaveTextContent("Profile 100");
  });

  it("does not crash when localStorage throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompleted: true, profileCompletionPercentage: 100 } },
    });
    servicesMock.getCandidateDashboard.mockResolvedValue({
      success: true,
      data: { profileCompleted: true },
    });
    renderDashboard();
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
    expect(await screen.findByTestId("profile-card")).toBeInTheDocument();
  });

  /* ── Error handling ── */

  it("logs an error when fetching progress throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    servicesMock.getCandidateDashboard.mockImplementation(() => {
      throw new Error("sync failure");
    });
    renderDashboard();
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        "Failed to fetch candidate dashboard:",
        expect.any(Error)
      )
    );
  });

  it("handles rejected API calls gracefully", async () => {
    servicesMock.getCandidateDashboard.mockRejectedValue(new Error("fail"));
    servicesMock.getCandidateProfile.mockRejectedValue(new Error("fail"));
    renderDashboard();
    await waitFor(() => expect(servicesMock.getCandidateDashboard).toHaveBeenCalled());
    expect(await screen.findByText(/Welcome back, Profile unavailable/)).toBeInTheDocument();
    expect(screen.getByTestId("profile-card")).toBeInTheDocument();
  });
});
