import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockGetManagedPaymentQuote = vi.fn();
const mockGetCandidateProfile = vi.fn();

vi.mock("../../../services/candidate/managedPaymentApi", () => ({
  getManagedPaymentQuote: (...args) => mockGetManagedPaymentQuote(...args),
  createManagedPaymentOrder: vi.fn(),
  verifyManagedPayment: vi.fn(),
}));

vi.mock("../../../services/candidate/candidateServices", () => ({
  getCandidateProfile: (...args) => mockGetCandidateProfile(...args),
}));

vi.mock("../../../utils/helper/tokenStorage", () => ({
  tokenStorage: { hasToken: () => true },
}));

vi.mock("../../../utils/helper/loadRazorpay", () => ({
  loadRazorpay: vi.fn(),
  dismissRazorpayCheckout: vi.fn(),
  shouldUseApprovalBypass: () => false,
}));

vi.mock("../../../hooks/usePurchaseProfileGate", () => ({
  usePurchaseProfileGate: () => ({
    isProfileModalOpen: false,
    isCheckingProfile: false,
    closeProfileModal: vi.fn(),
    ensureProfileComplete: vi.fn(),
    handleProfileGateError: vi.fn(() => false),
  }),
}));

import ConfirmManagedHiringModal from "./ConfirmManagedHiringModal";

describe("ConfirmManagedHiringModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetManagedPaymentQuote.mockResolvedValue({
      success: true,
      data: { data: { paymentRequired: true, amount: 199, currency: "INR" } },
    });
    mockGetCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { fullName: "Test Candidate" } },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("displays the Premium badge and the five benefits without descriptions", async () => {
    render(
      <MemoryRouter>
        <ConfirmManagedHiringModal
          isOpen
          onClose={vi.fn()}
          opportunity={{
            _id: "507f1f77bcf86cd799439011",
            title: "Full-Stack Developer",
            company: "HireShala Partner",
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Confirm Your Application")).toBeInTheDocument();

    const premiumBadge = screen.getByText("Premium");
    expect(premiumBadge).toBeInTheDocument();
    expect(premiumBadge).toHaveClass("text-amber-700", "bg-amber-50");
    expect(screen.queryByText(/^Managed$/)).not.toBeInTheDocument();

    expect(screen.getByText(/What's Included in Your Application/i)).toBeInTheDocument();

    const expectedBenefits = [
      "100% Interview Guarantee",
      "Complete Hiring Management",
      "Selection / Rejection Updates",
      "Dedicated Candidate Support",
      "Joining Assistance",
    ];

    const listItems = screen.getAllByRole("listitem");
    expect(listItems).toHaveLength(5);
    expectedBenefits.forEach((label, idx) => {
      expect(listItems[idx]).toHaveTextContent(label);
      const tickContainer = listItems[idx].querySelector("span[aria-hidden='true']");
      expect(tickContainer).toHaveClass("rounded-full", "bg-[#FBBF24]");
    });

    expect(screen.queryByText("100% Interview Evaluation")).not.toBeInTheDocument();
    expect(screen.queryByText("Transparent Status Updates")).not.toBeInTheDocument();
    expect(screen.queryByText("End-to-End Onboarding Support")).not.toBeInTheDocument();

    expect(await screen.findByText("₹199")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /proceed to pay ₹199/i })).toBeEnabled();
    expect(screen.getByText("Secure Checkout")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /view refund policy/i })).toBeInTheDocument();
  });

  it("calls onClose when Cancel is clicked", async () => {
    const onClose = vi.fn();

    render(
      <MemoryRouter>
        <ConfirmManagedHiringModal
          isOpen
          onClose={onClose}
          opportunity={{ _id: "507f1f77bcf86cd799439012", title: "Backend Engineer" }}
        />
      </MemoryRouter>,
    );

    await screen.findByRole("button", { name: /proceed to pay ₹199/i });
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
