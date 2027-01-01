import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  getManagerOpportunityById: vi.fn(),
  getAdminJobApplicants: vi.fn().mockResolvedValue({ success: false }),
}));

vi.mock("react-router-dom", () => ({
  useParams: () => ({ type: "job", id: "job-mgr-1" }),
  useNavigate: () => h.navigate,
}));

vi.mock("../../../services/admin/managerManagementService", () => ({
  getManagerOpportunityById: h.getManagerOpportunityById,
}));

vi.mock("../../../services/admin/admin-jobs", () => ({
  getAdminJobApplicants: h.getAdminJobApplicants,
}));

import ManagerOpportunityDetails from "../ManagerOpportunityDetails";
import JobSummary from "../../recruiter/Jobs/JobDetails/Components/JobSummary";
import JobHeader from "../../recruiter/Jobs/JobDetails/Components/JobHeader";
import { OpportunityDetailSections } from "../../../components/Common_ui/RichTextContent";
import JobDetailsModal from "../../admin/PremiumJobsHrRecruiter/components/JobDetailsModal";
import VacancyDetailsModal from "../../admin/TotalVacancies/components/VacancyDetailsModal";
import AdminOpportunityDetailModal from "../../admin/PremiumOpportunities/components/OpportunityDetailModal";

const LONG_UNBROKEN_TEXT = "a".repeat(120);

function expectWrappable(el) {
  expect(el).toBeInTheDocument();
  const wrapped = el.closest("[class*='wrap-anywhere']") || el;
  expect(wrapped.className).toContain("wrap-anywhere");
}

