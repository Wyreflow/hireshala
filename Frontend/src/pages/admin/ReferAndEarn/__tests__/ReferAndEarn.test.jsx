import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import ReferAndEarn from "../ReferAndEarn";

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const TEST_ACCOUNT = {
  id: "acc-1",
  name: "Test Candidate",
  hireshalaId: "HSC9999",
  email: "candidate@example.com",
  mobile: "9876543210",
  program: "Internship Program",
  enrollmentAmount: 10000,
  code: "HSTEST999",
  type: "Fixed",
  value: 1000,
  status: "Active",
  createdAt: "30 Dec 2026",
  referrals: [
    {
      id: "R1",
      name: "Referred Student",
      program: "Internship Program",
      amount: 10000,
      commission: 1000,
      status: "Approved",
    },
  ],
  payouts: [],
  bank: {
    holder: "Test Candidate",
    name: "HDFC Bank",
    account: "XXXXXXXX1234",
    ifsc: "HDFC0001234",
    branch: "Bhopal",
    status: "Verified",
  },
};

describe("ReferAndEarn Admin Page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders clean empty state with no hardcoded demo candidates", () => {
    render(<ReferAndEarn disableAutoFetch />);

    expect(screen.getByText("Refer & Earn Management")).toBeInTheDocument();
    expect(screen.getByText("Eligible Candidates")).toBeInTheDocument();
    expect(
      screen.getByText("No enrolled referral accounts yet.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/DEMO DATA/i)).not.toBeInTheDocument();
  });

  it("updates default referral commission settings and applies to existing accounts", () => {
    render(<ReferAndEarn disableAutoFetch initialAccounts={[TEST_ACCOUNT]} />);

    const typeSelect = screen.getByLabelText("Default Commission Type");
    const valueInput = screen.getByLabelText("Commission Value");

    fireEvent.change(typeSelect, { target: { value: "Fixed" } });
    fireEvent.change(valueInput, { target: { value: "1005" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Save Default Settings/i })
    );

    expect(valueInput).toHaveValue(1005);
    expect(screen.getByText("₹1,005 / referral")).toBeInTheDocument();

    fireEvent.change(typeSelect, { target: { value: "Percentage" } });
    fireEvent.change(valueInput, { target: { value: "12" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Save Default Settings/i })
    );

    expect(valueInput).toHaveValue(12);
    expect(screen.getByText("12%")).toBeInTheDocument();
  });

  it("updates an account via Edit Referral Account modal", () => {
    render(<ReferAndEarn initialAccounts={[TEST_ACCOUNT]} />);

    fireEvent.click(screen.getByRole("button", { name: /Edit/i }));

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("Edit Referral Account")
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Commission Value"), {
      target: { value: "1500" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: /Save Changes/i }));

    expect(screen.getByText("₹1,500 / referral")).toBeInTheDocument();
  });

  it("opens Candidate Referral Details modal tabs and records a payout", () => {
    render(<ReferAndEarn initialAccounts={[TEST_ACCOUNT]} />);

    fireEvent.click(screen.getByRole("button", { name: /View/i }));

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("Candidate Referral Details")
    ).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /Referral History/i })
    );
    expect(within(dialog).getByText("Referred Student")).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /Payout History/i })
    );
    fireEvent.change(
      within(dialog).getByPlaceholderText("Enter payout amount"),
      { target: { value: "500" } }
    );
    fireEvent.change(within(dialog).getByPlaceholderText("e.g. UTR100004"), {
      target: { value: "UTR999999" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Record Payout/i })
    );

    expect(within(dialog).getByText("UTR999999")).toBeInTheDocument();
  });
});
