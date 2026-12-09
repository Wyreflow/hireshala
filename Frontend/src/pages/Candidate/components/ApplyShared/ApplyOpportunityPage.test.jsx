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
  default: () => null,
}));

import ApplyOpportunityPage from "./ApplyOpportunityPage";
import ApplyInternship from "../../Internships/ApplyInternship/ApplyInternship";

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
});
