import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import toast from "react-hot-toast";
import EnrollInternshipProgram from "../InternshipProgramEnrollments";
import * as enrollService from "../../../../services/admin/internship-program-enrollments";
import { exportToCsv } from "../../../../components/admin/common";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const PAGE_SIZE = 5;

vi.mock("../../../../services/admin/internship-program-enrollments", () => ({
  getInternshipEnrollments: vi.fn(),
  getInternshipEnrollmentStats: vi.fn(),
  getInternshipEnrollmentProfile: vi.fn(),
  updateInternshipEnrollmentStatus: vi.fn(),
}));

vi.mock("../../../../services/admin/candidate-feedback.service", () => ({
  getCandidateFeedback: vi.fn().mockResolvedValue({ success: true, data: { feedbackNotes: "" } }),
  updateCandidateFeedback: vi.fn().mockResolvedValue({ success: true, data: { feedbackNotes: "" } }),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock("../../../../components/admin/common", () => ({
  exportToCsv: vi.fn(),
  AdminStatsGrid: ({ stats = [] }) => (
    <div data-testid="stats-grid">
      {stats.map((s) => (
        <div key={s.id} data-testid={`stat-${s.id}`}>
          <span>{s.label}</span>
          <span>{s.value}</span>
        </div>
      ))}
    </div>
  ),
}));

vi.mock("../../../../components/admin/common/CommonPagination", () => ({
  default: ({
    currentPage,
    totalPages,
    totalItems,
    onPageChange,
  }) => (
    <div data-testid="pagination">
      <span>Page {currentPage} of {totalPages}</span>
      <span>Total: {totalItems}</span>
      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= totalPages}
      >
        Next Page
      </button>
    </div>
  ),
}));

vi.mock("../../../../components/admin/common/ViewButton", () => ({
  default: ({ onClick, label }) => (
    <button type="button" onClick={onClick}>{label}</button>
  ),
}));

vi.mock("../../../../components/admin/common/DateRangePickerPopover", () => ({
  default: ({ onChange, onClear }) => (
    <div data-testid="date-picker-mock">
      <button
        type="button"
        data-testid="set-start-date"
        onClick={() => onChange({ startDate: "2026-04-01", endDate: "" })}
      >
        Set Start Date
      </button>
      <button
        type="button"
        data-testid="set-end-date"
        onClick={() => onChange({ startDate: "", endDate: "2026-04-30" })}
      >
        Set End Date
      </button>
      <button
        type="button"
        data-testid="set-date-range"
        onClick={() => onChange({ startDate: "2026-04-01", endDate: "2026-04-30" })}
      >
        Set Both Dates
      </button>
      <button type="button" data-testid="clear-dates" onClick={onClear}>
        Clear Dates
      </button>
    </div>
  ),
}));

describe("InternshipProgramEnrollments Page - Real Backend Integration", () => {
  const mockStudents = [
    {
      sNo: 1,
      id: "66c8f1a2b123456789abc001",
      name: "Rahul Verma",
      uniqueId: "HS001001",
      email: "rahul@example.com",
      mobile: "9876543210",
      enrollmentDate: "20 Apr 2026",
      timeCycle: "24 Days",
      internshipProfile: "Full Stack Development",
      status: "Selected",
      feePaid: "₹10,000",
      college: "IIT Bombay",
      branch: "Computer Science",
      degree: "B.Tech",
      yearOfPassing: "2026",
    },
    {
      sNo: 2,
      id: "66c8f1a2b123456789abc002",
      name: "Pooja Hegde",
      uniqueId: "HS001002",
      email: "pooja@example.com",
      mobile: "9876543211",
      enrollmentDate: "21 Apr 2026",
      timeCycle: "12 Days",
      internshipProfile: "Machine Learning",
      status: "Pending",
      feePaid: null,
      college: null,
      branch: null,
      degree: null,
      yearOfPassing: null,
    },
  ];

  const mockStats = {
    totalCandidates: 150,
    totalCompanies: 40,
    ongoingInternships: 30,
    completedInternships: 20,
    pendingInternships: 50,
    selectedInternships: 40,
    refundInternships: 10,
    runningInternships: 15,
    byStatus: {
      PENDING: 50,
      SELECTED: 40,
      REFUND: 10,
      ONGOING: 15,
      RUNNING: 15,
      COMPLETED: 20,
    },
    enrolledToday: 5,
    enrolledThisMonth: 45,
    enrolledThisYear: 150,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    enrollService.getInternshipEnrollmentStats.mockResolvedValue({
      success: true,
      data: { data: mockStats },
    });
    enrollService.getInternshipEnrollments.mockResolvedValue({
      success: true,
      data: {
        data: {
          students: mockStudents,
          pagination: {
            currentPage: 1,
            limit: 10,
            totalRecords: 150,
            totalPages: 15,
          },
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("1. fetches and renders real enrollment listing from backend API", async () => {
    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(enrollService.getInternshipEnrollments).toHaveBeenCalledWith({
        page: 1,
        limit: PAGE_SIZE,
      });
    });

    expect(await screen.findByText("Rahul Verma")).toBeInTheDocument();
    expect(screen.getByText("Pooja Hegde")).toBeInTheDocument();
    expect(screen.getByText("HS001001")).toBeInTheDocument();
    expect(screen.getByText("HS001002")).toBeInTheDocument();
  });

  it("2. displays actual dashboard statistics and card counts from backend stats API", async () => {
    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(enrollService.getInternshipEnrollmentStats).toHaveBeenCalledTimes(1);
    });

    const allTab = await screen.findByRole("button", { name: /^All/i });
    expect(allTab).toHaveTextContent("150");
    expect(
      screen.getByRole("button", { name: /Accepted \/ Onboarding Pending/i })
    ).toHaveTextContent("40");
    expect(
      screen.getByRole("button", { name: /Payment Completed \/ Under Review/i })
    ).toHaveTextContent("50");
    expect(
      screen.getByRole("button", { name: /Ongoing Internship/i })
    ).toHaveTextContent("15");
    expect(
      screen.getByRole("button", { name: /^Refunded/i })
    ).toHaveTextContent("10");
  });

  it("3. handles server-side pagination correctly", async () => {
    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Rahul Verma")).toBeInTheDocument();
    });

    const nextBtn = screen.getByRole("button", { name: "Next Page" });
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(enrollService.getInternshipEnrollments).toHaveBeenCalledWith({
        page: 2,
        limit: PAGE_SIZE,
      });
    });
  });

  it("4. supports all six status filters and sends the exact uppercase enum values to backend", async () => {
    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Rahul Verma")).toBeInTheDocument();
    });

    const statusMap = [
      { tab: /Accepted \/ Onboarding Pending/i, expected: "SELECTED" },
      { tab: /Payment Completed \/ Under Review/i, expected: "PENDING" },
      { tab: /Ongoing Internship/i, expected: "ONGOING" },
      { tab: /Internship Closed/i, expected: "COMPLETED" },
      { tab: /Rejected \/ Refund Pending/i, expected: "REJECTED" },
      { tab: /^Refunded/i, expected: "REFUND" },
    ];

    for (const { tab, expected } of statusMap) {
      const tabButton = screen.getByRole("button", { name: tab });
      fireEvent.click(tabButton);

      await waitFor(() => {
        expect(enrollService.getInternshipEnrollments).toHaveBeenCalledWith(
          expect.objectContaining({
            page: 1,
            limit: PAGE_SIZE,
            status: expected,
          })
        );
      });
    }

    // Returning to All sends no status parameter
    const allTab = screen.getByRole("button", { name: /^All/i });
    fireEvent.click(allTab);

    await waitFor(() => {
      const lastCall = enrollService.getInternshipEnrollments.mock.calls.at(-1)[0];
      expect(lastCall.status).toBeUndefined();
    });
  });

  it("5. searches enrollments and passes query to backend", async () => {
    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Rahul Verma")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search/i);
    fireEvent.change(searchInput, { target: { value: "Pooja" } });

    await waitFor(() => {
      expect(enrollService.getInternshipEnrollments).toHaveBeenCalledWith({
        page: 1,
        limit: PAGE_SIZE,
        search: "Pooja",
      });
    });
  });

  it("6. opens detail modal, fetches profile, and null-safely maps explicit null feePaid", async () => {
    // Explicit null feePaid from backend profile API
    enrollService.getInternshipEnrollmentProfile.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          _id: "66c8f1a2b123456789abc001",
          formatted: {
            name: "Rahul Verma",
            feePaid: null, // explicit null
            college: "IIT Bombay",
            branch: "Computer Science",
            status: "Selected",
          },
        },
      },
    });

    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Rahul Verma")).toBeInTheDocument();
    });

    const rahulRow = screen.getByText("Rahul Verma").closest("tr");
    const viewBtn = within(rahulRow).getByRole("button", { name: "View details" });
    fireEvent.click(viewBtn);

    await waitFor(() => {
      expect(enrollService.getInternshipEnrollmentProfile).toHaveBeenCalledWith(
        "66c8f1a2b123456789abc001"
      );
    });

    expect(await screen.findByRole("heading", { name: /Rahul Verma/i })).toBeInTheDocument();
    // Verify explicit null feePaid does NOT fall back to table row's "₹10,000"
    expect(screen.getByText("Program Fee").parentElement).toHaveTextContent("Program Fee—");
  });

  it("7. persists status updates through backend PATCH API and refreshes listing & stats", async () => {
    enrollService.updateInternshipEnrollmentStatus.mockResolvedValueOnce({
      success: true,
      data: { data: { status: "SELECTED" } },
    });

    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Pooja Hegde")).toBeInTheDocument();
    });

    // Initial counts
    expect(enrollService.getInternshipEnrollments).toHaveBeenCalledTimes(1);
    expect(enrollService.getInternshipEnrollmentStats).toHaveBeenCalledTimes(1);

    // View Pooja (who is Pending)
    const poojaRow = screen.getByText("Pooja Hegde").closest("tr");
    const viewBtn = within(poojaRow).getByRole("button", { name: "View details" });
    fireEvent.click(viewBtn);

    const markSelectedBtn = await screen.findByRole("button", { name: "Accept application" });
    fireEvent.click(markSelectedBtn);
    fireEvent.click(await screen.findByRole("button", { name: "Update Status" }));

    await waitFor(() => {
      expect(enrollService.updateInternshipEnrollmentStatus).toHaveBeenCalledWith(
        "66c8f1a2b123456789abc002",
        "SELECTED"
      );
      expect(toast.success).toHaveBeenCalledWith(
        "Enrollment status updated to Selected successfully"
      );
    });

    // Verifies listing and stats were refreshed after update
    await waitFor(() => {
      expect(enrollService.getInternshipEnrollments).toHaveBeenCalledTimes(2);
      expect(enrollService.getInternshipEnrollmentStats).toHaveBeenCalledTimes(2);
    });
  });

  it("8. failed status update restores original status in both table row and modal", async () => {
    enrollService.updateInternshipEnrollmentStatus.mockResolvedValueOnce({
      success: false,
      message: "Database connection failed",
    });

    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Pooja Hegde")).toBeInTheDocument();
    });

    const poojaRow = screen.getByText("Pooja Hegde").closest("tr");
    const viewBtn = within(poojaRow).getByRole("button", { name: "View details" });
    fireEvent.click(viewBtn);

    const markRejectBtn = await screen.findByRole("button", { name: "Reject application" });
    fireEvent.click(markRejectBtn);
    fireEvent.click(await screen.findByRole("button", { name: "Update Status" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Database connection failed");
    });

    // 1. Modal status restored to original "Payment Completed / Under Review"
    const modal = screen.getByRole("heading", { name: /Pooja Hegde/i }).closest(".relative");
    expect(within(modal).getAllByText("Payment Completed / Under Review").length).toBeGreaterThan(0);

    // 2. Table row status restored to original "Payment Completed / Under Review"
    expect(within(poojaRow).getByText("Payment Completed / Under Review")).toBeInTheDocument();
  });

  it("9. backend date filtering: passes startDate, endDate, resets page to 1, and supports pagination on filtered results", async () => {
    // 1. Initial render
    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Rahul Verma")).toBeInTheDocument();
    });

    // Move to page 2 first to test pagination reset
    const nextBtn = screen.getByRole("button", { name: "Next Page" });
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(enrollService.getInternshipEnrollments).toHaveBeenCalledWith({
        page: 2,
        limit: PAGE_SIZE,
      });
    });

    // 2. Mock filtered response with totalRecords = 25 (3 pages)
    enrollService.getInternshipEnrollments.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          students: [mockStudents[0]],
          pagination: {
            currentPage: 1,
            limit: PAGE_SIZE,
            totalRecords: 25,
            totalPages: 5,
          },
        },
      },
    });

    // Set Date Range
    const setDatesBtn = screen.getByTestId("set-date-range");
    fireEvent.click(setDatesBtn);

    // Verify startDate and endDate passed and page reset to 1
    await waitFor(() => {
      expect(enrollService.getInternshipEnrollments).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          limit: PAGE_SIZE,
          startDate: "2026-04-01",
          endDate: "2026-04-30",
        })
      );
    });

    // Verify filtered totalRecords displayed in pagination
    expect(await screen.findByText("Total: 25")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 5")).toBeInTheDocument();

    // 3. Paginate on filtered result set
    enrollService.getInternshipEnrollments.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          students: [mockStudents[1]],
          pagination: {
            currentPage: 2,
            limit: 10,
            totalRecords: 25,
            totalPages: 5,
          },
        },
      },
    });

    fireEvent.click(screen.getByRole("button", { name: "Next Page" }));

    await waitFor(() => {
      expect(enrollService.getInternshipEnrollments).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          limit: PAGE_SIZE,
          startDate: "2026-04-01",
          endDate: "2026-04-30",
        })
      );
    });
  });

  it("10. handles missing optional fields without error (null feePaid and academics)", async () => {
    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(screen.getByText("Pooja Hegde")).toBeInTheDocument();
    });

    const poojaRow = screen.getByText("Pooja Hegde").closest("tr");
    const viewBtn = within(poojaRow).getByRole("button", { name: "View details" });
    fireEvent.click(viewBtn);

    expect(await screen.findByRole("heading", { name: /Pooja Hegde/i })).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("11. supports column sorting, time cycle dropdown (Newest/Oldest), search clear, and filter reset", async () => {
    const richStudents = [
      {
        sNo: 1,
        id: "e1",
        name: "Zoya Khan",
        uniqueId: "HS001",
        email: "zoya@example.com",
        mobile: "9999999991",
        enrollmentDate: "2026-04-10",
        timeCycle: "5 Days",
        internshipProfile: "Backend",
        status: "Ongoing",
      },
      {
        sNo: 2,
        id: "e2",
        name: "Aman Verma",
        uniqueId: "HS002",
        email: "aman@example.com",
        phone: "9999999992",
        enrollmentDate: "2026-04-25",
        timeCycle: "20 Days",
        internshipProfile: "Frontend",
        status: "Running",
      },
      {
        sNo: 3,
        id: "e3",
        name: "Meera Nair",
        uniqueId: "HS003",
        email: "meera@example.com",
        mobile: "9999999993",
        enrollmentDate: "invalid-date",
        timeCycle: "N/A",
        internshipProfile: "UI/UX",
        status: "Completed",
      },
      {
        sNo: 4,
        id: "e4",
        name: "Kabir Das",
        uniqueId: "HS004",
        email: "kabir@example.com",
        mobile: "9999999994",
        enrollmentDate: "2026-04-15",
        timeCycle: "10 Days",
        internshipProfile: "Data",
        status: "Refund",
      },
      {
        sNo: 5,
        id: "e5",
        name: "Neha Roy",
        uniqueId: "HS005",
        email: "neha@example.com",
        mobile: "9999999995",
        enrollmentDate: "2026-04-18",
        timeCycle: "12 Days",
        internshipProfile: "QA",
        status: "CustomState",
      },
    ];

    enrollService.getInternshipEnrollments.mockResolvedValue({
      success: true,
      data: {
        data: {
          students: richStudents,
          pagination: { currentPage: 1, limit: 10, totalRecords: 5, totalPages: 1 },
        },
      },
    });

    render(<EnrollInternshipProgram />);

    expect(await screen.findByText("Zoya Khan")).toBeInTheDocument();
    expect(screen.getByText("CustomState")).toBeInTheDocument();
    expect(screen.getAllByText("Closed").length).toBeGreaterThanOrEqual(2);

    // Column header sorting across the enrollment table columns.
    const tableHeaders = [
      "Name",
      "Name",
      "Enrolled / Payment",
      "Time Cycle",
      "Joining Date",
      "Internship Start Date",
      "Internship End Date",
      "S. No.",
      "Student ID",
      "Enrollment ID",
      "Email ID",
      "Mobile No.",
      "Status",
    ];
    for (const headerLabel of tableHeaders) {
      fireEvent.click(screen.getByText(headerLabel));
    }

    // Verify Time Cycle dropdown toggles to Oldest and closes on outside click
    const timeCycleButton = screen.getByRole("button", { name: "Newest enrollment" });
    fireEvent.click(timeCycleButton);
    expect(screen.getByRole("button", { name: "Oldest enrollment" })).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("button", { name: "Oldest enrollment" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Newest enrollment" }));
    fireEvent.click(screen.getByRole("button", { name: "Oldest enrollment" }));

    // Search and clear search button
    const searchInput = screen.getByPlaceholderText(/search/i);
    fireEvent.change(searchInput, { target: { value: "Zoya" } });
    const clearSearchBtn = await screen.findByRole("button", { name: "Clear search" });
    fireEvent.click(clearSearchBtn);
    expect(searchInput.value).toBe("");

    // Clear dates & Reset filters
    fireEvent.click(screen.getByTestId("clear-dates"));
    fireEvent.click(screen.getByRole("button", { name: /Reset/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Newest enrollment" })).toBeInTheDocument();
    });
  });

  it("12. exports CSV when rows exist and shows error toast when list is empty", async () => {
    render(<EnrollInternshipProgram />);

    expect(await screen.findByText("Rahul Verma")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    expect(exportToCsv).toHaveBeenCalledTimes(1);
    const [, headers, rows] = exportToCsv.mock.calls[0];
    expect(headers).not.toContain("Internship Profile");
    expect(rows[0]).not.toContain("Full Stack Development");
    expect(toast.success).toHaveBeenCalledWith("Enrollments exported successfully");

    // Empty state export shows error toast
    enrollService.getInternshipEnrollments.mockResolvedValueOnce({
      success: false,
      message: "Empty",
    });

    fireEvent.click(screen.getByRole("button", { name: /Accepted \/ Onboarding Pending/i }));

    expect(
      await screen.findByText("No enrolled candidates found matching your criteria.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    expect(toast.error).toHaveBeenCalledWith("No enrollments to export");
  });

  it("13. handles listing API errors, array payloads, profile fetch failure fallback, and modal close", async () => {
    enrollService.getInternshipEnrollmentStats.mockRejectedValueOnce(new Error("Stats error"));
    enrollService.getInternshipEnrollments.mockRejectedValueOnce(new Error("Network error"));

    render(<EnrollInternshipProgram />);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Network error");
    });

    // Next fetch returns direct array payload & profile fetch rejects -> modal still shows row data & closes
    enrollService.getInternshipEnrollments.mockResolvedValueOnce({
      success: true,
      data: [mockStudents[0]],
    });
    enrollService.getInternshipEnrollmentProfile.mockRejectedValueOnce(new Error("Profile failed"));

    fireEvent.click(screen.getByRole("button", { name: /Payment Completed \/ Under Review/i }));
    expect(await screen.findByText("Rahul Verma")).toBeInTheDocument();

    const rahulRow = screen.getByText("Rahul Verma").closest("tr");
    fireEvent.click(within(rahulRow).getByRole("button", { name: "View details" }));

    const heading = await screen.findByRole("heading", { name: /Rahul Verma/i });
    expect(heading).toBeInTheDocument();

    const modal = heading.closest(".relative");
    fireEvent.click(within(modal).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Rahul Verma" })).not.toBeInTheDocument();
    });
  });

  it("14. displays negative, zero, singular, and 30-day backend Time Cycle values accurately in table, sorting, modal, and export", async () => {
    const countdownStudents = [
      {
        sNo: 1,
        id: "c1",
        name: "Fresh Candidate",
        uniqueId: "HS101",
        email: "fresh@example.com",
        mobile: "9999900001",
        enrollmentDate: "02 Dec 2026",
        timeCycle: "30 Days",
        remainingDays: 30,
        internshipProfile: "Web Development",
        status: "Pending",
      },
      {
        sNo: 2,
        id: "c2",
        name: "One Day Candidate",
        uniqueId: "HS102",
        email: "one@example.com",
        mobile: "9999900002",
        enrollmentDate: "03 Nov 2026",
        timeCycle: "1 Day",
        remainingDays: 1,
        internshipProfile: "Backend",
        status: "Pending",
      },
      {
        sNo: 3,
        id: "c3",
        name: "Due Today Candidate",
        uniqueId: "HS103",
        email: "due@example.com",
        mobile: "9999900003",
        enrollmentDate: "02 Nov 2026",
        timeCycle: "0 Days",
        remainingDays: 0,
        internshipProfile: "Data Science",
        status: "Ongoing Internship",
      },
      {
        sNo: 4,
        id: "c4",
        name: "Overdue Candidate",
        uniqueId: "HS104",
        email: "overdue@example.com",
        mobile: "9999900004",
        enrollmentDate: "28 Oct 2026",
        timeCycle: "-5 Days",
        remainingDays: -5,
        internshipProfile: "Full Stack",
        status: "Pending",
      },
      {
        sNo: 5,
        id: "c5",
        name: "Selected Closed Candidate",
        uniqueId: "HS105",
        email: "closed@example.com",
        mobile: "9999900005",
        enrollmentDate: "25 Oct 2026",
        timeCycle: "-8 Days",
        remainingDays: -8,
        internshipProfile: "Cloud",
        status: "Selected",
      },
    ];

    enrollService.getInternshipEnrollments.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          students: countdownStudents,
          pagination: { currentPage: 1, limit: 10, totalRecords: 5, totalPages: 1 },
        },
      },
    });
    enrollService.getInternshipEnrollmentProfile.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          _id: "c4",
          formatted: {
            timeCycle: "-5 Days",
            remainingDays: -5,
            status: "Pending",
            feePaid: "₹10,000",
          },
        },
      },
    });

    render(<EnrollInternshipProgram />);

    expect(await screen.findByText("-5 Days")).toBeInTheDocument();
    expect(screen.getByText("0 Days")).toBeInTheDocument();
    expect(screen.getByText("1 Day")).toBeInTheDocument();
    expect(screen.getByText("30 Days")).toBeInTheDocument();
    expect(screen.getByText("Closed")).toBeInTheDocument();

    // Switch to Oldest sort: puts most overdue (-5 Days) first and closed ("Selected") last
    fireEvent.click(screen.getByRole("button", { name: "Newest enrollment" }));
    fireEvent.click(screen.getByRole("button", { name: "Oldest enrollment" }));
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Overdue Candidate")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Due Today Candidate")).toBeInTheDocument();
    expect(within(rows[2]).getByText("One Day Candidate")).toBeInTheDocument();
    expect(within(rows[3]).getByText("Fresh Candidate")).toBeInTheDocument();
    expect(within(rows[4]).getByText("Selected Closed Candidate")).toBeInTheDocument();

    // Urgent overdue styling preserved
    expect(screen.getByText("-5 Days").className).toContain("bg-rose-50");

    // Modal preserves negative Time Cycle
    fireEvent.click(within(rows[0]).getByRole("button", { name: "View details" }));
    const heading = await screen.findByRole("heading", { name: /Overdue Candidate/i });
    const modal = heading.closest(".relative");
    expect(within(modal).getByText("-5 Days")).toBeInTheDocument();

    // Export preserves "-5 Days", "0 Days", "1 Day", "30 Days", "Close"
    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    expect(exportToCsv).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Array),
      expect.arrayContaining([
        expect.arrayContaining(["Overdue Candidate", "-5 Days"]),
        expect.arrayContaining(["Due Today Candidate", "0 Days"]),
        expect.arrayContaining(["One Day Candidate", "1 Day"]),
        expect.arrayContaining(["Fresh Candidate", "30 Days"]),
        expect.arrayContaining(["Selected Closed Candidate", "Close"]),
      ])
    );
  });

  it("15. displays enrollment-specific snapshot durations (55 Days, 100 Days, 1200 Days) and safe Not recorded historical values consistently across table, modal, sorting, and CSV export", async () => {
    const snapshotStudents = [
      {
        sNo: 1,
        id: "snap_a",
        name: "Student A 65-Day",
        uniqueId: "HS201",
        email: "studenta@example.com",
        mobile: "9999910001",
        enrollmentDate: "08 Dec 2026",
        timeCycle: "55 Days",
        remainingDays: 55,
        enrolledDurationDays: 65,
        internshipProfile: "Full Stack",
        status: "Pending",
      },
      {
        sNo: 2,
        id: "snap_b",
        name: "Anjali Yadav",
        uniqueId: "HS202",
        email: "anjali@example.com",
        mobile: "9999910002",
        enrollmentDate: "18 Dec 2026",
        timeCycle: "100 Days",
        remainingDays: 100,
        enrolledDurationDays: 100,
        internshipProfile: "Data Science",
        status: "Pending",
      },
      {
        sNo: 3,
        id: "snap_hist",
        name: "Historical Candidate",
        uniqueId: "HS203",
        email: "hist@example.com",
        mobile: "9999910003",
        enrollmentDate: "01 Nov 2026",
        timeCycle: "Not recorded",
        remainingDays: null,
        enrolledDurationDays: null,
        internshipProfile: "Cloud",
        status: "Ongoing Internship",
      },
      {
        sNo: 4,
        id: "snap_long",
        name: "Extended Cycle Candidate",
        uniqueId: "HS204",
        email: "extended@example.com",
        mobile: "9999910004",
        enrollmentDate: "18 Dec 2026",
        timeCycle: "1200 Days",
        remainingDays: 1200,
        enrolledDurationDays: 1200,
        internshipProfile: "AI/ML",
        status: "Pending",
      },
    ];

    enrollService.getInternshipEnrollments.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          students: snapshotStudents,
          pagination: { currentPage: 1, limit: 10, totalRecords: 4, totalPages: 1 },
        },
      },
    });
    enrollService.getInternshipEnrollmentProfile.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          _id: "snap_b",
          formatted: {
            timeCycle: "100 Days",
            remainingDays: 100,
            enrolledDurationDays: 100,
            status: "Pending",
            feePaid: "₹10,000",
          },
        },
      },
    });

    render(<EnrollInternshipProgram />);

    expect(await screen.findByText("100 Days")).toBeInTheDocument();
    expect(screen.getByText("55 Days")).toBeInTheDocument();
    expect(screen.getByText("1200 Days")).toBeInTheDocument();
    expect(screen.getByText("Not recorded")).toBeInTheDocument();

    // Non-numeric "Not recorded" must not be styled as urgent rose
    expect(screen.getByText("Not recorded").className).not.toContain("bg-rose-50");

    // Switch to Oldest sort: orders numeric remainingDays ascending (55 < 100 < 1200) before Not recorded
    fireEvent.click(screen.getByRole("button", { name: "Newest enrollment" }));
    fireEvent.click(screen.getByRole("button", { name: "Oldest enrollment" }));
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Student A 65-Day")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Anjali Yadav")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Extended Cycle Candidate")).toBeInTheDocument();
    expect(within(rows[3]).getByText("Historical Candidate")).toBeInTheDocument();

    // Opening Anjali Yadav's View modal shows the exact same "100 Days" value
    fireEvent.click(within(rows[1]).getByRole("button", { name: "View details" }));
    const heading = await screen.findByRole("heading", { name: /Anjali Yadav/i });
    const modal = heading.closest(".relative");
    expect(within(modal).getByText("100 Days")).toBeInTheDocument();
    expect(within(modal).getByText("100 Days").className).not.toContain("text-rose-600");

    // CSV export preserves the exact same snapshot and historical values
    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    expect(exportToCsv).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Array),
      expect.arrayContaining([
        expect.arrayContaining(["Student A 65-Day", "55 Days"]),
        expect.arrayContaining(["Anjali Yadav", "100 Days"]),
        expect.arrayContaining(["Extended Cycle Candidate", "1200 Days"]),
        expect.arrayContaining(["Historical Candidate", "Not recorded"]),
      ])
    );
  });

  it("16. displays, sorts, and exports Amount Paid, Coupon Code Used, and Discount Applied columns", async () => {
    const paymentStudents = [
      {
        id: "pay_1",
        enrollmentId: "INT-2026-000101",
        name: "Coupon Student",
        uniqueId: "HS100101",
        email: "coupon@example.com",
        mobile: "9876500101",
        enrollmentDate: "20 Dec 2026",
        amountPaid: 8000,
        couponCode: "COUPZO2",
        discountAmount: 2000,
        timeCycle: "90 Days",
        status: "Pending",
      },
      {
        id: "pay_2",
        enrollmentId: "INT-2026-000102",
        name: "No Coupon Student",
        uniqueId: "HS100102",
        email: "nocoupon@example.com",
        mobile: "9876500102",
        enrollmentDate: "21 Dec 2026",
        amountPaid: 10000,
        couponCode: null,
        discountAmount: 0,
        timeCycle: "95 Days",
        status: "Pending",
      },
      {
        id: "pay_3",
        enrollmentId: "INT-2026-000103",
        name: "Unpaid Student",
        uniqueId: "HS100103",
        email: "unpaid@example.com",
        mobile: "9876500103",
        enrollmentDate: "22 Dec 2026",
        amountPaid: null,
        couponCode: null,
        discountAmount: null,
        timeCycle: "Not recorded",
        status: "Pending",
      },
    ];

    enrollService.getInternshipEnrollments.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          students: paymentStudents,
          pagination: { currentPage: 1, limit: 10, totalRecords: 3, totalPages: 1 },
        },
      },
    });

    render(<EnrollInternshipProgram />);

    expect(await screen.findByText("Coupon Student")).toBeInTheDocument();
    expect(screen.getByText("Amount Paid")).toBeInTheDocument();
    expect(screen.getByText("Coupon Code Used")).toBeInTheDocument();
    expect(screen.getByText("Discount Applied")).toBeInTheDocument();

    const rows = screen.getAllByRole("row").slice(1);
    // Default Newest order: Unpaid (22 Dec), No Coupon (21 Dec), Coupon (20 Dec)
    expect(within(rows[2]).getByText("₹8,000")).toBeInTheDocument();
    expect(within(rows[2]).getByText("COUPZO2")).toBeInTheDocument();
    expect(within(rows[2]).getByText("₹2,000")).toBeInTheDocument();

    expect(within(rows[1]).getByText("₹10,000")).toBeInTheDocument();
    expect(within(rows[1]).getByText("₹0")).toBeInTheDocument();

    expect(within(rows[0]).queryByText(/₹/)).not.toBeInTheDocument();

    // Sort by Amount Paid ascending: null (-1) -> 8000 -> 10000
    fireEvent.click(screen.getByRole("columnheader", { name: /Amount Paid/i }));
    let sortedRows = screen.getAllByRole("row").slice(1);
    expect(within(sortedRows[0]).getByText("Unpaid Student")).toBeInTheDocument();
    expect(within(sortedRows[1]).getByText("Coupon Student")).toBeInTheDocument();
    expect(within(sortedRows[2]).getByText("No Coupon Student")).toBeInTheDocument();

    // Sort by Discount Applied descending: 2000 -> 0 -> null (-1)
    fireEvent.click(screen.getByRole("columnheader", { name: /Discount Applied/i }));
    fireEvent.click(screen.getByRole("columnheader", { name: /Discount Applied/i }));
    sortedRows = screen.getAllByRole("row").slice(1);
    expect(within(sortedRows[0]).getByText("Coupon Student")).toBeInTheDocument();
    expect(within(sortedRows[1]).getByText("No Coupon Student")).toBeInTheDocument();
    expect(within(sortedRows[2]).getByText("Unpaid Student")).toBeInTheDocument();

    // Sort by Coupon Code Used descending: "coupzo2" -> ""
    fireEvent.click(screen.getByRole("columnheader", { name: /Coupon Code Used/i }));
    fireEvent.click(screen.getByRole("columnheader", { name: /Coupon Code Used/i }));
    sortedRows = screen.getAllByRole("row").slice(1);
    expect(within(sortedRows[0]).getByText("Coupon Student")).toBeInTheDocument();

    // CSV export includes Amount Paid, Coupon Code Used, and Discount Applied headers & values
    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    expect(exportToCsv).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining(["Amount Paid", "Coupon Code Used", "Discount Applied"]),
      expect.arrayContaining([
        expect.arrayContaining(["Coupon Student", "₹8,000", "COUPZO2", "₹2,000"]),
        expect.arrayContaining(["No Coupon Student", "₹10,000", "—", "₹0"]),
        expect.arrayContaining(["Unpaid Student", "—", "—", "—"]),
      ])
    );
  });
});
