import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RecentOpportunities from "../RecentOpportunities";

vi.mock("../OpportunityCard", () => ({
  default: ({ item }) => <div data-testid="opportunity-card">{item.title}</div>,
}));

const sampleOpportunities = [
  { id: "1", title: "Social Media Intern", type: "Internship", status: "Active" },
  { id: "2", title: "Backend Engineer", type: "Job", status: "Active" },
  { id: "3", title: "Design Intern", type: "Internship", status: "Closed" },
  { id: "4", title: "Product Manager", type: "Job", status: "Active" },
  { id: "5", title: "Frontend Engineer", type: "Job", status: "Active" },
  { id: "6", title: "Data Analyst Intern", type: "Internship", status: "Active" },
];

describe("RecentOpportunities filter tabs", () => {
  it("renders All, Internships, and Jobs tabs with counts and filters listings", () => {
    render(
      <MemoryRouter>
        <RecentOpportunities
          opportunities={sampleOpportunities}
          loading={false}
          onApplications={vi.fn()}
          onClose={vi.fn()}
          onDelete={vi.fn()}
        />
      </MemoryRouter>
    );

    const allTab = screen.getByRole("tab", { name: "All (6)" });
    const internshipsTab = screen.getByRole("tab", { name: "Internships (3)" });
    const jobsTab = screen.getByRole("tab", { name: "Jobs (3)" });

    expect(allTab).toHaveAttribute("aria-selected", "true");
    // All tab caps at top 5
    expect(screen.getAllByTestId("opportunity-card")).toHaveLength(5);

    fireEvent.click(internshipsTab);
    expect(internshipsTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByTestId("opportunity-card").map((el) => el.textContent)).toEqual([
      "Social Media Intern",
      "Design Intern",
      "Data Analyst Intern",
    ]);

    fireEvent.click(jobsTab);
    expect(jobsTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByTestId("opportunity-card").map((el) => el.textContent)).toEqual([
      "Backend Engineer",
      "Product Manager",
      "Frontend Engineer",
    ]);
  });
});
