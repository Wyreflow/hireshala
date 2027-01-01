import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ADMIN_PORTAL_MODULES } from "../../SubAdminManagement/subAdminModules";
import {
  FRONTEND_TO_BACKEND_MODULE_MAP,
  canSubAdminAccessAdminPath,
  getGrantedFrontendModuleIds,
} from "../../../../utils/helper/subAdminAccess";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import AdminCreatedRecruiters from "../AdminCreatedRecruiters";

const mockGetAdminCreatedRecruiters = vi.fn();
const mockCreateAdminCreatedRecruiter = vi.fn();

vi.mock("../../../../services/admin/admin-created-recruiters", () => ({
  getAdminCreatedRecruiters: (...args) => mockGetAdminCreatedRecruiters(...args),
  createAdminCreatedRecruiter: (...args) =>
    mockCreateAdminCreatedRecruiter(...args),
  getAdminCreatedRecruiterOverview: vi.fn(),
  updateAdminCreatedRecruiterProfile: vi.fn(),
  updateAdminCreatedRecruiterCompany: vi.fn(),
  updateAdminCreatedRecruiterAccess: vi.fn(),
  updateAdminCreatedRecruiterStatus: vi.fn(),
  updateAdminCreatedRecruiterPlan: vi.fn(),
}));

describe("Admin Created Recruiters & SubAdmin Access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin" });

    mockGetAdminCreatedRecruiters.mockResolvedValue({
      success: true,
      data: {
        data: {
          recruiters: [
            {
              id: "rec-1",
              recruiterId: "HSR1001",
              recruiterName: "Neha Verma",
              companyName: "Acme Corp",
              companyEmail: "neha@acmecorp.com",
              personalEmail: "neha@acmecorp.com",
              contactNumber: "9876543210",
              designation: "HR Lead",
              location: "Bengaluru",
              companySize: "11–50 employees",
              accountStatus: "approved",
              isCompanyVerified: true,
              isAdminCreated: true,
              profileCompleted: true,
              profileCompletionPercentage: 100,
              accountCreated: "2027-01-02T00:00:00.000Z",
              accessStatus: "active",
            },
          ],
          stats: {
            total: 1,
            verified: 1,
            createdToday: 1,
            createdThisMonth: 1,
            createdThisYear: 1,
          },
          pagination: { currentPage: 1, totalPages: 1, totalRecords: 1 },
        },
      },
    });

    mockCreateAdminCreatedRecruiter.mockResolvedValue({
      success: true,
      data: {
        data: {
          recruiter: {
            id: "rec-2",
            recruiterId: "HSR1002",
            recruiterName: "Rohan Mehta",
            companyName: "Beta Tech",
            companyEmail: "rohan@betatech.com",
            personalEmail: "rohan@betatech.com",
            contactNumber: "9876500000",
            designation: "HR Recruiter",
            location: "Mumbai",
            companySize: "11–50 employees",
            accountStatus: "approved",
            isCompanyVerified: true,
            isAdminCreated: true,
            profileCompleted: true,
            profileCompletionPercentage: 100,
            accountCreated: "2027-01-02T00:00:00.000Z",
            accessStatus: "active",
          },
        },
      },
    });
  });

  it("registers Admin Created Recruiters in SubAdmin Access List and route permissions", () => {
    const mod = ADMIN_PORTAL_MODULES.find(
      (m) => m.id === "admin_created_recruiters",
    );
    expect(mod).toEqual({
      id: "admin_created_recruiters",
      label: "Admin Created Recruiters",
      group: "Recruiter Management",
      path: "/admin/admin-created-recruiters",
    });

    expect(FRONTEND_TO_BACKEND_MODULE_MAP.admin_created_recruiters).toBe(
      "admin-created-recruiters",
    );

    const granted = getGrantedFrontendModuleIds({
      permissions: [
        { module: "admin-created-recruiters", actions: ["view", "edit"] },
      ],
    });
    expect(granted.has("admin_created_recruiters")).toBe(true);
    expect(
      canSubAdminAccessAdminPath(granted, "/admin/admin-created-recruiters"),
    ).toBe(true);
  });

  it("renders list and creates a new pre-verified recruiter account", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/admin-created-recruiters"]}>
        <AdminCreatedRecruiters />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Neha Verma")).toBeInTheDocument();
      expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /create recruiter account/i }),
    );

    await waitFor(() => {
      expect(screen.getByText("Pre-Verified Account")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/first name/i), {
      target: { value: "Rohan" },
    });
    fireEvent.change(screen.getByLabelText(/last name/i), {
      target: { value: "Mehta" },
    });
    fireEvent.change(screen.getByLabelText(/login \/ work email/i), {
      target: { value: "rohan@betatech.com" },
    });
    fireEvent.change(screen.getByLabelText(/employee id/i), {
      target: { value: "EMP-204" },
    });
    fireEvent.change(screen.getByLabelText(/linkedin profile/i), {
      target: { value: "https://linkedin.com/in/rohan-mehta" },
    });
    fireEvent.change(screen.getByLabelText(/contact number/i), {
      target: { value: "9876500000" },
    });
    fireEvent.change(screen.getByLabelText(/work location/i), {
      target: { value: "Mumbai" },
    });
    fireEvent.change(screen.getByLabelText(/^password \*/i), {
      target: { value: "Password@123" },
    });
    fireEvent.change(screen.getByLabelText(/^confirm password/i), {
      target: { value: "Password@123" },
    });
    fireEvent.change(screen.getByLabelText(/company name/i), {
      target: { value: "Beta Tech" },
    });
    fireEvent.change(screen.getByLabelText(/cin\/registration number/i), {
      target: { value: "U72900MH2022PTC999999" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /create verified recruiter/i }),
    );

    await waitFor(() => {
      expect(mockCreateAdminCreatedRecruiter).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: "Rohan",
          lastName: "Mehta",
          email: "rohan@betatech.com",
          employeeId: "EMP-204",
          linkedinUrl: "https://linkedin.com/in/rohan-mehta",
          companyName: "Beta Tech",
          registrationNumber: "U72900MH2022PTC999999",
        }),
      );
    });
  });
});
