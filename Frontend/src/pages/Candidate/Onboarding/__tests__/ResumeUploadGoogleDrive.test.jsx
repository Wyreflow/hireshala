import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import toast from "react-hot-toast";

import * as candidateServices from "../../../../services/candidate/candidateServices";
import ResumeUpload from "../steps/ResumeUpload";
import ApplySharedResumeUpload from "../../components/ApplyShared/ResumeUpload";

vi.mock("../../../../services/candidate/candidateServices");

const VALID_DRIVE_URL =
  "https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view";

const renderResumeUpload = () =>
  render(
    <MemoryRouter initialEntries={["/resume-upload"]}>
      <Routes>
        <Route path="/resume-upload" element={<ResumeUpload />} />
        <Route path="/student/dashboard" element={<div data-testid="student-dashboard" />} />
      </Routes>
    </MemoryRouter>
  );

describe("Student Portal ResumeUpload - Google Drive Validation & Backend Verification", () => {
  let toastErrorSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(toast, "success").mockImplementation(() => {});
    toastErrorSpy = vi.spyOn(toast, "error").mockImplementation(() => {});
    candidateServices.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { preferences: { skills: ["React"] } } },
    });
    candidateServices.updateCandidateSkills.mockResolvedValue({
      success: true,
      data: { profileCompletionPercentage: 100, preferences: { skills: ["React"] } },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("blocks generic Google Drive homepage, folder links, and malformed IDs before calling API", async () => {
    renderResumeUpload();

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
      expect(candidateServices.uploadCandidateResume).not.toHaveBeenCalled();
      expect(localStorage.getItem("candidateResumeUrl")).toBeNull();
    }
  });

  it("shows backend accessibility error inline and avoids caching unverified URL in localStorage", async () => {
    candidateServices.uploadCandidateResume.mockResolvedValueOnce({
      success: false,
      message: "This Google Drive file is private or inaccessible. Please set sharing to 'Anyone with the link'.",
    });

    renderResumeUpload();

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: VALID_DRIVE_URL } });
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    expect(
      await screen.findByText(/private or inaccessible/i)
    ).toBeInTheDocument();
    expect(toastErrorSpy).toHaveBeenCalled();
    expect(localStorage.getItem("candidateResumeUrl")).toBeNull();
    expect(screen.queryByTestId("student-dashboard")).not.toBeInTheDocument();
  });

  it("handles backend timeout/network errors safely without saving profile", async () => {
    candidateServices.uploadCandidateResume.mockRejectedValueOnce(new Error("Network timeout"));

    renderResumeUpload();

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: VALID_DRIVE_URL } });
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    expect(await screen.findByText(/Network timeout/i)).toBeInTheDocument();
    expect(localStorage.getItem("candidateResumeUrl")).toBeNull();
  });

  it("shows verifying loading state, prevents duplicate submissions, and saves on success", async () => {
    let resolveUpload;
    candidateServices.uploadCandidateResume.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve;
        })
    );

    renderResumeUpload();

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: VALID_DRIVE_URL } });

    const submitBtn = screen.getByRole("button", { name: /Save & Continue/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(candidateServices.uploadCandidateResume).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Verifying\.\.\./i)).toBeInTheDocument();

    resolveUpload({
      success: true,
      data: { profileCompletionPercentage: 100 },
    });

    await waitFor(() => {
      expect(candidateServices.uploadCandidateResume).toHaveBeenCalledWith(VALID_DRIVE_URL);
      expect(screen.getByTestId("student-dashboard")).toBeInTheDocument();
    });
  });

  it("preserves valid non-Google resume URLs and enforces Drive structure in ApplyShared ResumeUpload", async () => {
    candidateServices.uploadCandidateResume.mockResolvedValueOnce({
      success: true,
      data: { profileCompletionPercentage: 100 },
    });

    renderResumeUpload();

    const input = await screen.findByPlaceholderText(/drive\.google\.com/i);
    fireEvent.change(input, { target: { value: "https://myportfolio.com/resume" } });
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    await waitFor(() => {
      expect(candidateServices.uploadCandidateResume).toHaveBeenCalledWith("https://myportfolio.com/resume");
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
