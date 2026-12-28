import "@testing-library/jest-dom/vitest";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AcademicDetails from "../components/AcademicDetails";

describe("AcademicDetails Component", () => {
  afterEach(() => {
    cleanup();
  });

  const renderAcademicDetails = (profileData) =>
    render(
      <MemoryRouter>
        <AcademicDetails profileData={profileData} />
      </MemoryRouter>
    );

  it("renders Degree and Branch / Specialization in a non-overlapping responsive grid for higher education and post graduation", () => {
    const { container } = renderAcademicDetails({
      academics: {
        schoolEducation: {
          tenth: { percentageRange: "90% - 95%" },
          twelfthOrDiploma: { type: "12th", percentageRange: "88% - 92%" },
        },
        higherEducation: {
          college: "NIT Surathkal",
          location: "Mangalore, Karnataka",
          degree: "Bachelor of Technology (B.Tech)",
          branch: "Computer Science and Engineering",
          currentAcademicYear: "Final Year",
          year: "2026",
        },
        postGraduation: {
          college: "IISc Bangalore",
          location: "Bengaluru, Karnataka",
          degree: "Master of Technology (M.Tech)",
          branch: "Artificial Intelligence & Machine Learning",
          currentAcademicYear: "2nd Year",
          year: "2028",
        },
      },
    });

    const degreeLabels = screen.getAllByText("Degree");
    const branchLabels = screen.getAllByText("Branch / Specialization");
    expect(degreeLabels).toHaveLength(2);
    expect(branchLabels).toHaveLength(2);

    degreeLabels.forEach((labelEl) => {
      const col = labelEl.parentElement;
      const grid = col.parentElement;
      expect(grid).toHaveClass("grid", "grid-cols-2", "sm:grid-cols-4", "gap-3", "sm:gap-6");
      expect(col).toHaveClass("min-w-0");
      expect(labelEl.nextElementSibling).toHaveClass("break-words");
    });

    expect(screen.getAllByText("Current Academic Year")).toHaveLength(2);

    expect(screen.getAllByText("Final Year").length).toBeGreaterThan(0);

    branchLabels.forEach((labelEl) => {
      const col = labelEl.parentElement;
      expect(col).toHaveClass("min-w-0", "sm:order-2");
      expect(col.className).not.toContain("-ml-");
      expect(labelEl.nextElementSibling).toHaveClass("break-words");
    });

    expect(container.innerHTML).not.toContain("sm:-ml-6");
    expect(container.innerHTML).not.toContain("sm:ml-6");
  });

  it("renders NA fallbacks when degree, branch, or passing year are omitted", () => {
    renderAcademicDetails({
      academics: {
        higherEducation: {
          college: "Sample Institute",
        },
      },
    });

    expect(screen.getByText("Degree").nextElementSibling).toHaveTextContent("NA");
    expect(screen.getByText("Branch / Specialization").nextElementSibling).toHaveTextContent("NA");
    expect(screen.getByText("Year Of Passing").nextElementSibling).toHaveTextContent("NA");
  });
});
