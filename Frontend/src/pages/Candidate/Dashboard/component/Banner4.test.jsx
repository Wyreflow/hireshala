import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Banner4 from "./Banner4";

describe("Banner4 - Stepped Career Path Banner", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders Career Support content without Program Highlights or Career Launchpad copy", () => {
    render(
      <MemoryRouter>
        <Banner4 isActive />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Build Your Career With the Right Guidance\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Get personalised support from experts to strengthen your profile, improve your skills, and move closer to your career goals\./i
      )
    ).toBeInTheDocument();

    expect(screen.queryByText(/Program Highlights/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/STRUGGLING TO LAND YOUR FIRST JOB\?/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/12 - Month Career Accelerator/i)
    ).not.toBeInTheDocument();

    expect(
      screen.getAllByText("1-on-1 Career Guidance").length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Resume Building & Optimisation").length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Interview Preparation & Mock Interviews").length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Personalised Career Roadmap").length
    ).toBeGreaterThan(0);

    const cta = screen.getByRole("link", { name: /Explore Career Support/i });
    expect(cta).toHaveAttribute("href", "/student/career-support");
  });

  it("applies promo-slide-active class only when active", () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <Banner4 isActive={false} />
      </MemoryRouter>
    );

    expect(container.firstChild).not.toHaveClass("promo-slide-active");

    rerender(
      <MemoryRouter>
        <Banner4 isActive />
      </MemoryRouter>
    );

    expect(container.firstChild).toHaveClass("promo-slide-active");
  });
});
