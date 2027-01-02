import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import StudentAccountsAnalytics from "../StudentAccountsAnalytics";
import {
  buildAcademicYearSeries,
  buildAreaChartPaths,
  buildDegreeBreakdown,
  buildLookingForDistribution,
  buildOpenToWorkStats,
  buildPassingYearSeries,
  buildPieSlices,
  buildPolarRoseSectors,
  buildRegistrationTrendData,
  buildStateBreakdown,
  computeTrendScale,
  formatCompactCount,
  getBarHeightPercent,
} from "../../utils/studentAnalyticsUtils";
import * as candidateMgmtApi from "../../../../../services/admin/candidate-management";

vi.mock("../../../../../services/admin/candidate-management", () => ({
  getStudentAnalytics: vi.fn(),
}));

const ALL_MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

describe("studentAnalyticsUtils", () => {
  const decNow = new Date(2026, 11, 4, 12, 0, 0);

  it("fills all 12 months for 'all' and 'this_year' even when backend returns sparse or null entries", () => {
    const sparse = {
      registrationsByMonth: [
        { _id: null, count: 99 },
        { _id: "invalid", count: 10 },
        { _id: "2026-02", count: 5 },
        { _id: "2026-11", count: 24 },
      ],
    };

    const allTrend = buildRegistrationTrendData(sparse, "all", decNow);
    expect(allTrend.points).toHaveLength(12);
    expect(allTrend.points.map((p) => p.shortLabel)).toEqual(ALL_MONTH_LABELS);
    expect(allTrend.points[0]).toMatchObject({ key: "2026-01", count: 0 });
    expect(allTrend.points[1]).toMatchObject({ key: "2026-02", count: 5 });
    expect(allTrend.points[10]).toMatchObject({ key: "2026-11", count: 24 });
    expect(allTrend.totalCount).toBe(29);

    const yearTrend = buildRegistrationTrendData(sparse, "this_year", decNow);
    expect(yearTrend.points).toHaveLength(12);
    expect(yearTrend.points.map((p) => p.shortLabel)).toEqual(ALL_MONTH_LABELS);
    expect(yearTrend.subtitle).toContain("2026");
  });

  it("handles rolling 12 months across year boundaries cleanly", () => {
    const marchNow = new Date(2027, 2, 10, 12, 0, 0);
    const trend = buildRegistrationTrendData(
      {
        registrationsByMonth: [
          { _id: "2026-11", count: 12 },
          { _id: "2027-01", count: 8 },
          { _id: "2027-03", count: 15 },
        ],
      },
      "all",
      marchNow
    );

    expect(trend.points).toHaveLength(12);
    expect(trend.points[0]).toMatchObject({ key: "2026-04", shortLabel: "Apr" });
    expect(trend.points[9]).toMatchObject({ key: "2027-01", shortLabel: "Jan '27", count: 8 });
    expect(trend.points[11]).toMatchObject({ key: "2027-03", shortLabel: "Mar", count: 15 });
  });

  it("builds 7 daily points for 'this_week' and full month days for 'this_month'", () => {
    const data = {
      registrationsByMonth: [{ _id: "2026-12", count: 14 }],
      registrationsByDay: [
        { _id: "2026-12-01", count: 4 },
        { _id: "2026-12-04", count: 10 },
      ],
    };

    const weekTrend = buildRegistrationTrendData(data, "this_week", decNow);
    expect(weekTrend.points).toHaveLength(7);
    expect(weekTrend.points.map((p) => p.shortLabel)).toEqual([
      "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun",
    ]);
    expect(weekTrend.points[1]).toMatchObject({ key: "2026-12-01", count: 4 });
    expect(weekTrend.points[4]).toMatchObject({ key: "2026-12-04", count: 10 });

    const monthTrend = buildRegistrationTrendData(data, "this_month", decNow);
    expect(monthTrend.points).toHaveLength(31);
    expect(monthTrend.points[0]).toMatchObject({ key: "2026-12-01", count: 4, showTick: true });
    expect(monthTrend.points[3]).toMatchObject({ key: "2026-12-04", count: 10, showTick: false });
    expect(monthTrend.points[30]).toMatchObject({ key: "2026-12-31", count: 0, showTick: true });
  });

  it("falls back safely when registrationsByDay is omitted by older backend", () => {
    const legacy = { registrationsByMonth: [{ _id: "2026-12", count: 6 }] };
    const weekFallback = buildRegistrationTrendData(legacy, "this_week", decNow);
    expect(weekFallback.points).toHaveLength(1);
    expect(weekFallback.points[0]).toMatchObject({ shortLabel: "Dec", count: 6 });
  });

  it("computes clean Y-axis scale and keeps zero-count bar height at 0", () => {
    expect(computeTrendScale([{ count: 0 }])).toEqual({ maxScale: 4, ticks: [4, 2, 0] });
    expect(computeTrendScale([{ count: 1 }])).toEqual({ maxScale: 2, ticks: [2, 1, 0] });
    expect(computeTrendScale([{ count: 25 }])).toEqual({ maxScale: 26, ticks: [26, 13, 0] });

    expect(getBarHeightPercent(0, 24)).toBe(0);
    expect(getBarHeightPercent(24, 24)).toBe(100);
    expect(getBarHeightPercent(1, 100)).toBe(8);
  });
});

