import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";

vi.mock("../services/admin/premiumOpportunitiesService", () => ({
  getPremiumOpportunities: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("../components/admin/common", () => ({
  exportToCsv: vi.fn(),
  ExportButton: ({ onClick, label }) => <button type="button" onClick={onClick}>{label}</button>,
}));

vi.mock("../pages/admin/PremiumOpportunities/components/OpportunityTabs", () => ({
  default: ({ activeTab, onTabChange }) => (
    <button type="button" onClick={() => onTabChange("Job")}>{activeTab} tabs</button>
  ),
}));

vi.mock("../pages/admin/PremiumOpportunities/components/OpportunityKpiCards", () => ({
  default: ({ stats }) => <div>{stats.totalOpportunities} opportunities</div>,
}));

vi.mock("../pages/admin/PremiumOpportunities/components/OpportunityFilters", () => ({
  default: ({ setSearch, setStatusFilter, setTypeFilter }) => (
    <div>
      <button type="button" onClick={() => setSearch("backend")}>search</button>
      <button type="button" onClick={() => setStatusFilter("Active")}>status</button>
      <button type="button" onClick={() => setTypeFilter("Job")}>type</button>
      <button type="button" onClick={() => setSearch("")}>clear</button>
    </div>
  ),
}));

vi.mock("../pages/admin/PremiumOpportunities/components/OpportunityTable", () => ({
  default: ({ opportunities, loading, onPageChange, onRowsPerPageChange, onSelectOpportunity }) => (
    <div>
      {loading ? (
        <div>Loading premium opportunities...</div>
      ) : (
        <div>{opportunities.map((item) => item.profile).join(",")}</div>
      )}
      <button type="button" onClick={() => onPageChange(2)}>page</button>
      <button type="button" onClick={() => onRowsPerPageChange(25)}>rows</button>
      <button type="button" onClick={() => onSelectOpportunity(opportunities[0])}>select</button>
    </div>
  ),
}));

vi.mock("../pages/admin/PremiumOpportunities/components/OpportunityDetailModal", () => ({
  default: ({ isOpen, opportunity, onClose }) => isOpen ? (
    <div><span>{opportunity.profile} details</span><button type="button" onClick={onClose}>close modal</button></div>
  ) : null,
}));

import { getPremiumOpportunities } from "../services/admin/premiumOpportunitiesService";
import PremiumOpportunities from "../pages/admin/PremiumOpportunities/PremiumOpportunities";

const liveResponse = {
  success: true,
  data: {
    data: {
      opportunities: [{
        id: "job-1",
        jobId: "JOB-1",
        profile: "Backend Developer",
        type: "Job",
        recruiterName: "Nishant Recruiter",
        recruiterId: "REC-1",
        mobile: "9999999999",
        email: "nishant@example.com",
        postedDate: "25 Nov 2026",
        totalApplications: 3,
        today: 1,
        thisMonth: 2,
        pendingInterviews: 1,
        completedInterviews: 1,
        status: "Active",
      }],
      stats: { totalOpportunities: 1, thisMonth: 1, thisYear: 1, active: 1, inactive: 0, totalApplications: 3 },
      pagination: { total: 1, totalPages: 2 },
    },
  },
};

describe("PremiumOpportunities page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("loads and renders live premium opportunities", async () => {
    getPremiumOpportunities.mockResolvedValue(liveResponse);
    render(<PremiumOpportunities />);

    expect(screen.getByText("Loading premium opportunities...")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("Backend Developer")).toBeInTheDocument();
      expect(screen.getByText("1 opportunities")).toBeInTheDocument();
    });
  });

  it("supports tabs, filters, pagination, export, and detail modal", async () => {
    getPremiumOpportunities.mockResolvedValue(liveResponse);
    render(<PremiumOpportunities />);

    await waitFor(() => expect(screen.getByText("Backend Developer")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "All tabs" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "search" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "search" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "status" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "status" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "type" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "type" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "page" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "page" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "rows" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "rows" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "select" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "select" }));

    expect(await screen.findByText("Backend Developer details")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "close modal" }));
    fireEvent.click(screen.getByRole("button", { name: "Export Report" }));

    expect(getPremiumOpportunities).toHaveBeenCalled();
  });

  it("clears search and handles an empty API payload", async () => {
    getPremiumOpportunities.mockResolvedValue({
      success: true,
      data: { data: { opportunities: [], stats: null, pagination: null } },
    });

    render(<PremiumOpportunities />);

    await waitFor(() => expect(screen.getByText("All tabs")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "clear" }));
  });

  it("renders the page after a failed API response", async () => {
    getPremiumOpportunities.mockResolvedValue({ success: false, message: "Forbidden" });
    render(<PremiumOpportunities />);

    await waitFor(() => {
      expect(screen.getByText("All tabs")).toBeInTheDocument();
      expect(screen.getByText("0 opportunities")).toBeInTheDocument();
    });
  });
});
