import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import VoucherAnalytics from "../VoucherAnalytics";
import { computeAnalyticsView, normalizeAnalyticsSources } from "../utils/voucherAnalyticsUtils";

const apiMocks = vi.hoisted(() => ({
  referEarn: vi.fn(),
  brokers: vi.fn(),
  coupons: vi.fn(),
  affiliates: vi.fn(),
  exportToCsv: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../services/admin/refer-earn", () => ({
  getAdminReferEarnOverview: apiMocks.referEarn,
}));
vi.mock("../../../../services/admin/coupon-management", () => ({
  getAdminBrokerVouchers: apiMocks.brokers,
  getAdminCoupons: apiMocks.coupons,
  getAdminAffiliateVouchers: apiMocks.affiliates,
}));
vi.mock("../../../../utils/helper/roleUtils", () => ({ canCurrentUserExportCsv: () => true }));
vi.mock("../../../../utils/helper/exportCsv.js", () => ({ exportToCsv: apiMocks.exportToCsv }));
vi.mock("react-hot-toast", () => ({ default: { error: apiMocks.toastError, success: vi.fn() } }));

const ok = (key, items) => ({ success: true, data: { data: { [key]: items } } });
const makePartner = (id, code, name, applicableProgram, createdAt, transferredAmount, appliedUsers) => ({
  id, code, name, applicableProgram, createdAt, transferredAmount,
  transfers: [{ amount: transferredAmount, date: "2026-12-20" }],
  appliedUsers,
});

const seedAnalyticsResponses = () => {
  apiMocks.referEarn.mockResolvedValue(
    ok("accounts", [
      {
        id: "ref-1", hireshalaId: "HSC-101", code: "HSRAHUL10", name: "Rahul Sharma", program: "Internship Program", createdAt: "29 Dec 2026",
        referrals: [{ id: "r1", program: "Internship Program", amount: 5000, commission: 1000, status: "Approved", createdAt: "2026-12-29" }],
        payouts: [{ amount: 400, date: "2026-12-30" }],
      },
    ])
  );
  apiMocks.brokers.mockResolvedValue(
    ok("brokers", [makePartner("br-1", "BROKER10", "Vikram Associates", "Corporate Launchpad", "2026-12-10", 1500, [{ program: "Corporate Launchpad", paidAmount: 30000, discountAmount: 2000, commissionEarned: 3000, commissionStatus: "Granted", appliedAt: "2026-12-18" }])])
  );
  apiMocks.coupons.mockResolvedValue(
    ok("vouchers", [
      {
        id: "cp-1", voucherId: "HS-V0001", code: "WELCOME500", name: "Welcome Campaign", applicableProgram: "Both Programs", createdAt: "2026-12-05",
        appliedCandidates: [
          { program: "Internship Program", paidAmount: 4500, discountAmount: 500, appliedAt: "2026-12-19" },
          { program: "Corporate Launchpad", paidAmount: 29500, discountAmount: 500, appliedAt: "2026-12-21" },
        ],
      },
    ])
  );
  apiMocks.affiliates.mockResolvedValue(
    ok("affiliates", [makePartner("af-1", "AFNEHA26", "Neha Kapoor", "Internship Program", "2026-12-22", 200, [{ program: "Internship Program", paidAmount: 4750, discountAmount: 250, commissionEarned: 570, commissionStatus: "Granted", appliedAt: "2026-12-24" }])])
  );
};

describe("VoucherAnalytics page and calculations", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    seedAnalyticsResponses();
  });

  it("computes multi-category KPIs, date slices, and program revenue accurately", () => {
    const sources = normalizeAnalyticsSources({
      referralAccounts: [{ id: "r", code: "REF1", name: "Asha", program: "Internship Program", createdAt: "2026-12-29", referrals: [{ program: "Internship Program", amount: 5000, commission: 1000, status: "Approved", createdAt: "2026-12-29" }], payouts: [{ amount: 400, date: "2026-12-29" }] }],
      coupons: [{ id: "c", code: "SAVE500", name: "Promo", applicableProgram: "Both Programs", createdAt: "2026-11-15", appliedCandidates: [{ program: "Corporate Launchpad", paidAmount: 29500, discountAmount: 500, appliedAt: "2026-11-20" }] }],
    });

    const allView = computeAnalyticsView({ sources, todayStr: "2026-12-31" });
    expect(allView.summary.totalEnrollments).toBe(2);
    expect(allView.summary.totalRevenue).toBe(34500);
    expect(allView.summary.totalDiscounts).toBe(500);
    expect(allView.summary.pendingCommission).toBe(600);
    expect(allView.programSeries.find((p) => p.key === "Corporate Launchpad")?.value).toBe(29500);

    const decView = computeAnalyticsView({ sources, dateFilter: "month", todayStr: "2026-12-31" });
    expect(decView.summary.totalEnrollments).toBe(1);
    expect(decView.summary.totalRevenue).toBe(5000);
  });

  it("renders aggregated analytics, switches tabs, opens details modal, and exports CSV", async () => {
    render(<VoucherAnalytics />);

    expect(await screen.findByText("Voucher & Referral Analytics")).toBeInTheDocument();
    expect(await screen.findByText("HSRAHUL10")).toBeInTheDocument();
    expect(screen.getByText("₹73,750")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Affiliate Marketing/i }));
    expect(await screen.findByText("AFNEHA26")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "View AFNEHA26" }));
    expect(await screen.findByText("AFNEHA26 – Performance")).toBeInTheDocument();
    expect(screen.getByText("₹370")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByRole("button", { name: /Export Report/i }));
    expect(apiMocks.exportToCsv).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ Code: "HSRAHUL10" }),
        expect.objectContaining({ Code: "AFNEHA26" }),
      ]),
      "hireshala-voucher-analytics.csv"
    );
  });
});
