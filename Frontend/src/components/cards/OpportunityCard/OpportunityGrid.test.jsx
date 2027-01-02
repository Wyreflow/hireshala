import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import OpportunityGrid from "./OpportunityGrid";

vi.mock("react-router-dom", () => ({
  useLocation: () => ({ pathname: "/student/opportunities/internships" }),
  useNavigate: () => vi.fn(),
}));

vi.mock("../InternshipCard/SkeletonCard", () => ({
  default: () => <div data-testid="opportunity-skeleton" />,
}));

vi.mock("./OpportunityCard", () => ({
  default: ({ opportunity }) => <div>{opportunity.title}</div>,
}));

vi.mock("./PremiumOpportunityBanner", () => ({
  default: () => null,
}));

describe("Student OpportunityGrid states", () => {
  it("shows skeletons instead of empty content while loading", () => {
    render(<OpportunityGrid isLoading items={[]} emptyTitle="No internships found" />);
    expect(screen.getAllByTestId("opportunity-skeleton").length).toBeGreaterThan(0);
    expect(screen.queryByText("No internships found")).toBeNull();
  });

  it("shows an error instead of empty content after a failed request", () => {
    render(<OpportunityGrid error="Network down" items={[]} emptyTitle="No internships found" />);
    expect(screen.getByRole("alert")).toBeDefined();
    expect(screen.getByText("Network down")).toBeDefined();
    expect(screen.queryByText("No internships found")).toBeNull();
  });

  it("shows the empty state only after a successful empty request", () => {
    render(<OpportunityGrid isLoading={false} error={null} items={[]} emptyTitle="No internships found" />);
    expect(screen.getByText("No internships found")).toBeDefined();
  });
});
