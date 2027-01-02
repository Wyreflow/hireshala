import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }));
vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("../services/candidate/careerGuidanceApi", () => ({
  getCareerDashboardData: vi.fn(),
  createSupportTicket: vi.fn(),
}));
vi.mock("../components/admin/common/CommonPagination", () => ({
  default: ({ currentPage, totalPages, onPageChange, onRowsPerPageChange }) => (
    <div>
      <span data-testid="pagination">{currentPage}/{totalPages}</span>
      <button onClick={() => onPageChange(currentPage + 1)}>Next page</button>
      <button onClick={() => onRowsPerPageChange(3)}>Show three rows</button>
    </div>
  ),
}));

import CareerSupportDashboard from "../pages/Candidate/CareerGuidance/CareerSupportDashboard";
import BookingTimeline from "../pages/Candidate/CareerGuidance/BookingTimeline";
import toast from "react-hot-toast";
import {
  createSupportTicket,
  getCareerDashboardData,
} from "../services/candidate/careerGuidanceApi";

const success = (data) => ({ success: true, data: { data } });
const makeHistory = (count) => Array.from({ length: count }, (_, index) => ({
  id: `session-${index + 1}`,
  ticketId: `HS-2026-${String(index + 1).padStart(4, "0")}`,
  date: `2026-01-${String(index + 1).padStart(2, "0")}`,
  time: "2 PM",
  topic: `Session topic ${index + 1}`,
  status: "Completed",
}));
const activePlan = {
  enrollmentId: "SE-2026-01",
  isActive: true,
  type: "Three Months",
  amount: "₹899",
  enrollmentDate: "2026-01-01",
  expiryDate: "2026-04-01",
  totalSessions: 6,
};

