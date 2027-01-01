import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, renderHook, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

// One switchable price, shared by every screen under test.
const h = vi.hoisted(() => ({
  pricing: { premiumOpportunity: null, careerSupport: null, loading: false },
  quote: vi.fn(),
}));

vi.mock("../hooks/useProgramPricing", () => ({ default: () => h.pricing }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../utils/helper/loadRazorpay", () => ({
  loadRazorpay: vi.fn(),
  dismissRazorpayCheckout: vi.fn(),
}));
vi.mock("../services/student/premiumOpportunity.service", () => ({
  getPremiumOpportunityQuote: h.quote,
  createPremiumOpportunityOrder: vi.fn(),
  verifyPremiumOpportunityPayment: vi.fn(),
}));

import usePremiumOpportunityPrice from "../hooks/usePremiumOpportunityPrice";
import ForCandidates from "../pages/landing_page/Home/components/Forcandidates";
import ManagedHiringBanner from "../pages/Candidate/managedhiring/ManagedHiringBanner";
import PremiumApplyModal from "../pages/Candidate/managedhiring/PremiumApplyModal";

const setPrice = (record, loading = false) => {
  h.pricing = { premiumOpportunity: record, careerSupport: null, loading };
};

const adminRecord = (over = {}) => ({ price: 211, isActive: true, ...over });

describe("usePremiumOpportunityPrice", () => {
  beforeEach(() => setPrice(null));

  it("gives the price the admin has set, formatted in rupees", () => {
    setPrice(adminRecord({ price: 1499 }));

    const { result } = renderHook(() => usePremiumOpportunityPrice());

    expect(result.current).toMatchObject({ amount: 1499, formatted: "₹1,499", isActive: true });
  });

  it("treats a record without an isActive flag as on", () => {
    setPrice({ price: 211 });

    const { result } = renderHook(() => usePremiumOpportunityPrice());

    expect(result.current.formatted).toBe("₹211");
  });

  it.each([
    ["is missing", null],
    ["is switched off", adminRecord({ isActive: false })],
    ["has no price", adminRecord({ price: null })],
    ["is zero", adminRecord({ price: 0 })],
    ["is not a number", adminRecord({ price: "free" })],
  ])("gives no price when the record %s, never a made-up one", (_label, record) => {
    setPrice(record);

    const { result } = renderHook(() => usePremiumOpportunityPrice());

    expect(result.current.amount).toBeNull();
    expect(result.current.formatted).toBe("");
  });

  it("reports while the prices are still loading", () => {
    setPrice(null, true);

    expect(renderHook(() => usePremiumOpportunityPrice()).result.current.loading).toBe(true);
  });
});

describe("landing page card (For Candidates)", () => {
  beforeEach(() => {
    cleanup();
    setPrice(null);
  });

  it("shows the price the admin has set", () => {
    setPrice(adminRecord({ price: 211 }));

    render(<ForCandidates />);

    expect(screen.getByText("₹211")).toBeInTheDocument();
    expect(screen.queryByText("₹199")).not.toBeInTheDocument();
  });

  it("shows no price at all instead of an old one when it is switched off or missing", () => {
    setPrice(adminRecord({ isActive: false }));
    const { unmount } = render(<ForCandidates />);
    expect(screen.queryByText("₹211")).not.toBeInTheDocument();
    expect(screen.queryByText("₹199")).not.toBeInTheDocument();
    unmount();

    setPrice(null);
    render(<ForCandidates />);
    expect(screen.queryByText("₹199")).not.toBeInTheDocument();
    expect(screen.getByText("Premium Opportunities")).toBeInTheDocument();
  });
});

describe("Premium Opportunities page banner", () => {
  beforeEach(() => {
    cleanup();
    setPrice(null);
  });

  it("shows the price the admin has set instead of a fixed one", () => {
    setPrice(adminRecord({ price: 211 }));

    render(<ManagedHiringBanner />);

    expect(screen.getByText("₹211")).toBeInTheDocument();
    expect(screen.queryByText("₹199")).not.toBeInTheDocument();
  });

  it("hides the price badge until the real price is known", () => {
    render(<ManagedHiringBanner />);

    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(screen.getByText(/Exclusive Jobs/i)).toBeInTheDocument();
  });
});

const renderModal = (props = {}) =>
  render(
    <PremiumApplyModal
      isOpen
      onClose={vi.fn()}
      opportunityId="opp_1"
      opportunityTitle="Data Analyst"
      opportunityType="JOB"
      {...props}
    />
  );

const payButton = () => screen.findByRole("button", { name: /proceed to pay/i });

describe("apply popup fee", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    setPrice(null);
  });

  it("charges and shows the server's quote", async () => {
    setPrice(adminRecord({ price: 211 }));
    h.quote.mockResolvedValue({ data: { data: { amount: 250 } } });

    renderModal();

    expect(await screen.findByRole("button", { name: /proceed to pay ₹250/i })).toBeEnabled();
  });

  it("shows the admin's current price when the quote cannot be loaded, and never a made-up one", async () => {
    setPrice(adminRecord({ price: 211 }));
    h.quote.mockRejectedValue(new Error("offline"));

    renderModal();

    expect(await screen.findByRole("button", { name: /proceed to pay ₹211/i })).toBeEnabled();
    expect(screen.queryByText(/₹199/)).not.toBeInTheDocument();
  });

  it("shows no fee and keeps Pay off when nothing is known, and says what went wrong", async () => {
    h.quote.mockRejectedValue(new Error("offline"));

    renderModal();

    const pay = await payButton();
    expect(pay).toHaveTextContent("Proceed to Pay —");
    await waitFor(() => expect(pay).toBeDisabled());
    expect(await screen.findByText(/we could not load the fee/i)).toBeInTheDocument();
    expect(screen.queryByText(/₹199/)).not.toBeInTheDocument();
  });

  it("lets the candidate try again right there, without closing the popup", async () => {
    h.quote.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ data: { data: { amount: 211 } } });

    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: /try again/i }));

    expect(await screen.findByRole("button", { name: /proceed to pay ₹211/i })).toBeEnabled();
    expect(h.quote).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
  });

  it("treats an answer with no fee in it as a failure the candidate can retry", async () => {
    h.quote.mockResolvedValueOnce({ data: {} }).mockResolvedValueOnce({ data: { data: { amount: 300 } } });

    renderModal();
    expect(await screen.findByText(/we could not load the fee/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByRole("button", { name: /proceed to pay ₹300/i })).toBeEnabled();
  });

  it("says the fee is not available yet when there is no opportunity to ask about", async () => {
    renderModal({ opportunityId: undefined });

    expect(await screen.findByText(/the fee is not available yet/i)).toBeInTheDocument();
    expect(h.quote).not.toHaveBeenCalled();
    expect(await payButton()).toBeDisabled();
  });

  it("does not offer a retry once a fee is known", async () => {
    setPrice(adminRecord({ price: 211 }));
    h.quote.mockRejectedValue(new Error("offline"));

    renderModal();

    await screen.findByRole("button", { name: /proceed to pay ₹211/i });
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
  });

  it("still lets a candidate who already paid continue", async () => {
    h.quote.mockResolvedValue({ data: { data: { amount: null, alreadyPaid: true } } });

    renderModal();

    expect(await screen.findByRole("button", { name: /continue to apply/i })).toBeEnabled();
  });
});
