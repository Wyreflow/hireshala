import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import OpportunityDetailsLayout from "../../../../../components/layout/OpportunityDetailsLayout/OpportunityDetailsLayout";
import ApplyModal from "../../../../../components/layout/OpportunityDetailsLayout/components/ApplyModal";
import OpportunityDetailModal from "../OpportunityDetailModal";
import JobInfoCard from "../../../../Candidate/components/ApplyShared/JobInfoCard";

vi.mock("../../../../../hooks/useSEO", () => ({
  useSEO: vi.fn(),
}));

vi.mock("../../../../../services/jobs/publicJobService", () => ({
  getPublicJobById: vi.fn().mockResolvedValue({ success: false }),
}));

vi.mock("../../../../../services/internship/publicInternshipService", () => ({
  getPublicInternshipById: vi.fn().mockResolvedValue({ success: false }),
}));

vi.mock("../../../../../features/internships/components/CompanyLogo", () => ({
  default: ({ company }) => <div data-testid="company-logo">{company}</div>,
}));

vi.mock("../../../../../components/Common_ui/Modal/ConfirmManagedHiringModal", () => ({
  default: () => null,
}));

vi.mock("../../../../../components/Common_ui/Modal/ShareApplyModal", () => ({
  default: () => null,
}));

const LONG_UNBROKEN_TEXT = "a".repeat(120);
const LONG_URL = `https://example.com/${"verylongsegment".repeat(10)}/careers`;

function expectWrappableWithoutTruncation(element) {
  expect(element).toBeVisible();
  const wrapper = element.closest("[class*='wrap-anywhere']") || element;
  expect(wrapper.className).toContain("wrap-anywhere");
  expect(element.className).not.toContain("truncate");
  expect(element.className).not.toContain("line-clamp");
}

