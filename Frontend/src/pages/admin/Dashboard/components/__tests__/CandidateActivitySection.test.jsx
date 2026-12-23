import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import CandidateActivitySection from "../CandidateActivitySection";

vi.mock("../DashboardPrimitives", async () => {
  const actual = await vi.importActual("../DashboardPrimitives");
  const { withMockCard } = await import("./testUtils");
  return withMockCard(actual);
});

const candidatePayload = {
  kpis: [
    { id: "new-registrations", label: "New Registrations (This Month)", value: "145", subtext: "Joined in December 2026" },
    { id: "completed-profile", label: "Completed Profile", value: "320", subtext: "100% profile completed" },
    { id: "open-to-work", label: "Open to Work", value: "290", subtext: "Actively seeking opportunities" },
    { id: "job-applications", label: "Job Applications", value: "1,250", subtext: "Total applications submitted" },
  ],
  preferenceRows: [
    { category: "Internship Only", count: 120, display: "120", shortLabel: "Internship", color: "#3B82F6" },
    { category: "Internship + Fresher Jobs", count: 180, display: "180", shortLabel: "Int + Fresher", color: "#1D4ED8" },
    { category: "Fresher Jobs Only", count: 95, display: "95", shortLabel: "Fresher Only", color: "#1E3A8A" },
    { category: "Experienced Jobs", count: 40, display: "40", shortLabel: "Experienced", color: "#059669" },
  ],
  platformActivityRows: [
    { label: "Free Job Applications", value: "900", isTotal: false },
    { label: "Premium Job Applications", value: "350", isTotal: false },
    { label: "Career Support Enrollment", value: "45", isTotal: false },
    { label: "Internship Program Enrollment", value: "28", isTotal: false },
    { label: "Corporate Launchpad", value: "12", isTotal: false },
    { label: "Total Selected Candidates", value: "64", isTotal: true },
  ],
};

describe("CandidateActivitySection", () => {
  it("renders exact Section 07 layout cleanly with zero defaults", () => {
    render(<CandidateActivitySection />);
    expect(screen.getByText("07. Candidate Activity & User Management")).toBeTruthy();
    expect(screen.getByText("Candidate Opportunities Preference")).toBeTruthy();
    expect(screen.getByText("Platform Activity Summary")).toBeTruthy();
  });

  it("renders live candidate KPIs, preference table & bars, and activity summary rows", () => {
    render(<CandidateActivitySection data={candidatePayload} />);
    expect(screen.getByText("1,250")).toBeTruthy();
    expect(screen.getByText("Int + Fresher")).toBeTruthy();
    const totalRow = screen.getByText("Total Selected Candidates").parentElement;
    expect(screen.getByText("Total Selected Candidates").className).toContain("font-bold");
    expect(within(totalRow).getByText("64")).toBeTruthy();
  });
});