describe("StudentAccountsAnalytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders all 12 months with readable labels even from sparse backend months and shows hover tooltips", async () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthKey = `${currentYear}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    candidateMgmtApi.getStudentAnalytics.mockResolvedValue({
      success: true,
      data: {
        data: {
          registrationsByMonth: [
            { _id: null, count: 3 },
            { _id: currentMonthKey, count: 18 },
          ],
          degreeDistribution: [{ _id: "B.Tech", count: 12 }],
          stateDistribution: [{ _id: "Delhi", count: 12 }],
          profileCompletion: [{ _id: true, count: 10 }, { _id: false, count: 2 }],
          experienceBreakdown: [{ _id: true, count: 4 }, { _id: false, count: 8 }],
        },
      },
    });

    render(<StudentAccountsAnalytics period="all" />);

    await waitFor(() => {
      expect(screen.getByText("Registration Growth Trend")).toBeTruthy();
    });

    for (const m of ALL_MONTH_LABELS) {
      expect(screen.getAllByText(new RegExp(`^${m}`)).length).toBeGreaterThan(0);
    }

    const activeMonthBar = screen.getByRole("button", {
      name: new RegExp(`18 candidates`),
    });
    fireEvent.mouseEnter(activeMonthBar);
    expect(screen.getByText(/18 candidates/)).toBeTruthy();
  });

  it("fetches once per period switch and renders weekly/monthly breakdowns", async () => {
    candidateMgmtApi.getStudentAnalytics.mockResolvedValue({
      success: true,
      data: {
        data: {
          registrationsByMonth: [],
          registrationsByDay: [],
          degreeDistribution: [],
          stateDistribution: [],
          profileCompletion: [],
          experienceBreakdown: [],
        },
      },
    });

    render(<StudentAccountsAnalytics period="all" />);

    await waitFor(() => {
      expect(candidateMgmtApi.getStudentAnalytics).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "This Year" }));
    await waitFor(() => {
      expect(candidateMgmtApi.getStudentAnalytics).toHaveBeenCalledTimes(2);
      expect(candidateMgmtApi.getStudentAnalytics).toHaveBeenLastCalledWith({
        period: "this_year",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "This Week" }));
    await waitFor(() => {
      expect(candidateMgmtApi.getStudentAnalytics).toHaveBeenCalledTimes(3);
      expect(candidateMgmtApi.getStudentAnalytics).toHaveBeenLastCalledWith({
        period: "this_week",
      });
    });
    expect(screen.getByText("Mon")).toBeTruthy();
    expect(screen.getByText("Sun")).toBeTruthy();
  });

  it("displays an explicit error state with retry when analytics fetch fails", async () => {
    candidateMgmtApi.getStudentAnalytics.mockResolvedValueOnce({
      success: false,
      message: "Analytics service unavailable",
    });

    render(<StudentAccountsAnalytics period="all" />);

    await waitFor(() => {
      expect(screen.getByText("Analytics service unavailable")).toBeTruthy();
    });

    candidateMgmtApi.getStudentAnalytics.mockResolvedValueOnce({
      success: true,
      data: { data: { registrationsByMonth: [] } },
    });

    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText("Registration Growth Trend")).toBeTruthy();
    });
  });

  it("normalizes academic year, passing year, openToWork, lookingFor, and state utils cleanly", () => {
    const academic = buildAcademicYearSeries([
      { _id: "Final Year", count: 7 },
      { _id: "1st Year", count: 3 },
      { _id: "Not Specified", count: 2 },
    ]);
    expect(academic.totalCount).toBe(12);
    expect(academic.points[0]).toMatchObject({ key: "1st Year", shortLabel: "1st Yr", count: 3 });
    expect(academic.points[4]).toMatchObject({ key: "Final Year", shortLabel: "Final Yr", count: 7 });
    expect(academic.points[academic.points.length - 1]).toMatchObject({ key: "Not Specified", count: 2 });

    const passing = buildPassingYearSeries([
      { _id: "2027", count: 5 },
      { _id: "2024", count: 2 },
      { _id: "Not Specified", count: 1 },
    ]);
    expect(passing.points.map((p) => p.key)).toEqual(["2024", "2027", "Not Specified"]);
    expect(passing.totalCount).toBe(8);

    const openStats = buildOpenToWorkStats([
      { _id: true, count: 15 },
      { _id: false, count: 5 },
    ]);
    expect(openStats).toEqual({
      open: 15,
      notOpen: 5,
      total: 20,
      openPct: 75,
      notOpenPct: 25,
    });

    const lookingFor = buildLookingForDistribution([
      { _id: "Internship", count: 4 },
      { _id: "Fresher Job only", count: 3 },
      { _id: "Internship + Fresher Job", count: 3 },
    ]);
    expect(lookingFor.total).toBe(10);
    expect(lookingFor.items.find((i) => i.label === "Internship")).toMatchObject({ count: 4, percentage: 40 });
    expect(lookingFor.items.find((i) => i.label === "Job")).toMatchObject({ count: 3, percentage: 30 });
    expect(lookingFor.items.find((i) => i.label === "Both")).toMatchObject({ count: 3, percentage: 30 });

    const states = buildStateBreakdown([{ _id: "Karnataka", count: 6 }, { _id: "Bihar", count: 4 }]);
    expect(states[0]).toMatchObject({ name: "Karnataka", count: 6, percentage: 60 });

    const areaPaths = buildAreaChartPaths(
      [{ count: 0 }, { count: 10 }, { count: 20 }],
      20,
      600,
      176
    );
    expect(areaPaths.coords).toHaveLength(3);
    expect(areaPaths.linePath.startsWith("M ")).toBe(true);
    expect(areaPaths.areaPath.endsWith(" Z")).toBe(true);

    const multiPie = buildPieSlices([
      { key: "Internship", label: "Internship", count: 4 },
      { key: "Job", label: "Job", count: 6 },
    ]);
    expect(multiPie).toHaveLength(2);
    expect(multiPie[0].isFullCircle).toBe(false);
    expect(multiPie[0].path.startsWith("M ")).toBe(true);

    const singlePie = buildPieSlices([{ key: "Internship", label: "Internship", count: 5 }]);
    expect(singlePie).toHaveLength(1);
    expect(singlePie[0].isFullCircle).toBe(true);

    const multiRose = buildPolarRoseSectors([
      { name: "B.Tech.", count: 10 },
      { name: "B.Sc.", count: 5 },
    ]);
    expect(multiRose).toHaveLength(2);
    expect(multiRose[0].radius).toBeGreaterThan(multiRose[1].radius);
    expect(multiRose[0].path.startsWith("M ")).toBe(true);

    const singleRose = buildPolarRoseSectors([{ name: "B.Tech.", count: 10 }]);
    expect(singleRose).toHaveLength(1);
    expect(singleRose[0].isFullCircle).toBe(true);

    expect(formatCompactCount(999)).toBe("999");
    expect(formatCompactCount(1000)).toBe("1k");
    expect(formatCompactCount(12500)).toBe("12.5k");

    const manyYears = buildPassingYearSeries(
      Array.from({ length: 14 }, (_, idx) => ({ _id: String(2015 + idx), count: 2 }))
    );
    expect(manyYears.points[0]).toMatchObject({ key: "Earlier", shortLabel: "Earlier", count: 8 });
    expect(manyYears.points).toHaveLength(11);
    expect(manyYears.totalCount).toBe(28);

    const individualDegrees = buildDegreeBreakdown(
      [
        { _id: "B.Tech", count: 40 },
        { _id: "MCA", count: 20 },
        { _id: "B.Sc", count: 10 },
        { _id: "B.E.", count: 5 },
        { _id: "B.Com", count: 5 },
        { _id: "BA", count: 5 },
        { _id: "Other", count: 10 },
        { _id: null, count: 5 },
      ],
      100
    );
    expect(individualDegrees).toHaveLength(5);
    expect(individualDegrees[0]).toMatchObject({ name: "BTech/BE", count: 45, percentage: 53 });
    expect(individualDegrees.some((d) => d.name === "Other" || d.name === "Other Degrees")).toBe(false);
    expect(individualDegrees.find((d) => d.name === "BA")).toMatchObject({ count: 5, percentage: 6 });
  });

  it("renders all 5 new analytics widgets and switches State-Wise tabs interactively", async () => {
    candidateMgmtApi.getStudentAnalytics.mockResolvedValue({
      success: true,
      data: {
        data: {
          registrationsByMonth: [],
          degreeDistribution: [{ _id: "B.Tech", count: 10 }],
          stateDistribution: [{ _id: "Maharashtra", count: 7 }],
          birthplaceStateDistribution: [{ _id: "Bihar", count: 8 }],
          collegeStateDistribution: [{ _id: "Karnataka", count: 9 }],
          academicYearDistribution: [{ _id: "3rd Year", count: 6 }, { _id: "Graduate", count: 4 }],
          passingYearDistribution: [{ _id: "2026", count: 6 }, { _id: "2025", count: 4 }],
          openToWorkBreakdown: [{ _id: true, count: 8 }, { _id: false, count: 2 }],
          lookingForDistribution: [{ _id: "Internship", count: 4 }, { _id: "Job", count: 3 }, { _id: "Both", count: 3 }],
          profileCompletion: [{ _id: true, count: 7 }, { _id: false, count: 3 }],
          experienceBreakdown: [{ _id: true, count: 2 }, { _id: false, count: 8 }],
        },
      },
    });

    render(<StudentAccountsAnalytics period="all" />);

    await waitFor(() => {
      expect(screen.getByText("Current Academic Year")).toBeTruthy();
    });

    expect(screen.getByText("Passing Year-Wise Enrollment")).toBeTruthy();
    expect(screen.getByText("Open to Work Status")).toBeTruthy();
    expect(screen.getByText("Looking For (Internship / Job / Both)")).toBeTruthy();
    const internBtn = screen.getByRole("button", { name: /Internship: 4 \(40%\)/i });
    fireEvent.mouseEnter(internBtn);
    expect(screen.getByText(/4 candidates/i)).toBeTruthy();

    const degBtn = screen.getByRole("button", { name: /BTech\/BE: 10 \(100%\)/i });
    fireEvent.mouseEnter(degBtn);
    expect(screen.getByText(/10 candidates/i)).toBeTruthy();

    expect(screen.getByText("State-Wise Accounts")).toBeTruthy();

    expect(screen.getAllByText("Maharashtra").length).toBeGreaterThan(0);
    const stateBarBtn = screen.getByRole("button", { name: /Maharashtra: 7 \(70%\)/i });
    fireEvent.mouseEnter(stateBarBtn);
    expect(screen.getByText(/7 candidates/i)).toBeTruthy();
    expect(screen.getByText("Other States")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Birthplace" }));
    expect(screen.getAllByText("Bihar").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: "College" }));
    expect(screen.getAllByText("Karnataka").length).toBeGreaterThan(0);
  });
});
