import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockGetCandidateProfile = vi.fn();
const mockUpdateCandidateExperience = vi.fn();

vi.mock("../../../../services/candidate/candidateServices", () => ({
  getCandidateProfile: (...args) => mockGetCandidateProfile(...args),
  updateCandidateExperience: (...args) => mockUpdateCandidateExperience(...args),
}));

vi.mock("../../Onboarding/Components/Header", () => ({
  default: () => <div data-testid="onboarding-header" />,
}));

vi.mock("../../Onboarding/Components/Stepper", () => ({
  default: () => <div data-testid="onboarding-stepper" />,
}));

vi.mock("../../Onboarding/hooks/useProfilePercentage", () => ({
  useProfilePercentage: () => ({
    percentage: 60,
    setPercentage: vi.fn(),
    isLoading: false,
  }),
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

import MyProfile from "../MyProfile";
import WorkExperience from "../../Onboarding/steps/WorkExperience";

const buildExperienceBlock = (workingExperience) => ({
  workingExperience,
  totalExperience: workingExperience,
  hasInternshipExperience: false,
  internshipExperiences: [],
  hasFullTimeExperience: false,
  fullTimeExperiences: [],
});

const renderWorkExperienceFromProfile = () =>
  render(
    <MemoryRouter
      initialEntries={[{ pathname: "/work-experience", state: { from: "/profile" } }]}
    >
      <Routes>
        <Route path="/work-experience" element={<WorkExperience />} />
        <Route path="/student/profile" element={<div>Student Profile Page</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe("Student Profile & WorkExperience synchronization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("displays updated workingExperience in MyProfile even when no timeline entries are added", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          firstName: "Riya",
          lastName: "Patel",
          email: "riya@example.com",
          personal: {},
          experience: {
            workingExperience: "2 years",
            totalExperience: "2 years",
            hasInternshipExperience: false,
            internshipExperiences: [],
            hasFullTimeExperience: false,
            fullTimeExperiences: [],
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <MyProfile />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Total / Working Experience")).toBeInTheDocument();
    expect(screen.getByText("2 years")).toBeInTheDocument();
    expect(screen.getByText("No experience entries added")).toBeInTheDocument();
    expect(screen.queryByText("Fresher (No Prior Experience)")).not.toBeInTheDocument();
  });

  it("shows the Fresher defaults and opens the corresponding experience forms", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { experience: {} } },
    });

    render(
      <MemoryRouter initialEntries={["/work-experience"]}>
        <Routes>
          <Route path="/work-experience" element={<WorkExperience />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Do you have Internship Experience?")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Fresher" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Experienced" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Student" })).not.toBeChecked();

    const internshipRadios = document.querySelectorAll('input[name="internship"]');
    expect(internshipRadios).toHaveLength(2);
    expect(internshipRadios[1]).toBeChecked();
    expect(screen.queryByText("Years of Experience")).not.toBeInTheDocument();

    fireEvent.click(internshipRadios[0]);
    expect(screen.getByLabelText("Company / Organization Name")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Student" }));
    expect(screen.getByRole("radio", { name: "Student" })).toBeChecked();
    expect(screen.getByText("Do you have Internship Experience?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Experienced" }));
    expect(screen.getByText("Years of Experience")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Add Experience" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Company / Organization Name")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "+ Add Experience" }));
    expect(screen.getByLabelText("Company / Organization Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Your Role / Job Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Currently Working")).toBeInTheDocument();
  });

  it("submits College student workingExperience when Student is selected and restores Student on reload", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: { experience: buildExperienceBlock("College student") },
      },
    });
    mockUpdateCandidateExperience.mockResolvedValue({
      success: true,
      data: { profileCompletionPercentage: 100 },
    });

    renderWorkExperienceFromProfile();

    await waitFor(() => {
      expect(screen.getByRole("radio", { name: "Student" })).toBeChecked();
    });

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() => {
      expect(mockUpdateCandidateExperience).toHaveBeenCalledWith(
        buildExperienceBlock("College student")
      );
    });

    expect(await screen.findByText("Student Profile Page")).toBeInTheDocument();
  });

  it("commits pending full-time experience entry on Save & Continue and returns to /student/profile", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: { experience: buildExperienceBlock("1 year") },
      },
    });
    mockUpdateCandidateExperience.mockResolvedValue({
      success: true,
      data: { profileCompletionPercentage: 80 },
    });

    renderWorkExperienceFromProfile();

    expect(await screen.findByText("0–1 Years")).toBeInTheDocument();

    // Change the selected experience range.
    fireEvent.click(screen.getByRole("button", { name: /years of experience/i }));
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "0–1 Years",
      "1–2 Years",
      "2–3 Years",
      "3–5 Years",
      "5–10 Years",
      "10+ Years",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "2–3 Years" }));

    // Open the add experience form and type an entry without clicking "+ Add Experience".
    expect(screen.queryByLabelText("Company / Organization Name")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+ Add Experience" }));

    fireEvent.change(screen.getByLabelText("Company / Organization Name"), {
      target: { value: "Acme Corp" },
    });
    fireEvent.change(screen.getByLabelText("Your Role / Job Title"), {
      target: { value: "Software Engineer" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Select date" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    fireEvent.click(screen.getByLabelText("Currently Working"));

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() => {
      expect(mockUpdateCandidateExperience).toHaveBeenCalledWith({
        workingExperience: "2–3 Years",
        totalExperience: "2–3 Years",
        hasInternshipExperience: false,
        internshipExperiences: [],
        hasFullTimeExperience: true,
        fullTimeExperiences: [
          {
            companyName: "Acme Corp",
            jobTitle: "Software Engineer",
            startDate: expect.stringMatching(/^\d{4}-\d{2}-01$/),
            currentlyWorking: true,
          },
        ],
      });
    });

    expect(await screen.findByText("Student Profile Page")).toBeInTheDocument();
  });
});
