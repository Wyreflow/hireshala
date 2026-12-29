import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ApplicationTable from "../ApplicationTable";

const h = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock("react-router-dom", () => ({ useNavigate: () => h.navigate }));
vi.mock("../../../../../features/internships/components/CompanyLogo", () => ({
  default: ({ company }) => <div>{company}</div>,
}));

const applications = [
  {
    _id: "app-1",
    jobTitle: "Frontend Engineer",
    companyName: "Acme",
    appliedDate: "13 Nov 2026",
    status: "SHORTLISTED",
    type: "job",
    employmentType: "Full-Time",
  },
  {
    _id: "app-2",
    jobTitle: "Web Intern",
    companyName: "Globex",
    appliedDate: "31 Oct 2026",
    status: "REJECTED",
    type: "internship",
    employmentType: "Internship",
  },
];

describe("ApplicationTable", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders a column for every field and one row per application", () => {
    render(<ApplicationTable applications={applications} />);

    expect(screen.getByText("Opportunities")).toBeDefined();
    expect(screen.queryByText("Application ID")).toBeNull();
    expect(screen.getByText("Application Status")).toBeDefined();
    expect(screen.getByText("View Application")).toBeDefined();
    expect(screen.getByText("Frontend Engineer")).toBeDefined();
    expect(screen.getByText("Web Intern")).toBeDefined();
    expect(screen.getByText("Shortlisted")).toBeDefined();
    expect(screen.getByText("Rejected")).toBeDefined();
    expect(screen.getByText("Job")).toBeDefined();
    expect(screen.getByText("Internship")).toBeDefined();
    expect(screen.getByText("13 Nov 2026")).toBeDefined();
  });

  it("opens the application detail route", () => {
    render(<ApplicationTable applications={applications} />);
    fireEvent.click(screen.getAllByRole("button", { name: /view application/i })[0]);
    expect(h.navigate).toHaveBeenCalledWith("/student/applications/app-1");
  });

  it("handles an application without an id or logo", () => {
    render(
      <ApplicationTable
        applications={[{ companyName: "No ID Co", jobTitle: "Role", status: "APPLIED" }]}
      />
    );
    expect(screen.getByText("Applied")).toBeDefined();
    expect(screen.getByText("Recently")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /view application/i }));
    expect(h.navigate).toHaveBeenCalledWith("/student/applications/undefined");
  });

  it("renders pagination controls and paginates items", () => {
    const manyApplications = Array.from({ length: 15 }, (_, i) => ({
      _id: `app-${i + 1}`,
      jobTitle: `Job Position ${i + 1}`,
      companyName: `Company ${i + 1}`,
      appliedDate: "10 Nov 2026",
      status: "APPLIED",
      type: "job",
      employmentType: "Full-Time",
    }));

    render(<ApplicationTable applications={manyApplications} />);

    // First page shows 1-10
    expect(screen.getByText("Job Position 1")).toBeDefined();
    expect(screen.getByText("Job Position 10")).toBeDefined();
    expect(screen.queryByText("Job Position 11")).toBeNull();

    // Showing 1–10 of 15 results
    expect(screen.getByText(/1–10/)).toBeDefined();

    // Click next page button
    const nextBtn = screen.getByRole("button", { name: /next page/i });
    fireEvent.click(nextBtn);

    // Second page shows 11-15
    expect(screen.getByText("Job Position 11")).toBeDefined();
    expect(screen.getByText("Job Position 15")).toBeDefined();
    expect(screen.queryByText("Job Position 1")).toBeNull();
  });

  it("shows Job Deleted for deleted or rejected posts and reverts to Applied when re-approved", () => {
    const { rerender } = render(
      <ApplicationTable
        applications={[
          { _id: "a1", jobTitle: "Deleted Job", companyName: "Acme", status: "APPLIED", type: "job", opportunityStatus: "DELETED" },
          { _id: "a2", jobTitle: "Rejected Job", companyName: "Beta", status: "APPLIED", type: "job", opportunityStatus: "REJECTED" },
        ]}
      />
    );

    expect(screen.getAllByText("Job Deleted")).toHaveLength(2);

    rerender(
      <ApplicationTable
        applications={[
          { _id: "a2", jobTitle: "Rejected Job", companyName: "Beta", status: "APPLIED", type: "job", opportunityStatus: "PUBLISHED" },
        ]}
      />
    );

    expect(screen.queryByText("Job Deleted")).toBeNull();
    expect(screen.getByText("Applied")).toBeDefined();
  });

  it("shows a Premium badge for managed opportunity applications", () => {
    render(
      <ApplicationTable
        applications={[
          {
            _id: "app-prem",
            jobTitle: "Premium Analyst",
            companyName: "HireShala",
            appliedDate: "15 Dec 2026",
            status: "APPLIED",
            type: "job",
            isManaged: true,
          },
        ]}
      />
    );

    expect(screen.getByText("Job")).toBeDefined();
    expect(screen.getByText("Premium")).toBeDefined();
  });
});
