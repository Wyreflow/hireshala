import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import SelectionTracker from "../SelectedStudents";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const h = vi.hoisted(() => ({
  getSelectedStudents: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: h.toastSuccess, error: h.toastError },
}));
vi.mock("../../../../services/admin/selectedStudentsService", () => ({
  getSelectedStudents: h.getSelectedStudents,
}));

const liveResponse = () => ({
  success: true,
  data: {
    data: {
      selections: [
        {
          id: "app-1",
          studentName: "Aarav Sharma",
          studentId: "HS004011",
          mobileNo: "9876543210",
          email: "aarav@example.com",
          selectionType: "Internship",
          companyName: "Acme Technologies",
          recruiterName: "Priya Mehta",
          role: "Frontend Developer Intern",
          selectionDate: "2026-10-28",
          selectionDateDisplay: "28 Oct 2026",
          offeredCompensation: "₹18,000 / month",
          compensationType: "Monthly stipend",
          compensationAmount: 18000,
          annualCtc: 216000,
          location: "Bhopal",
          workMode: "Hybrid",
          joiningStatus: "Selected",
        },
      ],
      stats: {
        totalUnique: 7,
        todayUnique: 1,
        monthUnique: 2,
        yearUnique: 3,
        avgOfferedAmount: 216000,
        avgOffersCount: 4,
        avgOfferedBasis: "annualized",
      },
      filters: {
        companies: ["Acme Technologies"],
        locations: ["Bhopal"],
        workModes: ["Hybrid"],
        joiningStatuses: ["Selected"],
        recruiters: ["Priya Mehta"],
      },
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    },
  },
});

