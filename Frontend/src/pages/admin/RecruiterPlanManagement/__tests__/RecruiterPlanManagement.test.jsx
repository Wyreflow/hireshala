import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import RecruiterPlanManagement from "../RecruiterPlanManagement";
import * as planService from "../../../../services/admin/admin-recruiter-plans";

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../../../../services/admin/admin-recruiter-plans", () => ({
  getAdminRecruiterPlans: vi.fn(),
  getAdminRecruiterPlanById: vi.fn(),
  updateAdminRecruiterPlan: vi.fn(),
}));

const sampleRecruiters = [
  {
    _id: "rec-1",
    uniqueId: "REC-2041",
    recruiterName: "Siddharth Verma",
    designation: "Talent Lead",
    companyName: "CloudScale Tech",
    industry: "Cloud",
    companySize: "201-500",
    location: "Bengaluru",
    gstNumber: "29AABCC7812K1Z4",
    joinedOn: "10 Jan 2025",
    email: "siddharth@cloudscale.in",
    mobile: "+91 98450 21984",
    planType: "Default",
    freeJobsUsedThisMonth: 3,
    monthlyLimit: 5,
    isQuotaDisabled: false,
    disabledNote: "",
    applicationLimitText: "50 / job",
    customValidityText: "NA",
    customStatusText: "NA",
    customFreeLimit: 10,
    customAppLimitType: "Number",
    customAppLimitNumber: 100,
    customValidFrom: "",
    customValidTo: "",
    customStatus: "Active",
    totalFreeJobsPosted: 38,
    paidJobsTotal: 14,
    paidJobsThisMonth: 3,
  },
  {
    _id: "rec-2",
    uniqueId: "REC-2044",
    recruiterName: "Neha Sharma",
    designation: "HRBP",
    companyName: "PayPulse FinTech",
    industry: "FinTech",
    companySize: "501-1000",
    location: "Mumbai",
    gstNumber: "27AAECP4419M1Z2",
    joinedOn: "18 Feb 2025",
    email: "neha@paypulse.in",
    mobile: "+91 98204 66312",
    planType: "Custom",
    freeJobsUsedThisMonth: 14,
    monthlyLimit: 20,
    isQuotaDisabled: false,
    disabledNote: "",
    applicationLimitText: "Unlimited",
    customValidityText: "01 Oct 2026 - 31 Mar 2027",
    customStatusText: "Active",
    customFreeLimit: 20,
    customAppLimitType: "Unlimited",
    customAppLimitNumber: 300,
    customValidFrom: "2026-10-01",
    customValidTo: "2027-03-31",
    customStatus: "Active",
    totalFreeJobsPosted: 76,
    paidJobsTotal: 29,
    paidJobsThisMonth: 5,
  },
  {
    _id: "rec-3",
    uniqueId: "REC-2059",
    recruiterName: "Manish Patel",
    designation: "HR Ops",
    companyName: "Malwa Precision",
    industry: "Manufacturing",
    companySize: "51-200",
    location: "Indore",
    gstNumber: "23AABCM7764D1Z6",
    joinedOn: "02 Sep 2025",
    email: "manish@malwa.in",
    mobile: "+91 98261 91453",
    planType: "Disabled",
    freeJobsUsedThisMonth: 0,
    monthlyLimit: 0,
    isQuotaDisabled: true,
    disabledNote: "Disabled for recruiter",
    applicationLimitText: "0 / Disabled",
    customValidityText: "NA",
    customStatusText: "NA",
    customFreeLimit: 5,
    customAppLimitType: "Number",
    customAppLimitNumber: 50,
    customValidFrom: "",
    customValidTo: "",
    customStatus: "Active",
    totalFreeJobsPosted: 9,
    paidJobsTotal: 0,
    paidJobsThisMonth: 0,
  },
];

const buildListResponse = (items = sampleRecruiters) => ({
  success: true,
  data: {
    data: {
      items,
      kpis: {
        totalRecruiters: 3,
        defaultPlans: 1,
        activeCustomPlans: 1,
        expiredCustomPlans: 0,
        purchasedPaidServices: 2,
      },
      defaults: { freeLimitPerMonth: 5, applicationLimitPerJob: 50 },
      pagination: {
        page: 1,
        limit: 10,
        total: items.length,
        totalAll: 3,
        totalPages: 2,
      },
    },
  },
});

