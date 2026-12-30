import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AffiliateMarketing from "../AffiliateMarketing";

const mocks = vi.hoisted(() => ({
  getAdminAffiliateVouchers: vi.fn(),
  createAdminAffiliateVoucher: vi.fn(),
  updateAdminAffiliateVoucher: vi.fn(),
  deleteAdminAffiliateVoucher: vi.fn(),
  recordAdminAffiliateTransfer: vi.fn(),
  canCurrentUserEditModule: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../services/admin/coupon-management", () => ({
  getAdminAffiliateVouchers: mocks.getAdminAffiliateVouchers,
  createAdminAffiliateVoucher: mocks.createAdminAffiliateVoucher,
  updateAdminAffiliateVoucher: mocks.updateAdminAffiliateVoucher,
  deleteAdminAffiliateVoucher: mocks.deleteAdminAffiliateVoucher,
  recordAdminAffiliateTransfer: mocks.recordAdminAffiliateTransfer,
}));

vi.mock("../../../../utils/helper/subAdminAccess", () => ({
  canCurrentUserEditModule: mocks.canCurrentUserEditModule,
}));

vi.mock("../../../../utils/helper/roleUtils", () => ({
  canCurrentUserExportCsv: () => true,
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

const sampleAffiliate = {
  id: "a1",
  name: "Neha Kapoor",
  email: "neha.kapoor@email.com",
  mobile: "9876543211",
  whatsapp: "9876543211",
  voucherType: "Affiliate Voucher",
  voucherName: "Neha Creator Code",
  code: "NEHA26",
  applicableProgram: "Both Programs",
  usageType: "Unlimited",
  usageLimit: 0,
  usedCount: 2,
  expiryType: "Limited",
  expiryDate: "2027-06-30",
  commissionType: "Percentage",
  commissionValue: 12,
  studentDiscount: "Yes",
  studentDiscountType: "Percentage",
  studentDiscountValue: 5,
  accountHolder: "Neha Kapoor",
  accountNumber: "XXXXXX4582",
  bankName: "HDFC Bank",
  ifsc: "HDFC0001234",
  branch: "Indiranagar",
  status: "Active",
  effectiveStatus: "Active",
  totalCommission: 4500,
  transferredAmount: 2000,
  pendingCommission: 2500,
  transfers: [
    {
      id: "t1",
      amount: 2000,
      date: "2026-12-15",
      bank: "HDFC Bank",
      holder: "Neha Kapoor",
      mode: "NEFT",
      txn: "HDFC261215001",
      remarks: "First payout",
    },
  ],
  appliedUsers: [
    {
      id: "u1",
      studentId: "HS10021",
      name: "Ishita Jain",
      mobile: "9876500011",
      email: "ishita@email.com",
      program: "Internship Program",
      discountAmount: 250,
      paidAmount: 4750,
      commissionEarned: 570,
      appliedAt: "2026-12-20",
    },
  ],
};

describe("AffiliateMarketing Admin Page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.canCurrentUserEditModule.mockReturnValue(true);
    mocks.getAdminAffiliateVouchers.mockResolvedValue({
      success: true,
      data: {
        data: {
          affiliates: [sampleAffiliate],
          stats: {
            totalAffiliates: 1,
            activeAffiliates: 1,
            totalReferrals: 2,
            totalCommission: 4500,
          },
        },
      },
    });
  });

  it("renders Affiliate Marketing and opens Users and Transfer modals", async () => {
    render(<AffiliateMarketing />);

    expect(await screen.findByText("Affiliate Marketing")).toBeInTheDocument();
    expect(screen.getByText("Neha Kapoor")).toBeInTheDocument();
    expect(screen.getByText("NEHA26")).toBeInTheDocument();
    expect(screen.getByText("Neha Creator Code")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "View students using NEHA26" })
    );
    expect(
      await screen.findByText("Students Using NEHA26")
    ).toBeInTheDocument();
    expect(screen.getByText("Ishita Jain")).toBeInTheDocument();
    expect(screen.getByText("HS10021")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    mocks.recordAdminAffiliateTransfer.mockResolvedValue({
      success: true,
      data: { data: sampleAffiliate },
    });
    fireEvent.click(screen.getByRole("button", { name: "+ Add Transfer" }));
    expect(
      await screen.findByText("Transfer History & Payments")
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Transfer Amount/i), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByLabelText(/Transaction ID \/ UTR/i), {
      target: { value: "HDFC26123001" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Transfer" }));

    await waitFor(() => {
      expect(mocks.recordAdminAffiliateTransfer).toHaveBeenCalledWith(
        "a1",
        expect.objectContaining({
          amount: 1000,
          txn: "HDFC26123001",
        })
      );
    });
  });

  it("blocks deleting an affiliate with referral or transfer history", async () => {
    render(<AffiliateMarketing />);

    await screen.findByText("NEHA26");
    fireEvent.click(screen.getByRole("button", { name: "Delete NEHA26" }));
    expect(mocks.toastError).toHaveBeenCalledWith(
      expect.stringMatching(/Deactivate the affiliate voucher instead of deleting it/i)
    );
    expect(mocks.deleteAdminAffiliateVoucher).not.toHaveBeenCalled();
  });

  it("validates and creates a new affiliate voucher with affiliate-specific sections", async () => {
    mocks.createAdminAffiliateVoucher.mockResolvedValue({
      success: true,
      data: { data: sampleAffiliate },
    });
    render(<AffiliateMarketing />);
    await screen.findByText("NEHA26");

    fireEvent.click(
      screen.getByRole("button", { name: /Create Affiliate Voucher/i })
    );
    expect(await screen.findByText("01. Affiliate Information")).toBeInTheDocument();
    expect(screen.getByText("03. Affiliate Commission")).toBeInTheDocument();
    expect(screen.getByText("05. Affiliate Bank Details")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Affiliate Name/i), {
      target: { value: "Kabir Roy" },
    });
    fireEvent.change(screen.getByLabelText(/Email ID/i), {
      target: { value: "kabir@email.com" },
    });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
      target: { value: "9822334455" },
    });
    fireEvent.change(screen.getByLabelText(/Voucher Name/i), {
      target: { value: "Kabir YouTube" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Auto Generate/i }));
    const codeInput = screen.getByLabelText(/Affiliate Voucher Code/i);
    expect(codeInput.value).toMatch(/^AF[A-Z0-9]+$/);

    fireEvent.change(screen.getByLabelText(/Commission Value/i), {
      target: { value: "10" },
    });
    fireEvent.change(screen.getByLabelText(/Student Discount Value/i), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText(/Bank Account Holder Name/i), {
      target: { value: "Kabir Roy" },
    });
    fireEvent.change(screen.getByLabelText(/Bank Name/i), {
      target: { value: "SBI" },
    });
    fireEvent.change(screen.getByLabelText(/^Account Number/i), {
      target: { value: "4455667788" },
    });
    fireEvent.change(screen.getByLabelText(/IFSC Code/i), {
      target: { value: "SBIN0001234" },
    });
    fireEvent.change(screen.getByLabelText(/Bank Branch/i), {
      target: { value: "Bandra" },
    });

    const submitButtons = screen.getAllByRole("button", {
      name: /Create Affiliate Voucher/i,
    });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(mocks.createAdminAffiliateVoucher).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Kabir Roy",
          voucherType: "Affiliate Voucher",
          commissionValue: 10,
          studentDiscountValue: 5,
        })
      );
    });
  });
});
