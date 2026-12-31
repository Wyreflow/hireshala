import { describe, it, expect, vi, beforeEach } from "vitest";
import PrivateApi from "../../../utils/privateApi";
import {
  getPremiumOpportunities,
  updatePremiumOpportunityStatus,
} from "../premiumOpportunitiesService";

vi.mock("../../../utils/privateApi", () => ({
  default: { get: vi.fn(), patch: vi.fn() },
}));

describe("premiumOpportunitiesService", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches premium opportunities with filters and pagination", async () => {
    const payload = {
      success: true,
      data: {
        stats: { totalOpportunities: 2 },
        opportunities: [{ jobId: "j1" }],
        pagination: { page: 2, limit: 25, total: 2, totalPages: 1 },
      },
    };
    PrivateApi.get.mockResolvedValue({ data: payload });

    const result = await getPremiumOpportunities({
      search: "acme",
      type: "Job",
      status: "Active",
      page: 2,
      limit: 25,
    });

    expect(PrivateApi.get).toHaveBeenCalledWith("/admin/premium-opportunities", {
      params: { search: "acme", type: "Job", status: "Active", page: 2, limit: 25 },
      skipToast: true,
    });
    expect(result.success).toBe(true);
    expect(result.data.data.stats.totalOpportunities).toBe(2);
  });

  it("returns a structured error when the request fails", async () => {
    PrivateApi.get.mockRejectedValue(new Error("offline"));
    const result = await getPremiumOpportunities();
    expect(result.success).toBe(false);
    expect(result.message).toBe("offline");
  });

  it("updates a premium opportunity status via PATCH", async () => {
    PrivateApi.patch.mockResolvedValue({
      data: { success: true, data: { id: "j1", status: "Inactive" } },
    });

    const result = await updatePremiumOpportunityStatus("Job", "j1", "Inactive");
    expect(PrivateApi.patch).toHaveBeenCalledWith(
      "/admin/premium-opportunities/job/j1/status",
      { status: "Inactive" },
      { skipToast: true }
    );
    expect(result.success).toBe(true);
    expect(result.data.data.status).toBe("Inactive");
  });
});
