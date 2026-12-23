import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../services/college/collegeEnquiry", () => ({
  getAllCollegeEnquiries: vi.fn(),
  createCollegeEnquiry: vi.fn(),
}));

vi.mock("../components/admin/common", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    exportToCsv: vi.fn(),
  };
});

import { exportToCsv } from "../components/admin/common";
import * as collegeEnquiryService from "../services/college/collegeEnquiry";
import CollegeEnquiries from "../pages/admin/CollegeTpoEnquiries/CollegeTpoEnquiries";
import CollegeEnquiriesTable from "../pages/admin/CollegeTpoEnquiries/components/CollegeEnquiriesTable";
import { tokenStorage } from "../utils/helper/tokenStorage";

const getAll = vi.mocked(collegeEnquiryService.getAllCollegeEnquiries);

const rawApiEnquiry = {
  _id: "col-1",
  collegeName: "SGSITS Indore",
  state: "Madhya Pradesh",
  city: "Indore",
  collegeEmail: "info@sgsits.test",
  collegeContactNumber: "9876543210",
  tpoName: "Dr. Sharma",
  tpoEmail: "tpo@sgsits.test",
  tpoContactNumber: "9999999999",
  coordinatorName: "Rahul Verma",
  coordinatorEmail: "coord@sgsits.test",
  coordinatorContactNumber: "8888888888",
  studentsReadyForPlacement: 120,
  studentsReadyForInternship: 65,
  requirements: ["Campus Placement", "Internship", "Industry Workshop"],
  status: "New",
  notes: "Initial call done",
  createdAt: new Date().toISOString(),
};

const legacyEnquiry = {
  id: "col-2",
  collegeName: "COEP Pune",
  state: "Maharashtra",
  city: "Pune",
  collegeEmail: "info@coep.test",
  collegeContact: "7777777777",
  tpoName: "Prof. Kulkarni",
  tpoEmail: "tpo@coep.test",
  tpoContact: "6666666666",
  coordinatorName: "Sneha Joshi",
  coordinatorEmail: "coord@coep.test",
  coordinatorContact: "5555555555",
  placementStrength: 85,
  internshipStrength: 40,
  requirements: ["Career Program"],
  submittedDate: "10 Nov 2026",
  status: "In Progress",
};

const tableRow = {
  id: "col-1",
  collegeName: "SGSITS Indore",
  state: "Madhya Pradesh",
  city: "Indore",
  collegeEmail: "info@sgsits.test",
  collegeContact: "9876543210",
  tpoName: "Dr. Sharma",
  tpoEmail: "tpo@sgsits.test",
  tpoContact: "9999999999",
  coordinatorName: "Rahul Verma",
  coordinatorEmail: "coord@sgsits.test",
  coordinatorContact: "8888888888",
  placementStrength: 120,
  internshipStrength: 65,
  requirements: ["Campus Placement", "Internship", "Industry Workshop"],
  status: "New",
  createdAt: "2026-11-20T10:00:00.000Z",
};

