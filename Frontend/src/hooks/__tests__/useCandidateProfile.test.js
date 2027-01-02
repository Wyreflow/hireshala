import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useCandidateProfile } from "../useCandidateProfile";

const servicesMock = vi.hoisted(() => ({
  getCandidateProfile: vi.fn(),
}));

vi.mock("../../services/candidate/candidateServices", () => servicesMock);

describe("useCandidateProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          firstName: "Asha",
          lastName: "Rao",
          email: "asha@example.com",
          studentId: "STUDENT-123",
          profileCompletionPercentage: 80,
        },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes candidate identity and completion from the profile response", async () => {
    const { result } = renderHook(() => useCandidateProfile());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(servicesMock.getCandidateProfile).toHaveBeenCalledTimes(1);
    expect(result.current.profile).toMatchObject({
      firstName: "Asha",
      lastName: "Rao",
      email: "asha@example.com",
      studentId: "STUDENT-123",
      completionPercentage: 80,
      isComplete: false,
    });
  });

  it("does not reuse values from localStorage when the API omits them", async () => {
    localStorage.setItem("candidate-firstName", "Stale");
    localStorage.setItem("candidate-unique-id", "STALE-ID");
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: {} },
    });

    const { result } = renderHook(() => useCandidateProfile());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.profile.firstName).toBe("");
    expect(result.current.profile.studentId).toBe("");
  });

  it("does not use a database candidate ID as the student ID", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { candidateId: "6b03ccacb51e89885d222de0" } },
    });

    const { result } = renderHook(() => useCandidateProfile());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.profile.studentId).toBe("");
  });

  it("ignores an earlier account response after the profile request changes", async () => {
    let resolveOldProfile;
    const oldRequest = new Promise((resolve) => {
      resolveOldProfile = resolve;
    });
    const fetchOldProfile = vi.fn(() => oldRequest);
    const fetchNewProfile = vi.fn().mockResolvedValue({
      success: true,
      data: { data: { firstName: "Bina", studentId: "STUDENT-B" } },
    });

    const { result, rerender } = renderHook(
      ({ fetchProfile }) => useCandidateProfile({ fetchProfile }),
      { initialProps: { fetchProfile: fetchOldProfile } },
    );

    rerender({ fetchProfile: fetchNewProfile });
    await waitFor(() => expect(result.current.profile.firstName).toBe("Bina"));

    await act(async () => {
      resolveOldProfile({
        success: true,
        data: { data: { firstName: "Asha", studentId: "STUDENT-A" } },
      });
    });

    expect(result.current.profile).toMatchObject({
      firstName: "Bina",
      studentId: "STUDENT-B",
    });
  });

  it("falls back to linked userId email when candidate profile email is empty", async () => {
    servicesMock.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { firstName: "Ravi", email: "", userId: { email: "ravi@example.com" } } },
    });

    const { result } = renderHook(() => useCandidateProfile());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.profile.email).toBe("ravi@example.com");
  });
});
