import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import OpportunityCard from "../OpportunityCard";

const baseItem = {
  id: "1",
  title: "Backend Developer",
  status: "Active",
  type: "Job",
  department: "Engineering",
  location: { city: "Pune", state: "MH" },
  workMode: "Hybrid",
  applicationsCount: 4,
};

describe("OpportunityCard", () => {
  it("renders nothing without an item", () => {
    const { container } = render(<OpportunityCard />);
    expect(container.firstChild).toBeNull();
  });

  it("shows the listing details", () => {
    render(<OpportunityCard item={baseItem} />);
    expect(screen.getByText("Backend Developer")).toBeDefined();
    expect(screen.getByText("Engineering")).toBeDefined();
    expect(screen.getByText("Pune, MH")).toBeDefined();
    expect(screen.getByText("Hybrid")).toBeDefined();
    expect(screen.getByText("4 Applications")).toBeDefined();
    expect(screen.getByText("Active")).toBeDefined();
    expect(screen.getByText("Job")).toBeDefined();
  });

  it("falls back to 0 applications and the Internship type", () => {
    render(
      <OpportunityCard
        item={{ title: "Intern", isInternship: true, status: "Active" }}
      />
    );
    expect(screen.getByText("0 Applications")).toBeDefined();
    expect(screen.getByText("Internship")).toBeDefined();
  });

  it("counts an applications array when no count is given", () => {
    render(
      <OpportunityCard item={{ ...baseItem, applicationsCount: undefined, applications: [1, 2] }} />
    );
    expect(screen.getByText("2 Applications")).toBeDefined();
  });

  it.each([
    ["Under Review", "Under Review"],
    ["Draft", "Draft"],
    ["Rejected", "Rejected"],
    ["Closed", "Closed"],
  ])("shows the %s badge", (status, label) => {
    render(<OpportunityCard item={{ ...baseItem, status }} />);
    expect(screen.getByText(label)).toBeDefined();
  });

  it("only offers Close on active listings", () => {
    const { rerender } = render(<OpportunityCard item={baseItem} />);
    expect(screen.queryByText("Close")).not.toBeNull();

    rerender(<OpportunityCard item={{ ...baseItem, status: "Closed" }} />);
    expect(screen.queryByText("Close")).toBeNull();
  });

  it("calls the handlers with the item", () => {
    const onApplications = vi.fn();
    const onClose = vi.fn();
    const onDelete = vi.fn();
    render(
      <OpportunityCard
        item={baseItem}
        onApplications={onApplications}
        onClose={onClose}
        onDelete={onDelete}
      />
    );

    fireEvent.click(screen.getByText("Application"));
    fireEvent.click(screen.getByText("4 Applications"));
    fireEvent.click(screen.getByText("Close"));
    fireEvent.click(screen.getByText("Delete"));

    expect(onApplications).toHaveBeenCalledTimes(2);
    expect(onApplications).toHaveBeenCalledWith(baseItem);
    expect(onClose).toHaveBeenCalledWith(baseItem);
    expect(onDelete).toHaveBeenCalledWith(baseItem);
  });
});
