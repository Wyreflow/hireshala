import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

vi.mock("../services/recruiter/recruiter-profile", () => ({
  getRecruiterQuota: vi.fn(),
  getRecruiterPlans: vi.fn(),
}));

import { getRecruiterQuota, getRecruiterPlans } from "../services/recruiter/recruiter-profile";
import usePostingQuota from "../hooks/usePostingQuota";

describe("usePostingQuota hook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches quota and plans successfully", async () => {
    getRecruiterQuota.mockResolvedValue({
      success: true,
      data: {
        data: {
          total: 5,
          used: 2,
          remaining: 3,
          appsPerPost: 50,
          paidPrice: 2999,
          premiumPrice: 4999,
        },
      },
    });

    getRecruiterPlans.mockResolvedValue({
      success: true,
      data: {
        plans: [
          { type: "per_post", price: 2999 },
          { type: "premium", price: 4999, applicationsPerPost: 500 },
        ],
      },
    });

    const { result } = renderHook(() => usePostingQuota());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.total).toBe(5);
    expect(result.current.used).toBe(2);
    expect(result.current.remaining).toBe(3);
    expect(result.current.paidPrice).toBe("₹2,999");
    expect(result.current.premiumPrice).toBe("₹4,999");
    expect(result.current.error).toBe(false);
  });

  it("formats string prices with currency symbol properly", async () => {
    getRecruiterQuota.mockResolvedValue({
      success: true,
      data: {
        data: {
          total: 10,
          used: 1,
          remaining: 9,
          appsPerPost: 100,
          paidPrice: "₹1,999",
          premiumPrice: "₹3,999",
        },
      },
    });
    getRecruiterPlans.mockResolvedValue({ success: false });

    const { result } = renderHook(() => usePostingQuota());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.paidPrice).toBe("₹1,999");
    expect(result.current.premiumPrice).toBe("₹3,999");
  });

  it("handles error response", async () => {
    getRecruiterQuota.mockRejectedValue(new Error("Network Error"));
    getRecruiterPlans.mockRejectedValue(new Error("Network Error"));

    const { result } = renderHook(() => usePostingQuota());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(true);
  });
});
