import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  getTickets: vi.fn(),
  updateStatus: vi.fn(),
  exportToCsv: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../services/admin/career-support-tickets", () => ({
  getCareerSupportTickets: mocks.getTickets,
  updateCareerSupportTicketStatus: mocks.updateStatus,
}));
vi.mock("react-hot-toast", () => ({
  default: { success: mocks.toastSuccess, error: mocks.toastError },
}));
vi.mock("../../../../components/admin/common", async (importOriginal) => ({
  ...(await importOriginal()),
  exportToCsv: mocks.exportToCsv,
}));

import CareerSupportTickets from "../CareerSupportTickets";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const ticket = (over = {}) => ({
  id: "t1",
  ticketId: "HS-2026-4507",
  studentName: "Asha Rao",
  studentId: "HS004011",
  uniqueId: "6b02d76841d84df9563e91ac",
  mobile: "9876543210",
  email: "asha@example.com",
  availability: "10 AM–12 PM",
  subject: "Need help with my resume",
  lookingFor: "Both",
  lookingForRole: "Frontend Developer",
  passingYear: "2026",
  currentState: "Madhya Pradesh",
  currentCity: "Indore",
  birthplaceState: "Rajasthan",
  collegeState: "—",
  degree: "B.Tech",
  status: "Pending",
  submittedOn: "02 Dec 2026",
  raisedAt: "2026-12-02T08:30:00.000Z",
  completedAt: null,
  description: "Please review it.",
  ...over,
});

const stats = (over = {}) => ({ totalTickets: 2, today: 1, thisMonth: 2, thisYear: 2, closed: 1, pending: 1, ...over });

const two = () => [
  ticket(),
  ticket({
    id: "t2",
    ticketId: "HS-2026-1111",
    studentName: "Vikram Nair",
    email: "vikram@example.com",
    subject: "Interview preparation",
    availability: "2 PM–4 PM",
    lookingFor: "Job",
    degree: "MBA",
    passingYear: "2025",
    currentState: "Kerala",
    status: "Closed",
  }),
];

const reply = (tickets, over = {}) => ({
  success: true,
  data: { data: { tickets, stats: stats({ totalTickets: tickets.length, ...over }) } },
});

const renderPage = async () => {
  render(<CareerSupportTickets />);
  await waitFor(() => expect(screen.queryByText(/loading career support tickets/i)).not.toBeInTheDocument());
};

