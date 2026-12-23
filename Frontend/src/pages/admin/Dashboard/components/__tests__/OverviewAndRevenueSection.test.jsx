import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import OverviewAndRevenueSection from "../OverviewAndRevenueSection";
import { createEmptyMasterDashboardData } from "../../data/masterDashboardData";

describe("OverviewAndRevenueSection (exact UI layout with live data)", () => {
  it("renders Section 01, 03, and 04 structure cleanly from zero defaults", () => {
    const { container } = render(<OverviewAndRevenueSection />);

    expect(screen.getByText("01. Platform Overview")).toBeTruthy();
    expect(screen.getByText("03. Model-wise Business Overview")).toBeTruthy();
    expect(container.querySelector("#modelPeriodBadge")?.textContent).toBe("All Months");
    expect(screen.getByText("04. Revenue & Payment Analysis")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Service revenue breakdown chart" })).toBeTruthy();
    expect(screen.getByText("5 Models")).toBeTruthy();
  });

  it("renders live Section 01, 02, and 03 metrics and triggers month/date/reset callbacks", () => {
    const sample = createEmptyMasterDashboardData();
    sample.availableMonths = [
      { value: "2026-12", label: "December 2026" },
      { value: "2026-11", label: "November 2026" },
    ];
    sample.overview[0].value = "245";
    sample.modelWiseBusiness[1].revenue.value = "₹45,000";
    sample.modelWiseBusiness[3].chart.percent = 64;
    sample.revenueAnalysis.kpis[0].value = "₹1,20,000";
    sample.revenueAnalysis.monthlyGrowth = [
      { month: "Nov", fullMonth: "Nov 2026", amountLakhs: 0.75, label: "₹75.0K", color: "#2f1a2a" },
      { month: "Dec", fullMonth: "Dec 2026", amountLakhs: 0.45, label: "₹45.0K", color: "#3B82F6" },
    ];
    sample.revenueAnalysis.serviceBreakdown[0].amount = "₹80,000";
    sample.revenueAnalysis.serviceBreakdown[0].percent = 66.7;
    sample.revenueAnalysis.serviceBreakdown[4].amount = "₹40,000";
    sample.revenueAnalysis.serviceBreakdown[4].percent = 33.3;

    const onMonthChange = vi.fn();
    const onDateChange = vi.fn();
    const onReset = vi.fn();

    render(
      <OverviewAndRevenueSection
        overview={sample.overview}
        modelWiseBusiness={sample.modelWiseBusiness}
        revenueAnalysis={sample.revenueAnalysis}
        availableMonths={sample.availableMonths}
        modelMonth="2026-12"
        modelDate=""
        onModelMonthChange={onMonthChange}
        onModelDateChange={onDateChange}
        onResetModelFilters={onReset}
      />
    );

    expect(screen.getByText("245")).toBeTruthy();
    expect(screen.getByText("₹45,000")).toBeTruthy();
    expect(screen.getByText("64%")).toBeTruthy();
    expect(screen.getByText("₹1,20,000")).toBeTruthy();
    expect(screen.getByText("₹80,000")).toBeTruthy();
    expect(screen.getByText("₹75.0K")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter Model-wise Overview by Month"), {
      target: { value: "2026-11" },
    });
    expect(onMonthChange).toHaveBeenCalledWith("2026-11");

    fireEvent.change(screen.getByLabelText("Filter Model-wise Overview by Specific Date"), {
      target: { value: "2026-12-05" },
    });
    expect(onDateChange).toHaveBeenCalledWith("2026-12-05");

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("navigates across every 6-month revenue window via buttons and dropdown", () => {
    const sample = createEmptyMasterDashboardData();
    sample.revenueAnalysis.monthlyGrowthWindows = [
      {
        id: "2026-07_2026-12",
        label: "Jul – Dec 2026",
        bars: [
          { month: "Jul", fullMonth: "Jul 2026", amountLakhs: 0, label: "₹0", color: "#344164" },
          { month: "Aug", fullMonth: "Aug 2026", amountLakhs: 0, label: "₹0", color: "#77d1a5" },
          { month: "Sep", fullMonth: "Sep 2026", amountLakhs: 0, label: "₹0", color: "#a9d41a" },
          { month: "Oct", fullMonth: "Oct 2026", amountLakhs: 0, label: "₹0", color: "#8a8810" },
          { month: "Nov", fullMonth: "Nov 2026", amountLakhs: 1.2, label: "₹1.2L", color: "#2f1a2a" },
          { month: "Dec", fullMonth: "Dec 2026", amountLakhs: 2.5, label: "₹2.5L", color: "#3B82F6" },
        ],
      },
      {
        id: "2026-01_2026-06",
        label: "Jan – Jun 2026",
        bars: [
          { month: "Jan", fullMonth: "Jan 2026", amountLakhs: 0.9, label: "₹90.0K", color: "#344164" },
          { month: "Feb", fullMonth: "Feb 2026", amountLakhs: 0, label: "₹0", color: "#77d1a5" },
          { month: "Mar", fullMonth: "Mar 2026", amountLakhs: 0, label: "₹0", color: "#a9d41a" },
          { month: "Apr", fullMonth: "Apr 2026", amountLakhs: 0, label: "₹0", color: "#8a8810" },
          { month: "May", fullMonth: "May 2026", amountLakhs: 0, label: "₹0", color: "#2f1a2a" },
          { month: "Jun", fullMonth: "Jun 2026", amountLakhs: 0, label: "₹0", color: "#3B82F6" },
        ],
      },
      {
        id: "2025-07_2025-12",
        label: "Jul – Dec 2025",
        bars: [
          { month: "Jul", fullMonth: "Jul 2025", amountLakhs: 0, label: "₹0", color: "#344164" },
          { month: "Aug", fullMonth: "Aug 2025", amountLakhs: 0, label: "₹0", color: "#77d1a5" },
          { month: "Sep", fullMonth: "Sep 2025", amountLakhs: 0, label: "₹0", color: "#a9d41a" },
          { month: "Oct", fullMonth: "Oct 2025", amountLakhs: 3.1, label: "₹3.1L", color: "#8a8810" },
          { month: "Nov", fullMonth: "Nov 2025", amountLakhs: 0, label: "₹0", color: "#2f1a2a" },
          { month: "Dec", fullMonth: "Dec 2025", amountLakhs: 0, label: "₹0", color: "#3B82F6" },
        ],
      },
      {
        id: "2024-10_2025-03",
        label: "Oct 2024 – Mar 2025",
        bars: [
          { month: "Oct", fullMonth: "Oct 2024", amountLakhs: 0.5, label: "₹50.0K", color: "#344164" },
          { month: "Nov", fullMonth: "Nov 2024", amountLakhs: 0, label: "₹0", color: "#77d1a5" },
          { month: "Dec", fullMonth: "Dec 2024", amountLakhs: 0, label: "₹0", color: "#a9d41a" },
          { month: "Jan", fullMonth: "Jan 2025", amountLakhs: 0, label: "₹0", color: "#8a8810" },
          { month: "Feb", fullMonth: "Feb 2025", amountLakhs: 0, label: "₹0", color: "#2f1a2a" },
          { month: "Mar", fullMonth: "Mar 2025", amountLakhs: 0, label: "₹0", color: "#3B82F6" },
        ],
      },
    ];
    sample.revenueAnalysis.monthlyGrowth = sample.revenueAnalysis.monthlyGrowthWindows[0].bars;

    render(<OverviewAndRevenueSection revenueAnalysis={sample.revenueAnalysis} />);

    const prevBtn = screen.getByRole("button", { name: "Previous 6 months" });
    const nextBtn = screen.getByRole("button", { name: "Next 6 months" });
    const periodSelect = screen.getByLabelText("Select 6-month revenue period");

    expect(screen.getByText("Collected revenue trajectory (Jul – Dec 2026)")).toBeTruthy();
    expect(screen.getByText("₹2.5L")).toBeTruthy();
    expect(nextBtn.disabled).toBe(true);
    expect(prevBtn.disabled).toBe(false);

    fireEvent.click(prevBtn);
    expect(screen.getByText("Collected revenue trajectory (Jan – Jun 2026)")).toBeTruthy();
    expect(screen.getByText("₹90.0K")).toBeTruthy();
    expect(nextBtn.disabled).toBe(false);

    fireEvent.click(prevBtn);
    expect(screen.getByText("Collected revenue trajectory (Jul – Dec 2025)")).toBeTruthy();
    expect(screen.getByText("₹3.1L")).toBeTruthy();

    fireEvent.change(periodSelect, { target: { value: "3" } });
    expect(screen.getByText("Collected revenue trajectory (Oct 2024 – Mar 2025)")).toBeTruthy();
    expect(screen.getByText("₹50.0K")).toBeTruthy();
    expect(screen.getByText("Oct '24")).toBeTruthy();
    expect(screen.getByText("Mar '25")).toBeTruthy();
    expect(prevBtn.disabled).toBe(true);

    fireEvent.click(nextBtn);
    expect(screen.getByText("Collected revenue trajectory (Jul – Dec 2025)")).toBeTruthy();
  });

  it("renders Corporate Launchpad graph heights proportionally, handles equal and zero counts, and updates when data changes", () => {
    const getLaunchpadCard = (container) => {
      const heading = Array.from(container.querySelectorAll("h3")).find(
        (el) => el.textContent === "Corporate Launchpad"
      );
      return heading?.closest("div.bg-white");
    };

    const getBarHeights = (cardEl) => {
      const bars = {};
      for (const label of ["Registered", "Approved", "Paid"]) {
        const labelEl = Array.from(cardEl.querySelectorAll("span")).find(
          (el) => el.textContent === label
        );
        const col = labelEl?.parentElement;
        const barDiv = col?.querySelector("[style*='height']");
        bars[label] = barDiv?.style?.height || "";
      }
      return bars;
    };

    const buildSample = (registered, approved, paid) => {
      const sample = createEmptyMasterDashboardData();
      const maxVal = Math.max(registered, approved, paid, 0);
      const pct = (v) => (maxVal > 0 ? Math.round((v / maxVal) * 100) : 0);
      const lp = sample.modelWiseBusiness.find((c) => c.id === "corporate-launchpad");
      lp.chart.items = [
        { label: "Registered", value: registered, valueText: String(registered), percent: pct(registered), color: "#0B2E7A" },
        { label: "Approved", value: approved, valueText: String(approved), percent: pct(approved), color: "#1D63ED" },
        { label: "Paid", value: paid, valueText: String(paid), percent: pct(paid), color: "#10B981" },
      ];
      return sample;
    };

    // Case 1: Registered = 2, Approved = 2, Paid = 1 -> Registered === Approved > Paid
    const { container, rerender } = render(
      <OverviewAndRevenueSection modelWiseBusiness={buildSample(2, 2, 1).modelWiseBusiness} />
    );
    let card = getLaunchpadCard(container);
    let heights = getBarHeights(card);
    expect(heights.Registered).toBe("100%");
    expect(heights.Approved).toBe("100%");
    expect(heights.Paid).toBe("50%");

    // Case 2: All equal (2, 2, 2) -> all equal heights
    rerender(
      <OverviewAndRevenueSection modelWiseBusiness={buildSample(2, 2, 2).modelWiseBusiness} />
    );
    card = getLaunchpadCard(container);
    heights = getBarHeights(card);
    expect(heights.Registered).toBe("100%");
    expect(heights.Approved).toBe("100%");
    expect(heights.Paid).toBe("100%");

    // Case 3: Distinct proportional values (100, 10, 1) -> strictly proportional
    rerender(
      <OverviewAndRevenueSection modelWiseBusiness={buildSample(100, 10, 1).modelWiseBusiness} />
    );
    card = getLaunchpadCard(container);
    heights = getBarHeights(card);
    expect(heights.Registered).toBe("100%");
    expect(heights.Approved).toBe("10%");
    expect(heights.Paid).toBe("1%");

    // Case 4: Zero values (0, 0, 0) -> 0% without division-by-zero errors
    rerender(
      <OverviewAndRevenueSection modelWiseBusiness={buildSample(0, 0, 0).modelWiseBusiness} />
    );
    card = getLaunchpadCard(container);
    heights = getBarHeights(card);
    expect(heights.Registered).toBe("0%");
    expect(heights.Approved).toBe("0%");
    expect(heights.Paid).toBe("0%");
  });
});
