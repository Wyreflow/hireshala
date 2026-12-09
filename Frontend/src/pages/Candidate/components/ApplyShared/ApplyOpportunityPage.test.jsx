import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockGetCandidateProfile = vi.fn();

vi.mock("./ResumeUpload", () => ({
  default: ({ resume }) => <div>{resume?.url || "No saved resume"}</div>,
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

describe("ApplyOpportunityPage", () => {
  beforeEach(() => {
    localStorage.clear();
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompletionPercentage: 0 } },
    });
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
});
