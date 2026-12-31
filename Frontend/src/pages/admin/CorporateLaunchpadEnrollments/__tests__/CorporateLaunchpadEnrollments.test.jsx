import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";

vi.mock("../../../../services/admin/corporate-launchpad-enrollments", () => ({
  getCorporateLaunchpadEnrollments: vi.fn(),
  getCorporateLaunchpadEnrollmentStats: vi.fn(),
  getCorporateLaunchpadEnrollmentProfile: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("../../../../components/admin/common", () => ({
  exportToCsv: vi.fn(),
  ExportButton: ({ onClick, label }) => <button type="button" onClick={onClick}>{label}</button>,
}));

vi.mock("../components/LaunchpadToolbar", () => ({
  LaunchpadStatusTabs: ({ stats, onSelectStatus }) => (
    <div>
      <span>{stats.all} Total Tabs</span>
      <button type="button" onClick={() => onSelectStatus("Rejected")}>Tab Rejected</button>
      <button type="button" onClick={() => onSelectStatus("Not Approved")}>Tab Not Approved</button>
      <button type="button" onClick={() => onSelectStatus("Approved/Payment Due")}>Tab Payment Due</button>
      <button type="button" onClick={() => onSelectStatus("Onboarded")}>Tab Onboarded</button>
    </div>
  ),
  default: ({
    searchQuery,
    onSearchChange,
    onRoleChange,
    onFromDateChange,
    onToDateChange,
    onClearFilters,
    onExport,
  }) => (
    <div>
      <input
        aria-label="search"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
      />
      <button type="button" onClick={() => onRoleChange("Data Analyst")}>Select Role</button>
      <button type="button" onClick={() => onFromDateChange("2026-04-01")}>Set From</button>
      <button type="button" onClick={() => onToDateChange("2026-04-30")}>Set To</button>
      <button type="button" onClick={onClearFilters}>Clear</button>
      <button type="button" onClick={onExport}>Export CSV</button>
    </div>
  ),
}));

vi.mock("../components/LaunchpadEnrollmentTable", () => ({
  default: ({
    students,
    onPageChange,
    onPageSizeChange,
    onViewStudent,
    onSort,
  }) => (
    <div>
      <div>{students.map((s) => s.name).join(",")}</div>
      <div data-testid="roles">{students.map((s) => s.jobRole).join("|")}</div>
      <button type="button" onClick={() => onPageChange(2)}>Page 2</button>
      <button type="button" onClick={() => onPageSizeChange(25)}>Size 25</button>
      <button type="button" onClick={() => onSort("name")}>Sort Name</button>
      <button type="button" onClick={() => onSort("paidAmount")}>Sort Amount</button>
      {students.length > 0 && (
        <button type="button" onClick={() => onViewStudent(students[0])}>View First</button>
      )}
    </div>
  ),
}));

vi.mock("../components/ViewProfileModal", () => ({
  default: ({ isOpen, student, onClose, onUpdateStudent }) =>
    isOpen ? (
      <div>
        <span>{student?.name} Modal Profile</span>
        <button type="button" onClick={onClose}>Close Modal</button>
        <button
          type="button"
          onClick={() => onUpdateStudent({ ...student, name: "Updated Name" })}
        >
          Update Profile
        </button>
      </div>
    ) : null,
}));

import {
  getCorporateLaunchpadEnrollments,
  getCorporateLaunchpadEnrollmentProfile,
} from "../../../../services/admin/corporate-launchpad-enrollments";
import EnrollLaunchpadProgram from "../CorporateLaunchpadEnrollments";

const mockLiveEnrollments = {
  success: true,
  data: {
    data: [
      {
        _id: "enr-1",
        enrollmentId: "ENR-LIVE-001",
        firstName: "Aarav",
        lastName: "Sharma",
        email: "aarav@example.com",
        phone: "+91 9999988888",
        status: "PENDING",
        createdAt: "2026-04-10T10:00:00.000Z",
        startDate: "2026-04-15T10:00:00.000Z",
        completedAt: null,
        candidate: {
          firstName: "Aarav",
          lastName: "Sharma",
          academics: {
            highestEducation: { college: "IIT Delhi", course: "B.Tech" },
          },
        },
      },
      {
        _id: "enr-2",
        enrollmentId: "ENR-LIVE-002",
        firstName: "Priya",
        lastName: "Rao",
        email: "priya@example.com",
        status: "COMPLETED",
        completedAt: "2026-04-20T10:00:00.000Z",
        jobRole: "Data Analyst",
      },
      {
        _id: "enr-3",
        enrollmentId: "ENR-LIVE-003",
        firstName: "Rahul",
        lastName: "Verma",
        status: "ONGOING",
      },
      {
        _id: "enr-4",
        enrollmentId: "ENR-LIVE-004",
        firstName: "Neha",
        lastName: "Singh",
        status: "PAYMENT_DUE",
      },
      {
        _id: "enr-5",
        enrollmentId: "ENR-LIVE-005",
        firstName: "Vikas",
        lastName: "Yadav",
        status: "REJECTED",
      },
    ],
  },
};

describe("CorporateLaunchpadEnrollments component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("loads and renders live enrollments from backend", async () => {
    getCorporateLaunchpadEnrollments.mockResolvedValue(mockLiveEnrollments);

    render(<EnrollLaunchpadProgram />);

    expect(screen.getByText("Loading Corporate Launchpad enrollments...")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Aarav Sharma/)).toBeInTheDocument();
      expect(screen.getByText("5 Total Tabs")).toBeInTheDocument();
    });
  });

  it("shows the profile the candidate chose as the job role, and never a made-up one", async () => {
    getCorporateLaunchpadEnrollments.mockResolvedValue({
      success: true,
      data: {
        data: [
          { _id: "a", firstName: "A", status: "PENDING", selectedProfile: "Data Science", jobRole: "Data Science" },
          { _id: "b", firstName: "B", status: "PENDING", application: { careerPreferences: { preferredJobRole: "Cloud Computing" } } },
          { _id: "c", firstName: "C", status: "PENDING" },
        ],
      },
    });

    render(<EnrollLaunchpadProgram />);

    await waitFor(() => {
      expect(screen.getByTestId("roles")).toHaveTextContent("Data Science|Cloud Computing|—");
    });
    expect(screen.getByTestId("roles")).not.toHaveTextContent("Software Developer");
  });

  it("renders empty state cleanly when API returns empty or fails", async () => {
    getCorporateLaunchpadEnrollments.mockResolvedValue({
      success: false,
      data: [],
    });

    render(<EnrollLaunchpadProgram />);

    await waitFor(() => {
      expect(screen.getByText("0 Total Tabs")).toBeInTheDocument();
    });
  });

  it("handles filtering, search, sorting, and pagination", async () => {
    getCorporateLaunchpadEnrollments.mockResolvedValue(mockLiveEnrollments);

    render(<EnrollLaunchpadProgram />);

    await waitFor(() => {
      expect(screen.getByText(/Aarav Sharma/)).toBeInTheDocument();
    });

    // Test Tab selection
    fireEvent.click(screen.getByText("Tab Rejected"));
    fireEvent.click(screen.getByText("Tab Not Approved"));
    fireEvent.click(screen.getByText("Tab Payment Due"));
    fireEvent.click(screen.getByText("Tab Onboarded"));

    // Test Search
    const searchInput = screen.getByLabelText("search");
    fireEvent.change(searchInput, { target: { value: "Aarav" } });

    // Test Role filter
    fireEvent.click(screen.getByText("Select Role"));

    // Test Date filters
    fireEvent.click(screen.getByText("Set From"));
    fireEvent.click(screen.getByText("Set To"));

    // Test Clear
    fireEvent.click(screen.getByText("Clear"));

    // Test Sorting
    fireEvent.click(screen.getByText("Sort Name"));
    fireEvent.click(screen.getByText("Sort Name")); // desc
    fireEvent.click(screen.getByText("Sort Amount"));

    // Test Pagination
    fireEvent.click(screen.getByText("Page 2"));
    fireEvent.click(screen.getByText("Size 25"));

    // Test Export CSV
    fireEvent.click(screen.getByText("Export CSV"));
  });

  it("opens modal and loads profile details", async () => {
    getCorporateLaunchpadEnrollments.mockResolvedValue(mockLiveEnrollments);
    getCorporateLaunchpadEnrollmentProfile.mockResolvedValue({
      success: true,
      data: { name: "Aarav Sharma", candidate: { firstName: "Aarav" } },
    });

    render(<EnrollLaunchpadProgram />);

    await waitFor(() => {
      expect(screen.getByText(/Aarav Sharma/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("View First"));

    await waitFor(() => {
      expect(screen.getByText(/Modal Profile/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Update Profile"));
    fireEvent.click(screen.getByText("Close Modal"));
  });
});

  it("handles profile error and empty export error", async () => {
    getCorporateLaunchpadEnrollments.mockResolvedValue({
      success: true,
      data: {
        data: [
          {
            _id: "enr-custom",
            enrollmentId: "CUSTOM_ID",
            firstName: "Unique",
            lastName: "Candidate",
            phone: "+91 9999999999",
            status: "PENDING",
            startDate: "2026-05-01",
            completedAt: "2026-06-01",
          },
        ],
      },
    });
    getCorporateLaunchpadEnrollmentProfile.mockRejectedValue(new Error("Failed"));

    render(<EnrollLaunchpadProgram />);

    await waitFor(() => {
      expect(screen.getByText(/Unique Candidate/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("View First"));

    // Filter to an impossible status so filteredStudents becomes empty
    fireEvent.click(screen.getByText("Tab Rejected"));
    fireEvent.click(screen.getByText("Export CSV"));
  });
