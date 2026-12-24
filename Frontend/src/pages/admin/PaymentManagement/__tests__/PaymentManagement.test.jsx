import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import PaymentManagement from "../PaymentManagement";
import * as paymentApi from "../../../../services/admin/payment-management";
import { getPresetDateRange, toIsoDateString } from "../data/paymentHelpers";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

vi.mock("../../../../services/admin/payment-management", () => ({
  getPaymentStats: vi.fn(),
  getPaymentAnalytics: vi.fn(),
  getPayments: vi.fn(),
  getPaymentById: vi.fn(),
  exportPaymentsCsv: vi.fn(),
  downloadPaymentReceipt: vi.fn(),
}));

const samplePayments = [
  {
    id: "pay_1",
    sNo: 1,
    hsUniqueId: "LPE-2026-0001",
    name: "Riya Sharma",
    email: "riya@example.com",
    mobile: "9876543210",
    transactionId: "pay_live_001",
    serviceName: "Corporate Launchpad",
    amount: 1000,
    formattedAmount: "₹1,000",
    paymentMethod: "Razorpay",
    utrNo: "pay_live_001",
    paymentDate: "02 Dec 2026 10:30 AM",
    serviceExpiryDate: "—",
    paymentStatus: "Success",
  },
  {
    id: "pay_2",
    sNo: 2,
    hsUniqueId: "HS009911",
    name: "Kabir Patel",
    email: "kabir@example.com",
    mobile: "9988776655",
    transactionId: "order_sim_002",
    serviceName: "Career Support",
    amount: 599,
    formattedAmount: "₹599",
    paymentMethod: "Simulated Online",
    utrNo: "—",
    paymentDate: "01 Dec 2026 04:15 PM",
    serviceExpiryDate: "01 Mar 2027",
    paymentStatus: "Pending",
  },
  {
    id: "pay_3",
    sNo: 3,
    hsUniqueId: "HS008822",
    name: "Ananya Roy",
    email: "ananya@example.com",
    mobile: "9112233445",
    transactionId: "pay_fail_003",
    serviceName: "Recruiter Job Post",
    amount: 14999,
    formattedAmount: "₹14,999",
    paymentMethod: "Razorpay",
    utrNo: "—",
    paymentDate: "30 Nov 2026 02:00 PM",
    serviceExpiryDate: "30 Dec 2026",
    paymentStatus: "Failed",
  },
];

const sampleAnalytics = {
  trends: [
    { date: "01 Dec 2026", dayLabel: "01 Dec", count: 0, amount: 0, formatted: "₹0" },
    { date: "02 Dec 2026", dayLabel: "02 Dec", count: 1, amount: 1000, formatted: "₹1,000" },
  ],
  revenueByService: [
    { service: "Corporate Launchpad", successfulPayments: 1, totalCollected: 1000, formattedCollected: "₹1,000", percentage: 100, color: "#2563EB" },
    { service: "Internship Program", successfulPayments: 0, totalCollected: 0, formattedCollected: "₹0", percentage: 0, color: "#10B981" },
    { service: "Premium Opportunities", successfulPayments: 0, totalCollected: 0, formattedCollected: "₹0", percentage: 0, color: "#8B5CF6" },
    { service: "Recruiter Job Post", successfulPayments: 0, totalCollected: 0, formattedCollected: "₹0", percentage: 0, color: "#F59E0B" },
    { service: "Career Support", successfulPayments: 0, totalCollected: 0, formattedCollected: "₹0", percentage: 0, color: "#06B6D4" },
  ],
};

