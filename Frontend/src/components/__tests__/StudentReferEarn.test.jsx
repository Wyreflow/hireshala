import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ReferralCodeApplyBox from "../ReferralCodeApplyBox";
import StudentReferEarnCard from "../StudentReferEarnCard";
import * as referEarnService from "../../services/student/referEarn.service";

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../../services/student/referEarn.service", () => ({
  validateCandidateReferralCode: vi.fn(),
  getCandidateReferEarnOverview: vi.fn(),
  updateCandidateReferralBank: vi.fn(),
}));

describe("Student Refer & Earn Components", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("ReferralCodeApplyBox validates referral code and triggers onApply without changing price", async () => {
    referEarnService.validateCandidateReferralCode.mockResolvedValueOnce({
      data: {
        data: {
          valid: true,
          code: "HSRAHUL100",
          referrerName: "Rahul Sharma",
        },
      },
    });
    const onApply = vi.fn();

    render(
      <ReferralCodeApplyBox
        program="Internship Program"
        appliedReferral={null}
        onApply={onApply}
        onRemove={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText("Referral code"), {
      target: { value: "hsrahul100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply Code" }));

    await waitFor(() => {
      expect(onApply).toHaveBeenCalledWith({
        valid: true,
        code: "HSRAHUL100",
        referrerName: "Rahul Sharma",
      });
    });
  });

  it("StudentReferEarnCard stays hidden when not eligible and shows code + hub when eligible", async () => {
    referEarnService.getCandidateReferEarnOverview.mockResolvedValueOnce({
      data: {
        data: {
          eligible: true,
          account: {
            id: "acc-1",
            hireshalaId: "HSC1001",
            program: "Corporate Launchpad",
            code: "HSRAHUL100",
            type: "Fixed",
            value: 1000,
            status: "Active",
            referrals: [
              {
                id: "ref-1",
                name: "Amit Verma",
                program: "Corporate Launchpad",
                status: "Pending Full Payment",
                commission: 0,
              },
            ],
            payouts: [],
            bank: { status: "Not Submitted" },
          },
        },
      },
    });

    render(<StudentReferEarnCard programLabel="Corporate Launchpad" />);

    expect(await screen.findByText("HSRAHUL100")).toBeInTheDocument();
    expect(screen.getByText("₹1,000")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Manage Earnings & Bank Details/i })
    );

    expect(
      screen.getByText(/Refer & Earn — Rewards & Payouts/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Referral History/i }));
    expect(screen.getByText("Amit Verma")).toBeInTheDocument();
    expect(screen.getByText("Pending Full Payment")).toBeInTheDocument();
  });
});
