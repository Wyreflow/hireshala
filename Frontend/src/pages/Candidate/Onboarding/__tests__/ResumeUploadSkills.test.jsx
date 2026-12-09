import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const {
  mockNavigate,
  mockGetCandidateProfile,
  mockUploadCandidateResume,
  mockUpdateCandidateSkills,
} = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockGetCandidateProfile: vi.fn(),
  mockUploadCandidateResume: vi.fn(),
  mockUpdateCandidateSkills: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../../../services/candidate/candidateServices", () => ({
  getCandidateProfile: (...args) => mockGetCandidateProfile(...args),
  uploadCandidateResume: (...args) => mockUploadCandidateResume(...args),
  updateCandidateSkills: (...args) => mockUpdateCandidateSkills(...args),
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

import ResumeUpload from "../steps/ResumeUpload";
import ResumeSection from "../../Profile/components/ResumeSection";

const buildProfile = (overrides = {}) => ({
  success: true,
  data: {
    data: {
      firstName: "Asha",
      lastName: "Rao",
      profileCompletionPercentage: 80,
      resume: { url: "https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view" },
      preferences: {
        skills: ["React", "CSS"],
      },
      ...overrides,
    },
  },
});

describe("ResumeUpload & ResumeSection Skills Management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockUploadCandidateResume.mockResolvedValue({
      success: true,
      message: "Resume link updated successfully",
      data: { profileCompletionPercentage: 100 },
    });
    mockUpdateCandidateSkills.mockResolvedValue({
      success: true,
      message: "Candidate skills updated successfully",
      data: {
        data: {
          profileCompletionPercentage: 100,
          preferences: { skills: ["React", "TypeScript", "Node.js"] },
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("displays previously saved skills from preferences.skills on Resume/CV Link page", async () => {
    mockGetCandidateProfile.mockResolvedValue(buildProfile());

    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("React")).toBeInTheDocument();
      expect(screen.getByText("CSS")).toBeInTheDocument();
    });

    expect(screen.getByText("2 skills added")).toBeInTheDocument();
    expect(
      screen.getByDisplayValue(
        "https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view"
      ),
    ).toBeInTheDocument();
  });

  it("allows adding, editing inline, removing skills, and saving via Save Skills button", async () => {
    mockGetCandidateProfile.mockResolvedValue(
      buildProfile({
        resume: null,
        preferences: { skills: ["React", "CSS"] },
      }),
    );

    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("React")).toBeInTheDocument();
      expect(screen.getByText("CSS")).toBeInTheDocument();
    });

    // Remove CSS
    fireEvent.click(screen.getByRole("button", { name: "Remove CSS" }));
    expect(screen.queryByText("CSS")).not.toBeInTheDocument();

    // Edit React inline to React.js
    fireEvent.click(screen.getByRole("button", { name: "Edit React" }));
    const editInput = screen.getByLabelText("Edit skill React");
    fireEvent.change(editInput, { target: { value: "React.js" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm edit React" }));
    expect(screen.getByText("React.js")).toBeInTheDocument();

    // Add multiple skills via Enter and Add button
    const skillsInput = screen.getByLabelText("Skills");
    fireEvent.change(skillsInput, { target: { value: "TypeScript" } });
    fireEvent.keyDown(skillsInput, { key: "Enter" });
    expect(screen.getByText("TypeScript")).toBeInTheDocument();

    // Duplicate prevention
    fireEvent.change(skillsInput, { target: { value: "typescript" } });
    fireEvent.keyDown(skillsInput, { key: "Enter" });
    expect(screen.getByText("This skill is already added.")).toBeInTheDocument();

    fireEvent.change(skillsInput, { target: { value: "Node.js" } });
    fireEvent.click(screen.getByRole("button", { name: /Add/i }));
    expect(screen.getByText("Node.js")).toBeInTheDocument();

    // Save Skills without requiring a resume URL
    fireEvent.click(screen.getByRole("button", { name: "Save Skills" }));

    await waitFor(() => {
      expect(mockUpdateCandidateSkills).toHaveBeenCalledWith([
        "React.js",
        "TypeScript",
        "Node.js",
      ]);
    });
    expect(mockUploadCandidateResume).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("saves both resume URL and skills on Save & Continue", async () => {
    mockGetCandidateProfile.mockResolvedValue(buildProfile());

    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("React")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Remove CSS" }));
    const skillsInput = screen.getByLabelText("Skills");
    fireEvent.change(skillsInput, { target: { value: "GraphQL" } });
    fireEvent.keyDown(skillsInput, { key: "Enter" });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    await waitFor(() => {
      expect(mockUploadCandidateResume).toHaveBeenCalledWith(
        "https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view",
      );
      expect(mockUpdateCandidateSkills).toHaveBeenCalledWith(["React", "GraphQL"]);
      expect(mockNavigate).toHaveBeenCalledWith("/student/dashboard");
    });
  });

  it("renders saved skills in ResumeSection profile view", () => {
    render(
      <MemoryRouter>
        <ResumeSection
          profileData={{
            resume: { url: "https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view" },
            preferences: { skills: ["React", "TypeScript"] },
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Skills")).toBeInTheDocument();
    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByText("TypeScript")).toBeInTheDocument();
  });
});
