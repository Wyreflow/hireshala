import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import OpportunityDetailModal from "./OpportunityDetailModal";

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("../../../../features/internships/components/CompanyLogo", () => ({
  default: () => null,
}));

vi.mock("../../../../components/Common_ui/Modal/ConfirmManagedHiringModal", () => ({
  default: () => null,
}));

vi.mock("../../../../utils/helper/opportunityFormatter", () => ({
  buildOpportunityObject: (opportunity) => opportunity,
}));

vi.mock("../../../../utils/helper/detailsDataHelper", () => ({
  formatPackageStr: () => "Package details",
  cleanText: (text) => text,
  formatArrayText: (value) => (Array.isArray(value) ? value : value ? [value] : []),
}));

vi.mock("../../../../services/jobs/publicJobService", () => ({
  getPublicJobById: vi.fn().mockResolvedValue({}),
}));

vi.mock("../../../../services/internship/publicInternshipService", () => ({
  getPublicInternshipById: vi.fn().mockResolvedValue({}),
}));

describe("OpportunityDetailModal description", () => {
  afterEach(cleanup);

  it("hides About the Role for internship opportunities", () => {
    render(
      <OpportunityDetailModal
        isOpen
        onClose={vi.fn()}
        type="internship"
        opportunity={{
          id: "internship-1",
          title: "Frontend Developer Intern",
          stipend: "₹10,000",
          duration: "3 months",
          location: "Bangalore",
          description: "Internship description",
        }}
      />,
    );

    expect(screen.queryByRole("heading", { name: "About the Role" })).toBeNull();
    expect(screen.getByText("3 months")).toBeDefined();
    expect(screen.getByText("Bangalore")).toBeDefined();
    expect(screen.getByText("Package details")).toBeDefined();
  });

  it("keeps About the Role for job opportunities", () => {
    render(
      <OpportunityDetailModal
        isOpen
        onClose={vi.fn()}
        type="job"
        opportunity={{
          id: "job-1",
          title: "Software Development Engineer",
          type: "job",
          experience: "1-2 years",
          package: "12 LPA",
          description: "Job description",
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "About the Role" })).toBeDefined();
    expect(screen.getByText("Job description")).toBeDefined();
  });
});
