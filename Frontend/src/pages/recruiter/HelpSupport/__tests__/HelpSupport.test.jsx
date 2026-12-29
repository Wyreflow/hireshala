import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import HelpSupport from "../HelpSupport";
import * as ticketsApi from "../../../../services/candidate/recruiter-support-tickets";

vi.mock("../../../../services/candidate/recruiter-support-tickets", () => ({
  getTickets: vi.fn(),
  createTicket: vi.fn(),
}));

describe("Recruiter HelpSupport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });

  it("wraps long unbroken ticket descriptions and preserves newlines inside View modal", async () => {
    const longDescription = `Line 1\n${"m".repeat(320)}`;
    const longSubject = `Subject_${"s".repeat(120)}`;

    ticketsApi.getTickets.mockResolvedValue({
      success: true,
      data: {
        data: {
          tickets: [
            {
              _id: "t1",
              ticketNumber: "TKT-554464-589",
              subject: longSubject,
              category: "CANDIDATE_SCREENING",
              status: "OPEN",
              description: longDescription,
              createdAt: "2026-12-29T10:00:00.000Z",
            },
          ],
        },
      },
    });

    render(<HelpSupport />);

    await waitFor(() => {
      expect(screen.getByText("TKT-554464-589")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "View" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeTruthy();

    const descEl = screen.getByText(/mmmmmm/);
    expect(descEl.className).toContain("whitespace-pre-wrap");
    expect(descEl.className).toContain("break-words");
    expect(descEl.className).toContain("[overflow-wrap:anywhere]");
    expect(descEl.className).toContain("overflow-y-auto");

    const titleEl = screen.getByRole("heading", { name: longSubject });
    expect(titleEl.className).toContain("break-words");
    expect(titleEl.className).toContain("[overflow-wrap:anywhere]");
  });

  it("opens the polished Raise New Ticket modal with Cancel and Submit controls", async () => {
    ticketsApi.getTickets.mockResolvedValue({
      success: true,
      data: { data: { tickets: [] } },
    });

    render(<HelpSupport />);

    await waitFor(() => {
      expect(ticketsApi.getTickets).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole("button", { name: /Raise New Ticket/i }));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Submit Support Request/i })).toBeTruthy();

    expect(screen.queryByLabelText("Specify Category")).toBeNull();
    fireEvent.click(screen.getByText("Select a category"));
    fireEvent.click(screen.getByText("Other"));

    const customInput = screen.getByLabelText("Specify Category");
    expect(customInput).toBeTruthy();

    fireEvent.change(customInput, { target: { value: "Billing & Invoice" } });
    fireEvent.change(screen.getByLabelText("Subject Summary"), {
      target: { value: "Invoice mismatch on plan upgrade" },
    });
    fireEvent.change(screen.getByLabelText("Detailed Issue Description"), {
      target: { value: "Please verify GST invoice number INV-2026-01." },
    });

    ticketsApi.createTicket.mockResolvedValue({
      success: true,
      data: {
        data: {
          ticketNumber: "TKT-9001",
          category: "OTHER",
          customCategory: "Billing & Invoice",
          subject: "Invoice mismatch on plan upgrade",
          description: "Please verify GST invoice number INV-2026-01.",
          createdAt: "2026-12-29T10:15:00.000Z",
        },
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /Submit Support Request/i }));

    await waitFor(() => {
      expect(ticketsApi.createTicket).toHaveBeenCalledWith({
        category: "OTHER",
        customCategory: "Billing & Invoice",
        subject: "Invoice mismatch on plan upgrade",
        description: "Please verify GST invoice number INV-2026-01.",
      });
    });

    expect(screen.getAllByText("Billing & Invoice").length).toBeGreaterThan(0);
  });
});
