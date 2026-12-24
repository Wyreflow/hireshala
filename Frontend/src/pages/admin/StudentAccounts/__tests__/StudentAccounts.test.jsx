import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import StudentAccounts from "../StudentAccounts";
import * as candidateApi from "../../../../services/admin/candidate-management";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

vi.mock("../../../../services/admin/candidate-management", () => ({
  getCandidateAccountStats: vi.fn(),
  getCandidatesList: vi.fn(),
  exportCandidatesData: vi.fn(),
  toggleStudentStatus: vi.fn(),
  deleteStudent: vi.fn(),
  createStudent: vi.fn(),
  getStudentById: vi.fn(),
  updateStudentProfile: vi.fn(),
  uploadStudentResumeFile: vi.fn(),
  fetchStudentResumeBlob: vi.fn(),
}));

vi.mock("../components/StudentAccountsAnalytics", () => ({
  default: () => <div data-testid="analytics-mock" />,
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("StudentAccounts - Recent Login filter", () => {
  const FIXED_NOW = new Date("2026-12-06T12:00:00.000Z").getTime();
  const hoursAgoIso = (hours) => new Date(FIXED_NOW - hours * 60 * 60 * 1000).toISOString();
  const daysAgoIso = (days) => hoursAgoIso(days * 24);

  const sampleStudents = [
    {
      _id: "s1",
      name: "Aarav Recent",
      email: "aarav@example.com",
      gender: "Male",
      lastLogin: hoursAgoIso(12), // within 48h
    },
    {
      _id: "s2",
      name: "Bhavna Week",
      email: "bhavna@example.com",
      gender: "Female",
      lastLogin: daysAgoIso(4), // outside 48h, within 7d
    },
    {
      _id: "s3",
      name: "Chirag Month",
      email: "chirag@example.com",
      gender: "Male",
      lastLogin: daysAgoIso(20), // outside 7d, within 30d
    },
    {
      _id: "s4",
      name: "Divya Old",
      email: "divya@example.com",
      gender: "Female",
      lastLogin: daysAgoIso(45), // outside 30d
    },
    {
      _id: "s5",
      name: "Esha Never",
      email: "esha@example.com",
      gender: "Female",
      lastLogin: null, // never logged in
    },
    {
      _id: "s6",
      name: "Farhan Invalid",
      email: "farhan@example.com",
      gender: "Male",
      lastLogin: "not-a-date", // invalid date
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin" });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(FIXED_NOW);
    candidateApi.getCandidateAccountStats.mockResolvedValue({
      success: true,
      data: { totalAccounts: sampleStudents.length },
    });
    candidateApi.getStudentById.mockResolvedValue({
      success: true,
      data: sampleStudents[0],
    });
    candidateApi.getCandidatesList.mockResolvedValue({
      success: true,
      data: {
        students: sampleStudents,
        pagination: { total: sampleStudents.length, totalPages: 1 },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const openRecentLoginDropdown = () => {
    const trigger = screen.getByRole("button", { name: /Recent Login:/i });
    fireEvent.click(trigger);
  };

  it("renders Recent Login filter beside search and defaults to All Students", async () => {
    render(<StudentAccounts />);

    expect(screen.getByRole("button", { name: /Recent Login: All Students/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
      expect(screen.getByText("Esha Never")).toBeInTheDocument();
    });
  });

  it("filters students for 1 day, 2 days, 3 days, 7 days, 15 days, 30 days, Never Logged In, and All Students", async () => {
    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    const filterCases = [
      ["Last 1 Day", ["Aarav Recent"], ["Bhavna Week", "Esha Never"]],
      ["Last 2 Days", ["Aarav Recent"], ["Bhavna Week", "Esha Never", "Farhan Invalid"]],
      ["Last 3 Days", ["Aarav Recent"], ["Bhavna Week", "Esha Never"]],
      ["Last 7 Days", ["Aarav Recent", "Bhavna Week"], ["Chirag Month"]],
      ["Last 15 Days", ["Aarav Recent", "Bhavna Week"], ["Chirag Month"]],
      ["Last 30 Days", ["Aarav Recent", "Bhavna Week", "Chirag Month"], ["Divya Old"]],
      ["Never Logged In", ["Esha Never"], ["Aarav Recent", "Farhan Invalid"]],
      ["All Students", ["Divya Old", "Esha Never"], []],
    ];

    for (const [option, visibleNames, hiddenNames] of filterCases) {
      openRecentLoginDropdown();
      fireEvent.click(screen.getByRole("button", { name: option }));
      await waitFor(() => {
        visibleNames.forEach((name) => expect(screen.getByText(name)).toBeInTheDocument());
        hiddenNames.forEach((name) => expect(screen.queryByText(name)).not.toBeInTheDocument());
      });
    }
  }, 15000);

  it("combines search and existing filters with Recent Login and resets all filters", async () => {
    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    // Select Recent Login: 7 days
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 7 Days" }));

    // Select existing Gender filter: Female
    fireEvent.click(screen.getByRole("button", { name: /Gender: Select Gender/i }));
    fireEvent.click(screen.getByRole("button", { name: "Female" }));

    // Type search query
    const searchInput = screen.getByPlaceholderText(/Search by name, unique ID/i);
    fireEvent.change(searchInput, { target: { value: "Bhavna" } });

    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: "Bhavna",
          gender: "Female",
          recentLogin: "7d",
        })
      );
    });

    // Reset all filters
    fireEvent.click(screen.getByRole("button", { name: /Reset/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Recent Login: All Students/i })).toBeInTheDocument();
      expect(searchInput.value).toBe("");
      expect(candidateApi.getCandidatesList).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: undefined,
          gender: undefined,
          recentLogin: undefined,
        })
      );
    });
  });

  it("handles multi-page fetching and client-side pagination when Recent Login is active", async () => {
    const page1Students = Array.from({ length: 12 }, (_, i) => ({
      _id: `p1_${i}`,
      name: `Recent Student ${i + 1}`,
      email: `recent${i + 1}@example.com`,
      lastLogin: hoursAgoIso(2),
    }));
    const page2Students = [
      {
        _id: "p2_1",
        name: "Recent Student 13",
        email: "recent13@example.com",
        lastLogin: hoursAgoIso(3),
      },
      {
        _id: "p2_old",
        name: "Old Student",
        email: "old@example.com",
        lastLogin: daysAgoIso(60),
      },
    ];

    candidateApi.getCandidatesList.mockImplementation(async (params) => {
      if (params.page === 2) {
        return {
          success: true,
          data: { students: page2Students, pagination: { total: 14, totalPages: 2 } },
        };
      }
      return {
        success: true,
        data: { students: page1Students, pagination: { total: 14, totalPages: 2 } },
      };
    });

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Recent Student 1")).toBeInTheDocument());

    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 2 Days" }));

    await waitFor(() => {
      expect(screen.getByText("Recent Student 1")).toBeInTheDocument();
      expect(screen.getByText("Recent Student 10")).toBeInTheDocument();
      expect(screen.queryByText("Recent Student 11")).not.toBeInTheDocument();
      expect(screen.queryByText("Old Student")).not.toBeInTheDocument();
    });

    // Navigate to page 2
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await waitFor(() => {
      expect(screen.getByText("Recent Student 11")).toBeInTheDocument();
      expect(screen.getByText("Recent Student 13")).toBeInTheDocument();
      expect(screen.queryByText("Old Student")).not.toBeInTheDocument();
    });
  });

  it("displays loading state and API error state safely", async () => {
    let resolveList;
    candidateApi.getCandidatesList.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveList = resolve;
        })
    );

    render(<StudentAccounts />);
    expect(screen.getByText("Loading registered users...")).toBeInTheDocument();

    await act(async () => {
      resolveList({ success: false, message: "Network error loading students" });
    });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Network error loading students");
    });

    // Also test rejected promise
    candidateApi.getCandidatesList.mockRejectedValueOnce(new Error("Server unavailable"));
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Never Logged In" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Server unavailable");
    });
  });

  it("respects backend max limit of 100, fetches >1000 students across batches, deduplicates, and resets to page 1 on filter change", async () => {
    // Simulate 1,105 students across 12 pages (limit 100 per page)
    candidateApi.getCandidatesList.mockImplementation(async (params) => {
      expect(params.limit).toBeLessThanOrEqual(100);
      const page = params.page || 1;
      if (!params.recentLogin) {
        return {
          success: true,
          data: {
            students: sampleStudents,
            pagination: { total: 1105, limit: params.limit, totalPages: 12 },
          },
        };
      }
      if (page === 12) {
        return {
          success: true,
          data: {
            students: [
              // Include a duplicate _id from page 1 and a genuinely matching student on page 12
              { _id: "batch_dup", name: "Dup Student", lastLogin: hoursAgoIso(1) },
              { _id: "page12_match", name: "Page 12 Recent", lastLogin: hoursAgoIso(2) },
            ],
            pagination: { total: 1105, limit: 100, totalPages: 12 },
          },
        };
      }
      if (page === 1) {
        return {
          success: true,
          data: {
            students: [{ _id: "batch_dup", name: "Dup Student", lastLogin: hoursAgoIso(1) }],
            pagination: { total: 1105, limit: 100, totalPages: 12 },
          },
        };
      }
      return {
        success: true,
        data: {
          students: [{ _id: `old_${page}`, name: `Old ${page}`, lastLogin: daysAgoIso(90) }],
          pagination: { total: 1105, limit: 100, totalPages: 12 },
        },
      };
    });

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    // Go to page 2 first, then change Recent Login filter -> must reset to page 1
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 2 Days" }));

    await waitFor(() => {
      expect(screen.getByText("Dup Student")).toBeInTheDocument();
      expect(screen.getByText("Page 12 Recent")).toBeInTheDocument();
    });
    // Verify deduplication: Dup Student should appear only once
    expect(screen.getAllByText("Dup Student")).toHaveLength(1);
    // Verify active page reset to 1
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
  });

  it("exports only students matching the active Recent Login filter", async () => {
    candidateApi.exportCandidatesData.mockResolvedValue({
      success: true,
      data: sampleStudents,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 2 Days" }));
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export Table \(CSV\)/i }));

    await waitFor(() => {
      expect(candidateApi.exportCandidatesData).toHaveBeenCalledWith(
        expect.objectContaining({ recentLogin: "2d", format: "csv" })
      );
      expect(clickSpy).toHaveBeenCalled();
    });
    clickSpy.mockRestore();
  });

  it("shows empty state when no students match Recent Login and restores list when cleared via X button", async () => {
    const onlyOldStudents = [
      { _id: "old1", name: "Old Only", email: "oldonly@example.com", lastLogin: daysAgoIso(90) },
    ];
    candidateApi.getCandidatesList.mockResolvedValue({
      success: true,
      data: {
        students: onlyOldStudents,
        pagination: { total: 1, totalPages: 1 },
      },
    });

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Old Only")).toBeInTheDocument());

    // Select Last 2 Days -> empty result
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 2 Days" }));
    await waitFor(() => {
      expect(screen.getByText("No users found matching your selected filters.")).toBeInTheDocument();
    });

    // Clear Recent Login filter using inline Clear (X) button
    fireEvent.click(screen.getByTitle("Clear"));
    await waitFor(() => {
      expect(screen.getByText("Old Only")).toBeInTheDocument();
      expect(candidateApi.getCandidatesList).toHaveBeenLastCalledWith(
        expect.objectContaining({ recentLogin: undefined, page: 1 })
      );
    });
  });

  it("keeps Recent Login and Last Login Date independent and combines them with AND logic", async () => {
    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    // Select Recent Login: Last 3 Days
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 3 Days" }));
    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenLastCalledWith(
        expect.objectContaining({ recentLogin: "3d", period: "all" })
      );
    });

    // Open Last Login Date popover and select Last 7 Days preset
    fireEvent.click(screen.getByRole("button", { name: /Last Login Date/i }));
    fireEvent.click(screen.getByRole("button", { name: "Last 7 Days" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Recent Login: Last 3 Days/i })).toBeInTheDocument();
      expect(candidateApi.getCandidatesList).toHaveBeenLastCalledWith(
        expect.objectContaining({
          recentLogin: "3d",
          period: "all",
          lastLoginStartDate: expect.any(String),
          lastLoginEndDate: expect.any(String),
        })
      );
    });

    // Change Recent Login to Last 7 Days -> Last Login Date remains selected
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 7 Days" }));
    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenLastCalledWith(
        expect.objectContaining({
          recentLogin: "7d",
          period: "all",
          lastLoginStartDate: expect.any(String),
          lastLoginEndDate: expect.any(String),
        })
      );
    });
  });

  it("exports with active metric period, falls back to table users, and handles export errors", async () => {
    candidateApi.exportCandidatesData.mockResolvedValueOnce({
      success: true,
      data: [],
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Created Today/i }));
    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenLastCalledWith(
        expect.objectContaining({ period: "today" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export Table \(CSV\)/i }));

    await waitFor(() => {
      expect(candidateApi.exportCandidatesData).toHaveBeenCalledWith(
        expect.objectContaining({ period: "today", format: "csv" })
      );
      expect(clickSpy).toHaveBeenCalled();
    });

    candidateApi.exportCandidatesData.mockRejectedValueOnce(new Error("Export failed"));
    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export Table \(Excel\)/i }));

    await waitFor(() => {
      expect(candidateApi.exportCandidatesData).toHaveBeenCalledTimes(2);
    });
    clickSpy.mockRestore();
  });

  it("renders table error inside an accessible alert container", async () => {
    candidateApi.getCandidatesList.mockResolvedValueOnce({
      success: false,
      message: "Failed to load candidates",
    });

    render(<StudentAccounts />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Failed to load candidates");
  });

  it("switches to Interactive Analytics tab, opens a student view modal, and returns to table", async () => {
    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    const viewButtons = screen.getAllByRole("button", { name: /View/i });
    fireEvent.click(viewButtons[0]);
    await waitFor(() => {
      expect(candidateApi.getStudentById).toHaveBeenCalledWith("s1");
      expect(screen.getAllByText("aarav@example.com").length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.click(screen.getByRole("button", { name: /Interactive Analytics/i }));
    expect(await screen.findByTestId("analytics-mock")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Accounts Table/i }));
    expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
  });

  it("exports genuine .xlsx file when Excel format is selected and supports block/delete actions", async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const setAttrSpy = vi.spyOn(HTMLAnchorElement.prototype, "setAttribute");
    const createdBlobs = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob) => {
      createdBlobs.push(blob);
      return "blob:excel-test";
    });
    URL.revokeObjectURL = vi.fn();

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export Table \(Excel\)/i }));

    await waitFor(() => {
      expect(candidateApi.exportCandidatesData).toHaveBeenCalledWith(
        expect.objectContaining({ format: "excel" })
      );
      expect(setAttrSpy).toHaveBeenCalledWith(
        "download",
        expect.stringMatching(/^hireshala_candidates_.*\.xlsx$/)
      );
      expect(createdBlobs[0]?.type).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
    });

    // Open View modal, block student, then delete student
    const viewButtons = screen.getAllByRole("button", { name: /View/i });
    fireEvent.click(viewButtons[0]);
    const modalBlockBtn = await screen.findByRole("button", { name: /^Block Account$/i });
    fireEvent.click(modalBlockBtn);

    const reasonInput = await screen.findByLabelText(/Reason for blocking/i);
    fireEvent.change(reasonInput, { target: { value: "Policy violation" } });
    const confirmBlockButtons = screen.getAllByRole("button", { name: /^Block Account$/i });
    fireEvent.click(confirmBlockButtons[confirmBlockButtons.length - 1]);
    await waitFor(() => {
      expect(candidateApi.toggleStudentStatus).toHaveBeenCalledWith(
        "s1",
        expect.objectContaining({ isBlocked: true, reason: "Policy violation" })
      );
    });

    const modalDeleteBtn = screen.getByRole("button", { name: /^Delete$/i });
    fireEvent.click(modalDeleteBtn);
    const confirmDeleteBtn = await screen.findByRole("button", { name: /Delete Account/i });
    fireEvent.click(confirmDeleteBtn);
    await waitFor(() => {
      expect(candidateApi.deleteStudent).toHaveBeenCalledWith("s1");
    });

    // Pagination page change
    const page2Btn = screen.queryByRole("button", { name: "2" });
    if (page2Btn) {
      fireEvent.click(page2Btn);
      await waitFor(() => {
        expect(candidateApi.getCandidatesList).toHaveBeenCalledWith(
          expect.objectContaining({ page: 2 })
        );
      });
    }

    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    setAttrSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it("handles metric card period/status filters, page size change, modal cancel, and API errors", async () => {
    candidateApi.getCandidateAccountStats.mockResolvedValue({
      success: true,
      data: {
        totalAccounts: 50,
        accountsCreatedToday: 5,
        accountsCreatedThisMonth: 20,
        accountsCreatedThisYear: 45,
        incompleteProfile: 15,
        completedProfile: 35,
      },
    });
    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    // Click metric cards for month, year, and incomplete profile
    fireEvent.click(screen.getByText("Created This Month"));
    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenCalledWith(
        expect.objectContaining({ period: "this_month" })
      );
    });

    fireEvent.click(screen.getByText("Created This Year"));
    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenCalledWith(
        expect.objectContaining({ period: "this_year" })
      );
    });

    fireEvent.click(screen.getAllByText("Incomplete Profile")[0]);
    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenCalledWith(
        expect.objectContaining({ profileStatus: "incomplete" })
      );
    });

    // Change page size
    const pageSizeSelect = screen.getByRole("combobox");
    fireEvent.change(pageSizeSelect, { target: { value: "25" } });
    await waitFor(() => {
      expect(candidateApi.getCandidatesList).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 25, page: 1 })
      );
    });

    // Open View modal -> open Block modal and cancel, then trigger block/delete API errors
    const viewButtons = screen.getAllByRole("button", { name: /View/i });
    fireEvent.click(viewButtons[0]);
    const modalBlockBtn = await screen.findByRole("button", { name: /^Block Account$/i });
    fireEvent.click(modalBlockBtn);
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));

    candidateApi.toggleStudentStatus.mockRejectedValueOnce(new Error("Block failed"));
    fireEvent.click(screen.getByRole("button", { name: /^Block Account$/i }));
    const reasonInput = await screen.findByLabelText(/Reason for blocking/i);
    fireEvent.change(reasonInput, { target: { value: "Test" } });
    const confirmBlockBtns = screen.getAllByRole("button", { name: /^Block Account$/i });
    fireEvent.click(confirmBlockBtns[confirmBlockBtns.length - 1]);
    await waitFor(() => expect(candidateApi.toggleStudentStatus).toHaveBeenCalled());

    // Open Delete modal and cancel, then trigger delete API error
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));

    candidateApi.deleteStudent.mockRejectedValueOnce(new Error("Delete failed"));
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Delete Account/i }));
    await waitFor(() => expect(candidateApi.deleteStudent).toHaveBeenCalled());

    // Export downloadUrl branch
    candidateApi.exportCandidatesData.mockResolvedValueOnce({
      success: true,
      data: { downloadUrl: "https://example.com/export.xlsx" },
    });
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    fireEvent.click(screen.getByRole("button", { name: /^Export$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export Table \(Excel\)/i }));
    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith(
        "https://example.com/export.xlsx",
        "_blank",
        "noopener,noreferrer",
      ),
    );
    openSpy.mockRestore();
  });

  it("updates the student row smoothly when CandidateViewModal saves edited student details", async () => {
    const nowIso = new Date().toISOString();
    candidateApi.getCandidatesList.mockResolvedValueOnce({
      success: true,
      data: {
        students: [
          {
            _id: "cand-edit-1",
            candidateId: "cand-edit-1",
            userId: "user-edit-1",
            firstName: "Aditi",
            lastName: "Sharma",
            email: "aditi@example.com",
            collegeName: "Old College",
            currentCity: "Pune",
            currentState: "Maharashtra",
            birthplaceState: "Maharashtra",
            lastLogin: nowIso,
            profileCompleted: false,
            profileCompletionPercentage: 60,
          },
        ],
        pagination: { total: 1, totalPages: 1 },
      },
    });
    candidateApi.getStudentById.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          _id: "cand-edit-1",
          userId: { _id: "user-edit-1", email: "aditi@example.com" },
          firstName: "Aditi",
          lastName: "Sharma",
          personal: {
            currentAddress: { city: "Pune", state: "Maharashtra" },
            permanentAddress: { address: { state: "Maharashtra" } },
          },
          academics: { higherEducation: { collegeName: "Old College" } },
          programEnrollments: [],
          paidServices: [],
          applications: [],
        },
      },
    });
    candidateApi.updateStudentProfile.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          _id: "cand-edit-1",
          userId: { _id: "user-edit-1", email: "aditi@example.com" },
          firstName: "Aditi",
          lastName: "Sharma",
          academics: { higherEducation: { collegeName: "IIT Delhi" } },
        },
      },
    });

    render(<StudentAccounts />);
    fireEvent.click((await screen.findAllByRole("button", { name: /View/i }))[0]);
    fireEvent.click(await screen.findByRole("button", { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText("College"), { target: { value: "IIT Delhi" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(candidateApi.updateStudentProfile).toHaveBeenCalledWith("cand-edit-1", {
        collegeName: "IIT Delhi",
      });
    });
    const updatedCollegeNodes = await screen.findAllByText("IIT Delhi");
    expect(updatedCollegeNodes.length).toBeGreaterThanOrEqual(2);
  });

  it("filters out mismatched birthplaceState rows returned by backend when Birthplace State is selected", async () => {
    candidateApi.getCandidatesList.mockImplementation(async (params) => {
      if (params?.birthplaceState === "Madhya Pradesh") {
        return {
          success: true,
          data: {
            students: [
              {
                _id: "mp-1",
                name: "Riya MP",
                email: "riya@example.com",
                currentState: "Madhya Pradesh",
                birthplaceState: "Madhya Pradesh",
                collegeState: "Madhya Pradesh",
              },
              {
                _id: "bihar-1",
                name: "Kajal Bihar",
                email: "kajal@example.com",
                currentState: "Madhya Pradesh",
                birthplaceState: "Bihar",
                collegeState: "Madhya Pradesh",
              },
            ],
            pagination: { total: 2, totalPages: 1 },
          },
        };
      }
      return {
        success: true,
        data: {
          students: sampleStudents,
          pagination: { total: sampleStudents.length, totalPages: 1 },
        },
      };
    });

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /^Birthplace State:/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^Madhya Pradesh$/i }));

    await waitFor(() => {
      expect(screen.getByText("Riya MP")).toBeInTheDocument();
      expect(screen.queryByText("Kajal Bihar")).not.toBeInTheDocument();
    });
  });

  const openCandidateModalAsSubAdmin = async (actions) => {
    tokenStorage.setVerifiedUser({
      role: "subadmin",
      permissions: [{ module: "student-account-status", actions }],
    });

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole("button", { name: /View/i })[0]);
    expect(await screen.findByText(/Candidate Profile Details/i)).toBeInTheDocument();
  };

  it("hides Edit, Delete, and Block Account buttons in CandidateViewModal for a view-only sub-admin", async () => {
    await openCandidateModalAsSubAdmin(["view"]);

    expect(screen.getAllByText("aarav@example.com").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole("button", { name: /^Edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Delete$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Block Account/i })).not.toBeInTheDocument();
  });

  it("shows Edit, Delete, and Block Account buttons in CandidateViewModal for an edit-enabled sub-admin", async () => {
    await openCandidateModalAsSubAdmin(["view", "edit"]);

    expect(screen.getByRole("button", { name: /^Edit$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Delete$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Block Account/i })).toBeInTheDocument();
  });

  it("enforces 10-digit numeric mobile number input and validation in CandidateViewModal", async () => {
    await openCandidateModalAsSubAdmin(["view", "edit"]);

    fireEvent.click(screen.getByRole("button", { name: /Personal Details/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Edit$/i }));

    const mobileInput = screen.getByLabelText(/Mobile Number/i);
    expect(mobileInput).toHaveAttribute("maxLength", "10");
    expect(mobileInput).toHaveAttribute("inputMode", "numeric");

    fireEvent.change(mobileInput, { target: { value: "98ab7654321099" } });
    expect(mobileInput).toHaveValue("9876543210");

    fireEvent.change(mobileInput, { target: { value: "12345" } });
    expect(mobileInput).toHaveValue("12345");
    fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

    expect(candidateApi.updateStudentProfile).not.toHaveBeenCalled();

    fireEvent.change(mobileInput, { target: { value: "9123456789" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

    await waitFor(() => {
      expect(candidateApi.updateStudentProfile).toHaveBeenCalledWith(
        "s1",
        expect.objectContaining({ mobileNo: "9123456789" })
      );
    });
  });

  it("displays N/A in Open to Work column when profile completion is below 100% and Yes/No when 100%", async () => {
    const rows = [
      {
        _id: "otw-1",
        name: "Incomplete Open",
        email: "inc-yes@example.com",
        profileCompletionPercentage: 80,
        openToWork: true,
      },
      {
        _id: "otw-2",
        name: "Incomplete Closed",
        email: "inc-no@example.com",
        profileCompletionPercentage: 60,
        openToWork: false,
      },
      {
        _id: "otw-3",
        name: "Complete Open",
        email: "comp-yes@example.com",
        profileCompletionPercentage: 100,
        profileCompleted: true,
        openToWork: true,
      },
      {
        _id: "otw-4",
        name: "Complete Closed",
        email: "comp-no@example.com",
        profileCompletionPercentage: 100,
        profileCompleted: true,
        openToWork: false,
      },
    ];

    candidateApi.getCandidatesList.mockResolvedValueOnce({
      success: true,
      data: {
        students: rows,
        pagination: { total: rows.length, totalPages: 1 },
      },
    });

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Incomplete Open")).toBeInTheDocument());

    const headers = screen.getAllByRole("columnheader");
    const openToWorkColIndex = headers.findIndex(
      (th) => th.textContent?.trim() === "Open to Work"
    );
    expect(openToWorkColIndex).toBeGreaterThan(-1);

    const getOpenToWorkCellText = (studentName) => {
      const tr = screen.getByText(studentName).closest("tr");
      return tr.querySelectorAll("td")[openToWorkColIndex].textContent?.trim();
    };

    expect(getOpenToWorkCellText("Incomplete Open")).toBe("N/A");
    expect(getOpenToWorkCellText("Incomplete Closed")).toBe("N/A");
    expect(getOpenToWorkCellText("Complete Open")).toBe("Yes");
    expect(getOpenToWorkCellText("Complete Closed")).toBe("No");
  });

  it("synchronizes Block and Unblock confirmation modal immediately without refreshing and preserves status on API failure", async () => {
    candidateApi.toggleStudentStatus.mockResolvedValue({
      success: true,
      data: { isBlocked: true },
    });

    render(<StudentAccounts />);
    await waitFor(() => expect(screen.getByText("Aarav Recent")).toBeInTheDocument());

    // Open Candidate Profile Details modal for active student s1
    fireEvent.click(screen.getAllByRole("button", { name: /View/i })[0]);
    expect(await screen.findByText(/Candidate Profile Details/i)).toBeInTheDocument();
    expect(screen.getByText("Active Account")).toBeInTheDocument();

    // Test 1: Active -> Block
    fireEvent.click(screen.getByRole("button", { name: /^Block Account$/i }));
    expect(await screen.findByText("Block Candidate Account")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Reason for blocking/i), {
      target: { value: "Policy violation" },
    });
    const dialogButtons = screen.getAllByRole("button", { name: /^Block Account$/i });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);

    await waitFor(() => {
      expect(candidateApi.toggleStudentStatus).toHaveBeenCalledWith("s1", {
        isBlocked: true,
        reason: "Policy violation",
      });
    });
    expect(await screen.findByText("Blocked Account")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Unblock Account$/i })).toBeInTheDocument();

    // Test 2: Blocked -> click Unblock immediately without refresh -> shows Unblock Candidate Account popup
    fireEvent.click(screen.getByRole("button", { name: /^Unblock Account$/i }));
    expect(await screen.findByText("Unblock Candidate Account")).toBeInTheDocument();
    expect(screen.queryByText("Block Candidate Account")).not.toBeInTheDocument();

    // Test 5 (part A): Failed Unblock API response preserves Blocked status and Unblock action
    candidateApi.toggleStudentStatus.mockResolvedValueOnce({
      success: false,
      message: "Unblock request failed",
    });
    const unblockDialogButtonsFail = screen.getAllByRole("button", { name: /^Unblock Account$/i });
    fireEvent.click(unblockDialogButtonsFail[unblockDialogButtonsFail.length - 1]);

    await waitFor(() => expect(candidateApi.toggleStudentStatus).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Blocked Account")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Unblock Account$/i }));
    expect(await screen.findByText("Unblock Candidate Account")).toBeInTheDocument();

    // Test 3: Blocked -> Unblock -> Active
    candidateApi.toggleStudentStatus.mockResolvedValueOnce({
      success: true,
      data: { isBlocked: false },
    });
    const unblockDialogButtons = screen.getAllByRole("button", { name: /^Unblock Account$/i });
    fireEvent.click(unblockDialogButtons[unblockDialogButtons.length - 1]);

    await waitFor(() => {
      expect(candidateApi.toggleStudentStatus).toHaveBeenLastCalledWith("s1", {
        isBlocked: false,
        reason: "",
      });
    });
    expect(await screen.findByText("Active Account")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Block Account$/i })).toBeInTheDocument();

    // Test 4: Active -> click Block immediately without refresh -> shows Block Candidate Account popup
    fireEvent.click(screen.getByRole("button", { name: /^Block Account$/i }));
    expect(await screen.findByText("Block Candidate Account")).toBeInTheDocument();
    expect(screen.queryByText("Unblock Candidate Account")).not.toBeInTheDocument();
  });
});
