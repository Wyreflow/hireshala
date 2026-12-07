import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import StudentAccounts from "../StudentAccounts";
import * as candidateApi from "../../../../services/admin/candidate-management";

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

    // 1 day (rolling 24 hours)
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 1 Day" }));
    await waitFor(() => {
      expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
      expect(screen.queryByText("Bhavna Week")).not.toBeInTheDocument();
      expect(screen.queryByText("Esha Never")).not.toBeInTheDocument();
    });

    // 2 days (rolling 48 hours)
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 2 Days" }));
    await waitFor(() => {
      expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
      expect(screen.queryByText("Bhavna Week")).not.toBeInTheDocument();
      expect(screen.queryByText("Esha Never")).not.toBeInTheDocument();
      expect(screen.queryByText("Farhan Invalid")).not.toBeInTheDocument();
    });

    // 3 days (rolling 72 hours)
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 3 Days" }));
    await waitFor(() => {
      expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
      expect(screen.queryByText("Bhavna Week")).not.toBeInTheDocument();
      expect(screen.queryByText("Esha Never")).not.toBeInTheDocument();
    });

    // 7 days
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 7 Days" }));
    await waitFor(() => {
      expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
      expect(screen.getByText("Bhavna Week")).toBeInTheDocument();
      expect(screen.queryByText("Chirag Month")).not.toBeInTheDocument();
    });

    // 15 days
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 15 Days" }));
    await waitFor(() => {
      expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
      expect(screen.getByText("Bhavna Week")).toBeInTheDocument();
      expect(screen.queryByText("Chirag Month")).not.toBeInTheDocument();
    });

    // 30 days
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Last 30 Days" }));
    await waitFor(() => {
      expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
      expect(screen.getByText("Bhavna Week")).toBeInTheDocument();
      expect(screen.getByText("Chirag Month")).toBeInTheDocument();
      expect(screen.queryByText("Divya Old")).not.toBeInTheDocument();
    });

    // Never Logged In
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Never Logged In" }));
    await waitFor(() => {
      expect(screen.getByText("Esha Never")).toBeInTheDocument();
      expect(screen.queryByText("Aarav Recent")).not.toBeInTheDocument();
      expect(screen.queryByText("Farhan Invalid")).not.toBeInTheDocument();
    });

    // Back to All Students
    openRecentLoginDropdown();
    fireEvent.click(screen.getByRole("button", { name: "All Students" }));
    await waitFor(() => {
      expect(screen.getByText("Divya Old")).toBeInTheDocument();
      expect(screen.getByText("Esha Never")).toBeInTheDocument();
    });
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
    expect(screen.getByTestId("analytics-mock")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Accounts Table/i }));
    expect(screen.getByText("Aarav Recent")).toBeInTheDocument();
  });
});