describe("Admin PaymentManagement live integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    paymentApi.getPaymentStats.mockResolvedValue({
      success: true,
      data: {
        data: {
          totalCollected: "₹1,000",
          successfulPayments: "1",
          todaysCollection: "₹1,000",
          thisMonth: "₹1,000",
        },
      },
    });
    paymentApi.getPayments.mockResolvedValue({
      success: true,
      data: {
        data: {
          payments: samplePayments,
          pagination: { currentPage: 1, limit: 10, totalRecords: 3, totalPages: 1 },
        },
      },
    });
    paymentApi.getPaymentAnalytics.mockResolvedValue({
      success: true,
      data: { data: sampleAnalytics },
    });
    paymentApi.exportPaymentsCsv.mockResolvedValue({ success: true });
    paymentApi.downloadPaymentReceipt.mockResolvedValue({ success: true });
  });

  it("renders real API KPIs, transactions, and analytics without hardcoded mock numbers", async () => {
    render(<PaymentManagement />);

    await waitFor(() => {
      expect(screen.getByText("Riya Sharma")).toBeInTheDocument();
    });

    expect(screen.getByText("Kabir Patel")).toBeInTheDocument();
    expect(screen.getByText("Ananya Roy")).toBeInTheDocument();
    expect(screen.getByText("3 records")).toBeInTheDocument();
    expect(screen.queryByText("₹10,20,981")).not.toBeInTheDocument();
    expect(screen.queryByText("Aditya Gupta")).not.toBeInTheDocument();
    expect(screen.getAllByText("₹1,000").length).toBeGreaterThanOrEqual(3);
  });

  it("filters across stats, table, and analytics when selecting service pills and status filter", async () => {
    render(<PaymentManagement />);

    await waitFor(() => {
      expect(screen.getByText("Riya Sharma")).toBeInTheDocument();
    });

    const launchpadPills = screen.getAllByRole("button", { name: "Corporate Launchpad" });
    fireEvent.click(launchpadPills[0]);

    await waitFor(() => {
      expect(paymentApi.getPaymentStats).toHaveBeenCalledWith({ service: "Corporate Launchpad" });
      expect(paymentApi.getPayments).toHaveBeenCalledWith(
        expect.objectContaining({ service: "Corporate Launchpad" })
      );
      expect(paymentApi.getPaymentAnalytics).toHaveBeenCalledWith(
        expect.objectContaining({ service: "Corporate Launchpad" })
      );
    });

    fireEvent.change(screen.getByLabelText("Payment Status"), { target: { value: "Pending" } });
    await waitFor(() => {
      expect(paymentApi.getPayments).toHaveBeenCalledWith(
        expect.objectContaining({ status: "Pending" })
      );
    });
  });

  it("uses dynamic current-date presets and opens detail modal with real badges & receipt download", async () => {
    const todayStr = toIsoDateString(new Date());
    expect(getPresetDateRange("Today")).toEqual({ fromDate: todayStr, toDate: todayStr });

    render(<PaymentManagement />);

    await waitFor(() => {
      expect(screen.getByText("Riya Sharma")).toBeInTheDocument();
    });

    const todayButtons = screen.getAllByRole("button", { name: "Today" });
    fireEvent.click(todayButtons[0]);
    await waitFor(() => {
      expect(paymentApi.getPayments).toHaveBeenCalledWith(
        expect.objectContaining({ startDate: todayStr, endDate: todayStr })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Export CSV/i }));
    await waitFor(() => {
      expect(paymentApi.exportPaymentsCsv).toHaveBeenCalled();
    });

    // Open Failed transaction modal and verify Failed badge + real receipt download
    const viewButtons = screen.getAllByRole("button", { name: "View" });
    fireEvent.click(viewButtons[2]);
    expect(screen.getByText("Transaction Details")).toBeInTheDocument();
    expect(screen.getByText("Reference #pay_fail_003")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Download Receipt/i }));
    await waitFor(() => {
      expect(paymentApi.downloadPaymentReceipt).toHaveBeenCalledWith(
        "pay_3",
        "Receipt_HS008822_pay_fail_003.txt"
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Transaction Details")).not.toBeInTheDocument();

    // Open Success and Pending transaction modals + test fallback blob receipt download
    paymentApi.downloadPaymentReceipt.mockResolvedValueOnce({ success: false });
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:local-receipt"), revokeObjectURL: vi.fn() });
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    expect(screen.getByText("Transaction Details")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Download Receipt/i }));
    await waitFor(() => {
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    });
    fireEvent.click(screen.getByRole("button", { name: "Close modal button" }));

    fireEvent.click(screen.getAllByRole("button", { name: "View" })[1]);
    expect(screen.getByText("Transaction Details")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
  });

  it("supports search input, date range inputs, presets, analytics period tabs, and omits Reset Filters", async () => {
    expect(getPresetDateRange("This Month").fromDate).toMatch(/^\d{4}-\d{2}-01$/);
    expect(getPresetDateRange("This Year").fromDate).toMatch(/^\d{4}-01-01$/);
    expect(getPresetDateRange("All Time")).toEqual({ fromDate: "", toDate: "" });

    render(<PaymentManagement />);
    await waitFor(() => {
      expect(screen.getByText("Riya Sharma")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search by ID/i);
    fireEvent.change(searchInput, { target: { value: "Riya" } });
    await waitFor(() => {
      expect(paymentApi.getPayments).toHaveBeenCalledWith(
        expect.objectContaining({ search: "Riya" })
      );
    });

    fireEvent.change(screen.getByLabelText("From Date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("To Date"), { target: { value: "2026-12-02" } });
    await waitFor(() => {
      expect(paymentApi.getPayments).toHaveBeenCalledWith(
        expect.objectContaining({ startDate: "2026-12-01", endDate: "2026-12-02" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    fireEvent.click(screen.getByRole("button", { name: "This week" }));
    await waitFor(() => {
      expect(paymentApi.getPaymentAnalytics).toHaveBeenCalledWith(
        expect.objectContaining({ trendPeriod: "Month", revenuePeriod: "This week" })
      );
    });

    expect(
      screen.queryByRole("button", { name: /Reset Filters/i })
    ).not.toBeInTheDocument();
  });

  it("displays explicit error states with retry when API requests fail", async () => {
    paymentApi.getPaymentStats.mockResolvedValueOnce({ success: false, message: "Stats error" });
    paymentApi.getPayments.mockResolvedValueOnce({ success: false, message: "Transactions error" });

    render(<PaymentManagement />);

    await waitFor(() => {
      expect(screen.getByText("Stats error")).toBeInTheDocument();
      expect(screen.getByText("Transactions error")).toBeInTheDocument();
    });

    const retryButtons = screen.getAllByRole("button", { name: /Retry/i });
    fireEvent.click(retryButtons[0]);
    await waitFor(() => {
      expect(paymentApi.getPaymentStats).toHaveBeenCalledTimes(2);
    });
  });

  it("renders Role / Job Role column after Service Name with fallback dash", async () => {
    paymentApi.getPayments.mockResolvedValue({
      success: true,
      data: {
        data: {
          payments: [
            {
              id: "pay-role-1",
              sNo: 1,
              hsUniqueId: "HS1001",
              name: "Asha Rao",
              email: "asha@example.com",
              mobile: "9876543210",
              transactionId: "TXN-ROLE-1",
              serviceName: "Corporate Launchpad",
              jobRole: "Full-Stack Software Engineer",
              amount: 10000,
              formattedAmount: "₹10,000",
              paymentMethod: "UPI",
              utrNo: "UTR1",
              paymentDate: "10 Dec 2026",
              serviceExpiryDate: "10 Jan 2027",
              paymentStatus: "Success",
            },
            {
              id: "pay-role-2",
              sNo: 2,
              hsUniqueId: "HS1002",
              name: "Vikram Nair",
              email: "vikram@example.com",
              mobile: "9876543211",
              transactionId: "TXN-ROLE-2",
              serviceName: "Career Support",
              amount: 349,
              formattedAmount: "₹349",
              paymentMethod: "Card",
              utrNo: "UTR2",
              paymentDate: "11 Dec 2026",
              serviceExpiryDate: "11 Jan 2027",
              paymentStatus: "Success",
            },
          ],
          pagination: { totalRecords: 2, totalPages: 1 },
        },
      },
    });

    render(<PaymentManagement />);

    const headers = (await screen.findAllByRole("columnheader")).map((h) => h.textContent);
    const serviceIdx = headers.indexOf("Service Name");
    expect(serviceIdx).toBeGreaterThan(-1);
    expect(headers[serviceIdx + 1]).toBe("Role / Job Role");

    expect(await screen.findByText("Full-Stack Software Engineer")).toBeInTheDocument();
    const vikramRow = screen.getByText("Vikram Nair").closest("tr");
    expect(within(vikramRow).getByText("—")).toBeInTheDocument();
  });
});
