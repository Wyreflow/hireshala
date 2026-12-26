import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import JobsVacanciesUsersSection from "../JobsVacanciesUsersSection";
import PendingActionsSection from "../PendingActionsSection";
import Dashboard from "../../Dashboard";
import { createEmptyMasterDashboardData } from "../../data/masterDashboardData";

const { mockGetMasterAdminDashboard } = vi.hoisted(() => ({
  mockGetMasterAdminDashboard: vi.fn(),
}));

vi.mock("../../../../../services/admin/admin-dashboard", () => ({
  getMasterAdminDashboard: mockGetMasterAdminDashboard,
}));

describe("JobsVacanciesUsersSection and PendingActionsSection", () => {
  it("renders exact Section 04 status breakdown and stacked free/paid bars", () => {
    render(
      <JobsVacanciesUsersSection
        data={{
          kpis: [
            { id: "total-jobs-posted", label: "Total Jobs Posted", value: "60", subtext: "All-time full-time postings" },
            { id: "total-internships-posted", label: "Total Internships Posted", value: "30", subtext: "All-time internship postings" },
            { id: "active-opportunities", label: "Active Opportunities", value: "42", subtext: "Currently accepting applications" },
            { id: "expired-opportunities", label: "Expired Opportunities", value: "48", subtext: "Past live visibility window" },
          ],
          statusRows: [
            { type: "Full-Time", total: "60", free: "40", paid: "20", active: "30", applications: "900" },
          ],
          freeVsPaidMix: [
            { label: "Full-Time (60)", freeText: "40", paidText: "20", freePercent: 67, paidPercent: 33 },
          ],
        }}
      />
    );

    expect(screen.getByText("06. Jobs & Internships Analysis")).toBeTruthy();
    expect(screen.getByText("Opportunities Status Breakdown")).toBeTruthy();
    expect(screen.getByText("Free vs Paid Post Mix")).toBeTruthy();
    expect(screen.getByText("900")).toBeTruthy();
  });

  it("triggers verified route navigation from Pending Actions action buttons", () => {
    const onNavigate = vi.fn();
    render(<PendingActionsSection onNavigate={onNavigate} />);

    expect(screen.getByText("09. Pending Actions & Admin Alerts")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(onNavigate).toHaveBeenCalledWith("/admin/under-review");

    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    expect(onNavigate).toHaveBeenCalledWith("/admin/career-support-tickets");
  });
});

describe("Dashboard page integration", () => {
  beforeEach(() => {
    mockGetMasterAdminDashboard.mockReset();
  });

  it("fetches master dashboard data, hides removed Recruiter & Company Analysis section, refetches on filter change, and handles errors with retry", async () => {
    const livePayload = createEmptyMasterDashboardData();
    livePayload.availableMonths = [{ value: "2026-11", label: "November 2026" }];
    livePayload.overview[0].value = "512";

    mockGetMasterAdminDashboard.mockResolvedValue({
      success: true,
      data: livePayload,
    });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("512")).toBeTruthy();
    });
    expect(screen.queryByText(/Recruiter & Company Analysis/i)).toBeNull();
    const expectedHeadings = [
      "01. Portal Logins & Website Traffic",
      "02. Platform Overview",
      "03. Enquiry Management",
      "04. Model-wise Business Overview",
      "05. Revenue & Payment Analysis",
      "06. Jobs & Internships Analysis",
      "07. Live Vacancies on Hireshala",
      "08. Candidate Activity & User Management",
      "09. Pending Actions & Admin Alerts",
    ];
    const sectionHeadings = screen
      .getAllByRole("heading", { level: 2 })
      .map((el) => el.textContent?.trim());
    expect(sectionHeadings).toEqual(expectedHeadings);
    expect(mockGetMasterAdminDashboard).toHaveBeenCalledWith({
      month: "ALL_MONTHS",
      date: "",
    });

    mockGetMasterAdminDashboard.mockResolvedValueOnce({
      success: false,
      message: "Backend unavailable",
    });

    fireEvent.change(screen.getByLabelText("Filter Model-wise Overview by Month"), {
      target: { value: "2026-11" },
    });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Backend unavailable");
    });

    mockGetMasterAdminDashboard.mockResolvedValueOnce({
      success: true,
      data: livePayload,
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("shows an error alert if the initial dashboard fetch rejects", async () => {
    mockGetMasterAdminDashboard.mockRejectedValueOnce(new Error("Network error"));

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Failed to load dashboard data.");
    });
  });
});
