import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const { mockGet, mockExportToCsv } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockExportToCsv: vi.fn(),
}));

vi.mock("../../../../utils/api", () => ({
  default: { get: mockGet, post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("../../../../components/admin/common", async () => {
  const actual = await vi.importActual("../../../../components/admin/common");
  return { ...actual, exportToCsv: mockExportToCsv };
});

import ManagedHiring from "../PremiumJobsHrRecruiter";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

describe("PremiumJobsHrRecruiter HR export", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockExportToCsv.mockReset();
    localStorage.clear();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
  });

  afterEach(() => {
    cleanup();
  });

  it("exports CSV with ID and HR Name as separate header columns", async () => {
    mockGet.mockImplementation(async (url) => {
      if (url.includes("/accounts")) {
        return {
          data: {
            success: true,
            data: [
              {
                id: "1",
                hrId: "65f1234567890abcde001090",
                name: "Ananya Sharma",
                email: "ananya@hireshala.com",
                mobile: "+91 98765 43210",
                status: "Active",
                today: 2,
                thisMonth: 10,
                thisYear: 50,
                allTime: 200,
                categories: ["Internships"],
              },
            ],
          },
        };
      }
      return { data: { success: true, data: [] } };
    });

    render(<ManagedHiring />);

    await waitFor(() => {
      expect(screen.getAllByText("HR-1090").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Ananya Sharma").length).toBeGreaterThan(0);
    });

    const exportButtons = screen.getAllByRole("button", { name: /Export Data/i });
    fireEvent.click(exportButtons[exportButtons.length - 1]);

    expect(mockExportToCsv).toHaveBeenCalledTimes(1);
    const [, headers, rows] = mockExportToCsv.mock.calls[0];
    expect(headers.slice(0, 2)).toEqual(["ID", "HR Name"]);
    expect(rows[0].slice(0, 2)).toEqual(["HR-1090", "Ananya Sharma"]);
  });
});