describe("Manager, Recruiter, and Admin Job Description text overflow handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("wraps long unbroken text across all sections of ManagerOpportunityDetails while preserving Back navigation", async () => {
    h.getManagerOpportunityById.mockResolvedValue({
      _id: "job-mgr-1",
      opportunityType: "JOB",
      status: "UNDER_REVIEW",
      title: `MgrRole_${LONG_UNBROKEN_TEXT}`,
      companyId: { organizationName: `MgrCo_${LONG_UNBROKEN_TEXT}` },
      location: { city: `MgrLoc_${LONG_UNBROKEN_TEXT}` },
      aboutTheRole: `MgrAbout_${LONG_UNBROKEN_TEXT}`,
      skills: [`MgrSkill_${LONG_UNBROKEN_TEXT}`, "Node.js"],
      roleResponsibilities: [`MgrResp_${LONG_UNBROKEN_TEXT}`],
      requirements: [`MgrReq_${LONG_UNBROKEN_TEXT}`],
      preferredQualifications: [`MgrPref_${LONG_UNBROKEN_TEXT}`],
      eligibility: [`MgrElig_${LONG_UNBROKEN_TEXT}`],
      employeeBenefits: [`MgrBenefit_${LONG_UNBROKEN_TEXT}`],
    });

    render(<ManagerOpportunityDetails />);

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1, name: `MgrRole_${LONG_UNBROKEN_TEXT}` })).toBeInTheDocument()
    );

    expectWrappable(screen.getByRole("heading", { level: 1 }));
    expectWrappable(screen.getByText(`MgrCo_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`MgrAbout_${LONG_UNBROKEN_TEXT}`));
    expect(screen.getByText(`MgrSkill_${LONG_UNBROKEN_TEXT}`)).toBeInTheDocument();
    expectWrappable(screen.getByText(`MgrResp_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`MgrPref_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`MgrBenefit_${LONG_UNBROKEN_TEXT}`));

    fireEvent.click(screen.getByRole("button", { name: /Back to Dashboard/i }));
    expect(h.navigate).toHaveBeenCalledWith("/premium-job-manager");
  });

  it("wraps unbroken text across Recruiter JobHeader and JobSummary without hiding details", () => {
    render(
      <>
        <JobHeader
          title={`RecRole_${LONG_UNBROKEN_TEXT}`}
          company={`RecCo_${LONG_UNBROKEN_TEXT}`}
          mode="Remote"
          location={`RecLoc_${LONG_UNBROKEN_TEXT}`}
        />
        <JobSummary
          aboutRole={`<p>RecAbout_${LONG_UNBROKEN_TEXT}</p>`}
          requiredSkills={[`RecSkill_${LONG_UNBROKEN_TEXT}`]}
          keyResponsibilities={[`RecResp_${LONG_UNBROKEN_TEXT}`]}
          requirements={[`RecReq_${LONG_UNBROKEN_TEXT}`]}
          preferredQualifications={[`RecPref_${LONG_UNBROKEN_TEXT}`]}
          employeeBenefits={[`RecBenefit_${LONG_UNBROKEN_TEXT}`]}
          additionalCompensation={`RecComp_${LONG_UNBROKEN_TEXT}`}
          additionalEmployeeBenefits={`RecExtra_${LONG_UNBROKEN_TEXT}`}
          company={`RecCoCard_${LONG_UNBROKEN_TEXT}`}
          location={`RecLocCard_${LONG_UNBROKEN_TEXT}`}
        />
      </>
    );

    expectWrappable(screen.getByText(`RecRole_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`RecAbout_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`RecResp_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`RecPref_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(new RegExp(`Rec\\s*Benefit_${LONG_UNBROKEN_TEXT}`)));
    expectWrappable(screen.getByText(`RecComp_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`RecExtra_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`RecCoCard_${LONG_UNBROKEN_TEXT}`));
    expectWrappable(screen.getByText(`RecLocCard_${LONG_UNBROKEN_TEXT}`));
  });

  it("wraps unbroken text across shared OpportunityDetailSections and Admin JD modals", () => {
    render(
      <>
        <OpportunityDetailSections
          details={{
            about: `<p>SharedAbout_${LONG_UNBROKEN_TEXT}</p>`,
            responsibilities: [`SharedResp_${LONG_UNBROKEN_TEXT}`],
            whoCanApply: `SharedElig_${LONG_UNBROKEN_TEXT}`,
            skills: `SharedSkill_${LONG_UNBROKEN_TEXT}`,
            perks: `SharedPerk_${LONG_UNBROKEN_TEXT}`,
            additionalInfo: `SharedInfo_${LONG_UNBROKEN_TEXT}`,
          }}
        />
        <JobDetailsModal
          isOpen
          onClose={vi.fn()}
          job={{
            jobTitle: `HrTitle_${LONG_UNBROKEN_TEXT}`,
            companyName: "HireShala",
            jobId: "HR-1",
            description: `HrDesc_${LONG_UNBROKEN_TEXT}`,
            responsibilities: [`HrResp_${LONG_UNBROKEN_TEXT}`],
            skills: [`HrSkill_${LONG_UNBROKEN_TEXT}`],
            requirements: [`HrReq_${LONG_UNBROKEN_TEXT}`],
            location: `HrLoc_${LONG_UNBROKEN_TEXT}`,
          }}
        />
        <VacancyDetailsModal
          isOpen
          onClose={vi.fn()}
          vacancy={{
            profile: `VacProfile_${LONG_UNBROKEN_TEXT}`,
            jobId: "VAC-1",
            companyName: "HireShala",
            description: `VacDesc_${LONG_UNBROKEN_TEXT}`,
            qualification: `VacQual_${LONG_UNBROKEN_TEXT}`,
            skills: `VacSkills_${LONG_UNBROKEN_TEXT}`,
          }}
        />
        <AdminOpportunityDetailModal
          isOpen
          onClose={vi.fn()}
          opportunity={{
            profile: "Engineer",
            jobId: "PREM-1",
            companyName: "HireShala",
            type: "Job",
            status: "Active",
            postedDate: "10 Dec 2026",
            location: `PremLoc_${LONG_UNBROKEN_TEXT}`,
            description: `PremDesc_${LONG_UNBROKEN_TEXT}`,
          }}
        />
      </>
    );

    [
      "SharedAbout",
      "SharedResp",
      "SharedSkill",
      "SharedPerk",
      "SharedInfo",
      "HrTitle",
      "HrDesc",
      "HrResp",
      "HrSkill",
      "HrReq",
      "HrLoc",
      "VacProfile",
      "VacDesc",
      "VacQual",
      "VacSkills",
      "PremLoc",
      "PremDesc",
    ].forEach((prefix) => {
      expectWrappable(screen.getByText(`${prefix}_${LONG_UNBROKEN_TEXT}`));
    });
  });
});