describe("college enquiries table", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
  });

  it("renders contact numbers, emails, student counts, and exposes table actions", () => {
    const onSearchChange = vi.fn();
    const onStatusFilterChange = vi.fn();
    const onRequirementFilterChange = vi.fn();
    const onStateFilterChange = vi.fn();
    const onViewDetails = vi.fn();
    const onExportCSV = vi.fn();

    render(
      <CollegeEnquiriesTable
        enquiries={[tableRow]}
        search="SGSITS"
        onSearchChange={onSearchChange}
        statusFilter="All"
        onStatusFilterChange={onStatusFilterChange}
        requirementFilter="All"
        onRequirementFilterChange={onRequirementFilterChange}
        stateFilter="All"
        onStateFilterChange={onStateFilterChange}
        states={["Madhya Pradesh", "Maharashtra"]}
        onViewDetails={onViewDetails}
        onExportCSV={onExportCSV}
      />
    );

    expect(screen.getByText("1 record")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "9876543210" })).toHaveAttribute("href", "tel:9876543210");
    expect(screen.getByRole("link", { name: "9999999999" })).toHaveAttribute("href", "tel:9999999999");
    expect(screen.getByRole("link", { name: "8888888888" })).toHaveAttribute("href", "tel:8888888888");
    expect(screen.getByRole("link", { name: "info@sgsits.test" })).toHaveAttribute("href", "mailto:info@sgsits.test");
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("65")).toBeInTheDocument();
    expect(screen.getByText("+1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    fireEvent.change(screen.getByPlaceholderText(/search college/i), {
      target: { value: "indore" },
    });
    fireEvent.change(screen.getByDisplayValue("All statuses"), {
      target: { value: "Contacted" },
    });
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    fireEvent.click(screen.getByRole("button", { name: /Export CSV/i }));

    expect(onSearchChange).toHaveBeenCalledWith("");
    expect(onSearchChange).toHaveBeenCalledWith("indore");
    expect(onStatusFilterChange).toHaveBeenCalledWith("Contacted");
    expect(onViewDetails).toHaveBeenCalledWith(tableRow);
    expect(onExportCSV).toHaveBeenCalledTimes(1);
  });

  it("renders empty state, date fallbacks, and hides Export CSV when omitted", () => {
    const fallbackRow = {
      ...tableRow,
      id: undefined,
      _id: undefined,
      createdAt: undefined,
      submittedDate: undefined,
      status: "Pending",
    };

    const { rerender } = render(
      <CollegeEnquiriesTable
        enquiries={[]}
        search=""
        onSearchChange={vi.fn()}
        statusFilter="All"
        onStatusFilterChange={vi.fn()}
        requirementFilter="All"
        onRequirementFilterChange={vi.fn()}
        stateFilter="All"
        onStateFilterChange={vi.fn()}
        states={[]}
        onViewDetails={vi.fn()}
      />
    );

    expect(screen.getByText("0 records")).toBeInTheDocument();
    expect(screen.getByText(/No college enquiries found/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Export CSV/i })).toBeNull();

    rerender(
      <CollegeEnquiriesTable
        enquiries={[fallbackRow, { ...tableRow, _id: "m-2", id: undefined, createdAt: undefined, submittedDate: "10 Nov 2026" }]}
        search=""
        onSearchChange={vi.fn()}
        statusFilter="All"
        onStatusFilterChange={vi.fn()}
        requirementFilter="All"
        onRequirementFilterChange={vi.fn()}
        stateFilter="All"
        onStateFilterChange={vi.fn()}
        states={[]}
        onViewDetails={vi.fn()}
      />
    );

    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    expect(screen.getByText("10 Nov 2026")).toBeInTheDocument();
  });
});

describe("college tpo enquiries page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAll.mockResolvedValue({
      data: {
        enquiries: [rawApiEnquiry, legacyEnquiry],
        total: 2,
      },
    });
  });

  it("normalizes missing contact/count fields, filters rows, opens detail modal, and exports CSV", async () => {
    render(<CollegeEnquiries />);

    expect(await screen.findByText("SGSITS Indore")).toBeInTheDocument();
    expect(screen.getByText("COEP Pune")).toBeInTheDocument();

    // Normalized API contact numbers & student counts
    expect(screen.getByText("9876543210")).toBeInTheDocument();
    expect(screen.getByText("9999999999")).toBeInTheDocument();
    expect(screen.getByText("8888888888")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("65")).toBeInTheDocument();

    // Legacy fallback contact numbers & student counts
    expect(screen.getByText("7777777777")).toBeInTheDocument();
    expect(screen.getByText("6666666666")).toBeInTheDocument();
    expect(screen.getByText("5555555555")).toBeInTheDocument();
    expect(screen.getByText("85")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();

    // Filter by search
    fireEvent.change(screen.getByPlaceholderText(/search college/i), {
      target: { value: "SGSITS" },
    });
    expect(screen.getByText("1 record")).toBeInTheDocument();

    // Export CSV with normalized fields
    fireEvent.click(screen.getByRole("button", { name: /Export CSV/i }));
    await waitFor(() => expect(exportToCsv).toHaveBeenCalledTimes(1));
    const [, , exportedRows] = exportToCsv.mock.calls[0];
    expect(exportedRows[0]).toContain("9876543210");
    expect(exportedRows[0]).toContain("9999999999");
    expect(exportedRows[0]).toContain(120);
    expect(exportedRows[0]).toContain(65);

    // Clear search and filter by state
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("2 records")).toBeInTheDocument();

    // Open detail modal for first row
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    expect(screen.getByText("col-1")).toBeInTheDocument();
    expect(screen.getAllByText("Dr. Sharma").length).toBeGreaterThan(1);
  });

  it("handles non-array responses and API failures gracefully", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    getAll.mockResolvedValueOnce({ data: "unexpected" });

    const { unmount } = render(<CollegeEnquiries />);
    await waitFor(() => expect(getAll).toHaveBeenCalledTimes(1));
    expect(screen.getByText("0 records")).toBeInTheDocument();
    unmount();

    getAll.mockRejectedValueOnce(new Error("Network error"));
    render(<CollegeEnquiries />);
    await waitFor(() => expect(errSpy).toHaveBeenCalled());
    errSpy.mockRestore();
  });
});