describe("Public Job Details Page, Modal, and Apply InfoCard text overflow handling", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });

  it("renders full unbroken strings, long skills, long benefits, normal paragraphs, and metric values on OpportunityDetailsLayout", () => {
    const futureDate = new Date(Date.now() + 7 * 86400000).toISOString();
    const longLocation = `Loc_${LONG_UNBROKEN_TEXT}`;
    const longExperience = `Exp_${LONG_UNBROKEN_TEXT}`;
    const longSkill = `Skill_${LONG_UNBROKEN_TEXT}`;
    const longBenefit = `Benefit_${LONG_UNBROKEN_TEXT}`;

    const opportunity = {
      _id: "job-overflow-1",
      title: `Backend ${LONG_UNBROKEN_TEXT}`,
      company: `Acme ${LONG_UNBROKEN_TEXT}`,
      workMode: "REMOTE",
      location: longLocation,
      experience: longExperience,
      package: { minCTC: 600000, maxCTC: 900000 },
      numberOfOpenings: 2,
      datePosted: "2026-12-10T00:00:00.000Z",
      applicationDeadline: futureDate,
      description: `${LONG_UNBROKEN_TEXT}\n\nNormal spaced paragraph about role impact.`,
      responsibilities: [LONG_UNBROKEN_TEXT, "Normal spaced responsibility text."],
      qualifications: [LONG_UNBROKEN_TEXT],
      eligibility: [LONG_UNBROKEN_TEXT],
      skills: [longSkill, "React"],
      benefits: [longBenefit, "Health Insurance"],
    };

    const { container } = render(
      <MemoryRouter>
        <OpportunityDetailsLayout opportunity={opportunity} type="job" />
      </MemoryRouter>
    );

    const mainCard = container.querySelector("main > div.border");
    expect(mainCard?.className).toContain("min-w-0");

    expectWrappableWithoutTruncation(screen.getByRole("heading", { level: 1 }));
    expectWrappableWithoutTruncation(screen.getByText(longLocation));
    expectWrappableWithoutTruncation(screen.getByText(longExperience));

    const descNodes = screen.getAllByText(LONG_UNBROKEN_TEXT);
    expect(descNodes.length).toBeGreaterThanOrEqual(3);
    descNodes.forEach((node) => expectWrappableWithoutTruncation(node));

    screen.getAllByText(longSkill).forEach((el) => expectWrappableWithoutTruncation(el));
    screen.getAllByText(longBenefit).forEach((el) => expectWrappableWithoutTruncation(el));

    expect(screen.getAllByText("Normal spaced responsibility text.").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("React").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Health Insurance").length).toBeGreaterThanOrEqual(1);
  });

  it("handles missing optional sections cleanly without crashing on OpportunityDetailsLayout", () => {
    const futureDate = new Date(Date.now() + 7 * 86400000).toISOString();
    render(
      <MemoryRouter>
        <OpportunityDetailsLayout
          opportunity={{
            _id: "job-minimal-1",
            title: "Minimal Role",
            company: "HireShala",
            applicationDeadline: futureDate,
          }}
          type="job"
        />
      </MemoryRouter>
    );

    expect(screen.getByText("Minimal Role")).toBeInTheDocument();
    expect(screen.queryByText("Role Responsibilities")).not.toBeInTheDocument();
    expect(screen.queryByText("Preferred Qualifications")).not.toBeInTheDocument();
    expect(screen.queryByText("Employee Benefits")).not.toBeInTheDocument();
  });

  it("wraps long unbroken text across body and metric cells in OpportunityDetailModal while keeping Cancel and Apply working", () => {
    const onClose = vi.fn();
    const longLocation = `City_${LONG_UNBROKEN_TEXT}`;
    const longExperience = `Exp_${LONG_UNBROKEN_TEXT}`;

    const opportunity = {
      _id: "job-modal-1",
      title: LONG_UNBROKEN_TEXT,
      company: `Org_${LONG_UNBROKEN_TEXT}`,
      workMode: "HYBRID",
      location: longLocation,
      experience: longExperience,
      aboutTheRole: `${LONG_UNBROKEN_TEXT} Visit ${LONG_URL}`,
      roleResponsibilities: [LONG_UNBROKEN_TEXT],
      requirements: [LONG_UNBROKEN_TEXT, "Strong problem solving with clear paragraphs."],
      preferredQualifications: [LONG_UNBROKEN_TEXT],
      eligibility: [LONG_UNBROKEN_TEXT],
    };

    const { container } = render(
      <MemoryRouter>
        <OpportunityDetailModal
          isOpen={true}
          onClose={onClose}
          opportunity={opportunity}
          type="job"
        />
      </MemoryRouter>
    );

    const scrollContainer = container.querySelector(".overflow-y-auto");
    expect(scrollContainer?.className).toContain("overflow-x-hidden");
    expect(scrollContainer?.className).toContain("min-w-0");

    expectWrappableWithoutTruncation(screen.getByText(longLocation));
    expectWrappableWithoutTruncation(screen.getByText(longExperience));

    const wrappedTexts = screen.getAllByText(LONG_UNBROKEN_TEXT);
    expect(wrappedTexts.length).toBeGreaterThanOrEqual(3);
    wrappedTexts.forEach((el) => expectWrappableWithoutTruncation(el));

    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    const applyBtn = screen.getByRole("button", { name: /Apply/i });
    expect(cancelBtn).toBeInTheDocument();
    expect(applyBtn).toBeInTheDocument();

    fireEvent.click(cancelBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders rich HTML descriptions and long titles in ApplyModal and JobInfoCard without truncation", () => {
    const futureDate = new Date(Date.now() + 7 * 86400000).toISOString();
    const htmlContent = `<h3>Role Overview</h3><p>${LONG_UNBROKEN_TEXT}</p><ul><li>Bullet item with spaces</li><li>${LONG_UNBROKEN_TEXT}</li></ul>`;

    render(
      <MemoryRouter>
        <OpportunityDetailsLayout
          opportunity={{
            _id: "job-html-1",
            title: "Frontend Engineer",
            company: "HireShala",
            applicationDeadline: futureDate,
            description: htmlContent,
            responsibilities: [htmlContent],
          }}
          type="job"
        />
        <ApplyModal
          isOpen={true}
          onClose={vi.fn()}
          title={LONG_UNBROKEN_TEXT}
          company="HireShala"
          opportunityId="job-html-1"
          type="job"
        />
        <JobInfoCard
          data={{
            title: LONG_UNBROKEN_TEXT,
            company: `Company_${LONG_UNBROKEN_TEXT}`,
            location: "Bengaluru",
            workMode: "Remote",
          }}
          metrics={[
            {
              icon: ({ className }) => <svg className={className} />,
              label: "LOCATION",
              value: `Remote_${LONG_UNBROKEN_TEXT}`,
            },
          ]}
        />
      </MemoryRouter>
    );

    const htmlMatches = screen.getAllByText(LONG_UNBROKEN_TEXT);
    expect(htmlMatches.length).toBeGreaterThanOrEqual(4);
    htmlMatches.forEach((el) => {
      expect(el.closest("[class*='wrap-anywhere']")).not.toBeNull();
    });

    expectWrappableWithoutTruncation(screen.getByText(new RegExp(`${LONG_UNBROKEN_TEXT} at HireShala`)));
    expectWrappableWithoutTruncation(screen.getByText(`Company_${LONG_UNBROKEN_TEXT}`));
    expectWrappableWithoutTruncation(screen.getByText(`Remote_${LONG_UNBROKEN_TEXT}`));
  });
});
