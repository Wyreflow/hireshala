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
    expect(screen.getByText("Internship")).toBeDefined();
    expect(screen.getByRole("button", { name: "Close details" })).toBeDefined();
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
    expect(screen.getByText("Job")).toBeDefined();
    expect(screen.getByRole("button", { name: "Close details" })).toBeDefined();
    expect(screen.getByText("Job description")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Employee Benefits" })).toBeNull();
    expect(screen.queryByText("Health Insurance")).toBeNull();
  });

  it("renders dynamic Employee Benefits and Perks & Benefits instead of hardcoded defaults", () => {
    const { rerender } = render(
      <OpportunityDetailModal
        isOpen
        onClose={vi.fn()}
        type="job"
        opportunity={{
          id: "job-2",
          title: "Backend Engineer",
          type: "job",
          experience: "2 years",
          package: "15 LPA",
          employeeBenefits: ["healthInsurance", "stockOptions"],
          additionalEmployeeBenefits: "Annual Retreat",
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Employee Benefits" })).toBeDefined();
    expect(screen.getByText("Health Insurance")).toBeDefined();
    expect(screen.getByText("Stock Options / ESOPs")).toBeDefined();
    expect(screen.getByText("Annual Retreat")).toBeDefined();
    expect(screen.queryByText("L&D Budget")).toBeNull();

    rerender(
      <OpportunityDetailModal
        isOpen
        onClose={vi.fn()}
        type="internship"
        opportunity={{
          id: "intern-2",
          title: "UI/UX Intern",
          stipend: "₹12,000",
          duration: "6 months",
          perks: ["Certificate", "PPO Opportunity"],
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Perks & Benefits" })).toBeDefined();
    expect(screen.getByText("Certificate")).toBeDefined();
    expect(screen.getByText("PPO Opportunity")).toBeDefined();
    expect(screen.queryByText("Real-world Project Exposure")).toBeNull();
  });
});
