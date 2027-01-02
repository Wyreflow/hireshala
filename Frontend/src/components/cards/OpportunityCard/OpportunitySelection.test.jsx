import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import OpportunityHero from "./OpportunityHero";
import OpportunityCard from "./OpportunityCard";

const sampleOpportunity = {
  _id: "opp-1",
  slug: "frontend-intern",
  title: "Frontend Developer Intern",
  company: "HireShala Labs",
  location: "Bengaluru",
  workMode: "Remote",
  duration: "3 Months",
  stipend: "15000",
};

describe("OpportunityHero text selection and drag behaviour", () => {
  it("renders selectable HTML heading and description for Job Opportunities", () => {
    const { container } = render(<OpportunityHero type="job" />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.length).toBeGreaterThan(0);
    expect(headings[0].textContent).toContain("Discover Opportunities That");
    expect(headings[0].className).not.toContain("select-none");

    const desktopBanner = container.querySelector(".sm\\:flex");
    expect(desktopBanner).toBeTruthy();
    expect(desktopBanner.querySelector("img")).toBeNull();

    const mobileBgImg = container.querySelector(".sm\\:hidden img");
    expect(mobileBgImg?.getAttribute("draggable")).toBe("false");
    expect(mobileBgImg?.className).toContain("pointer-events-none");
  });

  it("renders selectable HTML heading and description for Internships", () => {
    const { container } = render(<OpportunityHero type="internship" />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.length).toBeGreaterThan(0);
    expect(headings[0].textContent).toContain("Explore Opportunities Tailored");
    expect(headings[0].className).not.toContain("select-none");

    const desktopBanner = container.querySelector(".sm\\:flex");
    expect(desktopBanner).toBeTruthy();
    expect(desktopBanner.querySelector("img")).toBeNull();
  });
});

describe("OpportunityCard text selection and navigation behaviour", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["/internships", "/jobs", "/premium-opportunities"])(
    "allows text selection and disables native link dragging on %s",
    (route) => {
      render(
        <MemoryRouter initialEntries={[route]}>
          <OpportunityCard opportunity={sampleOpportunity} type="internship" />
        </MemoryRouter>
      );

      const link = screen.getByRole("link");
      expect(link.className).not.toContain("select-none");
      expect(link.getAttribute("draggable")).toBe("false");
      expect(screen.getByText("Frontend Developer Intern")).toBeInTheDocument();
      expect(screen.getByText("HireShala Labs")).toBeInTheDocument();
    }
  );

  it("preserves normal click navigation when no text is selected", () => {
    vi.spyOn(window, "getSelection").mockReturnValue({ toString: () => "" });
    const onClick = vi.fn();
    Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <OpportunityCard opportunity={sampleOpportunity} type="job" onClick={onClick} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("link"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledWith(sampleOpportunity);
  });

  it("prevents accidental navigation when user finishes dragging to select text", () => {
    vi.spyOn(window, "getSelection").mockReturnValue({
      toString: () => "Frontend Developer",
    });
    const onClick = vi.fn();
    Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });

    render(
      <MemoryRouter initialEntries={["/internships"]}>
        <OpportunityCard opportunity={sampleOpportunity} type="internship" onClick={onClick} />
      </MemoryRouter>
    );

    const link = screen.getByRole("link");
    const wasNotPrevented = fireEvent.click(link);
    expect(wasNotPrevented).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("shows Job or Internship badge on home page when showTypeBadge is passed", () => {
    const jobOpportunity = {
      _id: "opp-job-1",
      slug: "backend-dev",
      title: "Backend Engineer",
      company: "HireShala Labs",
      location: "Bengaluru",
      workMode: "Hybrid",
      opportunityType: "JOB",
      experience: "Fresher",
      package: "Not Disclosed",
    };

    const { rerender } = render(
      <MemoryRouter initialEntries={["/"]}>
        <OpportunityCard opportunity={sampleOpportunity} type="internship" showTypeBadge />
      </MemoryRouter>
    );
    expect(screen.getByText("Internship")).toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={["/"]}>
        <OpportunityCard opportunity={jobOpportunity} type="job" showTypeBadge />
      </MemoryRouter>
    );
    expect(screen.getByText("Job")).toBeInTheDocument();
  });

  it("does not show Job or Internship badge on standard listing pages without showTypeBadge", () => {
    render(
      <MemoryRouter initialEntries={["/internships"]}>
        <OpportunityCard opportunity={sampleOpportunity} type="internship" />
      </MemoryRouter>
    );
    expect(screen.queryByText("Internship")).toBeNull();
    expect(screen.queryByText("Job")).toBeNull();
  });
});
