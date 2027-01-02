import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockNavigate, mockGetCandidateProfile, mockUpdateCandidateAcademics } = vi.hoisted(
  () => ({
    mockNavigate: vi.fn(),
    mockGetCandidateProfile: vi.fn(),
    mockUpdateCandidateAcademics: vi.fn(),
  }),
);

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../../../services/candidate/candidateServices", () => ({
  getCandidateProfile: (...args) => mockGetCandidateProfile(...args),
  updateCandidateAcademics: (...args) => mockUpdateCandidateAcademics(...args),
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

import AcademicCredentials from "../steps/AcademicCredentials";

describe("AcademicCredentials College / Institute Name length", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockUpdateCandidateAcademics.mockResolvedValue({
      success: true,
      message: "Academic credentials updated successfully!",
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("accepts and submits college names longer than 60 characters up to 200 characters", async () => {
    const longCollegeName =
      "Shri Govindram Seksaria Institute of Technology and Science Autonomous Technical Institute Indore";
    expect(longCollegeName.length).toBeGreaterThan(60);

    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          academics: {
            schoolEducation: {
              tenth: { percentageRange: "Above 60%" },
              twelfthOrDiploma: { type: "12th Standard", percentageRange: "Above 60%" },
            },
            higherEducation: {
              collegeName: "",
              collegeLocation: "Madhya Pradesh",
              degree: "B.Tech.",
              branch: "Computer Science",
              currentAcademicYear: "Final Year",
              passingYear: 2025,
            },
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <AcademicCredentials />
      </MemoryRouter>,
    );

    const collegeInput = await screen.findByPlaceholderText("Enter college or institute name");
    expect(collegeInput).toHaveAttribute("maxLength", "200");

    await waitFor(() => {
      expect(screen.getByText("B.Tech.")).toBeInTheDocument();
    });

    fireEvent.change(collegeInput, { target: { value: longCollegeName } });
    expect(collegeInput).toHaveValue(longCollegeName);

    const branchInput = screen.getByPlaceholderText("Enter your Branch / Specialization");
    fireEvent.change(branchInput, { target: { value: "Computer Science" } });

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(mockUpdateCandidateAcademics).toHaveBeenCalledTimes(1);
    });

    expect(mockUpdateCandidateAcademics).toHaveBeenCalledWith(
      expect.objectContaining({
        higherEducation: expect.objectContaining({
          collegeName: longCollegeName,
        }),
      }),
    );

    const overLimitName = "A".repeat(220);
    fireEvent.change(collegeInput, { target: { value: overLimitName } });
    expect(collegeInput.value).toHaveLength(200);
  });

  it("allows special characters and numbers in College / Institute Name", async () => {
    const specialCollegeName = "St. Xavier's College (Autonomous), Dept. of CS & IT - Campus 2";
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          academics: {
            schoolEducation: {
              tenth: { percentageRange: "Above 60%" },
              twelfthOrDiploma: { type: "12th Standard", percentageRange: "Above 60%" },
            },
            higherEducation: {
              collegeName: "",
              collegeLocation: "Maharashtra",
              degree: "B.Tech.",
              branch: "Computer Science",
              currentAcademicYear: "Final Year",
              passingYear: 2024,
            },
          },
        },
      },
    });
    mockUpdateCandidateAcademics.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <AcademicCredentials />
      </MemoryRouter>,
    );

    const collegeInput = await screen.findByPlaceholderText("Enter college or institute name");
    await waitFor(() => {
      expect(screen.getByText("B.Tech.")).toBeInTheDocument();
    });

    fireEvent.change(collegeInput, { target: { value: specialCollegeName } });
    expect(collegeInput).toHaveValue(specialCollegeName);

    const branchInput = screen.getByPlaceholderText("Enter your Branch / Specialization");
    fireEvent.change(branchInput, { target: { value: "Computer Science" } });

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => {
      expect(mockUpdateCandidateAcademics).toHaveBeenCalledWith(
        expect.objectContaining({
          higherEducation: expect.objectContaining({
            collegeName: specialCollegeName,
          }),
        }),
      );
    });
  });
});
