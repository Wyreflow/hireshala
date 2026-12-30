import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AffiliateMarketing from "../AffiliateMarketing";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  transfer: vi.fn(),
  canEdit: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../services/admin/coupon-management", () => ({
  getAdminAffiliateVouchers: mocks.list,
  createAdminAffiliateVoucher: mocks.create,
  updateAdminAffiliateVoucher: mocks.update,
  deleteAdminAffiliateVoucher: mocks.remove,
  recordAdminAffiliateTransfer: mocks.transfer,
}));
vi.mock("../../../../utils/helper/subAdminAccess", () => ({ canCurrentUserEditModule: mocks.canEdit }));
vi.mock("../../../../utils/helper/roleUtils", () => ({ canCurrentUserExportCsv: () => true }));
vi.mock("react-hot-toast", () => ({ default: { success: mocks.toastSuccess, error: mocks.toastError } }));

const makeAffiliate = () => ({
  id: "a1",
  name: "Neha Kapoor",
  email: "neha.kapoor@email.com",
  mobile: "9876543211",
  voucherType: "Affiliate Voucher",
  voucherName: "Neha Creator Code",
  code: "NEHA26",
  applicableProgram: "Both Programs",
  usageType: "Unlimited",
  usedCount: 2,
  status: "Active",
  effectiveStatus: "Active",
  ...{ expiryType: "Limited", expiryDate: "2027-06-30" },
  ...{ commissionType: "Percentage", commissionValue: 12 },
  ...{ studentDiscount: "Yes", studentDiscountType: "Percentage", studentDiscountValue: 5 },
  ...{ accountHolder: "Neha Kapoor", accountNumber: "XXXXXX4582", bankName: "HDFC Bank", ifsc: "HDFC0001234", branch: "Indiranagar" },
  ...{ totalCommission: 4500, transferredAmount: 2000, pendingCommission: 2500 },
  transfers: [{ id: "t1", amount: 2000, date: "2026-12-15", bank: "HDFC Bank", holder: "Neha Kapoor", mode: "NEFT", txn: "HDFC261215001" }],
  appliedUsers: [{ id: "u1", studentId: "HS10021", name: "Ishita Jain", mobile: "9876500011", email: "ishita@email.com", program: "Internship Program", discountAmount: 250, paidAmount: 4750, commissionEarned: 570, appliedAt: "2026-12-20" }],
});

const fillFields = (pairs) => {
  for (const [label, value] of pairs) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
};

describe("AffiliateMarketing Admin Page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.canEdit.mockReturnValue(true);
    mocks.list.mockResolvedValue({
      success: true,
      data: {
        data: {
          affiliates: [makeAffiliate()],
          stats: { totalAffiliates: 1, activeAffiliates: 1, totalReferrals: 2, totalCommission: 4500 },
        },
      },
    });
  });

  it("renders Affiliate Marketing and opens Users and Transfer modals", async () => {
    render(<AffiliateMarketing />);
    expect(await screen.findByText("Affiliate Marketing")).toBeInTheDocument();
    expect(screen.getByText("Neha Kapoor")).toBeInTheDocument();
    expect(screen.getByText("NEHA26")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "View students using NEHA26" }));
    expect(await screen.findByText("Students Using NEHA26")).toBeInTheDocument();
    expect(screen.getByText("HS10021")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    mocks.transfer.mockResolvedValue({ success: true, data: { data: makeAffiliate() } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add Transfer" }));
    expect(await screen.findByText("Transfer History & Payments")).toBeInTheDocument();
    fillFields([
      [/Transfer Amount/i, "1000"],
      [/Transaction ID \/ UTR/i, "HDFC26123001"],
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Save Transfer" }));

    await waitFor(() => {
      expect(mocks.transfer).toHaveBeenCalledWith("a1", expect.objectContaining({ amount: 1000, txn: "HDFC26123001" }));
    });
  });

  it("blocks deleting an affiliate with referral or transfer history", async () => {
    render(<AffiliateMarketing />);
    await screen.findByText("NEHA26");
    fireEvent.click(screen.getByRole("button", { name: "Delete NEHA26" }));
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringMatching(/Deactivate the affiliate voucher instead of deleting it/i));
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("validates and creates a new affiliate voucher with affiliate-specific sections", async () => {
    mocks.create.mockResolvedValue({ success: true, data: { data: makeAffiliate() } });
    render(<AffiliateMarketing />);
    await screen.findByText("NEHA26");

    fireEvent.click(screen.getByRole("button", { name: /Create Affiliate Voucher/i }));
    expect(await screen.findByText("01. Affiliate Information")).toBeInTheDocument();
    expect(screen.getByText("03. Affiliate Commission")).toBeInTheDocument();
    expect(screen.getByText("05. Affiliate Bank Details")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Auto Generate/i }));
    expect(screen.getByLabelText(/Affiliate Voucher Code/i).value).toMatch(/^AF[A-Z0-9]+$/);

    fillFields([
      [/Affiliate Name/i, "Kabir Roy"],
      [/Email ID/i, "kabir@email.com"],
      [/Mobile Number/i, "9822334455"],
      [/Voucher Name/i, "Kabir YouTube"],
      [/Commission Value/i, "10"],
      [/Student Discount Value/i, "5"],
      [/Bank Account Holder Name/i, "Kabir Roy"],
      [/Bank Name/i, "SBI"],
      [/^Account Number/i, "4455667788"],
      [/IFSC Code/i, "SBIN0001234"],
      [/Bank Branch/i, "Bandra"],
    ]);

    const submitBtns = screen.getAllByRole("button", { name: /Create Affiliate Voucher/i });
    fireEvent.click(submitBtns[submitBtns.length - 1]);

    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Kabir Roy", voucherType: "Affiliate Voucher", commissionValue: 10, studentDiscountValue: 5 })
      );
    });
  });
});
