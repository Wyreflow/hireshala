import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockGetCandidateProfile = vi.fn();
const mockUseApplyOpportunity = vi.fn();

vi.mock("./ResumeUpload", () => ({
  default: ({ resume }) => <div>{resume?.url || "No saved resume"}</div>,
}));

vi.mock("./useApplyOpportunity", () => ({
  default: (...args) => mockUseApplyOpportunity(...args),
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

  it("redirects Continue Browsing to Job Openings for job applications and Premium Opportunities for managed applications", async () => {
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
      data: { data: { _id: "app-redirect-1" } },
    });

    mockUseApplyOpportunity.mockReturnValue({
      opportunity: {
        _id: "507f1f77bcf86cd799439021",
        title: "Backend Engineer",
        company: "Acme Corp",
        isManaged: false,
      },
      isLoading: false,
      metrics: [],
      isManaged: false,
      returnPath: "/student/opportunities/job/507f1f77bcf86cd799439021",
      NotFoundView: null,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/student/opportunities/job/apply/507f1f77bcf86cd799439021"]}>
        <Routes>
          <Route path="/student/opportunities/job/apply/:id" element={<ApplyJobs />} />
          <Route path="/student/opportunities/job-openings" element={<div>Job Openings Page</div>} />
          <Route path="/student/opportunities/internships" element={<div>Internships Page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/drive\.google\.com/)).toBeInTheDocument();
    });
    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /submit|apply/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Continue Browsing" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue Browsing" }));
    expect(screen.getByText("Job Openings Page")).toBeInTheDocument();

    unmount();

    mockUseApplyOpportunity.mockReturnValue({
      opportunity: {
        _id: "507f1f77bcf86cd799439022",
        title: "Managed Product Designer",
        company: "HireShala Partner",
        isManaged: true,
      },
      isLoading: false,
      metrics: [],
      isManaged: true,
      returnPath: "/student/premium-opportunities/job/507f1f77bcf86cd799439022",
      NotFoundView: null,
    });

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/apply/507f1f77bcf86cd799439022"]}>
        <Routes>
          <Route path="/student/premium-opportunities/job/apply/:id" element={<ApplyJobs />} />
          <Route path="/student/premium-opportunities" element={<div>Premium Opportunities Page</div>} />
          <Route path="/student/opportunities/internships" element={<div>Internships Page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/drive\.google\.com/)).toBeInTheDocument();
    });
    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /submit|apply/i }));

    const confirmPaymentBtn = await screen.findByRole("button", {
      name: "Mock Confirm Payment",
    });
    fireEvent.click(confirmPaymentBtn);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Continue Browsing" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue Browsing" }));
    expect(screen.getByText("Premium Opportunities Page")).toBeInTheDocument();
  });

  it("redirects Continue Browsing to Internships for non-managed internship applications", async () => {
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
      data: { data: { _id: "app-redirect-2" } },
    });

    mockUseApplyOpportunity.mockReturnValue({
      opportunity: {
        _id: "507f1f77bcf86cd799439023",
        title: "Frontend Intern",
        company: "Beta Corp",
        isManaged: false,
      },
      isLoading: false,
      metrics: [],
      isManaged: false,
      returnPath: "/student/opportunities/internship/507f1f77bcf86cd799439023",
      NotFoundView: null,
    });

    render(
      <MemoryRouter initialEntries={["/student/opportunities/internship/apply/507f1f77bcf86cd799439023"]}>
        <Routes>
          <Route path="/student/opportunities/internship/apply/:id" element={<ApplyInternship />} />
          <Route path="/student/opportunities/internships" element={<div>Internships Page</div>} />
          <Route path="/student/opportunities/job-openings" element={<div>Job Openings Page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/drive\.google\.com/)).toBeInTheDocument();
    });
    tickAllConfirmationCheckboxes();
    fireEvent.click(screen.getByRole("button", { name: /submit|apply/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Continue Browsing" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue Browsing" }));
    expect(screen.getByText("Internships Page")).toBeInTheDocument();
  });
});
