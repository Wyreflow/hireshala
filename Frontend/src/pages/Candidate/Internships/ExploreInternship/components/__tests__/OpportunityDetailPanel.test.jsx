import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => ({
  getCandidateApplications: vi.fn().mockResolvedValue({ success: false }),
  getPublicJobById: vi.fn().mockResolvedValue({ success: false }),
  getPublicInternshipById: vi.fn().mockResolvedValue({ success: false }),
}));

vi.mock("../../../../../../services/candidate/applicationServices", () => ({
  getCandidateApplications: h.getCandidateApplications,
}));

vi.mock("../../../../../../services/jobs/publicJobService", () => ({
  getPublicJobById: h.getPublicJobById,
}));

vi.mock("../../../../../../services/internship/publicInternshipService", () => ({
  getPublicInternshipById: h.getPublicInternshipById,
}));

vi.mock("../LogoAvatar", () => ({
  default: ({ item }) => <div>{item?.company || "Logo"}</div>,
}));

vi.mock("../../../../../../components/Common_ui/Modal/ShareApplyModal", () => ({
  default: () => null,
}));

vi.mock("../../../../../../components/Common_ui/Modal/ConfirmManagedHiringModal", () => ({
  default: () => null,
}));

vi.mock("../../../../../../components/cards/OpportunityCard/PremiumOpportunityBanner", () => ({
  default: () => null,
}));

import OpportunityDetailPanel from "../OpportunityDetailPanel";
import OpportunityBrowse from "../OpportunityBrowse";
import InternshipCard from "../InternshipCard";

const futureDeadline = new Date(Date.now() + 7 * 86400000).toISOString();

