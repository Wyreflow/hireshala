import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CouponVoucher from "../CouponVoucher";

const mocks = vi.hoisted(() => ({
  getAdminCoupons: vi.fn(),
  createAdminCoupon: vi.fn(),
  updateAdminCoupon: vi.fn(),
  deleteAdminCoupon: vi.fn(),
  canEdit: vi.fn(),
  canExport: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../services/admin/coupon-management", () => ({
  getAdminCoupons: mocks.getAdminCoupons,
  createAdminCoupon: mocks.createAdminCoupon,
  updateAdminCoupon: mocks.updateAdminCoupon,
  deleteAdminCoupon: mocks.deleteAdminCoupon,
}));

vi.mock("../../../../utils/helper/subAdminAccess", () => ({
  canCurrentUserEditModule: mocks.canEdit,
}));

vi.mock("../../../../utils/helper/roleUtils", () => ({
  canCurrentUserExportCsv: mocks.canExport,
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

const sampleVoucher = {
  id: "v-1",
  voucherId: "HS-V0001",
  voucherType: "Discount Voucher",
  name: "New Year Special Offer",
  code: "NEWYEAR20",
  discountType: "Percentage",
  discountValue: 20,
  applicableProgram: "Both Programs",
  usageType: "Limited",
  usageLimit: 100,
  usedCount: 15,
  remainingUses: 85,
  expiryType: "Lifetime",
  expiryDate: "",
  status: "Active",
  effectiveStatus: "Active",
  internalNote: "Campaign note",
  appliedCandidates: [
    {
      id: "pay-1",
      studentId: "HS5718EB",
      name: "Tanish Agrawal",
      email: "tanish@example.com",
      program: "Internship Program",
      discountAmount: 400,
      paidAmount: 1599,
      appliedAt: "2026-12-29",
    },
    {
      id: "pay-2",
      studentId: "HS9910AB",
      name: "Priya Sharma",
      email: "priya@example.com",
      program: "Corporate Launchpad",
      discountAmount: 500,
      paidAmount: 2000,
      appliedAt: "2026-12-28",
    },
  ],
  createdAt: "2026-12-29",
};

describe("CouponVoucher admin page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.canEdit.mockReturnValue(true);
    mocks.canExport.mockReturnValue(true);
    mocks.getAdminCoupons.mockResolvedValue({
      success: true,
      data: {
        data: {
          vouchers: [sampleVoucher],
          stats: {
            totalCount: 1,
            activeCount: 1,
            totalRedemptions: 15,
            remainingUses: 85,
          },
        },
      },
    });
  });

  it("renders KPI stats, coupon table, candidates applied column, and opens modals", async () => {
    render(<CouponVoucher />);

    expect(await screen.findByText("NEWYEAR20")).toBeInTheDocument();
    expect(screen.getByText("Candidates Applied")).toBeInTheDocument();
    expect(screen.getByText("Tanish Agrawal")).toBeInTheDocument();
    expect(screen.getByText("+1")).toBeInTheDocument();
    expect(screen.getByText("New Year Special Offer")).toBeInTheDocument();
    expect(screen.getByText("20%")).toBeInTheDocument();
    expect(screen.getByText("15 / 100")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "View candidates who applied NEWYEAR20" })
    );
    expect(
      await screen.findByText("Candidates Who Applied NEWYEAR20")
    ).toBeInTheDocument();
    expect(screen.getByText("Priya Sharma")).toBeInTheDocument();
    expect(screen.getByText("HS5718EB")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "View NEWYEAR20" }));
    expect(await screen.findByText("Coupon & Voucher Details")).toBeInTheDocument();
    expect(screen.getByText("Campaign note")).toBeInTheDocument();
  });

  it("creates a new coupon/voucher through the modal form", async () => {
    mocks.createAdminCoupon.mockResolvedValue({
      success: true,
      data: { data: { ...sampleVoucher, id: "v-2", code: "INTERN500" } },
    });

    render(<CouponVoucher />);
    await screen.findByText("NEWYEAR20");

    fireEvent.click(
      screen.getByRole("button", { name: /create coupon \/ voucher/i })
    );

    fireEvent.change(screen.getByLabelText(/coupon \/ voucher name/i), {
      target: { value: "Internship Flat 500" },
    });
    fireEvent.change(screen.getByLabelText(/coupon \/ voucher code/i), {
      target: { value: "intern500" },
    });
    fireEvent.change(screen.getByLabelText(/discount type/i), {
      target: { value: "Fixed Amount" },
    });
    fireEvent.change(screen.getByLabelText(/discount amount/i), {
      target: { value: "500" },
    });
    fireEvent.change(screen.getByLabelText(/applicable program/i), {
      target: { value: "Internship Program" },
    });

    fireEvent.submit(document.getElementById("coupon-voucher-form"));

    await waitFor(() =>
      expect(mocks.createAdminCoupon).toHaveBeenCalledWith({
        voucherType: "Discount Voucher",
        name: "Internship Flat 500",
        code: "INTERN500",
        discountType: "Fixed Amount",
        discountValue: 500,
        applicableProgram: "Internship Program",
        usageType: "Unlimited",
        usageLimit: 0,
        expiryType: "Lifetime",
        expiryDate: "",
        status: "Active",
        internalNote: "",
      })
    );
  });

  it("hides create, edit, and delete controls for view-only sub-admins", async () => {
    mocks.canEdit.mockReturnValue(false);
    render(<CouponVoucher />);

    await screen.findByText("NEWYEAR20");
    expect(
      screen.queryByRole("button", { name: /create coupon \/ voucher/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit NEWYEAR20" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete NEWYEAR20" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "View NEWYEAR20" })
    ).toBeInTheDocument();
  });
});
