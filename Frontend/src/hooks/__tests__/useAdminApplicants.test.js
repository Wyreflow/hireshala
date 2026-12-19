import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import useAdminApplicants from "../useAdminApplicants";

describe("useAdminApplicants candidateId normalization", () => {
  it("resolves candidateId from candidate references before falling back to application id", async () => {
    const cases = [
      [{ id: "app-1", studentId: "stu-1", education: "B.Tech CSE" }, "stu-1", "B.Tech CSE"],
      [{ id: "app-2", candidate: { _id: "cand-2", userId: "u-2" } }, "cand-2", undefined],
      [{ id: "app-3", userId: { _id: "user-3" } }, "user-3", undefined],
      [{ id: "app-4", uniqueId: "HS999999" }, "HS999999", undefined],
      [{ id: "app-5", candidateId: "cand-5", studentId: "stu-5" }, "cand-5", undefined],
    ];

    for (const [rawApplicant, expectedCandidateId, expectedDegree] of cases) {
      const fetcher = vi.fn().mockResolvedValue({
        success: true,
        data: { data: { applicants: [rawApplicant], summary: { total: 1 } } },
      });

      const { result } = renderHook(() =>
        useAdminApplicants({ isOpen: true, id: "job-1", fetcher })
      );

      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.applicants[0].candidateId).toBe(expectedCandidateId);
      expect(result.current.applicants[0].degree).toBe(expectedDegree);
    }
  });
});
