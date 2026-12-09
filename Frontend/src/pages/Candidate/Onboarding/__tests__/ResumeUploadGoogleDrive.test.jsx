import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const {
  mockNavigate,
  mockGetCandidateProfile,
  mockUploadCandidateResume,
  mockUpdateCandidateSkills,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockGetCandidateProfile: vi.fn(),
  mockUploadCandidateResume: vi.fn(),
  mockUpdateCandidateSkills: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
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
  default: Object.assign(vi.fn(), {
    success: (...args) => mockToastSuccess(...args),
    error: (...args) => mockToastError(...args),
  }),
}));

import ResumeUpload from "../steps/ResumeUpload";
import ApplySharedResumeUpload from "../../components/ApplyShared/ResumeUpload";

const VALID_DRIVE_URL =
  "https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view";

describe("Student Portal ResumeUpload - Google Drive Validation & Backend Verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { preferences: { skills: ["React"] } } },
    });
    mockUpdateCandidateSkills.mockResolvedValue({
      success: true,
      data: { profileCompletionPercentage: 100, preferences: { skills: ["React"] } },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("blocks generic Google Drive homepage, folder links, and malformed IDs before calling API", async () => {
    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    const submitBtn = screen.getByRole("button", { name: /Save & Continue/i });

    for (const invalidUrl of [
      "https://drive.google.com",
      "https://drive.google.com/drive/folders/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs",
      "https://drive.google.com/file/d/short/view",
    ]) {
      fireEvent.change(input, { target: { value: invalidUrl } });
      fireEvent.click(submitBtn);
      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(mockUploadCandidateResume).not.toHaveBeenCalled();
      expect(localStorage.getItem("candidateResumeUrl")).toBeNull();
    }
  });

  it("shows backend accessibility error inline and avoids caching unverified URL in localStorage", async () => {
    mockUploadCandidateResume.mockResolvedValueOnce({
      success: false,
      message: "This Google Drive file is private or inaccessible. Please set sharing to 'Anyone with the link'.",
    });

    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: VALID_DRIVE_URL } });
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    expect(
      await screen.findByText(/private or inaccessible/i)
    ).toBeInTheDocument();
    expect(mockToastError).toHaveBeenCalled();
    expect(localStorage.getItem("candidateResumeUrl")).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("handles backend timeout/network errors safely without saving profile", async () => {
    mockUploadCandidateResume.mockRejectedValueOnce(new Error("Network timeout"));

    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: VALID_DRIVE_URL } });
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    expect(await screen.findByText(/Network timeout/i)).toBeInTheDocument();
    expect(localStorage.getItem("candidateResumeUrl")).toBeNull();
  });

  it("shows verifying loading state, prevents duplicate submissions, and saves on success", async () => {
    let resolveUpload;
    mockUploadCandidateResume.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve;
        })
    );

    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: VALID_DRIVE_URL } });

    const submitBtn = screen.getByRole("button", { name: /Save & Continue/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(mockUploadCandidateResume).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Verifying\.\.\./i)).toBeInTheDocument();

    resolveUpload({
      success: true,
      data: { profileCompletionPercentage: 100 },
    });

    await waitFor(() => {
      expect(localStorage.getItem("candidateResumeUrl")).toBe(VALID_DRIVE_URL);
      expect(mockNavigate).toHaveBeenCalledWith("/student/dashboard");
    });
  });

  it("preserves valid non-Google resume URLs and enforces Drive structure in ApplyShared ResumeUpload", async () => {
    mockUploadCandidateResume.mockResolvedValueOnce({
      success: true,
      data: { profileCompletionPercentage: 100 },
    });

    render(
      <MemoryRouter>
        <ResumeUpload />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: "https://myportfolio.com/resume" } });
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    await waitFor(() => {
      expect(mockUploadCandidateResume).toHaveBeenCalledWith("https://myportfolio.com/resume");
    });

    cleanup();
    localStorage.clear();
    const setResume = vi.fn();
    render(<ApplySharedResumeUpload resume={null} setResume={setResume} />);

    const sharedInput = screen.getByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(sharedInput, { target: { value: "https://drive.google.com/drive/my-drive" } });
    fireEvent.click(screen.getByRole("button", { name: /Save/i }));

    expect(await screen.findByText(/direct Google Drive resume file link/i)).toBeInTheDocument();
    expect(setResume).not.toHaveBeenCalledWith(expect.objectContaining({ url: expect.any(String) }));
  });
});
