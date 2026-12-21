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

const createExperience = (years) => ({
  workingExperience: years,
  totalExperience: years,
  hasInternshipExperience: false,
  internshipExperiences: [],
  hasFullTimeExperience: false,
  fullTimeExperiences: [],
});
const renderExperienceReturningToProfile = () => {
  mockUpdateCandidateExperience.mockResolvedValue({
    success: true,
    data: { profileCompletionPercentage: 80 },
  });

  render(
    <MemoryRouter
      initialEntries={[
        { pathname: "/work-experience", state: { from: "/profile" } },
      ]}
    >
      <Routes>
        <Route path="/work-experience" element={<WorkExperience />} />
        <Route
          path="/student/profile"
          element={<div>Student Profile Page</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
};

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
          experience: createExperience("2 years"),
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

  it("shows only the active candidate type's experience in the profile summary", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          firstName: "Riya",
          lastName: "Patel",
          email: "riya@example.com",
          personal: {},
          experience: {
            candidateType: "student",
            workingExperience: "College student",
            studentExperiences: [
              { companyName: "Student Company", jobTitle: "Student Role" },
            ],
            fresherExperiences: [
              { companyName: "Fresher Company", jobTitle: "Fresher Role" },
            ],
            fullTimeExperiences: [
              { companyName: "Experienced Company", jobTitle: "Experienced Role" },
            ],
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <MyProfile />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Student Role")).toBeInTheDocument();
    expect(screen.queryByText("Fresher Role")).not.toBeInTheDocument();
    expect(screen.queryByText("Experienced Role")).not.toBeInTheDocument();
  });

  it("keeps Student, Fresher, and Experienced entries separate", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          experience: {
            candidateType: "student",
            workingExperience: "College student",
            studentExperiences: [
              {
                companyName: "Student Company",
                jobTitle: "Student Role",
                startDate: "2024-01-01",
                currentlyWorking: true,
              },
            ],
            fresherExperiences: [
              {
                companyName: "Fresher Company",
                jobTitle: "Fresher Role",
                startDate: "2023-01-01",
                endDate: "2024-01-01",
                currentlyWorking: false,
              },
            ],
            fullTimeExperiences: [
              {
                companyName: "Experienced Company",
                jobTitle: "Experienced Role",
                startDate: "2022-01-01",
                currentlyWorking: true,
              },
            ],
          },
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/work-experience"]}>
        <Routes>
          <Route path="/work-experience" element={<WorkExperience />} />
        </Routes>
      </MemoryRouter>,
    );

    const studentRecord = await screen.findByText("Student Role at Student Company");
    const fresherRecord = screen.getByText("Fresher Role at Fresher Company");
    const experiencedRecord = screen.getByText("Experienced Role at Experienced Company");
    expect(studentRecord.closest("[hidden]")).toBeNull();
    expect(fresherRecord.closest("[hidden]")).not.toBeNull();
    expect(experiencedRecord.closest("[hidden]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "+ Add Experience" }));
    expect(screen.getByLabelText("Company / Organization Name")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Fresher" }));
    expect(fresherRecord.closest("[hidden]")).toBeNull();
    expect(studentRecord.closest("[hidden]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "+ Add Experience" }));
    expect(document.getElementById("fresher-company")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Experienced" }));
    expect(experiencedRecord.closest("[hidden]")).toBeNull();
    expect(screen.getByText("Years of Experience")).toBeInTheDocument();
    expect(fresherRecord.closest("[hidden]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "+ Add Experience" }));
    expect(document.getElementById("experienced-company")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Student" }));
    expect(studentRecord.closest("[hidden]")).toBeNull();
    expect(screen.getByRole("button", { name: "+ Add Experience" })).toBeInTheDocument();
    expect(document.getElementById("student-company")).toBeInTheDocument();
    expect(document.getElementById("student-role")).toBeInTheDocument();
    expect(document.getElementById("student-currentlyWorking")).toBeInTheDocument();
  });

  it("commits pending full-time experience entry on Save & Continue and returns to /student/profile", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          experience: createExperience("1 year"),
        },
      },
    });
    renderExperienceReturningToProfile();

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
        candidateType: "experienced",
        workingExperience: "2–3 Years",
        totalExperience: "2–3 Years",
        hasInternshipExperience: false,
        internshipExperiences: [],
        studentExperiences: [],
        fresherExperiences: [],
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

  it("persists deletion of the last saved work experience", async () => {
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          experience: {
            workingExperience: "2–3 Years",
            totalExperience: "2–3 Years",
            hasInternshipExperience: false,
            internshipExperiences: [],
            hasFullTimeExperience: true,
            fullTimeExperiences: [
              {
                companyName: "Acme Corp",
                jobTitle: "Software Engineer",
                startDate: "2023-01-01",
                endDate: "2024-01-01",
                currentlyWorking: false,
              },
            ],
          },
        },
      },
    });
    renderExperienceReturningToProfile();

    fireEvent.click(await screen.findByTitle("Delete Experience"));
    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() => {
      expect(mockUpdateCandidateExperience).toHaveBeenCalledWith({
        candidateType: "experienced",
        workingExperience: "2–3 Years",
        totalExperience: "2–3 Years",
        hasInternshipExperience: false,
        internshipExperiences: [],
        studentExperiences: [],
        fresherExperiences: [],
        hasFullTimeExperience: true,
        fullTimeExperiences: [],
      });
    });

    expect(await screen.findByText("Student Profile Page")).toBeInTheDocument();
  });
});
