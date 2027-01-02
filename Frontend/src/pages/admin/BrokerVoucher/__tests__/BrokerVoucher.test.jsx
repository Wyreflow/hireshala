import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BrokerVoucher from "../BrokerVoucher";

const mocks = vi.hoisted(() => ({
  getAdminBrokerVouchers: vi.fn(),
  createAdminBrokerVoucher: vi.fn(),
  updateAdminBrokerVoucher: vi.fn(),
  deleteAdminBrokerVoucher: vi.fn(),
  recordAdminBrokerTransfer: vi.fn(),
  canCurrentUserEditModule: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../services/admin/coupon-management", () => ({
  getAdminBrokerVouchers: mocks.getAdminBrokerVouchers,
  createAdminBrokerVoucher: mocks.createAdminBrokerVoucher,
  updateAdminBrokerVoucher: mocks.updateAdminBrokerVoucher,
  deleteAdminBrokerVoucher: mocks.deleteAdminBrokerVoucher,
  recordAdminBrokerTransfer: mocks.recordAdminBrokerTransfer,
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

const sampleBroker = {
  id: "b1",
  name: "Aarav Mehta",
  email: "aarav.mehta@email.com",
  mobile: "9876543210",
  whatsapp: "9876543210",
  voucherType: "Broker Voucher",
  voucherName: "Aarav Partner Code",
  code: "AARAV26",
  applicableProgram: "Both Programs",
  usageType: "Unlimited",
  usageLimit: 0,
  usedCount: 2,
  expiryType: "Limited",
  expiryDate: "2027-06-30",
  commissionType: "Percentage",
  commissionValue: 10,
  studentDiscount: "Yes",
  studentDiscountType: "Percentage",
  studentDiscountValue: 5,
  accountHolder: "Aarav Mehta",
  accountNumber: "XXXXXX4582",
  bankName: "HDFC Bank",
  ifsc: "HDFC0001234",
  branch: "MP Nagar",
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
      holder: "Aarav Mehta",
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
      commissionEarned: 475,
      appliedAt: "2026-12-20",
    },
  ],
};

describe("BrokerVoucher Admin Page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.canCurrentUserEditModule.mockReturnValue(true);
    mocks.getAdminBrokerVouchers.mockResolvedValue({
      success: true,
      data: {
        data: {
          brokers: [sampleBroker],
          stats: {
            totalBrokers: 1,
            activeBrokers: 1,
            totalReferrals: 2,
            totalCommission: 4500,
          },
        },
      },
    });
  });

  it("renders Broker Vouchers without Broker ID and opens Users and Transfer modals", async () => {
    render(<BrokerVoucher />);

    expect(await screen.findByText("Aarav Mehta")).toBeInTheDocument();
    expect(screen.getByText("AARAV26")).toBeInTheDocument();
    expect(screen.getByText("Aarav Partner Code")).toBeInTheDocument();
    expect(screen.queryByText(/BR-0001/i)).not.toBeInTheDocument();

    // Open Students Using Voucher modal
    fireEvent.click(
      screen.getByRole("button", { name: "View students using AARAV26" })
    );
    expect(
      await screen.findByText("Students Using AARAV26")
    ).toBeInTheDocument();
    expect(screen.getByText("Ishita Jain")).toBeInTheDocument();
    expect(screen.getByText("HS10021")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // Record a new transfer
    mocks.recordAdminBrokerTransfer.mockResolvedValue({
      success: true,
      data: { data: sampleBroker },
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

    await waitFor(() =>
      expect(mocks.recordAdminBrokerTransfer).toHaveBeenCalledWith(
        "b1",
        expect.objectContaining({ amount: 1000, txn: "HDFC26123001" })
      )
    );
  });

  it("hides creation and transfer mutation buttons for view-only sub-admins", async () => {
    mocks.canCurrentUserEditModule.mockReturnValue(false);
    render(<BrokerVoucher />);

    expect(await screen.findByText("Aarav Mehta")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Create Broker Voucher/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "+ Add Transfer" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("History (1)")).toBeInTheDocument();
  });

  it("displays Pending Payment in table and Users modal when Launchpad remaining fee is unpaid", async () => {
    mocks.getAdminBrokerVouchers.mockResolvedValue({
      success: true,
      data: {
        data: {
          brokers: [
            {
              ...sampleBroker,
              id: "b2",
              name: "Rohan Verma",
              voucherName: "Rohan Campus",
              code: "ROHAN10",
              applicableProgram: "Corporate Launchpad",
              totalCommission: 0,
              transferredAmount: 0,
              pendingCommission: 0,
              pendingPaymentCount: 1,
              usedCount: 1,
              transfers: [],
              appliedUsers: [
                {
                  id: "u2",
                  studentId: "HS10071",
                  name: "Arjun Nair",
                  mobile: "9876500066",
                  email: "arjun@email.com",
                  program: "Corporate Launchpad",
                  discountAmount: 0,
                  paidAmount: 1000,
                  totalFee: 120000,
                  remainingAmount: 119000,
                  paymentComplete: false,
                  commissionGranted: false,
                  commissionStatus: "Pending Payment",
                  commissionEarned: 0,
                  appliedAt: "2026-12-21",
                },
              ],
            },
          ],
          stats: {
            totalBrokers: 1,
            activeBrokers: 1,
            totalReferrals: 1,
            totalCommission: 0,
          },
        },
      },
    });

    render(<BrokerVoucher />);

    expect(await screen.findByText("Rohan Verma")).toBeInTheDocument();
    expect(screen.getAllByText("Pending Payment").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("1 awaiting full fee")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "View students using ROHAN10" })
    );
    expect(await screen.findByText("Students Using ROHAN10")).toBeInTheDocument();
    expect(screen.getByText("Pending Payment: 1")).toBeInTheDocument();
    expect(screen.getByText("Arjun Nair")).toBeInTheDocument();
    expect(screen.getByText(/Due ₹1,19,000/)).toBeInTheDocument();
    expect(screen.getAllByText("Pending Payment").length).toBeGreaterThanOrEqual(2);
  });
});
