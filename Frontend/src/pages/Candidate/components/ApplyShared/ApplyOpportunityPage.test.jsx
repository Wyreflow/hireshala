import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockGetCandidateProfile = vi.fn();
const mockUseApplyOpportunity = vi.fn();
const mockUseProgramPricing = vi.fn();

vi.mock("./ResumeUpload", () => ({
  default: ({ resume }) => <div>{resume?.url || "No saved resume"}</div>,
}));

vi.mock("./useApplyOpportunity", () => ({
  default: (...args) => mockUseApplyOpportunity(...args),
}));

vi.mock("../../../../hooks/useProgramPricing", () => ({
  default: () => mockUseProgramPricing(),
}));

vi.mock("../../../../services/candidate/candidateServices", () => ({
  getCandidateProfile: (...args) => mockGetCandidateProfile(...args),
}));

vi.mock("../../../../services/candidate/applicationServices", () => ({
  createApplication: vi.fn(),
}));

vi.mock("../../../../components/Common_ui/Modal/ConfirmManagedHiringModal", () => ({
  default: ({ isOpen, onConfirmSuccess }) =>
    isOpen ? (
      <div role="dialog" aria-label="Managed Hiring Payment">
        <button type="button" onClick={() => onConfirmSuccess?.()}>
          Mock Confirm Payment
        </button>
      </div>
    ) : null,
}));

import { createApplication } from "../../../../services/candidate/applicationServices";
import { getApplicationSnapshot } from "../../Applications/utils/applicationStatus";
import ApplyOpportunityPage from "./ApplyOpportunityPage";
import ApplyInternship from "../../Internships/ApplyInternship/ApplyInternship";
import ApplyJobs from "../../Jobs/ApplyJobs/ApplyJobs";

function tickAllConfirmationCheckboxes() {
  const checkboxes = screen.getAllByRole("checkbox");
  expect(checkboxes).toHaveLength(2);
  checkboxes.forEach((checkbox) => {
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });
}

