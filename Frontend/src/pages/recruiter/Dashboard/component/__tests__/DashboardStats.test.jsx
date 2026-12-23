import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import DashboardStats from "../DashboardStats";

const navigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: "/recruiter/dashboard" }),
}));

describe("DashboardStats", () => {
  it("renders the deleted opportunities card after selected", () => {
    render(
      <DashboardStats
        stats={{
          activeOpportunities: 3,
          totalApplications: 9,
          shortlisted: 2,
          selected: 1,
          deletedOpportunities: 4,
        }}
      />
    );

    const labels = screen.getAllByText(/^(Active Opportunities|Total Applications|Shortlisted|Selected|Deleted)$/);
    expect(labels.map((el) => el.textContent)).toEqual([
      "Active Opportunities",
      "Total Applications",
      "Shortlisted",
      "Selected",
      "Deleted",
    ]);
    expect(screen.getByText("4")).toBeDefined();
  });

  it("defaults counts to zero when stats are missing", () => {
    render(<DashboardStats />);
    expect(screen.getByText("Deleted")).toBeDefined();
    expect(screen.getAllByText("0").length).toBeGreaterThan(0);
  });

  it("does not navigate when the deleted card is clicked", () => {
    render(<DashboardStats stats={{ deletedOpportunities: 2 }} />);
    const deletedLabel = screen.getByText("Deleted");
    fireEvent.click(deletedLabel.closest("button"));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("navigates to applications when total applications card is clicked", () => {
    render(<DashboardStats stats={{ totalApplications: 5 }} />);
    fireEvent.click(screen.getByText("Total Applications").closest("button"));
    expect(navigate).toHaveBeenCalledWith("/recruiter/applications");
  });

  it("navigates to shortlisted when shortlisted card is clicked", () => {
    render(<DashboardStats stats={{ shortlisted: 3 }} />);
    fireEvent.click(screen.getByText("Shortlisted").closest("button"));
    expect(navigate).toHaveBeenCalledWith("/recruiter/shortlisted");
  });

  it("navigates to applications with Selected status when selected card is clicked", () => {
    render(<DashboardStats stats={{ selected: 1 }} />);
    fireEvent.click(screen.getByText("Selected").closest("button"));
    expect(navigate).toHaveBeenCalledWith("/recruiter/applications?status=Selected");
  });

  it("scrolls to recent opportunities section when active opportunities card is clicked", () => {
    const mockScrollIntoView = vi.fn();
    const el = document.createElement("div");
    el.id = "recent-opportunities-section";
    el.scrollIntoView = mockScrollIntoView;
    document.body.appendChild(el);

    render(<DashboardStats stats={{ activeOpportunities: 2 }} />);
    fireEvent.click(screen.getByText("Active Opportunities").closest("button"));
    expect(mockScrollIntoView).toHaveBeenCalledWith({ behavior: "smooth" });

    document.body.removeChild(el);
  });
});