describe("CareerSupportDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    getCareerDashboardData.mockResolvedValue(success({
      plan: activePlan,
      sessionHistory: [],
      activeTicket: null,
    }));
  });

  it("shows loading errors and retries the dashboard request", async () => {
    getCareerDashboardData
      .mockResolvedValueOnce({ success: false, message: "Dashboard unavailable" })
      .mockResolvedValueOnce(success({ plan: activePlan, sessionHistory: [], activeTicket: null }));
    render(<CareerSupportDashboard />);

    expect(screen.getByText(/Loading your Career Support plan/i)).toBeInTheDocument();
    expect(await screen.findByText("Dashboard unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Plan Details")).toBeInTheDocument();
  });

  it("offers a route to available plans when the account has no plan", async () => {
    getCareerDashboardData.mockResolvedValue(success({ plan: null }));
    render(<CareerSupportDashboard />);

    fireEvent.click(await screen.findByRole("button", { name: "View plans" }));
    expect(mockNavigate).toHaveBeenCalledWith("/student/career-support");
  });

  it("keeps the BookingTimeline entry point connected to the dashboard", async () => {
    render(<BookingTimeline />);
    expect(await screen.findByText("Plan Details")).toBeInTheDocument();
  });

  it("shows plan usage, paginates history, validates and creates a ticket", async () => {
    getCareerDashboardData.mockResolvedValue(success({
      plan: { ...activePlan, totalSessions: 12 },
      sessionHistory: makeHistory(6),
      activeTicket: null,
    }));
    createSupportTicket.mockResolvedValue(success({
      ticketId: "ticket-123",
      topic: "Resume help",
      status: "Open",
      raisedDate: "2026-02-01",
      availability: "2 PM–4 PM",
      summary: "Review my resume",
    }));
    render(<CareerSupportDashboard />);

    expect(await screen.findByText("Plan Details")).toBeInTheDocument();
    expect(screen.getByText("Enrollment ID")).toBeInTheDocument();
    expect(screen.getByText("SE-2026-01")).toBeInTheDocument();
    expect(screen.getByText("50% used")).toBeInTheDocument();
    expect(screen.getByText("Ticket ID: HS-2026-0001")).toBeInTheDocument();
    expect(screen.getByText("Session topic 1")).toBeInTheDocument();
    expect(screen.queryByText("Session topic 6")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Session topic 6")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show three rows" }));
    expect(screen.getByTestId("pagination")).toHaveTextContent("1/2");

    fireEvent.click(screen.getByRole("button", { name: "Raise a Ticket" }));
    fireEvent.change(screen.getByPlaceholderText("What do you need help with?"), {
      target: { value: " " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit Ticket" }));
    expect(toast.error).toHaveBeenCalledWith("Enter a subject and select your availability.");

    fireEvent.change(screen.getByPlaceholderText("What do you need help with?"), {
      target: { value: " Resume help " },
    });
    fireEvent.change(screen.getByPlaceholderText("Briefly describe your request..."), {
      target: { value: " Review my resume " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit Ticket" }));
    await waitFor(() => expect(createSupportTicket).toHaveBeenCalledWith({
      topic: "Resume help",
      availability: "2 PM–4 PM",
      summary: "Review my resume",
    }));
    expect(await screen.findByText("Ticket ID: ticket-123")).toBeInTheDocument();
  });

  it("limits ticket subject and summary input and shows live character counts", async () => {
    render(<CareerSupportDashboard />);

    fireEvent.click(await screen.findByRole("button", { name: "Raise a Ticket" }));
    const subject = screen.getByLabelText("Subject");
    const summary = screen.getByLabelText("Summary");

    expect(subject).toHaveAttribute("maxLength", "120");
    expect(summary).toHaveAttribute("maxLength", "500");
    expect(screen.getByText("0 / 120")).toBeInTheDocument();
    expect(screen.getByText("0 / 500")).toBeInTheDocument();

    fireEvent.change(subject, { target: { value: "s".repeat(121) } });
    fireEvent.change(summary, { target: { value: "d".repeat(501) } });

    expect(subject).toHaveValue("s".repeat(120));
    expect(summary).toHaveValue("d".repeat(500));
    expect(screen.getByText("120 / 120")).toBeInTheDocument();
    expect(screen.getByText("500 / 500")).toBeInTheDocument();
  });

  it("shows active ticket details without a completion action", async () => {
    getCareerDashboardData.mockResolvedValue(success({
      plan: activePlan,
      sessionHistory: [],
      activeTicket: {
        ticketId: "ticket-456",
        topic: "Interview preparation",
        status: "Open",
        raisedDate: "2026-02-01",
        availability: "4 PM–6 PM",
        summary: "Practice questions",
      },
    }));
    render(<CareerSupportDashboard />);

    expect(await screen.findByText("Ticket ID: ticket-456")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark as completed/i })).not.toBeInTheDocument();
  });

  it("reports ticket creation failures", async () => {
    getCareerDashboardData.mockResolvedValue(success({
      plan: activePlan,
      sessionHistory: [],
      activeTicket: null,
    }));
    createSupportTicket
      .mockResolvedValueOnce({ success: false, message: "Ticket service failed" })
      .mockResolvedValueOnce(success({}));
    const firstRender = render(<CareerSupportDashboard />);

    fireEvent.click(await screen.findByRole("button", { name: "Raise a Ticket" }));
    fireEvent.change(screen.getByPlaceholderText("What do you need help with?"), {
      target: { value: "Resume help" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit Ticket" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Ticket service failed"));

    fireEvent.click(screen.getByRole("button", { name: "Submit Ticket" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      "The server did not return the created support ticket.",
    ));

    firstRender.unmount();
  });

  it("disables ticket creation when the plan has expired or sessions are exhausted", async () => {
    getCareerDashboardData.mockResolvedValue(success({
      plan: { ...activePlan, isActive: false, totalSessions: 1 },
      sessionHistory: makeHistory(1),
      activeTicket: null,
    }));
    render(<CareerSupportDashboard />);
    expect(await screen.findByText("Plan expired")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Raise a Ticket" })).not.toBeInTheDocument();
  });

  it("shows exhausted sessions for an active plan", async () => {
    getCareerDashboardData.mockResolvedValue(success({
      plan: { ...activePlan, totalSessions: 1 },
      sessionHistory: makeHistory(1),
      activeTicket: null,
    }));
    render(<CareerSupportDashboard />);
    expect(await screen.findByText("Plan sessions used")).toBeInTheDocument();
  });

  it("re-exports CareerSupportDashboard via BookingTimeline", () => {
    expect(BookingTimeline).toBe(CareerSupportDashboard);
  });
});