describe("ApplyOpportunityPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.history.replaceState(null, "");
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 0 } },
    });
    mockUseProgramPricing.mockReturnValue({
      premiumOpportunity: { price: 211, isActive: true },
      careerSupport: null,
      loading: false,
    });
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "");
  });

  it("does not show another account's cached resume and sends incomplete profiles to personal info", async () => {
    localStorage.setItem("candidateResumeUrl", "https://www.google.com/");

    render(
      <MemoryRouter initialEntries={["/apply"]}>
        <Routes>
          <Route
            path="/apply"
            element={(
              <ApplyOpportunityPage
                infoCard={<div>Opportunity</div>}
                data={{ _id: "507f1f77bcf86cd799439011" }}
                cancelPath="/cancel"
              />
            )}
          />
          <Route path="/personal-info" element={<div>Personal information</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/100% Profile Completion Required/i)).toBeInTheDocument();
    });

    expect(screen.getByText("No saved resume")).toBeInTheDocument();
    expect(screen.queryByText("https://www.google.com/")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /complete profile now/i }));
    expect(screen.getByText("Personal information")).toBeInTheDocument();
  });

  it("navigates back to the previous page on Cancel after ticking both checkboxes when in-app history exists", async () => {
    window.history.replaceState({ idx: 1 }, "");
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 100 } },
    });

    render(
      <MemoryRouter
        initialEntries={[
          "/student/premium-opportunities/internship/prem-1",
          "/student/premium-opportunities/internship/prem-1/apply",
        ]}
        initialIndex={1}
      >
        <Routes>
          <Route
            path="/student/premium-opportunities/internship/prem-1"
            element={<div>Previous Premium Internship Page</div>}
          />
          <Route
            path="/student/premium-opportunities/internship/prem-1/apply"
            element={(
              <ApplyOpportunityPage
                infoCard={<div>Opportunity Card</div>}
                data={{ _id: "507f1f77bcf86cd799439011", isManaged: true }}
                type="Internship"
                isManaged={true}
                returnPath="/student/premium-opportunities/internship/prem-1"
              />
            )}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    });

    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.getByText("Previous Premium Internship Page")).toBeInTheDocument();
    });
  });

  it("falls back to returnPath when Cancel is clicked without prior in-app history", async () => {
    window.history.replaceState({ idx: 0 }, "");
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 100 } },
    });

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/internship/prem-2/apply"]}>
        <Routes>
          <Route
            path="/student/premium-opportunities/internship/prem-2"
            element={<div>Premium Internship Details Fallback</div>}
          />
          <Route
            path="/student/premium-opportunities/internship/prem-2/apply"
            element={(
              <ApplyOpportunityPage
                infoCard={<div>Opportunity Card</div>}
                data={{ _id: "507f1f77bcf86cd799439012", isManaged: true }}
                type="Internship"
                isManaged={true}
                returnPath="/student/premium-opportunities/internship/prem-2"
              />
            )}
          />
        </Routes>
      </MemoryRouter>,
    );

    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.getByText("Premium Internship Details Fallback")).toBeInTheDocument();
    });
  });

  it("prefers explicit cancelPath over returnPath and falls back to managed list when neither is passed", async () => {
    window.history.replaceState(null, "");
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 100 } },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/student/opportunities/job/job-1/apply"]}>
        <Routes>
          <Route path="/custom-cancel-target" element={<div>Custom Cancel Target</div>} />
          <Route path="/student/opportunities/job/job-1" element={<div>Job Return Target</div>} />
          <Route
            path="/student/opportunities/job/job-1/apply"
            element={(
              <ApplyOpportunityPage
                infoCard={<div>Opportunity Card</div>}
                data={{ _id: "507f1f77bcf86cd799439013" }}
                type="Job"
                cancelPath="/custom-cancel-target"
                returnPath="/student/opportunities/job/job-1"
              />
            )}
          />
        </Routes>
      </MemoryRouter>,
    );

    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.getByText("Custom Cancel Target")).toBeInTheDocument();
    });

    unmount();

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/internship/apply"]}>
        <Routes>
          <Route
            path="/student/premium-opportunities"
            element={<div>Premium Opportunities Listing</div>}
          />
          <Route
            path="/student/premium-opportunities/internship/apply"
            element={(
              <ApplyOpportunityPage
                infoCard={<div>Opportunity Card</div>}
                data={{ _id: "507f1f77bcf86cd799439014", postedByType: "MANAGED_HIRING" }}
                type="Internship"
              />
            )}
          />
        </Routes>
      </MemoryRouter>,
    );

    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.getByText("Premium Opportunities Listing")).toBeInTheDocument();
    });
  });

  it("navigates via returnPath passed by ApplyInternship when Cancel is clicked", async () => {
    window.history.replaceState({ idx: 0 }, "");
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 100 } },
    });
    mockUseApplyOpportunity.mockReturnValue({
      opportunity: {
        _id: "507f1f77bcf86cd799439015",
        title: "Frontend Intern",
        companyName: "HireShala",
        isManaged: true,
      },
      isLoading: false,
      metrics: [],
      isManaged: true,
      returnPath: "/student/premium-opportunities/internship/prem-5",
      NotFoundView: null,
    });

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/internship/prem-5/apply"]}>
        <Routes>
          <Route
            path="/student/premium-opportunities/internship/prem-5"
            element={<div>Returned From ApplyInternship</div>}
          />
          <Route
            path="/student/premium-opportunities/internship/prem-5/apply"
            element={<ApplyInternship />}
          />
        </Routes>
      </MemoryRouter>,
    );

    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.getByText("Returned From ApplyInternship")).toBeInTheDocument();
    });
  });

  it("snapshots job title and company on submit so My Applications keeps them if the recruiter later deletes the post", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          profileCompletionPercentage: 100,
          resume: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view",
        },
      },
    });
    vi.mocked(createApplication).mockResolvedValue({
      success: true,
      data: { data: { _id: "app-new-1" } },
    });

    render(
      <MemoryRouter initialEntries={["/apply"]}>
        <ApplyOpportunityPage
          infoCard={<div>Opportunity</div>}
          data={{
            _id: "507f1f77bcf86cd799439099",
            title: "Software Engineer",
            company: "HireShala Managed Hiring",
          }}
          type="job"
          cancelPath="/cancel"
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/drive\.google\.com/)).toBeInTheDocument();
    });
    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /submit|apply/i }));

    await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
    expect(getApplicationSnapshot("app-new-1")?.title).toBe("Software Engineer");
    expect(getApplicationSnapshot("app-new-1")?.companyName).toBe("HireShala Managed Hiring");
  });

  it("redirects Continue Browsing to the matching section after submission or payment", async () => {
    const cases = [
      {
        id: "507f1f77bcf86cd799439021",
        Component: ApplyJobs,
        entry: "/student/opportunities/job/apply/507f1f77bcf86cd799439021",
        routePattern: "/student/opportunities/job/apply/:id",
        isManaged: false,
        targetPath: "/student/opportunities/job-openings",
        targetText: "Job Openings Page",
      },
      {
        id: "507f1f77bcf86cd799439022",
        Component: ApplyJobs,
        entry: "/student/premium-opportunities/job/apply/507f1f77bcf86cd799439022",
        routePattern: "/student/premium-opportunities/job/apply/:id",
        isManaged: true,
        targetPath: "/student/premium-opportunities",
        targetText: "Premium Opportunities Page",
      },
      {
        id: "507f1f77bcf86cd799439023",
        Component: ApplyInternship,
        entry: "/student/opportunities/internship/apply/507f1f77bcf86cd799439023",
        routePattern: "/student/opportunities/internship/apply/:id",
        isManaged: false,
        targetPath: "/student/opportunities/internships",
        targetText: "Internships Page",
      },
    ];

    for (const c of cases) {
      mockGetCandidateProfile.mockResolvedValue({
        success: true,
        data: { data: { profileCompletionPercentage: 100, resume: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view" } },
      });
      vi.mocked(createApplication).mockResolvedValue({ success: true, data: { data: { _id: `app-${c.id}` } } });
      mockUseApplyOpportunity.mockReturnValue({
        opportunity: { _id: c.id, title: c.targetText, company: "Acme", isManaged: c.isManaged },
        isLoading: false,
        metrics: [],
        isManaged: c.isManaged,
        returnPath: c.targetPath,
        NotFoundView: null,
      });

      const PageComponent = c.Component;
      const { unmount } = render(
        <MemoryRouter initialEntries={[c.entry]}>
          <Routes>
            <Route path={c.routePattern} element={<PageComponent />} />
            <Route path={c.targetPath} element={<div>{c.targetText}</div>} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => expect(screen.getByText(/drive\.google\.com/)).toBeInTheDocument());
      tickAllConfirmationCheckboxes();
      fireEvent.click(screen.getByRole("button", { name: /submit|apply/i }));
      if (c.isManaged) {
        fireEvent.click(await screen.findByRole("button", { name: "Mock Confirm Payment" }));
      }
      fireEvent.click(await screen.findByRole("button", { name: "Continue Browsing" }));
      expect(screen.getByText(c.targetText)).toBeInTheDocument();
      unmount();
    }
  });

  it("renders the Premium Opportunities banner immediately above Quick Apply with Resume on Premium Opportunity Job and Internship routes", () => {
    mockUseProgramPricing.mockReturnValue({
      premiumOpportunity: { price: 349, isActive: true },
      careerSupport: null,
      loading: false,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/apply/507f1f77bcf86cd799439055"]}>
        <ApplyOpportunityPage
          infoCard={<div>Opportunity Card</div>}
          data={{ _id: "507f1f77bcf86cd799439055", isManaged: true }}
          type="Job"
          isManaged
        />
      </MemoryRouter>,
    );

    const banner = screen.getByRole("region", { name: "Premium Opportunities Banner" });
    const quickApplyHeading = screen.getByRole("heading", { name: "Quick Apply with Resume" });

    expect(banner).toBeInTheDocument();
    expect(
      banner.compareDocumentPosition(quickApplyHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(screen.getByText("Premium Opportunities · Managed by HireShala")).toBeInTheDocument();
    expect(screen.getByText("Exclusive Jobs. End-to-End Hiring Management.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "HireShala manages the complete recruitment process for partner companies — from application to selection and joining.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("₹349")).toBeInTheDocument();
    expect(screen.getByText("/application")).toBeInTheDocument();

    expect(screen.getByText("100% Interview Guarantee")).toBeInTheDocument();
    expect(screen.getByText("Complete Hiring Management")).toBeInTheDocument();
    expect(screen.getByText("Selection / Rejection Updates")).toBeInTheDocument();
    expect(screen.getByText("Dedicated Candidate Support")).toBeInTheDocument();
    expect(screen.getByText("Joining Assistance")).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/internship/apply/507f1f77bcf86cd799439059"]}>
        <ApplyOpportunityPage
          infoCard={<div>Premium Internship Card</div>}
          data={{ _id: "507f1f77bcf86cd799439059", isManaged: true }}
          type="Internship"
          isManaged
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("region", { name: "Premium Opportunities Banner" })).toBeInTheDocument();
  });

  it("does not render the Premium Opportunities banner on normal Job, normal Internship, or managed opportunities outside the Premium Opportunities route", () => {
    const cases = [
      {
        entry: "/student/opportunities/job/apply/507f1f77bcf86cd799439056",
        type: "Job",
        isManaged: false,
      },
      {
        entry: "/student/opportunities/internship/apply/507f1f77bcf86cd799439057",
        type: "Internship",
        isManaged: false,
      },
      {
        entry: "/student/opportunities/job/apply/507f1f77bcf86cd799439060",
        type: "Job",
        isManaged: true,
      },
    ];

    for (const c of cases) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[c.entry]}>
          <ApplyOpportunityPage
            infoCard={<div>Opportunity Card</div>}
            data={{ _id: c.entry.split("/").pop(), isManaged: c.isManaged }}
            type={c.type}
            isManaged={c.isManaged}
          />
        </MemoryRouter>,
      );

      expect(screen.queryByRole("region", { name: "Premium Opportunities Banner" })).not.toBeInTheDocument();
      expect(screen.queryByText("Premium Opportunities · Managed by HireShala")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("hides the banner price when admin pricing is inactive or unavailable", () => {
    mockUseProgramPricing.mockReturnValue({
      premiumOpportunity: { price: 349, isActive: false },
      careerSupport: null,
      loading: false,
    });

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/internship/apply/507f1f77bcf86cd799439058"]}>
        <ApplyOpportunityPage
          infoCard={<div>Premium Internship Card</div>}
          data={{ _id: "507f1f77bcf86cd799439058", isManaged: true }}
          type="Internship"
          isManaged
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("region", { name: "Premium Opportunities Banner" })).toBeInTheDocument();
    expect(screen.queryByText("/application")).not.toBeInTheDocument();
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
  });
});
