import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import VacancyDetailsModal from "../components/VacancyDetailsModal";

const baseVacancy = {
  jobId: "JOB-101",
  profile: "Frontend Engineer",
  category: "Job",
  companyName: "HireShala",
  companyType: "Startup",
  location: "Remote",
  workMode: "Remote",
  numberOfOpenings: 2,
  freshersOrExperienced: "Freshers",
  minExperience: "0-1 Years",
  ctc: "6 LPA",
  postedDate: "18 Dec 2026",
  closingDate: "31 Dec 2026",
  qualification: "B.Tech",
  skills: "React",
  recruiterName: "Asha Rao",
  recruiterId: "REC-01",
  recruiterEmail: "asha@hireshala.example",
  description: "",
};

describe("VacancyDetailsModal Job Description", () => {
  it.each([
    "<p>Example description</p>",
    "<p>Role overview</p><ul><li>Build UI</li></ul><strong>Must have</strong>",
    "Plain text job description",
    null,
    undefined,
    "",
    "   ",
  ])(
    "renders the subtle empty state when hideDescription is true for %p",
    (descriptionValue) => {
      render(
        <VacancyDetailsModal
          isOpen
          onClose={vi.fn()}
          vacancy={{ ...baseVacancy, description: descriptionValue }}
          hideDescription
        />
      );

      const heading = screen.getByText("Job Description");
      expect(heading).toBeInTheDocument();

      const section = heading.parentElement;
      expect(
        screen.getByText("No job description available")
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "The employer has not provided a job description for this vacancy."
        )
      ).toBeInTheDocument();
      expect(section.querySelector("svg")).not.toBeNull();

      expect(
        screen.queryByText("Example description")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Plain text job description")
      ).not.toBeInTheDocument();
      expect(section.innerHTML).not.toContain("&lt;p&gt;");

      expect(screen.getByText("B.Tech")).toBeInTheDocument();
      expect(screen.getByText("React")).toBeInTheDocument();
      expect(screen.getByText("Asha Rao")).toBeInTheDocument();
    }
  );

  it("preserves original Job Description rendering and wrap-anywhere by default", () => {
    const longDescription = `Desc_${"a".repeat(120)}`;
    render(
      <VacancyDetailsModal
        isOpen
        onClose={vi.fn()}
        vacancy={{ ...baseVacancy, description: longDescription }}
      />
    );

    const descEl = screen.getByText(longDescription);
    expect(descEl).toBeInTheDocument();
    expect(descEl.className).toContain("wrap-anywhere");
    expect(
      screen.queryByText("No job description available")
    ).not.toBeInTheDocument();
  });

  it("renders rich job description markup safely", () => {
    render(
      <VacancyDetailsModal
        isOpen
        onClose={vi.fn()}
        vacancy={{
          ...baseVacancy,
          description: "<p>Build <strong>APIs</strong></p><script>window.bad()</script>",
        }}
      />
    );

    expect(screen.getByText("APIs").tagName).toBe("STRONG");
    expect(screen.queryByText("window.bad()")).not.toBeInTheDocument();
  });
});
