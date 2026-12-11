import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import StatsCards from "../pages/hrmanagerportal/components/StatsCards";
import SetTargetModal from "../pages/hrmanagerportal/components/SetTargetModal";
import JobPostsModal from "../pages/hrmanagerportal/components/JobPostsModal";
import NeedsAttentionCard from "../pages/hrmanagerportal/components/NeedsAttentionCard";
import HRLeaderboard from "../pages/hrmanagerportal/components/HRLeaderboard";
import ManagerAnalyticsCharts from "../pages/hrmanagerportal/components/ManagerAnalyticsCharts";
import TargetSettingHistoryTable from "../pages/hrmanagerportal/components/TargetSettingHistoryTable";
import { formatTargetHistoryDateTime } from "../pages/hrmanagerportal/data/managedHiringPortalData";

const mockGetHrJobPosts = vi.fn().mockResolvedValue([]);

vi.mock("../services/admin/managerManagementService", () => ({
  getHrJobPosts: (...args) => mockGetHrJobPosts(...args),
  default: {
    getManagerPortalDashboard: vi.fn(),
    setHrTarget: vi.fn(),
    getTargetHistory: vi.fn(),
    getHrJobPosts: (...args) => mockGetHrJobPosts(...args),
  },
}));

describe("HR Manager Portal Components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("StatsCards renders all 4 key performance metrics", () => {
    const metrics = {
      appsToday: 24,
      appsPeriod: 350,
      interviewsDone: 12,
      pendingInterviews: 5,
      percentage: 85,
      combinedTarget: 400,
    };

    render(<StatsCards metrics={metrics} />);

    expect(screen.getByText("Applications Today")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("Applications in Period")).toBeInTheDocument();
    expect(screen.getByText("350")).toBeInTheDocument();
    expect(screen.getByText("Interviews Done")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Pending Interviews")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
  });

  it("NeedsAttentionCard displays congratulatory state when all HRs meet target", () => {
    const hrData = [
      { id: "hr-1", name: "Ananya", achievement: 110, target: 100, applications: 110 },
      { id: "hr-2", name: "Rohan", achievement: 100, target: 80, applications: 80 },
    ];

    render(<NeedsAttentionCard hrData={hrData} onSetTarget={vi.fn()} />);

    expect(screen.getByText("All Targets On Track")).toBeInTheDocument();
  });

  it("NeedsAttentionCard displays struggling HRs below 100%", () => {
    const hrData = [
      { id: "hr-1", name: "Pooja Hegde", achievement: 65, target: 100, applications: 65 },
    ];
    const onSetTarget = vi.fn();

    render(<NeedsAttentionCard hrData={hrData} onSetTarget={onSetTarget} />);

    expect(screen.getByText("Pooja Hegde")).toBeInTheDocument();
    expect(screen.getByText("Needs Attention")).toBeInTheDocument();

    const adjustBtn = screen.getByRole("button", { name: /adjust target/i });
    fireEvent.click(adjustBtn);
    expect(onSetTarget).toHaveBeenCalledWith(hrData[0]);
  });

  it("HRLeaderboard displays rankings and medals correctly", () => {
    const sortedData = [
      { id: "hr-1", name: "Top Performer", achievement: 140, applications: 140, target: 100 },
      { id: "hr-2", name: "Second Best", achievement: 120, applications: 120, target: 100 },
    ];

    render(<HRLeaderboard sortedData={sortedData} onSelectHR={vi.fn()} />);

    expect(screen.getByText("Top Performer")).toBeInTheDocument();
    expect(screen.getByText("Second Best")).toBeInTheDocument();
  });

  it("ManagerAnalyticsCharts renders Dual Bar view and toggles to Timeline Graph", () => {
    const hrData = [
      { id: "hr-1", name: "Aman", applications: 80, target: 100, achievement: 80 },
    ];
    const dailyTrend = [
      { date: "Oct 1", applications: 10, interviews: 2 },
      { date: "Oct 2", applications: 15, interviews: 4 },
    ];

    render(<ManagerAnalyticsCharts hrData={hrData} dailyTrend={dailyTrend} />);

    expect(screen.getByText("Performance Analytics")).toBeInTheDocument();
    expect(screen.getByText("Target vs Actual")).toBeInTheDocument();
    expect(screen.getByText("Timeline Graph")).toBeInTheDocument();

    // Switch to Timeline tab
    const timelineBtn = screen.getByRole("button", { name: /Timeline Graph/i });
    fireEvent.click(timelineBtn);
    expect(screen.getByText(/Daily Application Inflow & Interview Volume/i)).toBeInTheDocument();
    expect(screen.getByText(/Range:/i)).toBeInTheDocument();
  });

  it("SetTargetModal handles target input and submit", async () => {
    const hr = { id: "hr-1", name: "Kunal Shah", target: 80 };
    const onClose = vi.fn();
    const onSave = vi.fn().mockResolvedValue({});

    render(
      <SetTargetModal
        isOpen={true}
        onClose={onClose}
        hr={hr}
        onSave={onSave}
      />
    );

    expect(screen.getByText(/Set Target .* Kunal Shah/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Kunal Shah/i).length).toBeGreaterThan(0);

    const targetInput = screen.getByLabelText(/New Target Applications/i);
    fireEvent.change(targetInput, { target: { value: "150" } });

    const submitBtn = screen.getByRole("button", { name: /save target/i });
    fireEvent.click(submitBtn);

    expect(onSave).toHaveBeenCalledWith({
      hrId: "hr-1",
      newTarget: 150,
      reportMonth: expect.any(String),
      changedBy: expect.any(String),
      note: expect.any(String),
    });
  });

  it("JobPostsModal displays HR job posts or empty state", async () => {
    const hr = { id: "hr-1", name: "Kunal Shah", jobPosts: [] };
    const onClose = vi.fn();

    render(<JobPostsModal isOpen={true} onClose={onClose} hr={hr} />);

    expect(screen.getByRole("heading", { name: /Job Posts/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Kunal Shah/i).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(screen.getByText(/No opportunities posted by this HR account yet/i)).toBeInTheDocument()
    );
  });

  it("JobPostsModal fetches posts, renders them, and stays open after load", async () => {
    mockGetHrJobPosts.mockResolvedValueOnce([
      {
        _id: "job-1",
        jobTitle: "Frontend Developer",
        company: { organizationName: "Acme Inc" },
        jobType: "Full-time",
        location: { city: "Bengaluru", state: "KA" },
        workMode: "REMOTE",
        createdAt: "2026-04-01T00:00:00.000Z",
        applications: 12,
        interviews: 3,
        status: "Active",
        link: "https://example.com/job/1",
      },
    ]);

    const onClose = vi.fn();
    const { container } = render(
      <JobPostsModal isOpen={true} onClose={onClose} hr={{ id: "hr-9", name: "Neha Rao", jobPosts: [] }} />
    );

    expect(screen.getByText(/Loading real-time opportunities/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Frontend Developer")).toBeInTheDocument());

    expect(screen.getByText("Acme Inc")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru, KA")).toBeInTheDocument();
    expect(screen.getAllByText("12").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /view post/i })).toHaveAttribute("href", "https://example.com/job/1");
    expect(container.firstChild).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("JobPostsModal shows an inline error when fetching posts fails", async () => {
    mockGetHrJobPosts.mockRejectedValueOnce(new Error("Network down"));

    render(<JobPostsModal isOpen={true} onClose={vi.fn()} hr={{ id: "hr-2", name: "Ravi", jobPosts: [] }} />);

    await waitFor(() =>
      expect(screen.getByText(/Unable to load job posts right now/i)).toBeInTheDocument()
    );
  });

  it("TargetSettingHistoryTable converts UTC createdAt timestamps to IST instead of using stale UTC dateTime", () => {
    render(
      <TargetSettingHistoryTable
        historyList={[
          {
            id: "log-1",
            createdAt: "2026-12-11T07:30:00.000Z",
            dateTime: "11 Dec 2026, 07:30 am",
            hrName: "Ananya Verma",
            hrId: "HR-101",
            reportMonth: "December 2026",
            previousTarget: 100,
            newTarget: 150,
            changedBy: "Vikram Sharma",
            note: "Revised target",
          },
          {
            id: "log-2",
            dateTime: "10 Dec 2026, 04:15 pm",
            hrName: "Rohan Das",
            hrId: "HR-102",
            reportMonth: "December 2026",
            previousTarget: 80,
            newTarget: 120,
            changedBy: "Vikram Sharma",
            note: "Legacy string preserved",
          },
        ]}
      />
    );

    expect(screen.getByText(/11 Dec 2026,\s*01:00\s*pm/i)).toBeInTheDocument();
    expect(screen.queryByText("11 Dec 2026, 07:30 am")).not.toBeInTheDocument();
    expect(screen.getByText("10 Dec 2026, 04:15 pm")).toBeInTheDocument();
    expect(formatTargetHistoryDateTime({ dateTime: "2026-12-11T07:30:00.000Z" })).toMatch(
      /11 Dec 2026,\s*01:00\s*pm/i
    );
  });
});