describe("OpportunityDetailPanel Duration vs Experience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.getCandidateApplications.mockResolvedValue({ success: false });
  });

  afterEach(() => {
    cleanup();
  });

  it("shows Experience instead of Duration for normal jobs and prefers item.experience", async () => {
    render(
      <MemoryRouter initialEntries={["/student/opportunities/job/job-1"]}>
        <OpportunityDetailPanel
          type="job"
          item={{
            _id: "job-1",
            title: "Software developer",
            company: "Wipro",
            workMode: "On-site",
            location: "Ahmednagar",
            experience: "Fresher",
            duration: "6 Months",
            salary: "₹50,000 - ₹60,000",
            openings: 10,
            postedAt: new Date().toISOString(),
            opportunityType: "JOB",
            deadline: futureDeadline,
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(h.getCandidateApplications).toHaveBeenCalled());
    expect(screen.getByText("Experience")).toBeInTheDocument();
    expect(screen.queryByText("Duration")).not.toBeInTheDocument();
    expect(screen.getAllByText("Fresher").length).toBeGreaterThan(0);
    expect(screen.queryByText("6 Months")).not.toBeInTheDocument();
    expect(screen.getByText("Application Deadline")).toBeInTheDocument();
    expect(screen.queryByText("Apply By")).not.toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  it("shows posted time in the job card metadata row", () => {
    render(
      <InternshipCard
        item={{
          title: "Software developer",
          company: "Wipro",
          workMode: "Remote",
          location: "Ahmednagar",
          experience: "Fresher",
          postedAt: new Date().toISOString(),
          opportunityType: "JOB",
        }}
      />
    );

    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  it("shows Experience instead of Duration for premium opportunity jobs", async () => {
    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/prem-job-1"]}>
        <OpportunityDetailPanel
          type="job"
          item={{
            _id: "prem-job-1",
            title: "Cloud Engineer",
            company: "HireShala Partner",
            workMode: "Remote",
            location: "Bengaluru",
            experience: "1-3 Years",
            salary: "₹8,00,000",
            openings: 4,
            opportunityType: "JOB",
            postedByType: "MANAGED_BY_HIRESHALA",
            isManaged: true,
            jobId: "HSPJ45",
            postedAt: new Date().toISOString(),
            deadline: futureDeadline,
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(h.getCandidateApplications).toHaveBeenCalled());
    expect(screen.getByText("Experience")).toBeInTheDocument();
    expect(screen.queryByText("Duration")).not.toBeInTheDocument();
    expect(screen.getAllByText("1-3 Years").length).toBeGreaterThan(0);
    expect(screen.queryByText(/ID:\s*HSPJ45/)).not.toBeInTheDocument();
    expect(screen.queryByText("Today")).not.toBeInTheDocument();
  });

  it("hides posted time in the card for premium/managed jobs", () => {
    render(
      <InternshipCard
        item={{
          title: "Cloud Engineer",
          company: "HireShala Managed Hiring",
          workMode: "Remote",
          location: "Bengaluru",
          experience: "1-3 Years",
          postedAt: new Date().toISOString(),
          opportunityType: "JOB",
          isManaged: true,
        }}
      />
    );

    expect(screen.queryByText("Today")).not.toBeInTheDocument();
  });

  it("shows Duration for internships", async () => {
    render(
      <MemoryRouter initialEntries={["/student/opportunities/internship/int-1"]}>
        <OpportunityDetailPanel
          type="internship"
          item={{
            _id: "int-1",
            title: "Frontend Intern",
            company: "Acme",
            workMode: "Hybrid",
            location: "Pune",
            duration: "3 Months",
            stipend: "₹15,000/mo",
            openings: 2,
            opportunityType: "INTERNSHIP",
            deadline: futureDeadline,
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(h.getCandidateApplications).toHaveBeenCalled());
    expect(screen.getByText("Duration")).toBeInTheDocument();
    expect(screen.queryByText("Experience")).not.toBeInTheDocument();
    expect(screen.getAllByText("3 Months").length).toBeGreaterThan(0);
  });

  it("shows Experience for a premium job selected inside OpportunityBrowse (type='all')", async () => {
    const premJob = {
      _id: "507f1f77bcf86cd799439011",
      id: "507f1f77bcf86cd799439011",
      title: "Premium Full Stack Developer",
      company: "HireShala",
      workMode: "Remote",
      location: "Delhi",
      experience: "2-4 Years",
      salary: "₹10,00,000",
      openings: 3,
      opportunityType: "JOB",
      type: "Job",
      postedByType: "MANAGED_BY_HIRESHALA",
      isManaged: true,
      badge: "Managed by Hireshala",
      deadline: futureDeadline,
    };

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/507f1f77bcf86cd799439011"]}>
        <Routes>
          <Route
            path="/student/premium-opportunities/:type/:id"
            element={
              <OpportunityBrowse
                type="all"
                items={[premJob]}
                navigatePath="/student/premium-opportunities"
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("Experience")).toBeInTheDocument());
    expect(screen.queryByText("Duration")).not.toBeInTheDocument();
    expect(screen.getAllByText("2-4 Years").length).toBeGreaterThan(0);
  });

  it("wraps all 12+ Job Description fields including long URLs, skills, benefits, and rich HTML without truncating content", async () => {
    const longUnbroken = "a".repeat(120);
    const longUrl = `https://company.example.com/${"engineering-team-".repeat(8)}careers`;
    const expectWrappable = (element) => {
      expect(element).toBeInTheDocument();
      const wrapped = element.closest("[class*='wrap-anywhere']") || element;
      expect(wrapped.className).toContain("wrap-anywhere");
      expect(element.className).not.toContain("truncate");
    };

    const richJob = {
      _id: "507f1f77bcf86cd799439022",
      id: "507f1f77bcf86cd799439022",
      title: `FullStack_${longUnbroken}`,
      company: `Corp_${longUnbroken}`,
      workMode: "Remote",
      location: `City_${longUnbroken}`,
      experience: `1-3 Years ${longUnbroken}`,
      salary: "₹12,00,000",
      openings: 3,
      opportunityType: "JOB",
      deadline: futureDeadline,
      about: `<p>${longUnbroken}</p><p>Normal spaced overview paragraph.</p>`,
      companyDescription: `CompanyBio_${longUnbroken}`,
      companyLocation: `HQ_${longUnbroken}`,
      companyWebsite: longUrl,
      skills: [`Skill_${longUnbroken}`, "TypeScript"],
      roleResponsibilities: [`Resp_${longUnbroken}`, "Build accessible UI components."],
      requirements: [`Req_${longUnbroken}`],
      preferredQualifications: [`Pref_${longUnbroken}`],
      eligibility: [`Elig_${longUnbroken}`],
      employeeBenefits: [`Benefit_${longUnbroken}`, "Flexible Work Hours"],
      additionalCompensation: `<p>Bonus_${longUnbroken}</p>`,
      additionalEmployeeBenefits: `Extra_${longUnbroken}`,
      additionalInfo: `<p>Info_${longUnbroken}</p>`,
    };

    const { container } = render(
      <MemoryRouter initialEntries={["/student/opportunities/job/507f1f77bcf86cd799439022"]}>
        <Routes>
          <Route
            path="/student/opportunities/:type/:id"
            element={
              <OpportunityBrowse
                type="job"
                items={[richJob]}
                navigatePath="/student/opportunities/job"
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("About the Role")).toBeInTheDocument());

    const detailPanelCard = container.querySelector('[class*="overflow-y-auto"].overflow-x-hidden');
    expect(detailPanelCard?.className).toContain("min-w-0");

    expectWrappable(screen.getByRole("heading", { level: 1, name: richJob.title }));
    expectWrappable(screen.getByText(longUnbroken));
    expectWrappable(screen.getByText("Normal spaced overview paragraph."));
    expect(screen.queryByText("About the Company")).not.toBeInTheDocument();

    [
      `Resp_${longUnbroken}`,
      `Pref_${longUnbroken}`,
      `Benefit_${longUnbroken}`,
      `Bonus_${longUnbroken}`,
      `Extra_${longUnbroken}`,
      `Info_${longUnbroken}`,
    ].forEach((text) => expectWrappable(screen.getByText(text)));

    expect(screen.getByText(/Normal spaced overview paragraph\./)).toBeInTheDocument();
    expect(screen.getByText("Build accessible UI components.")).toBeInTheDocument();
    expect(screen.getByText("Flexible Work Hours")).toBeInTheDocument();

    const aboutRoleHeading = screen.getByRole("heading", { name: "About the Role" });
    const additionalInfoHeading = screen.getByRole("heading", { name: "Additional Information" });
    expect(aboutRoleHeading.compareDocumentPosition(additionalInfoHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("handles missing optional JD fields gracefully in OpportunityDetailPanel", async () => {
    render(
      <MemoryRouter>
        <OpportunityDetailPanel
          type="job"
          item={{
            _id: "job-empty-fields",
            title: "Associate Developer",
            company: "HireShala",
            deadline: futureDeadline,
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(h.getCandidateApplications).toHaveBeenCalled());
    expect(screen.getAllByText("Not specified by company.").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("About the Company")).not.toBeInTheDocument();
    expect(screen.queryByText("Additional Information")).not.toBeInTheDocument();
    expect(screen.queryByText("Additional Employee Benefits")).not.toBeInTheDocument();
  });

  it("hides About the Company section on normal Internships and Premium Opportunities", async () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/student/opportunities/internship/intern-1"]}>
        <OpportunityDetailPanel
          type="internship"
          item={{
            _id: "intern-1",
            title: "Frontend Intern",
            company: "Acme Corp",
            aboutTheRole: "Build React UI.",
            deadline: futureDeadline,
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("About the Internship")).toBeInTheDocument());
    expect(screen.queryByText("About the Company")).not.toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/job-premium-1"]}>
        <OpportunityDetailPanel
          type="job"
          item={{
            _id: "job-premium-1",
            title: "Premium SDE",
            company: "HireShala Managed Hiring",
            isManaged: true,
            aboutTheRole: "Work on core platform engineering.",
            deadline: futureDeadline,
          }}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("About the Role")).toBeInTheDocument());
    expect(screen.queryByText("About the Company")).not.toBeInTheDocument();
  });
});
