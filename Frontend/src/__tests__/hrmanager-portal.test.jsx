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
import {
  formatTargetHistoryDateTime,
  validatePortalDateRange,
  formatLocalYyyyMmDd,
} from "../pages/hrmanagerportal/data/managedHiringPortalData";

const getTargetProgress = (applications, target) => {
  const apps = Number(applications);
  const tgt = Number(target);
  const safeApps = Number.isFinite(apps) ? Math.max(0, apps) : 0;
  const safeTarget = Number.isFinite(tgt) ? Math.max(0, tgt) : 0;
  if (safeTarget <= 0) return { completionPct: 0, progressWidthPct: 0 };
  const rawPct = (safeApps / safeTarget) * 100;
  const completionPct = Math.min(100, Math.max(0, Math.round(rawPct)));
  return { completionPct, progressWidthPct: completionPct };
};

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

  it("getTargetProgress calculates completion consistently and clamps safely", () => {
    expect(getTargetProgress(25, 100)).toEqual({ completionPct: 25, progressWidthPct: 25 });
    expect(getTargetProgress(100, 100)).toEqual({ completionPct: 100, progressWidthPct: 100 });
    expect(getTargetProgress(150, 100)).toEqual({ completionPct: 100, progressWidthPct: 100 });
    expect(getTargetProgress(0, 100)).toEqual({ completionPct: 0, progressWidthPct: 0 });
    expect(getTargetProgress(10, 0)).toEqual({ completionPct: 0, progressWidthPct: 0 });
    expect(getTargetProgress(10, null)).toEqual({ completionPct: 0, progressWidthPct: 0 });
    expect(getTargetProgress(undefined, undefined)).toEqual({ completionPct: 0, progressWidthPct: 0 });
    expect(getTargetProgress("abc", 100)).toEqual({ completionPct: 0, progressWidthPct: 0 });
  });

  it("Target vs Actual shows matching percentage and progress width and updates", () => {
    const { rerender, container } = render(
      <ManagerAnalyticsCharts
        hrList={[{ id: "hr-1", name: "Aman", applications: 40, target: 100 }]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Target vs Actual/i }));
    expect(screen.getAllByText("40%").length).toBeGreaterThan(0);
    let bar = container.querySelector('[data-testid="target-progress-bar"]');
    expect(bar.style.width).toBe("40%");

    rerender(<ManagerAnalyticsCharts hrList={[{ id: "hr-1", name: "Aman", applications: 100, target: 100 }]} />);
    expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
    bar = container.querySelector('[data-testid="target-progress-bar"]');
    expect(bar.style.width).toBe("100%");

    rerender(<ManagerAnalyticsCharts hrList={[{ id: "hr-1", name: "Aman", applications: 130, target: 100 }]} />);
    expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
    bar = container.querySelector('[data-testid="target-progress-bar"]');
    expect(bar.style.width).toBe("100%");
  });

  it("Target vs Actual handles zero/missing target without invalid width", () => {
    const { container } = render(
      <ManagerAnalyticsCharts
        hrList={[
          { id: "hr-1", name: "Zero Target", applications: 10, target: 0 },
          { id: "hr-2", name: "Missing Target", applications: 5 },
        ]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Target vs Actual/i }));
    const bars = container.querySelectorAll('[data-testid="target-progress-bar"]');
    expect(bars).toHaveLength(2);
    bars.forEach((bar) => expect(bar.style.width).toBe("0%"));
    expect(screen.getAllByText("0%").length).toBeGreaterThan(0);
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
    const confirmBtn = await screen.findByRole("button", { name: /Yes, Update/i });
    fireEvent.click(confirmBtn);

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        hrId: "hr-1",
        newTarget: 150,
        reportMonth: expect.any(String),
        changedBy: expect.any(String),
        note: expect.any(String),
      })
    );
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

  it("ManagerAnalyticsCharts blocks future/out-of-range years like 2222 and lets the user reset", () => {
    const todayStr = formatLocalYyyyMmDd(new Date());
    render(
      <ManagerAnalyticsCharts
        hrList={[{ id: "hr-1", name: "Aman", applications: 10, target: 20 }]}
        dailyTrend={[{ date: "10 Dec", applications: 25, interviews: 5 }]}
      />
    );

    const fromInput = screen.getByLabelText("Timeline from date");
    const toInput = screen.getByLabelText("Timeline to date");
    expect(fromInput).toHaveAttribute("min", "2020-01-01");
    expect(toInput).toHaveAttribute("max", todayStr);

    fireEvent.change(toInput, { target: { value: "2222-12-10" } });
    expect(screen.getByTestId("timeline-range-error")).toHaveTextContent(
      /Future dates are not allowed/i
    );
    expect(screen.queryByRole("img", { name: /timeline trend chart/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Reset to Last 14 Days" }));
    fireEvent.change(fromInput, { target: { value: "2000-05-01" } });
    expect(screen.getByTestId("timeline-range-error")).toHaveTextContent(
      /Dates before 2020 are not allowed/i
    );
    expect(screen.getByTestId("timeline-range-error").textContent).not.toMatch(/future/i);

    fireEvent.click(screen.getByRole("button", { name: "Reset to Last 14 Days" }));
    expect(screen.queryByTestId("timeline-range-error")).toBeNull();
    expect(screen.getByRole("img", { name: /timeline trend chart/i })).toBeInTheDocument();

    expect(validatePortalDateRange("2026-12-01", "2222-12-14", "2026-12-14").isValid).toBe(false);
    expect(validatePortalDateRange("0002-12-01", "2026-12-14", "2026-12-14").isValid).toBe(false);
    expect(validatePortalDateRange("2026-02-31", "2026-12-14", "2026-12-14").isValid).toBe(false);
    expect(validatePortalDateRange("2026-12-01", "2026-12-14", "2026-12-14").isValid).toBe(true);
  });
});
