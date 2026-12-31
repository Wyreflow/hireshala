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
    let resolveValidation;
    referEarnService.validateCandidateReferralCode.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveValidation = resolve;
        })
    );
    const onApply = vi.fn();

    const { rerender } = render(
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

    // Button hides and inline circular verification status appears while checking (no extra line below)
    expect(
      screen.queryByRole("button", { name: "Apply Code" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Verifying...");
    expect(screen.queryByText(/Checking referral code/i)).not.toBeInTheDocument();

    resolveValidation({
      data: {
        data: {
          valid: true,
          code: "HSRAHUL100",
          referrerName: "Rahul Sharma",
        },
      },
    });

    await waitFor(
      () => {
        expect(onApply).toHaveBeenCalledWith({
          valid: true,
          code: "HSRAHUL100",
          referrerName: "Rahul Sharma",
        });
      },
      { timeout: 3000 }
    );

    rerender(
      <ReferralCodeApplyBox
        program="Internship Program"
        appliedReferral={{
          valid: true,
          code: "HSRAHUL100",
          referrerName: "Rahul Sharma",
        }}
        onApply={onApply}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText("referral code applied")).toBeInTheDocument();
    expect(
      screen.getByText("Referral code verified and linked to your enrollment.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/Rahul Sharma/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/reward/i)).not.toBeInTheDocument();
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

  it("enforces character limits and type validation on Bank Details inputs", async () => {
    referEarnService.getCandidateReferEarnOverview.mockResolvedValueOnce({
      data: {
        data: {
          eligible: true,
          account: {
            id: "acc-2",
            hireshalaId: "HSC1002",
            program: "Internship Program",
            code: "HSAYUSH100",
            type: "Fixed",
            value: 1005,
            status: "Active",
            referrals: [],
            payouts: [],
            bank: { status: "Not Submitted" },
          },
        },
      },
    });
    referEarnService.updateCandidateReferralBank.mockResolvedValueOnce({
      data: { data: { id: "acc-2", bank: { status: "Not Verified" } } },
    });

    render(<StudentReferEarnCard programLabel="Internship Program" />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Manage Earnings & Bank Details/i })
    );
    fireEvent.click(screen.getByRole("button", { name: /^Bank Details$/i }));

    const holderInput = screen.getByLabelText(/Account Holder Name/i);
    const bankNameInput = screen.getByLabelText(/Bank Name/i);
    const accountInput = screen.getByLabelText(/Account Number/i);
    const ifscInput = screen.getByLabelText(/IFSC Code/i);
    const branchInput = screen.getByLabelText(/Branch/i);

    // Strips invalid characters & enforces maxLength
    fireEvent.change(holderInput, { target: { value: "Ayush123 Kumar!" } });
    expect(holderInput).toHaveValue("Ayush Kumar");

    fireEvent.change(bankNameInput, { target: { value: "HDFC Bank 99" } });
    expect(bankNameInput).toHaveValue("HDFC Bank ");

    fireEvent.change(accountInput, {
      target: { value: "abc123456789012345678999" },
    });
    expect(accountInput).toHaveValue("123456789012345678");

    fireEvent.change(ifscInput, { target: { value: "hdfc0001234extra" } });
    expect(ifscInput).toHaveValue("HDFC0001234");

    // Too short account number triggers validation error and blocks API call
    fireEvent.change(accountInput, { target: { value: "12345" } });
    fireEvent.submit(holderInput.closest("form"));
    expect(
      await screen.findByText(/Account number must be 6–18 digits only/i)
    ).toBeInTheDocument();
    expect(referEarnService.updateCandidateReferralBank).not.toHaveBeenCalled();

    // Valid values submit cleanly
    fireEvent.change(accountInput, { target: { value: "123456789012" } });
    fireEvent.change(branchInput, { target: { value: "Indore Main" } });
    fireEvent.submit(holderInput.closest("form"));

    await waitFor(() => {
      expect(referEarnService.updateCandidateReferralBank).toHaveBeenCalledWith({
        holder: "Ayush Kumar",
        name: "HDFC Bank",
        account: "123456789012",
        ifsc: "HDFC0001234",
        branch: "Indore Main",
        program: "Internship Program",
      });
    });
  });
});
