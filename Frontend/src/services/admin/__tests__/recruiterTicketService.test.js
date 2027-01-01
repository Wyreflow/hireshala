import { describe, it, expect, vi, beforeEach } from "vitest";
import PrivateApi from "../../../utils/privateApi";
import {
  fetchRecruiterEnquiryTickets,
  fetchRecruiterTicketStats,
  getRecruiterTicketById,
  updateTicketStatus,
} from "../recruiterTicketService";

vi.mock("../../../utils/privateApi", () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

describe("recruiterTicketService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("fetchRecruiterEnquiryTickets", () => {
    it("fetches tickets successfully", async () => {
      const mockTickets = { data: [{ _id: "t1", subject: "Help" }], total: 1 };
      PrivateApi.get.mockResolvedValueOnce({ data: mockTickets });

      const res = await fetchRecruiterEnquiryTickets({ page: 1, limit: 10 });
      expect(res.success).toBe(true);
      expect(res.data).toEqual(mockTickets);
      expect(PrivateApi.get).toHaveBeenCalledWith("/admin/support/tickets", {
        params: { page: 1, limit: 10 },
        skipToast: true,
      });
    });

    it("handles failure when fetching tickets", async () => {
      PrivateApi.get.mockRejectedValueOnce(new Error("Network Error"));

      const res = await fetchRecruiterEnquiryTickets();
      expect(res.success).toBe(false);
      expect(res.message).toBe("Network Error");
    });
  });

  describe("fetchRecruiterTicketStats", () => {
    it("fetches stats successfully", async () => {
      const mockStats = { total: 10, open: 3, pending: 2, resolved: 5 };
      PrivateApi.get.mockResolvedValueOnce({ data: mockStats });

      const res = await fetchRecruiterTicketStats();
      expect(res.success).toBe(true);
      expect(res.data).toEqual(mockStats);
      expect(PrivateApi.get).toHaveBeenCalledWith("/admin/support/stats", {
        skipToast: true,
      });
    });

    it("handles failure when fetching stats", async () => {
      PrivateApi.get.mockRejectedValueOnce(new Error("Server error"));

      const res = await fetchRecruiterTicketStats();
      expect(res.success).toBe(false);
    });
  });

  describe("getRecruiterTicketById", () => {
    it("fetches a single ticket successfully", async () => {
      const mockTicket = { _id: "t123", subject: "Issue" };
      PrivateApi.get.mockResolvedValueOnce({ data: mockTicket });

      const res = await getRecruiterTicketById("t123");
      expect(res.success).toBe(true);
      expect(res.data).toEqual(mockTicket);
      expect(PrivateApi.get).toHaveBeenCalledWith("/admin/support/tickets/t123", {
        skipToast: true,
      });
    });

    it("handles failure for ticket fetch", async () => {
      PrivateApi.get.mockRejectedValueOnce(new Error("Not found"));

      const res = await getRecruiterTicketById("invalid");
      expect(res.success).toBe(false);
    });
  });

  describe("updateTicketStatus", () => {
    it("updates ticket status successfully", async () => {
      const mockResponse = { success: true };
      PrivateApi.patch.mockResolvedValueOnce({ data: mockResponse });

      const res = await updateTicketStatus("t123", "RESOLVED");
      expect(res.success).toBe(true);
      expect(PrivateApi.patch).toHaveBeenCalledWith(
        "/admin/support/tickets/t123/status",
        { status: "RESOLVED" },
        { skipToast: true }
      );
    });

    it("handles failure on status update", async () => {
      PrivateApi.patch.mockRejectedValueOnce(new Error("Update failed"));

      const res = await updateTicketStatus("t123", "RESOLVED");
      expect(res.success).toBe(false);
    });
  });
});
