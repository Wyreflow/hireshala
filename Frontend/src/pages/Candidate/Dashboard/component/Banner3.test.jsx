import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Banner3 from "./Banner3";

describe("Banner3 - Premium Opportunities", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders heading, description, features, and CTA route", () => {
    render(
      <MemoryRouter>
        <Banner3 isActive />
      </MemoryRouter>
    );

    expect(screen.getByText(/EXCLUSIVE OPPORTUNITIES\./i)).toBeInTheDocument();
    expect(screen.getByText(/BETTER CAREER PROSPECTS\./i)).toBeInTheDocument();
    expect(
      screen.getByText(/Get access to premium job openings and discover opportunities worth applying for\./i)
    ).toBeInTheDocument();

    expect(screen.getByText("Premium benefits")).toBeInTheDocument();
    expect(screen.getByText("100% Interview Guarantee")).toBeInTheDocument();
    expect(screen.getByText("Timely Selection & Rejection Updates")).toBeInTheDocument();
    expect(screen.getByText("Dedicated Interview Support")).toBeInTheDocument();
    expect(screen.getByText("Faster Interview Scheduling")).toBeInTheDocument();

    const cta = screen.getByRole("link", { name: /Explore Premium Opportunities/i });
    expect(cta).toHaveAttribute("href", "/student/premium-opportunities");
  });

  it("applies promo-slide-active class only when active", () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <Banner3 isActive={false} />
      </MemoryRouter>
    );

    expect(container.firstChild).not.toHaveClass("promo-slide-active");

    rerender(
      <MemoryRouter>
        <Banner3 isActive />
      </MemoryRouter>
    );

    expect(container.firstChild).toHaveClass("promo-slide-active");
  });
});