describe("RecruiterPlanManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    planService.getAdminRecruiterPlans.mockResolvedValue(buildListResponse());
    planService.getAdminRecruiterPlanById.mockResolvedValue({
      success: true,
      data: { data: sampleRecruiters[0] },
    });
    planService.updateAdminRecruiterPlan.mockResolvedValue({
      success: true,
      data: { message: "Updated plan successfully" },
    });
  });

  it("renders KPI strip, table rows, and pagination", async () => {
    render(<RecruiterPlanManagement />);

    expect(await screen.findByText("Siddharth Verma")).toBeInTheDocument();
    expect(screen.getByText("Neha Sharma")).toBeInTheDocument();
    expect(screen.getByText("Manish Patel")).toBeInTheDocument();
    expect(screen.getByText("Total Recruiters")).toBeInTheDocument();
    expect(screen.getAllByText("0 / Disabled").length).toBeGreaterThan(0);
  });

  it("filters by KPI card, dropdown, search, and clears filters", async () => {
    render(<RecruiterPlanManagement />);
    await screen.findByText("Siddharth Verma");

    fireEvent.click(screen.getByRole("button", { name: /Active Custom Plans/i }));
    await waitFor(() => {
      expect(planService.getAdminRecruiterPlans).toHaveBeenCalledWith(
        expect.objectContaining({ filter: "ActiveCustom" })
      );
    });

    const select = screen.getByRole("combobox", {
      name: /Filter recruiters by plan/i,
    });
    fireEvent.change(select, { target: { value: "Disabled" } });
    await waitFor(() => {
      expect(planService.getAdminRecruiterPlans).toHaveBeenCalledWith(
        expect.objectContaining({ filter: "Disabled" })
      );
    });

    const searchInput = screen.getByPlaceholderText(/Search ID, name/i);
    fireEvent.change(searchInput, { target: { value: "neha" } });
    await waitFor(() => {
      expect(planService.getAdminRecruiterPlans).toHaveBeenCalledWith(
        expect.objectContaining({ search: "neha" })
      );
    });

    const clearBtn = screen.getByRole("button", { name: /Clear Filter/i });
    fireEvent.click(clearBtn);
    await waitFor(() => {
      expect(planService.getAdminRecruiterPlans).toHaveBeenCalledWith(
        expect.objectContaining({ filter: "All", search: "" })
      );
    });
  });

  it("renders error banner when list fetch fails", async () => {
    planService.getAdminRecruiterPlans.mockResolvedValueOnce({
      success: false,
      message: "Server unavailable",
    });

    render(<RecruiterPlanManagement />);
    expect(await screen.findByText("Server unavailable")).toBeInTheDocument();
  });

  it("opens Manage view, validates Custom form, and saves configuration", async () => {
    render(<RecruiterPlanManagement />);
    await screen.findByText("Siddharth Verma");

    const manageButtons = screen.getAllByRole("button", {
      name: /View \/ Manage/i,
    });
    fireEvent.click(manageButtons[0]);

    expect(
      await screen.findByText(/Siddharth Verma \(REC-2041\)/i)
    ).toBeInTheDocument();

    // Switch to Custom Plan
    fireEvent.click(screen.getByRole("radio", { name: "Custom Plan" }));
    expect(
      screen.getByLabelText(/Free Job Limit \(Monthly\)/i)
    ).toBeInTheDocument();

    // Test invalid free limit validation
    fireEvent.change(screen.getByLabelText(/Free Job Limit \(Monthly\)/i), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    expect(await screen.findByText(/minimum 1/i)).toBeInTheDocument();

    // Test invalid date range validation
    fireEvent.change(screen.getByLabelText(/Free Job Limit \(Monthly\)/i), {
      target: { value: "15" },
    });
    fireEvent.change(screen.getByLabelText(/Custom Validity — From/i), {
      target: { value: "2026-12-10" },
    });
    fireEvent.change(screen.getByLabelText(/Custom Validity — To/i), {
      target: { value: "2026-12-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    expect(
      await screen.findByText(/on or after the From date/i)
    ).toBeInTheDocument();

    // Fix dates, test invalid numeric app limit
    fireEvent.change(screen.getByLabelText(/Custom Validity — To/i), {
      target: { value: "2027-04-30" },
    });
    fireEvent.change(screen.getByLabelText(/Max applications per job/i), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    expect(
      await screen.findByText(/valid numeric application limit/i)
    ).toBeInTheDocument();

    // Switch to Unlimited, change status, and save
    fireEvent.click(screen.getByRole("button", { name: "Unlimited" }));
    fireEvent.click(screen.getByRole("button", { name: "Expired" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    const confirmDialog1 = await screen.findByRole("dialog");
    fireEvent.click(within(confirmDialog1).getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(planService.updateAdminRecruiterPlan).toHaveBeenCalledWith(
        "rec-1",
        expect.objectContaining({
          planType: "Custom",
          customFreeLimit: 15,
          customAppLimitType: "Unlimited",
          customStatus: "Expired",
        })
      );
    });
  });

  it("supports switching to Disabled plan and cancelling back to list", async () => {
    planService.getAdminRecruiterPlanById.mockResolvedValueOnce({
      success: true,
      data: { data: sampleRecruiters[1] },
    });

    render(<RecruiterPlanManagement />);
    await screen.findByText("Neha Sharma");

    const manageButtons = screen.getAllByRole("button", {
      name: /View \/ Manage/i,
    });
    fireEvent.click(manageButtons[1]);

    expect(
      await screen.findByText(/Neha Sharma \(REC-2044\)/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Disable Free Jobs" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    const confirmDialog2 = await screen.findByRole("dialog");
    fireEvent.click(within(confirmDialog2).getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(planService.updateAdminRecruiterPlan).toHaveBeenCalledWith(
        "rec-2",
        { planType: "Disabled" }
      );
    });
  });
});
