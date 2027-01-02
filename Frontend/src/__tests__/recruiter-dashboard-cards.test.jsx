import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: "/recruiter/dashboard", search: "", state: null }),
}));

import FreePlanUsageCard from "../pages/recruiter/Dashboard/component/FreePlanUsageCard";
import OpportunityCard from "../pages/recruiter/Dashboard/component/OpportunityCard";

describe("FreePlanUsageCard", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders with default props and handles custom onPaidPostClick", () => {
    const onPaidPostClick = vi.fn();
    render(
      <FreePlanUsageCard
        used={2}
        total={5}
        paidPrice="₹2,900"
        onPaidPostClick={onPaidPostClick}
      />
    );

    expect(screen.getByText("Free Plan")).toBeInTheDocument();
    expect(screen.getByText("2 of 5 free posts used this month")).toBeInTheDocument();
    expect(screen.getByText("3 remaining")).toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();

    const btn = screen.getByRole("button", { name: /₹2,900 Paid Post/i });
    fireEvent.click(btn);
    expect(onPaidPostClick).toHaveBeenCalled();
  });

  it("handles zero/empty limit and default navigation", () => {
    render(<FreePlanUsageCard used={0} total={0} />);

    expect(screen.getByText("Monthly quota unavailable")).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Paid Post/i });
    fireEvent.click(btn);
    expect(mockNavigate).toHaveBeenCalledWith("/recruiter/post-job", {
      state: { plan: "starter" },
    });
  });

  it("shows limit reached when used >= total", () => {
    render(<FreePlanUsageCard used={5} total={5} />);
    expect(screen.getByText("Limit reached")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });
});

describe("OpportunityCard", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("returns null when item is empty", () => {
    const { container } = render(<OpportunityCard item={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders job opportunity with Starter badge when isPaid is true", () => {
    const onApplications = vi.fn();
    const onClose = vi.fn();
    const onDelete = vi.fn();

    const item = {
      id: "job1",
      title: "Senior React Engineer",
      department: "Engineering",
      location: "Bengaluru, India",
      workMode: "Hybrid",
      status: "active",
      type: "job",
      isPaid: true,
      applicationsCount: 14,
    };

    render(
      <OpportunityCard
        item={item}
        onApplications={onApplications}
        onClose={onClose}
        onDelete={onDelete}
      />
    );

    expect(screen.getByText("Senior React Engineer")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Job")).toBeInTheDocument();
    expect(screen.getByText("Starter")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru, India")).toBeInTheDocument();
  });

  it("renders internship opportunity with Under Review status badge and triggers action callbacks", () => {
    const onApplications = vi.fn();
    const onClose = vi.fn();
    const onDelete = vi.fn();

    const item = {
      title: "Frontend Intern",
      status: "UNDER_REVIEW",
      isInternship: true,
      plan: "PREMIUM",
      applications: [1, 2],
    };

    render(
      <OpportunityCard
        item={item}
        onApplications={onApplications}
        onClose={onClose}
        onDelete={onDelete}
      />
    );

    expect(screen.getByText("Frontend Intern")).toBeInTheDocument();
    expect(screen.getByText("Under Review")).toBeInTheDocument();
    expect(screen.getByText("Internship")).toBeInTheDocument();
    expect(screen.getByText("Starter")).toBeInTheDocument();

    const appBtn = screen.getByRole("button", { name: "Application" });
    fireEvent.click(appBtn);
    expect(onApplications).toHaveBeenCalledWith(item);

    const deleteBtn = screen.getByRole("button", { name: "Delete" });
    fireEvent.click(deleteBtn);
    expect(onDelete).toHaveBeenCalledWith(item);
  });

  it("renders Draft and Rejected statuses properly", () => {
    const draftItem = { title: "Draft Job", status: "draft" };
    const { rerender } = render(<OpportunityCard item={draftItem} />);
    expect(screen.getByText("Draft")).toBeInTheDocument();

    const rejectedItem = { title: "Rejected Job", status: "rejected" };
    rerender(<OpportunityCard item={rejectedItem} />);
    expect(screen.getByText("Rejected")).toBeInTheDocument();
  });
});
