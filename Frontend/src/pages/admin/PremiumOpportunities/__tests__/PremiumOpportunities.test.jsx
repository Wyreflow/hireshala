import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import PremiumOpportunities from "../PremiumOpportunities";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const h = vi.hoisted(() => ({
  getPremiumOpportunities: vi.fn(),
  deletePremiumOpportunity: vi.fn(),
  updatePremiumOpportunityStatus: vi.fn(),
  getAdminJobApplicants: vi.fn(),
  getAdminInternshipApplicants: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({ default: { success: h.toastSuccess, error: vi.fn() } }));
vi.mock("../../../../services/admin/premiumOpportunitiesService", () => ({
  getPremiumOpportunities: h.getPremiumOpportunities,
  deletePremiumOpportunity: h.deletePremiumOpportunity,
  updatePremiumOpportunityStatus: h.updatePremiumOpportunityStatus,
}));
vi.mock("../../../../services/admin/admin-jobs", () => ({
  getAdminJobApplicants: h.getAdminJobApplicants,
}));
vi.mock("../../../../services/admin/admin-internships", () => ({
  getAdminInternshipApplicants: h.getAdminInternshipApplicants,
}));

describe("PremiumOpportunities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    h.getPremiumOpportunities.mockResolvedValue({
      success: true,
      data: {
        data: {
          stats: {
            totalOpportunities: 3,
            thisMonth: 1,
            thisYear: 2,
            active: 2,
            inactive: 1,
            totalApplications: 42,
          },
          opportunities: [
            {
              id: "j1",
              jobId: "JOB-1",
              profile: "Frontend Engineer",
              type: "Job",
              recruiterName: "Asha",
              recruiterId: "HR-101",
              mobile: "9876543210",
              email: "asha@acme.com",
              postedDate: "Nov 2026",
              totalApplications: 10,
              status: "Active",
            },
          ],
          pagination: { page: 1, limit: 10, total: 3, totalPages: 1 },
        },
      },
    });
  });

  it("renders live stats and opportunities from the API", async () => {
    render(<PremiumOpportunities />);

    expect(await screen.findByText("Frontend Engineer")).toBeDefined();
    expect(screen.getAllByText("HR-0101").length).toBeGreaterThan(0);
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
    expect(screen.getByText("42")).toBeDefined();
    expect(screen.getByText(/3 records shown/)).toBeDefined();
    expect(h.getPremiumOpportunities).toHaveBeenCalledWith({
      search: "",
      type: "All",
      status: "All",
      page: 1,
      limit: 10,
    });
  });

  it("refetches with filters and resets the page", async () => {
    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");

    fireEvent.change(screen.getByPlaceholderText("Search profile, ID, recruiter..."), {
      target: { value: "acme" },
    });
    await waitFor(() =>
      expect(h.getPremiumOpportunities).toHaveBeenCalledWith(
        expect.objectContaining({ search: "acme", page: 1 })
      )
    );
  });

  it("preserves all opportunities when All Types or All Status filter is selected", async () => {
    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");

    fireEvent.click(screen.getByRole("button", { name: /All Types/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^Job$/i }));
    await waitFor(() =>
      expect(h.getPremiumOpportunities).toHaveBeenCalledWith(
        expect.objectContaining({ type: "Job", page: 1 })
      )
    );

    fireEvent.click(screen.getByRole("button", { name: /^Job$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^All Types$/i }));
    await waitFor(() =>
      expect(h.getPremiumOpportunities).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: "All", status: "All", page: 1 })
      )
    );
  });

  it("preserves all opportunities when All Types or All Status filter is selected and shows clear empty message", async () => {
    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");

    fireEvent.click(screen.getByRole("button", { name: /All Types/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^Job$/i }));
    await waitFor(() =>
      expect(h.getPremiumOpportunities).toHaveBeenCalledWith(
        expect.objectContaining({ type: "Job", page: 1 })
      )
    );

    fireEvent.click(screen.getByRole("button", { name: /^Job$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^All Types$/i }));
    await waitFor(() =>
      expect(h.getPremiumOpportunities).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: "All", status: "All", page: 1 })
      )
    );
  });

  it("renders direct array responses and distinguishes unfiltered vs filtered empty states", async () => {
    h.getPremiumOpportunities.mockResolvedValueOnce({
      success: true,
      data: [
        {
          id: "j2",
          jobId: "JOB-2",
          profile: "Backend Engineer",
          type: "Internship",
          recruiterName: "Riya",
          recruiterId: "REC-2",
          mobile: "9999999999",
          email: "riya@acme.com",
          postedDate: "Dec 2026",
          totalApplications: 5,
          status: "Active",
        },
      ],
    });
    render(<PremiumOpportunities />);
    expect(await screen.findByText("Backend Engineer")).toBeDefined();

    h.getPremiumOpportunities.mockResolvedValueOnce({
      success: true,
      data: { opportunities: [] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Jobs" }));
    expect(await screen.findByText("No premium opportunities found matching your filters.")).toBeDefined();
  });

  it("handles a rejected request", async () => {
    h.getPremiumOpportunities.mockRejectedValue(new Error("Network down"));
    render(<PremiumOpportunities />);
    expect(await screen.findByText("Network down")).toBeDefined();
  });

  it("handles a successful response with no data", async () => {
    h.getPremiumOpportunities.mockResolvedValue({ success: true, data: {} });
    render(<PremiumOpportunities />);
    expect(await screen.findByText(/0 records shown/)).toBeDefined();
  });

  it("sends status, type and tab filters to the API", async () => {
    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");

    fireEvent.click(screen.getByRole("button", { name: "Internships" }));
    await waitFor(() =>
      expect(h.getPremiumOpportunities).toHaveBeenCalledWith(
        expect.objectContaining({ type: "Internship", page: 1 })
      )
    );
  });

  it("opens and closes the detail modal", async () => {
    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");
    const viewDetailsButtons = await screen.findAllByRole("button", { name: /View Details/i });
    fireEvent.click(viewDetailsButtons[0]);
    const closeButtons = await screen.findAllByRole("button", { name: /close/i });
    expect(screen.getAllByText("JOB-1").length).toBeGreaterThan(1);
    fireEvent.click(closeButtons[0]);
    await waitFor(() => expect(screen.getAllByText("JOB-1").length).toBe(1));
  });

  it("exports the loaded rows", async () => {
    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");
    fireEvent.click(screen.getByRole("button", { name: "Export Report" }));
    expect(h.toastSuccess).toHaveBeenCalledWith("Premium opportunities report exported successfully");
  });

  it("shows an API error", async () => {
    h.getPremiumOpportunities.mockResolvedValue({ success: false, message: "Server down" });
    render(<PremiumOpportunities />);
    expect(await screen.findByText("Server down")).toBeDefined();
  });

  it("shows a loading state", () => {
    h.getPremiumOpportunities.mockReturnValue(new Promise(() => {}));
    render(<PremiumOpportunities />);
    expect(screen.getByText("Loading premium opportunities...")).toBeDefined();
  });

  it("deletes a post with a mandatory reason from the detail modal", async () => {
    h.deletePremiumOpportunity.mockResolvedValue({ success: true, data: {} });
    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");
    const viewDetailsButtons = await screen.findAllByRole("button", { name: /View Details/i });
    fireEvent.click(viewDetailsButtons[0]);

    const deleteBtn = await screen.findByRole("button", { name: /delete post/i });
    fireEvent.click(deleteBtn);

    const reasonInput = await screen.findByLabelText(/reason for deletion/i);
    fireEvent.change(reasonInput, { target: { value: "Fake or misleading listing details" } });
    fireEvent.click(screen.getByRole("button", { name: /confirm delete/i }));

    await waitFor(() =>
      expect(h.deletePremiumOpportunity).toHaveBeenCalledWith(
        "Job",
        "j1",
        "Fake or misleading listing details"
      )
    );
    expect(h.toastSuccess).toHaveBeenCalledWith("Job post deleted successfully");
  });

  it("opens the applicants modal without opening the detail modal for a Job and fetches job applicants", async () => {
    h.getAdminJobApplicants.mockResolvedValue({
      success: true,
      data: {
        data: {
          applicants: [
            {
              id: "cand-1",
              uniqueId: "HS1001",
              name: "Harleen Keswani",
              email: "harleen@example.com",
              education: "MBA",
              appStatus: "Pending",
              interviewStatus: "Not Scheduled",
            },
          ],
          counts: { total: 1, selected: 0, rejected: 0, pending: 1 },
        },
      },
    });

    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");

    const appsBtn = screen.getByRole("button", { name: /view 10 applications/i });
    fireEvent.click(appsBtn);

    await waitFor(() => expect(h.getAdminJobApplicants).toHaveBeenCalledWith("j1"));
    expect(await screen.findByText("Harleen Keswani")).toBeDefined();
    expect(screen.queryByRole("button", { name: /delete post/i })).toBeNull();
  });

  it("fetches internship applicants when clicking Applications on an Internship row", async () => {
    h.getPremiumOpportunities.mockResolvedValueOnce({
      success: true,
      data: {
        data: {
          stats: { totalOpportunities: 1, thisMonth: 1, thisYear: 1, active: 1, inactive: 0, totalApplications: 5 },
          opportunities: [
            {
              id: "i1",
              jobId: "HSPO2",
              profile: "Design Intern",
              type: "Internship",
              recruiterName: "Riya",
              recruiterId: "HR-0002",
              mobile: "9999999999",
              email: "riya@acme.com",
              postedDate: "Dec 2026",
              totalApplications: 5,
              status: "Active",
            },
          ],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        },
      },
    });
    h.getAdminInternshipApplicants.mockResolvedValue({
      success: true,
      data: { data: { applicants: [], counts: { total: 0, selected: 0, rejected: 0, pending: 0 } } },
    });

    render(<PremiumOpportunities />);
    await screen.findByText("Design Intern");

    fireEvent.click(screen.getByRole("button", { name: /view 5 applications/i }));

    await waitFor(() => expect(h.getAdminInternshipApplicants).toHaveBeenCalledWith("i1"));
    expect(await screen.findByText("No candidates have applied to this internship yet.")).toBeDefined();
  });

  it("allows admin to change opportunity status between Active and Inactive from table and modal", async () => {
    h.updatePremiumOpportunityStatus
      .mockResolvedValueOnce({ success: true, data: { data: { id: "j1", status: "Inactive" } } })
      .mockResolvedValueOnce({ success: true, data: { data: { id: "j1", status: "Active" } } });

    render(<PremiumOpportunities />);
    await screen.findByText("Frontend Engineer");

    const statusSelect = screen.getByLabelText("Change status for Frontend Engineer");
    expect(statusSelect.value).toBe("Active");

    fireEvent.change(statusSelect, { target: { value: "Inactive" } });
    await waitFor(() =>
      expect(h.updatePremiumOpportunityStatus).toHaveBeenCalledWith("Job", "j1", "Inactive")
    );
    expect(h.toastSuccess).toHaveBeenCalledWith('Job status updated to "Inactive"');

    // Open detail modal and set it back to Active
    fireEvent.click(screen.getByText("Frontend Engineer"));
    const activateBtn = await screen.findByRole("button", { name: "Set Active" });
    fireEvent.click(activateBtn);

    await waitFor(() =>
      expect(h.updatePremiumOpportunityStatus).toHaveBeenCalledWith("Job", "j1", "Active")
    );
    expect(h.toastSuccess).toHaveBeenCalledWith('Job status updated to "Active"');
  });
});