describe("admin Career Support Tickets page", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    mocks.getTickets.mockResolvedValue(reply(two()));
  });

  afterEach(cleanup);

  it("shows a loading message first, then the real tickets", async () => {
    render(<CareerSupportTickets />);
    expect(screen.getByText(/loading career support tickets/i)).toBeInTheDocument();

    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("Vikram Nair")).toBeInTheDocument();
    expect(screen.getByText("TICKET ID")).toBeInTheDocument();
    expect(screen.getByText("HS-2026-4507")).toBeInTheDocument();
    expect(screen.getByText("HS-2026-1111")).toBeInTheDocument();
    expect(screen.getByText("Need help with my resume")).toBeInTheDocument();
    expect(screen.getByText("STUDENT ID")).toBeInTheDocument();
    expect(screen.getByText("Asha Rao").closest("tr").children[3]).toHaveTextContent("HS004011");
    expect(screen.queryByText("6b02d76841d84df9563e91ac")).not.toBeInTheDocument();
    expect(mocks.getTickets).toHaveBeenCalledTimes(1);
  });

  it("shows a dash when a ticket has no student ID", async () => {
    mocks.getTickets.mockResolvedValue(reply([ticket({ studentId: undefined })]));

    await renderPage();

    expect(screen.getByText("STUDENT ID")).toBeInTheDocument();
    expect(screen.getByText("Asha Rao").closest("tr").children[3]).toHaveTextContent("—");
    expect(screen.queryByText("6b02d76841d84df9563e91ac")).not.toBeInTheDocument();
  });

  it("never shows the old sample students or sample totals", async () => {
    await renderPage();

    for (const sample of ["Aarav Sharma", "Priya Verma", "Rohan Patel", "Sneha Kulkarni", "486", "312", "174"]) {
      expect(screen.queryByText(sample)).not.toBeInTheDocument();
    }
  });

  it("shows the totals the server worked out", async () => {
    mocks.getTickets.mockResolvedValue(
      reply(two(), { totalTickets: 7, today: 3, thisMonth: 5, thisYear: 7, closed: 4, pending: 3 })
    );

    await renderPage();

    const valueOf = (label) => {
      const labelElement = screen.getAllByText(label)[0];
      return labelElement.parentElement.textContent.replace(label, "");
    };

    expect(["Total Tickets", "Today", "This Month", "This Year", "Closed", "Pending"].map(valueOf)).toEqual([
      "7", "3", "5", "7", "4", "3",
    ]);
  });

  it("shows zeros and an honest message when no ticket has been raised", async () => {
    mocks.getTickets.mockResolvedValue(reply([], { totalTickets: 0, today: 0, thisMonth: 0, thisYear: 0, closed: 0, pending: 0 }));

    await renderPage();

    expect(screen.getByText("No career support tickets have been raised yet.")).toBeInTheDocument();
    expect(screen.queryByText("486")).not.toBeInTheDocument();
    expect(screen.getAllByText("0").length).toBeGreaterThanOrEqual(6);
  });

  it("says plainly when the tickets cannot be loaded, and recovers on Try again", async () => {
    mocks.getTickets.mockResolvedValueOnce({ success: false, message: "Network Error" });

    await renderPage();
    expect(screen.getByRole("alert")).toHaveTextContent("Network Error");

    mocks.getTickets.mockResolvedValue(reply(two()));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("finds a ticket by its ticket id", async () => {
    await renderPage();

    fireEvent.change(screen.getByPlaceholderText(/search name, ticket or unique id/i), {
      target: { value: "hs-2026-1111" },
    });

    expect(screen.getByText("Vikram Nair")).toBeInTheDocument();
    expect(screen.queryByText("Asha Rao")).not.toBeInTheDocument();
  });

  it("says nothing matches when a search finds nothing, instead of claiming there are no tickets", async () => {
    await renderPage();

    fireEvent.change(screen.getByPlaceholderText(/search name, ticket or unique id/i), {
      target: { value: "zzz-no-such-ticket" },
    });

    expect(screen.getByText("No career support tickets found matching your filters.")).toBeInTheDocument();
  });

  it("narrows to closed tickets when the Closed card is clicked", async () => {
    await renderPage();

    fireEvent.click(screen.getAllByText("Closed")[0]);

    expect(screen.getByText("Vikram Nair")).toBeInTheDocument();
    expect(screen.queryByText("Asha Rao")).not.toBeInTheDocument();
  });

  it("counts the pages from the tickets that match, not from the grand total", async () => {
    const many = Array.from({ length: 14 }, (_, i) =>
      ticket({ id: `t${i}`, ticketId: `HS-2026-${2000 + i}`, studentName: `Student ${i}`, status: i === 0 ? "Closed" : "Pending" })
    );
    mocks.getTickets.mockResolvedValue(reply(many, { totalTickets: 14 }));

    await renderPage();
    expect(screen.getByText("Tickets List (14)")).toBeInTheDocument();

    fireEvent.click(screen.getAllByText("Closed")[0]);
    expect(screen.getByText("Tickets List (1)")).toBeInTheDocument();
  });

  it("closes a ticket from its details, then reloads the list from the server", async () => {
    mocks.updateStatus.mockResolvedValue({ success: true });
    await renderPage();

    fireEvent.click(screen.getByText("Asha Rao"));
    mocks.getTickets.mockResolvedValue(
      reply([ticket({ status: "Closed" }), two()[1]], { closed: 2, pending: 0 })
    );
    fireEvent.click(screen.getByRole("button", { name: "Mark as Closed" }));
    fireEvent.click(await screen.findByRole("button", { name: "Close Ticket" }));

    await waitFor(() => expect(mocks.updateStatus).toHaveBeenCalledWith("t1", "Closed"));
    await waitFor(() => expect(mocks.getTickets).toHaveBeenCalledTimes(2));
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Ticket HS-2026-4507 is now Closed");
    expect(await screen.findByRole("button", { name: "Reopen Ticket" })).toBeInTheDocument();
  });

  it("tells the admin how many sessions the student has used, and what closing does", async () => {
    mocks.getTickets.mockResolvedValue(
      reply([ticket({ sessionsTotal: 4, sessionsUsed: 1 })], { totalTickets: 1 })
    );
    await renderPage();

    fireEvent.click(screen.getByText("Asha Rao"));

    expect(screen.getByText("1 of 4")).toBeInTheDocument();
    expect(screen.getByText(/closing this ticket uses 1 session/i)).toBeInTheDocument();
  });

  it("says a reopened ticket gives its session back", async () => {
    mocks.getTickets.mockResolvedValue(
      reply([ticket({ status: "Closed", sessionsTotal: 4, sessionsUsed: 2 })], { totalTickets: 1 })
    );
    await renderPage();

    fireEvent.click(screen.getByText("Asha Rao"));

    expect(screen.getByText("2 of 4")).toBeInTheDocument();
    expect(screen.getByText(/reopening this ticket gives its session back/i)).toBeInTheDocument();
  });

  it("shows no session line when the numbers are not known", async () => {
    await renderPage();

    fireEvent.click(screen.getByText("Asha Rao"));

    expect(screen.queryByText(/sessions used/i)).not.toBeInTheDocument();
  });

  it("shows a dash, never a made-up role or date, for details a ticket does not have", async () => {
    mocks.getTickets.mockResolvedValue(
      reply([ticket({ lookingForRole: "", submittedOn: "", description: "" })], { totalTickets: 1 })
    );
    await renderPage();

    expect(screen.queryByText("Software Developer")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Asha Rao"));

    expect(screen.queryByText("Software Developer")).not.toBeInTheDocument();
    expect(screen.queryByText(/23 Nov 2026/)).not.toBeInTheDocument();
    expect(screen.queryByText(/recently completed my B.Tech/)).not.toBeInTheDocument();
  });

  it("reopens a closed ticket", async () => {
    mocks.updateStatus.mockResolvedValue({ success: true });
    await renderPage();

    fireEvent.click(screen.getByText("Vikram Nair"));
    fireEvent.click(screen.getByRole("button", { name: "Reopen Ticket" }));
    const reopenButtons = await screen.findAllByRole("button", { name: "Reopen Ticket" });
    fireEvent.click(reopenButtons[reopenButtons.length - 1]);

    await waitFor(() => expect(mocks.updateStatus).toHaveBeenCalledWith("t2", "Pending"));
  });

  it("tells the admin why a ticket could not be changed, and does not reload as if it had", async () => {
    mocks.updateStatus.mockResolvedValue({
      success: false,
      message: "This student already has another open ticket. Close it first.",
    });
    await renderPage();

    fireEvent.click(screen.getByText("Vikram Nair"));
    fireEvent.click(screen.getByRole("button", { name: "Reopen Ticket" }));
    const reopenButtons2 = await screen.findAllByRole("button", { name: "Reopen Ticket" });
    fireEvent.click(reopenButtons2[reopenButtons2.length - 1]);

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("This student already has another open ticket. Close it first.")
    );
    expect(mocks.getTickets).toHaveBeenCalledTimes(1);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it("exports exactly the tickets that match, with their ticket ids", async () => {
    await renderPage();
    fireEvent.change(screen.getByPlaceholderText(/search name, ticket or unique id/i), {
      target: { value: "asha" },
    });

    fireEvent.click(screen.getAllByRole("button", { name: /export tickets/i })[0]);

    expect(mocks.exportToCsv).toHaveBeenCalledTimes(1);
    const [fileName, headers, rows] = mocks.exportToCsv.mock.calls[0];
    expect(fileName).toBe("career_support_tickets");
    expect(headers).toContain("Ticket ID");
    const studentIdColumn = headers.indexOf("Student ID");
    expect(studentIdColumn).toBeGreaterThanOrEqual(0);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain("HS-2026-4507");
    expect(rows[0]).toContain("Asha Rao");
    expect(rows[0][studentIdColumn]).toBe("HS004011");
  });

  it("reloads when the refresh button is pressed", async () => {
    await renderPage();
    expect(mocks.getTickets).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Refresh tickets" }));

    await waitFor(() => expect(mocks.getTickets).toHaveBeenCalledTimes(2));
  });

  it("picks up new tickets when the tab becomes visible again", async () => {
    await renderPage();

    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() => expect(mocks.getTickets).toHaveBeenCalledTimes(2));
  });

  it("offers filter choices taken from the tickets, not a fixed list", async () => {
    await renderPage();

    const optionsOf = (placeholder) =>
      Array.from(screen.getByText(placeholder).closest("select").querySelectorAll("option")).map((o) => o.textContent);

    expect(optionsOf("All Passing Years")).toEqual(["All Passing Years", "2026", "2025"]);
    expect(optionsOf("All Degrees")).toEqual(["All Degrees", "B.Tech", "MBA"]);
    expect(optionsOf("All Looking For")).toEqual(["All Looking For", "Both", "Job"]);
    // The slot a student actually saved (no spaces around the dash) is a choice, so filtering by it works.
    expect(optionsOf("All Availability Slots")).toContain("10 AM–12 PM");
    expect(optionsOf("All States")).toEqual(["All States", "Kerala", "Madhya Pradesh", "Rajasthan"]);
  });

  it("filters by an availability slot exactly as students saved it", async () => {
    await renderPage();

    const select = screen.getByText("All Availability Slots").closest("select");
    fireEvent.change(select, { target: { value: "2 PM–4 PM" } });

    expect(screen.getByText("Vikram Nair")).toBeInTheDocument();
    expect(screen.queryByText("Asha Rao")).not.toBeInTheDocument();
  });

  it("displays each ticket's studentId, birthplaceState, and collegeState in the table, modal, and filter, or a dash when missing", async () => {
    mocks.getTickets.mockResolvedValue(
      reply([
        ticket({
          studentName: "Asha Rao",
          studentId: "HS004011",
          currentState: "Madhya Pradesh",
          birthplaceState: "Rajasthan",
          collegeState: "Karnataka",
        }),
        ticket({
          id: "t2",
          ticketId: "HS-2026-1111",
          studentName: "Vikram Nair",
          studentId: "HS009022",
          currentState: "Kerala",
          birthplaceState: "Andhra Pradesh",
          collegeState: "Tamil Nadu",
        }),
        ticket({
          id: "t3",
          ticketId: "HS-2026-2222",
          studentName: "Neha Null",
          studentId: null,
          uniqueId: null,
          currentState: "Maharashtra",
          birthplaceState: null,
          collegeState: null,
        }),
        ticket({
          id: "t4",
          ticketId: "HS-2026-3333",
          studentName: "Ritu Empty",
          studentId: undefined,
          uniqueId: undefined,
          currentState: "Goa",
          birthplaceState: undefined,
          collegeState: undefined,
        }),
      ])
    );

    await renderPage();

    const headers = Array.from(document.querySelectorAll("thead th")).map((th) => th.textContent.trim());
    const studentIdCol = headers.indexOf("STUDENT ID");
    const currentCol = headers.indexOf("CURRENT STATE");
    const birthplaceCol = headers.indexOf("BIRTHPLACE STATE");
    const collegeCol = headers.indexOf("COLLEGE STATE");
    expect(studentIdCol).toBeGreaterThanOrEqual(0);
    expect(currentCol).toBeGreaterThanOrEqual(0);
    expect(birthplaceCol).toBeGreaterThanOrEqual(0);
    expect(collegeCol).toBeGreaterThanOrEqual(0);

    const cellFor = (name, col) => screen.getByText(name).closest("tr").children[col];

    expect(cellFor("Asha Rao", studentIdCol)).toHaveTextContent("HS004011");
    expect(cellFor("Asha Rao", currentCol)).toHaveTextContent("Madhya Pradesh");
    expect(cellFor("Asha Rao", birthplaceCol)).toHaveTextContent("Rajasthan");
    expect(cellFor("Asha Rao", collegeCol)).toHaveTextContent("Karnataka");

    expect(cellFor("Vikram Nair", studentIdCol)).toHaveTextContent("HS009022");
    expect(cellFor("Vikram Nair", currentCol)).toHaveTextContent("Kerala");
    expect(cellFor("Vikram Nair", birthplaceCol)).toHaveTextContent("Andhra Pradesh");
    expect(cellFor("Vikram Nair", collegeCol)).toHaveTextContent("Tamil Nadu");

    for (const missingName of ["Neha Null", "Ritu Empty"]) {
      expect(cellFor(missingName, studentIdCol)).toHaveTextContent("—");
      expect(cellFor(missingName, birthplaceCol)).toHaveTextContent("—");
      expect(cellFor(missingName, collegeCol)).toHaveTextContent("—");
    }

    fireEvent.click(screen.getAllByRole("button", { name: /^view$/i })[1]);
    expect(await screen.findByText("Career Support Ticket — Vikram Nair")).toBeInTheDocument();
    expect(screen.getByText("Unique ID").parentElement).toHaveTextContent("HS009022");
    expect(screen.getByText("Birthplace State").parentElement).toHaveTextContent("Andhra Pradesh");
    expect(screen.getByText("College State").parentElement).toHaveTextContent("Tamil Nadu");
    fireEvent.click(screen.getAllByRole("button", { name: /^close$/i })[0]);

    fireEvent.change(screen.getByText("All States").closest("select"), { target: { value: "Tamil Nadu" } });
    expect(screen.getByText("Vikram Nair")).toBeInTheDocument();
    expect(screen.queryByText("Asha Rao")).not.toBeInTheDocument();
  });
});
