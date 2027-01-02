import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockNavigate = vi.fn();
let mockPathname = "/premium-hr-recruiter/dashboard";

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: mockPathname }),
  };
});

vi.mock("../../../../../services/recruiter/recruiter-job", () => ({
  getRecruiterPostedJobs: vi.fn(),
  deleteJob: vi.fn(),
}));

vi.mock("../../../../../services/recruiter/recruiter-internship", () => ({
  getRecruiterPostedInternships: vi.fn(),
  deleteInternship: vi.fn(),
}));

import * as recruiterJobService from "../../../../../services/recruiter/recruiter-job";
import * as recruiterInternshipService from "../../../../../services/recruiter/recruiter-internship";
import DashboardHeader from "../DashboardHeader";
import DashboardStats from "../DashboardStats";
import FreePlanUsageCard from "../FreePlanUsageCard";
import RecentOpportunities from "../RecentOpportunities";
import ApplicationHeader from "../../../Applications/ApplicationHeader";
import UnderReviewListings from "../../../Jobs/UnderReviewListings";
import ListingsTable from "../../../PostOpportunity/ListingsTable";

describe("Premium HR Recruiter Portal Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/premium-hr-recruiter/dashboard";
  });

  it("DashboardHeader navigates within /premium-hr-recruiter", () => {
    const onRefresh = vi.fn();
    render(<DashboardHeader onRefresh={onRefresh} />);

    fireEvent.click(screen.getByRole("button", { name: /Refresh/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Post Opportunity/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/post-job");
  });

  it("DashboardStats cards navigate within /premium-hr-recruiter", () => {
    render(
      <DashboardStats
        stats={{
          activeOpportunities: 2,
          totalApplications: 5,
          shortlisted: 1,
          selected: 1,
          deletedOpportunities: 0,
        }}
      />
    );

    fireEvent.click(screen.getByText("Total Applications"));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/applications");

    fireEvent.click(screen.getByText("Shortlisted"));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/shortlisted");

    fireEvent.click(screen.getByText("Selected"));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/premium-hr-recruiter/applications?status=Selected"
    );
  });

  it("FreePlanUsageCard navigates within /premium-hr-recruiter when no callback is provided", () => {
    render(<FreePlanUsageCard used={1} total={3} paidPrice="₹499" />);

    fireEvent.click(screen.getByRole("button", { name: /Paid Post/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/post-job", {
      state: { plan: "starter" },
    });
  });

  it("RecentOpportunities covers loading, empty, and list states with portal-safe routes", () => {
    const { rerender } = render(<RecentOpportunities loading={true} opportunities={[]} />);
    expect(screen.getByText("Recent Jobs & Internships")).toBeInTheDocument();

    rerender(<RecentOpportunities loading={false} opportunities={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /Post Job/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/post-job");

    fireEvent.click(screen.getByRole("button", { name: /Post Internship/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/post-internship");

    fireEvent.click(screen.getByRole("button", { name: /View All Listings/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/jobs");

    rerender(
      <RecentOpportunities
        loading={false}
        opportunities={[
          {
            id: "job-1",
            title: "Frontend Dev",
            type: "Job",
            status: "Active",
            applicationsCount: 2,
            location: "Remote",
            mode: "Remote",
          },
        ]}
        onApplications={vi.fn()}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />
    );
    expect(screen.getByText("Frontend Dev")).toBeInTheDocument();
  });

  it("ApplicationHeader links to /premium-hr-recruiter/post-job", () => {
    render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/applications"]}>
        <ApplicationHeader />
      </MemoryRouter>
    );

    const link = screen.getByRole("link", { name: /Post Opportunity/i });
    expect(link).toHaveAttribute("href", "/premium-hr-recruiter/post-job");
  });

  it("UnderReviewListings renders listings and empty state with portal-safe navigation", async () => {
    vi.mocked(recruiterJobService.getRecruiterPostedJobs).mockResolvedValue({
      success: true,
      data: {
        data: {
          jobs: [
            {
              _id: "ur-1",
              title: "Platform Engineer",
              status: "UNDER_REVIEW",
              createdAt: "2026-11-20T10:00:00.000Z",
            },
          ],
        },
      },
    });
    vi.mocked(recruiterInternshipService.getRecruiterPostedInternships).mockResolvedValue({
      success: true,
      data: { data: { internships: [] } },
    });

    const { rerender } = render(<UnderReviewListings listType="jobs" />);

    expect(await screen.findByText("Platform Engineer")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Platform Engineer"));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/premium-hr-recruiter/jobs/details",
      expect.any(Object)
    );

    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/jobs");

    rerender(<UnderReviewListings listType="internships" />);
    expect(
      await screen.findByText("No under review listings found.")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/internships");
  });

  it("ListingsTable navigates within /premium-hr-recruiter for jobs and internships", () => {
    const listings = [
      {
        id: "j-draft",
        jobTitle: "Draft Backend",
        openings: 2,
        department: "Eng",
        location: "Pune",
        mode: "REMOTE",
        applicationsCount: 1,
        status: "Draft",
        rawStatus: "DRAFT",
        isInternship: false,
        rawJob: { _id: "j-draft", status: "DRAFT" },
      },
      {
        id: "i-draft",
        jobTitle: "Draft Design Intern",
        openings: 1,
        department: "Design",
        location: "Delhi",
        mode: "HYBRID",
        applicationsCount: 0,
        status: "Draft",
        rawStatus: "DRAFT",
        isInternship: true,
        rawJob: { _id: "i-draft", status: "DRAFT", stipend: 5000 },
      },
    ];

    render(<ListingsTable listings={listings} />);

    fireEvent.click(screen.getByRole("button", { name: /Post Job \/ Internship/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/post-job");

    const appButtons = screen.getAllByRole("button", { name: /Applications/i });
    fireEvent.click(appButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith("/premium-hr-recruiter/applications?jobId=j-draft");

    const viewButtons = screen.getAllByTitle("View details");
    fireEvent.click(viewButtons[0]);
    expect(mockNavigate).toHaveBeenCalledWith(
      "/premium-hr-recruiter/jobs/details",
      expect.any(Object)
    );
    fireEvent.click(viewButtons[1]);
    expect(mockNavigate).toHaveBeenCalledWith(
      "/premium-hr-recruiter/internships/details",
      expect.any(Object)
    );

    const moreButtons = screen.getAllByLabelText("More options");
    fireEvent.click(moreButtons[0]);
    fireEvent.click(screen.getByText("Edit"));
    fireEvent.click(screen.getByRole("button", { name: /Yes, Edit/i }));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/premium-hr-recruiter/post-job",
      expect.any(Object)
    );

    fireEvent.click(moreButtons[1]);
    fireEvent.click(screen.getByText("Edit"));
    fireEvent.click(screen.getByRole("button", { name: /Yes, Edit/i }));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/premium-hr-recruiter/post-internship",
      expect.any(Object)
    );
  });
});
