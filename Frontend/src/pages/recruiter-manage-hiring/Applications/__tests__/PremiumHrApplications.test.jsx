import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../../../services/recruiter/recruiter-candidate&interview", () => ({
  getRecruiterApplicationStats: vi.fn(),
  getRecruiterApplications: vi.fn(),
  getCandidateApplicationProfile: vi.fn(),
  updateRecruiterApplicationStatus: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

import {
  getRecruiterApplicationStats,
  getRecruiterApplications,
  updateRecruiterApplicationStatus,
} from "../../../../services/recruiter/recruiter-candidate&interview";
import PremiumHrApplications from "../Applications";

const mockApplicationsPayload = [
  {
    _id: "app-hr-1",
    applicationType: "JOB",
    status: "APPLIED",
    candidateId: {
      _id: "u-hr-1",
      firstName: "Priya",
      lastName: "Nair",
      email: "priya.nair@gmail.com",
      personal: { contactNumber: "9811223344" },
      preferences: { skills: ["React", "TypeScript"] },
    },
    jobId: {
      _id: "j-hr-1",
      title: "Senior Frontend Engineer",
      department: "Engineering",
      package: { isNotDisclosed: false, minCTC: 1200000, maxCTC: 1800000 },
    },
  },
  {
    _id: "app-hr-2",
    applicationType: "INTERNSHIP",
    status: "SHORTLISTED",
    candidateId: {
      _id: "u-hr-2",
      firstName: "Rohan",
      lastName: "Verma",
      email: null,
      personal: { contactNumber: "9822334455" },
      skills: ["Python"],
    },
    internshipId: {
      _id: "i-hr-2",
      title: "Product Intern",
      department: "Engineering",
      internshipType: "Paid",
      stipend: { min: 15000, max: 20000 },
    },
  },
];

describe("Premium HR Recruiter Portal - Candidate Applications", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    getRecruiterApplicationStats.mockResolvedValue({
      success: true,
      data: { total: 12, applied: 6, shortlisted: 4, selected: 2 },
    });
    getRecruiterApplications.mockImplementation(async (params = {}) => {
      let filtered = mockApplicationsPayload;
      if (params.applicationType === "INTERNSHIP") {
        filtered = mockApplicationsPayload.filter((a) => a.applicationType === "INTERNSHIP");
      } else if (params.applicationType === "JOB") {
        filtered = mockApplicationsPayload.filter((a) => a.applicationType === "JOB");
      }
      if (params.status === "SHORTLISTED") {
        filtered = filtered.filter((a) => a.status === "SHORTLISTED");
      }
      return {
        success: true,
        data: {
          applications: filtered,
          pagination: {
            page: params.page || 1,
            limit: params.limit || 10,
            total: 12,
            totalPages: 2,
          },
        },
      };
    });
    updateRecruiterApplicationStatus.mockResolvedValue({
      success: true,
      data: { status: "SHORTLISTED" },
    });
  });

  it("renders Email immediately after Candidate, removes Engineering label, handles missing email, and keeps filters, actions, and pagination working", async () => {
    render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/applications"]}>
        <PremiumHrApplications />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Priya Nair")).toBeInTheDocument();
    });

    // Verify exact column ordering: Candidate -> Email -> Position -> remaining columns
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
    expect(headers).toEqual([
      "S.NO.",
      "CANDIDATE",
      "EMAIL",
      "POSITION",
      "TYPE",
      "MOBILE NO.",
      "EXPERIENCE",
      "SKILLS",
      "SALARY / STIPEND",
      "STATUS",
      "ACTION",
    ]);

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);

    // Row 1: Candidate name only in Candidate cell, email in Email cell, no duplication, no Engineering
    const row1Cells = within(rows[0]).getAllByRole("cell");
    expect(row1Cells[1]).toHaveTextContent("Priya Nair");
    expect(row1Cells[1]).not.toHaveTextContent("priya.nair@gmail.com");
    expect(row1Cells[2]).toHaveTextContent("priya.nair@gmail.com");
    expect(row1Cells[3]).toHaveTextContent("Senior Frontend Engineer");
    expect(row1Cells[3]).not.toHaveTextContent("Engineering");
    expect(within(rows[0]).getAllByText("priya.nair@gmail.com")).toHaveLength(1);

    // Row 2: Missing email handled gracefully without breaking table, position preserved, Engineering removed
    const row2Cells = within(rows[1]).getAllByRole("cell");
    expect(row2Cells[1]).toHaveTextContent("Rohan Verma");
    expect(row2Cells[2]).toHaveTextContent("—");
    expect(row2Cells[3]).toHaveTextContent("Product Intern");
    expect(row2Cells[3]).not.toHaveTextContent("Engineering");

    expect(screen.queryByText("Engineering")).not.toBeInTheDocument();

    // Filters: position filter narrows client-side cleanly
    const comboboxes = screen.getAllByRole("combobox");
    const positionSelect = comboboxes.find((el) =>
      within(el).queryByRole("option", { name: "All Positions" })
    );
    fireEvent.change(positionSelect, { target: { value: "Product Intern" } });
    expect(screen.queryByText("Priya Nair")).not.toBeInTheDocument();
    expect(screen.getByText("Rohan Verma")).toBeInTheDocument();

    fireEvent.change(positionSelect, { target: { value: "All" } });
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();

    // Pagination: clicking Next page requests page 2
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => {
      expect(getRecruiterApplications).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 10 })
      );
    });

    // Actions: Shortlist confirmation modal triggers status update
    const updatedRow1 = screen.getAllByRole("row").slice(1)[0];
    fireEvent.click(within(updatedRow1).getByRole("button", { name: /^Shortlist$/i }));
    const confirmBtn = await screen.findByRole("button", { name: /Yes, Shortlist/i });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(updateRecruiterApplicationStatus).toHaveBeenCalledWith("app-hr-1", "SHORTLISTED");
    });
  });

  it("renders Shortlist, Select, and Reject actions after interview is scheduled in Premium HR portal", async () => {
    getRecruiterApplications.mockResolvedValue({
      success: true,
      data: {
        applications: [
          {
            _id: "app-hr-int-1",
            applicationType: "JOB",
            status: "INTERVIEW_SCHEDULED",
            candidateId: {
              _id: "u-hr-int-1",
              firstName: "Kabir",
              lastName: "Mehta",
              email: "kabir.mehta@gmail.com",
            },
            jobId: {
              _id: "j-hr-int-1",
              title: "Backend Engineer",
            },
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });

    render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/applications"]}>
        <PremiumHrApplications />
      </MemoryRouter>
    );

    const row = (await screen.findByText("Kabir Mehta")).closest("tr");
    expect(within(row).getByText("Interview Scheduled")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: /^Shortlist$/i })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: /^Select$/i })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: /^Reject$/i })).toBeInTheDocument();

    fireEvent.click(within(row).getByRole("button", { name: /^Reject$/i }));
    const confirmBtn = await screen.findByRole("button", { name: /Yes, Reject Candidate/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(updateRecruiterApplicationStatus).toHaveBeenCalledWith("app-hr-int-1", "REJECTED");
    });
  });
});
