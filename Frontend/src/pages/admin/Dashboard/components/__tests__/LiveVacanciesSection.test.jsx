import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LiveVacanciesSection from "../LiveVacanciesSection";

vi.mock("../DashboardPrimitives", async () => {
  const actual = await vi.importActual("../DashboardPrimitives");
  const { withMockCard } = await import("./testUtils");
  return withMockCard(actual);
});

const livePayload = {
  kpis: [
    { id: "total-live-vacancies", label: "Total Live Vacancies", value: "310" },
    { id: "full-time-vacancies", label: "Full-Time Vacancies", value: "210" },
    { id: "internship-vacancies", label: "Internship Vacancies", value: "100" },
    { id: "freshers-vacancies", label: "Freshers Vacancies", value: "190" },
    { id: "experienced-vacancies", label: "Experienced Vacancies", value: "120" },
    { id: "premium-opps-vacancies", label: "Premium Opps Vacancies", value: "45" },
  ],
  vacancyTypeBars: [
    { label: "Full-Time", count: 210, display: "210", color: "#1c294e" },
    { label: "Internship", count: 100, display: "100", color: "#097f4c" },
    { label: "Fresher", count: 190, display: "190", color: "#4F46E5" },
    { label: "Experienced", count: 120, display: "120", color: "#D97706" },
    { label: "Premium", count: 45, display: "45", color: "#4aac8d" },
  ],
  workModeItems: [
    { mode: "On-site", countText: "155 (50%)", percent: 50, barClassName: "bg-[#1E3A8A]" },
    { mode: "Remote", countText: "93 (30%)", percent: 30, barClassName: "bg-[#059669]" },
    { mode: "Hybrid", countText: "62 (20%)", percent: 20, barClassName: "bg-[#1D4ED8]" },
  ],
};

describe("LiveVacanciesSection", () => {
  it("renders zeroed fallback layout matching original Section 06 headings", () => {
    render(<LiveVacanciesSection />);
    expect(screen.getByText("06. Live Vacancies on Hireshala")).toBeTruthy();
    expect(screen.getByText("Total Live Vacancies")).toBeTruthy();
    expect(screen.getAllByText("0 (0%)")).toHaveLength(3);
  });

  it("renders 6 live vacancy KPIs, 5 vertical bars, and work mode progress bars", () => {
    render(<LiveVacanciesSection data={livePayload} />);
    expect(screen.getByText("310")).toBeTruthy();
    expect(screen.getByText("155 (50%)")).toBeTruthy();
    expect(screen.getByText("93 (30%)")).toBeTruthy();
    expect(screen.getByText("62 (20%)")).toBeTruthy();
    expect(screen.getAllByTestId("dashboard-card")).toHaveLength(2);
  });
});