describe("SelectedStudents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    h.getSelectedStudents.mockResolvedValue(liveResponse());
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();
  });

  it("renders live selections and backend-provided stats", async () => {
    render(<SelectionTracker />);

    expect(await screen.findByText("Aarav Sharma")).toBeDefined();
    expect(screen.getAllByText("Acme Technologies").length).toBeGreaterThan(0);
    expect(screen.getByText("7")).toBeDefined();
    expect(screen.getByText("₹2,16,000")).toBeDefined();
    expect(screen.getByText(/Average annualized offer · 4 offers/)).toBeDefined();
    expect(h.getSelectedStudents).toHaveBeenCalledWith(
      expect.objectContaining({ type: "all", page: 1, limit: 10 })
    );
  });

  it("sends tab changes and filters to the API and resets the page", async () => {
    render(<SelectionTracker />);
    await screen.findByText("Aarav Sharma");

    fireEvent.click(screen.getByRole("button", { name: "Internships (Companies)" }));
    await waitFor(() =>
      expect(h.getSelectedStudents).toHaveBeenCalledWith(
        expect.objectContaining({ type: "Internship", page: 1 })
      )
    );

    fireEvent.change(screen.getByPlaceholderText(/Student, ID, mobile/), {
      target: { value: "aarav" },
    });
    await waitFor(
      () =>
        expect(h.getSelectedStudents).toHaveBeenCalledWith(
          expect.objectContaining({ search: "aarav", page: 1 })
        ),
      { timeout: 1500 }
    );
  });

  it("shows an error with a retry action", async () => {
    h.getSelectedStudents.mockRejectedValueOnce(new Error("Network down"));
    render(<SelectionTracker />);

    expect(await screen.findByText("Network down")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(h.getSelectedStudents).toHaveBeenCalledTimes(2));
  });

  it("handles an empty response", async () => {
    h.getSelectedStudents.mockResolvedValue({ success: true, data: {} });
    render(<SelectionTracker />);

    expect(
      await screen.findByText("No selection records found matching your filters.")
    ).toBeDefined();
  });

  it("shows the backend message when the request reports failure", async () => {
    h.getSelectedStudents.mockResolvedValue({
      success: false,
      message: "No permission to view selections",
    });
    render(<SelectionTracker />);
    expect(await screen.findByText("No permission to view selections")).toBeDefined();
  });

  it("changes rows per page through the API", async () => {
    render(<SelectionTracker />);
    await screen.findByText("Aarav Sharma");
    fireEvent.change(screen.getByLabelText("Rows per page"), {
      target: { value: "25" },
    });
    await waitFor(() =>
      expect(h.getSelectedStudents).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 25, page: 1 })
      )
    );
  });

  it("exports every filtered row from the API", async () => {
    render(<SelectionTracker />);
    await screen.findByText("Aarav Sharma");
    fireEvent.click(screen.getByRole("button", { name: "Export filtered" }));
    await waitFor(() =>
      expect(h.getSelectedStudents).toHaveBeenCalledWith(
        expect.objectContaining({ all: true })
      )
    );
    expect(h.toastSuccess).toHaveBeenCalledWith(
      "Selected students report exported successfully"
    );
  });

  it("handles empty and failed exports", async () => {
    render(<SelectionTracker />);
    await screen.findByText("Aarav Sharma");

    h.getSelectedStudents.mockResolvedValueOnce({ success: true, data: {} });
    fireEvent.click(screen.getByRole("button", { name: "Export filtered" }));
    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith(
        "No selection records match the current filters."
      )
    );

    h.getSelectedStudents.mockResolvedValueOnce({
      success: false,
      message: "Export forbidden",
    });
    fireEvent.click(screen.getByRole("button", { name: "Export filtered" }));
    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith("Export forbidden")
    );

    h.getSelectedStudents.mockRejectedValueOnce(new Error("Export offline"));
    fireEvent.click(screen.getByRole("button", { name: "Export filtered" }));
    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith("Export offline")
    );
  });

  it("opens the detail modal with live rows that lack annual CTC", async () => {
    const response = liveResponse();
    delete response.data.data.selections[0].annualCtc;
    h.getSelectedStudents.mockResolvedValue(response);
    render(<SelectionTracker />);

    fireEvent.click(await screen.findByText("Aarav Sharma"));
    expect(await screen.findByText("₹0 / year")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText("₹0 / year")).toBeNull());
  });

  it("resets all active filters, cancels pending search debounce, resets page to 1, and triggers unfiltered API fetch", async () => {
    const pagedResponse = liveResponse();
    pagedResponse.data.data.pagination = {
      page: 2,
      limit: 10,
      total: 20,
      totalPages: 2,
    };
    h.getSelectedStudents.mockResolvedValue(pagedResponse);

    render(<SelectionTracker />);
    await screen.findByText("Aarav Sharma");

    // Navigate to page 2 first
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(h.getSelectedStudents).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2 })
      )
    );

    // Activate all non-search filters
    fireEvent.change(screen.getByLabelText("Company"), {
      target: { value: "Acme Technologies" },
    });
    fireEvent.change(screen.getByLabelText("Location"), {
      target: { value: "Bhopal" },
    });
    fireEvent.change(screen.getByLabelText("Work mode"), {
      target: { value: "Hybrid" },
    });
    fireEvent.change(screen.getByLabelText("Joining status"), {
      target: { value: "Selected" },
    });
    fireEvent.change(screen.getByLabelText("Selection date from"), {
      target: { value: "2026-10-01" },
    });
    fireEvent.change(screen.getByLabelText("Selection date to"), {
      target: { value: "2026-10-31" },
    });
    fireEvent.change(screen.getByLabelText("Recruiter"), {
      target: { value: "Priya Mehta" },
    });

    await waitFor(() =>
      expect(h.getSelectedStudents).toHaveBeenCalledWith(
        expect.objectContaining({
          company: "Acme Technologies",
          location: "Bhopal",
          workMode: "Hybrid",
          joiningStatus: "Selected",
          dateFrom: "2026-10-01",
          dateTo: "2026-10-31",
          recruiter: "Priya Mehta",
          page: 1,
        })
      )
    );

    // Type search without waiting for 300ms debounce, then click Reset Filters immediately
    const searchInput = screen.getByPlaceholderText(/Student, ID, mobile/);
    const callsBeforeSearch = h.getSelectedStudents.mock.calls.length;
    fireEvent.change(searchInput, { target: { value: "pending-query" } });
    // Search debounce must not fire an extra request synchronously on keystroke
    expect(h.getSelectedStudents).toHaveBeenCalledTimes(callsBeforeSearch);

    fireEvent.click(screen.getByRole("button", { name: "Reset Filters" }));

    expect(searchInput.value).toBe("");
    expect(screen.getByLabelText("Company").value).toBe("All companies");
    expect(screen.getByLabelText("Location").value).toBe("All locations");
    expect(screen.getByLabelText("Work mode").value).toBe("All work modes");
    expect(screen.getByLabelText("Joining status").value).toBe("All statuses");
    expect(screen.getByLabelText("Selection date from").value).toBe("");
    expect(screen.getByLabelText("Selection date to").value).toBe("");
    expect(screen.getByLabelText("Recruiter").value).toBe("All recruiters");

    await waitFor(() =>
      expect(h.getSelectedStudents).toHaveBeenLastCalledWith({
        type: "all",
        search: "",
        company: "",
        location: "",
        workMode: "",
        joiningStatus: "",
        recruiter: "",
        dateFrom: "",
        dateTo: "",
        page: 1,
        limit: 10,
      })
    );

    // Wait past the 300ms debounce window to confirm pending search never fires
    const callsAfterReset = h.getSelectedStudents.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(h.getSelectedStudents).toHaveBeenCalledTimes(callsAfterReset);
  });

  it("prevents stale filtered responses from overwriting Reset Filters results", async () => {
    let resolveStaleFilter;
    const staleFilterPromise = new Promise((resolve) => {
      resolveStaleFilter = resolve;
    });

    const unfilteredResponse = liveResponse();
    unfilteredResponse.data.data.selections[0].studentName = "Reset Student";

    const staleFilteredResponse = liveResponse();
    staleFilteredResponse.data.data.selections[0].studentName = "Stale Filtered Student";

    h.getSelectedStudents
      .mockResolvedValueOnce(liveResponse())
      .mockImplementationOnce(() => staleFilterPromise)
      .mockResolvedValueOnce(unfilteredResponse);

    render(<SelectionTracker />);
    await screen.findByText("Aarav Sharma");

    // Trigger a slow filtered request
    fireEvent.change(screen.getByLabelText("Company"), {
      target: { value: "Acme Technologies" },
    });

    // Click Reset Filters before the filtered request resolves
    fireEvent.click(screen.getByRole("button", { name: "Reset Filters" }));
    expect(await screen.findByText("Reset Student")).toBeDefined();

    // Now resolve the stale filtered request out of order
    resolveStaleFilter(staleFilteredResponse);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.getByText("Reset Student")).toBeDefined();
    expect(screen.queryByText("Stale Filtered Student")).toBeNull();
  });
});
