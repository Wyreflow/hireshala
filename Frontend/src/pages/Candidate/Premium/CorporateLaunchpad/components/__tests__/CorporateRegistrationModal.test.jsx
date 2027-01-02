import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act, cleanup } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  loadRazorpay: vi.fn(),
  dismissRazorpayCheckout: vi.fn(),
  shouldUseApprovalBypass: vi.fn(),
  getQuote: vi.fn(),
  createOrder: vi.fn(),
  verifyPayment: vi.fn(),
  validateCoupon: vi.fn(),
  profile: { firstName: "", lastName: "", email: "" },
  profileLoading: false,
}));

vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("react-hot-toast", () => ({
  default: { success: mocks.toastSuccess, error: mocks.toastError },
}));
vi.mock("../../../../../../hooks/useCandidateProfile", () => ({
  useCandidateProfile: () => ({
    profile: mocks.profile,
    isLoading: mocks.profileLoading,
  }),
}));
vi.mock("../../../../../../utils/helper/loadRazorpay", () => ({
  loadRazorpay: mocks.loadRazorpay,
  dismissRazorpayCheckout: mocks.dismissRazorpayCheckout,
  shouldUseApprovalBypass: mocks.shouldUseApprovalBypass,
}));
vi.mock("../../../../../../services/student/corporateLaunchpadPayment.service", () => ({
  getCareerLaunchpadQuote: mocks.getQuote,
  createCareerLaunchpadOrder: mocks.createOrder,
  verifyCareerLaunchpadPayment: mocks.verifyPayment,
}));
vi.mock("../../../../../../services/student/coupon.service", () => ({
  validateCandidateCoupon: mocks.validateCoupon,
}));
vi.mock("../../../../../../components/Common_ui/Modal/PaymentApprovalModal", () => ({
  default: ({ isOpen, onClose, onConfirmPayment }) =>
    isOpen ? (
      <div>
        <span>approval-open</span>
        <button type="button" onClick={onConfirmPayment}>Confirm approval</button>
        <button type="button" onClick={onClose}>Dismiss approval</button>
      </div>
    ) : null,
}));

import CorporateRegistrationModal from "../CorporateRegistrationModal";
import { tokenStorage } from "../../../../../../utils/helper/tokenStorage";

const programData = {
  name: "Corporate Launchpad",
  price: 120000,
  registrationCharge: 1000,
  programDuration: 12,
  deploymentCommitment: 60,
  description: "A 12-month career bootcamp with guaranteed deployment.",
  profiles: [
    {
      profileName: "Full-Stack Software Engineer",
      locationAndWorkmode: "Hybrid, On-site | Bengaluru, Pune",
      description: "Build web products end to end.",
    },
    {
      profileName: "Backend & Cloud Engineer",
      locationAndWorkmode: "On-site | Bengaluru, Hyderabad",
      description: "Scalable APIs and cloud deployment.",
    },
  ],
};
const quoteResponse = {
  data: {
    success: true,
    data: {
      programFee: 120000,
      registrationCharge: 1000,
      amount: 1000,
      remainingFee: 119000,
      currency: "INR",
      paymentRequired: true,
      alreadyPaid: false,
    },
  },
};
const orderResponse = {
  data: {
    success: true,
    data: { id: "order_1", amount: 100000, currency: "INR", keyId: "rzp_test_key" },
  },
};

const setupRazorpay = () => {
  const open = vi.fn();
  const on = vi.fn();
  const captured = {};
  window.Razorpay = vi.fn().mockImplementation(function (options) {
    captured.options = options;
    return { open, on };
  });
  return { open, on, captured };
};

const fillValidForm = () => {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "Test User" } });
  fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: "9876543210" } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "test@example.com" } });
  fireEvent.change(screen.getByLabelText(/candidate type/i), { target: { value: "College Student" } });
  fireEvent.change(screen.getByLabelText(/qualification \/ course/i), { target: { value: "B.Tech / B.E." } });
  fireEvent.change(screen.getByLabelText(/preferred career domain/i), { target: { value: "Backend & Cloud Engineer" } });
  fireEvent.change(screen.getByLabelText(/when can you start/i), { target: { value: "Immediately" } });
  fireEvent.click(screen.getByRole("checkbox"));
};

const renderModal = (props = {}) =>
  render(<CorporateRegistrationModal isOpen onClose={vi.fn()} programData={programData} {...props} />);

const clickProceed = () => fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

describe("CorporateRegistrationModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profile = { firstName: "", lastName: "", email: "" };
    mocks.profileLoading = false;
    mocks.shouldUseApprovalBypass.mockReturnValue(false);
    mocks.loadRazorpay.mockResolvedValue(true);
    mocks.getQuote.mockResolvedValue(quoteResponse);
    mocks.createOrder.mockResolvedValue(orderResponse);
    mocks.verifyPayment.mockResolvedValue({ data: { success: true } });
    document.body.style.overflow = "";
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    tokenStorage.clearVerifiedUser();
    delete window.Razorpay;
  });

  it("renders nothing when closed", () => {
    const { container } = render(<CorporateRegistrationModal isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the updated registration form without the H brand logo mark", () => {
    renderModal();
    expect(screen.getByText(/corporate launchpad · registration/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /start your corporate career journey/i })).toBeInTheDocument();
    expect(screen.getByText("Personal & Career Details")).toBeInTheDocument();
    expect(screen.getByText("Program Fee Summary")).toBeInTheDocument();
    expect(screen.getByText("60-Day Deployment Commitment")).toBeInTheDocument();
    expect(screen.getAllByText(/₹1,000/).length).toBeGreaterThan(0);
    expect(screen.getByText("₹1,20,000")).toBeInTheDocument();
    expect(screen.getByText("− ₹1,000")).toBeInTheDocument();
    expect(screen.getByText("₹1,19,000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /proceed to pay/i })).toBeInTheDocument();
    expect(screen.queryByText("H")).not.toBeInTheDocument();
  });

  it("uses the server quote when no program data is given", async () => {
    render(<CorporateRegistrationModal isOpen onClose={vi.fn()} />);
    expect(await screen.findByText("₹1,19,000")).toBeInTheDocument();
    expect(mocks.getQuote).toHaveBeenCalled();
  });

  it("falls back to the admin price when the quote request fails", async () => {
    mocks.getQuote.mockRejectedValueOnce(new Error("offline"));
    renderModal();

    expect(await screen.findByText("₹1,19,000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /proceed to pay ₹1,000/i })).toBeEnabled();
  });

  it("disables payment instead of showing ₹0 when no pricing is available", async () => {
    mocks.getQuote.mockRejectedValueOnce(new Error("offline"));
    render(<CorporateRegistrationModal isOpen onClose={vi.fn()} />);

    const button = await screen.findByRole("button", { name: /pricing unavailable/i });
    expect(button).toBeDisabled();
    expect(screen.queryByText("₹0")).not.toBeInTheDocument();
  });

  it("does not open the approval screen when the backend rejects missing pricing", async () => {
    mocks.createOrder.mockRejectedValueOnce({
      response: {
        status: 503,
        data: {
          code: "PRICING_NOT_CONFIGURED",
          message: "Corporate Launchpad pricing has not been configured by the admin.",
        },
      },
    });
    renderModal();
    fillValidForm();
    clickProceed();

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "Corporate Launchpad pricing has not been configured by the admin."
      )
    );
    expect(screen.queryByText("approval-open")).not.toBeInTheDocument();
  });

  it("prefills name and email from the logged-in user and keeps email read-only", () => {
    mocks.profile = {
      firstName: "Prefilled",
      lastName: "Name",
      email: "prefilled@example.com",
    };
    renderModal();
    const emailInput = screen.getByLabelText(/email address/i);
    expect(screen.getByLabelText(/full name/i)).toHaveValue("Prefilled Name");
    expect(emailInput).toHaveValue("prefilled@example.com");
    expect(emailInput).toHaveAttribute("readonly");

    fireEvent.change(emailInput, { target: { value: "tampered@example.com" } });
    fireEvent.paste(emailInput, { clipboardData: { getData: () => "pasted@example.com" } });
    expect(emailInput).toHaveValue("prefilled@example.com");
  });

  it("populates and locks Corporate Registration email from session user or async profile load", () => {
    tokenStorage.setVerifiedUser({ email: "session.corp@example.com" });
    mocks.profileLoading = true;
    const { rerender } = renderModal();

    const emailInput = screen.getByLabelText(/email address/i);
    expect(emailInput).toHaveValue("session.corp@example.com");
    expect(emailInput).toHaveAttribute("readonly");

    mocks.profile = { firstName: "Aditi", lastName: "Rao", email: "profile.corp@example.com" };
    mocks.profileLoading = false;
    rerender(<CorporateRegistrationModal isOpen onClose={vi.fn()} programData={programData} />);

    expect(emailInput).toHaveValue("profile.corp@example.com");
    expect(emailInput).toHaveAttribute("readonly");
  });

  it("locks page scroll while open and restores it on unmount", () => {
    const { unmount } = renderModal();
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("shows validation errors for all required fields when empty", () => {
    renderModal();
    clickProceed();
    expect(screen.getByText("Please enter your full name (minimum 2 characters).")).toBeInTheDocument();
    expect(screen.getByText("Please enter a valid 10-digit Indian mobile number.")).toBeInTheDocument();
    expect(screen.getByText("Please enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Please select your candidate type.")).toBeInTheDocument();
    expect(screen.getByText("Please select your qualification or course.")).toBeInTheDocument();
    expect(screen.getByText("Please select your preferred career domain.")).toBeInTheDocument();
    expect(screen.getByText("Please select when you can start.")).toBeInTheDocument();
    expect(screen.getByText("Please accept the Terms & Conditions to proceed.")).toBeInTheDocument();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("rejects an invalid email", () => {
    renderModal();
    fillValidForm();
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "bad@" } });
    clickProceed();
    expect(screen.getByText("Please enter a valid email address.")).toBeInTheDocument();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("keeps only digits in the mobile field and clears errors when typing", () => {
    renderModal();
    clickProceed();
    const mobile = screen.getByLabelText(/mobile number/i);
    fireEvent.change(mobile, { target: { value: "98765abc43210" } });
    expect(mobile).toHaveValue("9876543210");
    expect(screen.queryByText("Please enter a valid 10-digit Indian mobile number.")).not.toBeInTheDocument();
  });

  it("renders the exact dropdown options for the new fields", () => {
    renderModal();
    const candidateOptions = Array.from(screen.getByLabelText(/candidate type/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(candidateOptions).toEqual([
      "Select candidate type",
      "College Student",
      "Recent Graduate",
      "Fresher",
      "Working Professional",
    ]);

    const qualOptions = Array.from(screen.getByLabelText(/qualification \/ course/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(qualOptions).toContain("B.Tech / B.E.");
    expect(qualOptions).toContain("MCA");
    expect(qualOptions).toContain("Diploma");

    const domainOptions = Array.from(screen.getByLabelText(/preferred career domain/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(domainOptions).toEqual([
      "Select your preferred domain",
      "Full-Stack Software Engineer",
      "Backend & Cloud Engineer",
    ]);

    const startOptions = Array.from(screen.getByLabelText(/when can you start/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(startOptions).toEqual([
      "Select your availability",
      "Immediately",
      "Within 15 Days",
      "Within 1 Month",
      "Within 2 Months",
      "Within 3 Months",
      "After 3 Months",
    ]);
  });

  it("populates Preferred Career Domain only from active Corporate Launchpad Profiles and shows deployment details", () => {
    renderModal({
      programData: {
        ...programData,
        profiles: [
          {
            profileName: "Data Science",
            locationAndWorkmode: "Remote | Pan India",
            description: "Applied ML and analytics.",
          },
          {
            profileName: "Hidden Role",
            locationAndWorkmode: "Remote | Pan India",
            isActive: false,
          },
        ],
      },
    });

    const domainOptions = Array.from(screen.getByLabelText(/preferred career domain/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(domainOptions).toEqual(["Select your preferred domain", "Data Science"]);
    expect(screen.queryByRole("option", { name: "Hidden Role" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/preferred career domain/i), { target: { value: "Data Science" } });
    expect(screen.getByRole("heading", { name: "Data Science" })).toBeInTheDocument();
    expect(screen.getByText("12 Months")).toBeInTheDocument();
    expect(screen.getByText("Remote")).toBeInTheDocument();
    expect(screen.getByText("Pan India")).toBeInTheDocument();
    expect(screen.getByText("Applied ML and analytics.")).toBeInTheDocument();
  });

  it("does not ask for Preferred Career Domain when no active profiles exist", () => {
    renderModal({ programData: { ...programData, profiles: [] } });
    expect(screen.queryByLabelText(/preferred career domain/i)).not.toBeInTheDocument();
    clickProceed();
    expect(screen.queryByText("Please select your preferred career domain.")).not.toBeInTheDocument();
  });

  it("closes with the Close button, Cancel button, backdrop and Escape key", () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss backdrop" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it("sends profile, candidateType, qualification, careerDomain, and joiningAvailability with the payment order", async () => {
    setupRazorpay();
    renderModal();
    fillValidForm();
    clickProceed();

    await waitFor(() => expect(mocks.createOrder).toHaveBeenCalledTimes(1));
    expect(mocks.createOrder).toHaveBeenCalledWith({
      profile: "Backend & Cloud Engineer",
      candidateType: "College Student",
      qualification: "B.Tech / B.E.",
      careerDomain: "Backend & Cloud Engineer",
      joiningAvailability: "Immediately",
    });
  });

  it("opens Razorpay and redirects after a verified payment", async () => {
    const { open, on, captured } = setupRazorpay();
    const onClose = vi.fn();
    renderModal({ onClose });
    fillValidForm();
    clickProceed();

    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(captured.options).toEqual(
      expect.objectContaining({ order_id: "order_1", amount: 100000, key: "rzp_test_key" })
    );
    expect(on).toHaveBeenCalledWith("payment.failed", expect.any(Function));

    await act(async () => {
      await captured.options.handler({
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: "sig_1",
      });
    });

    expect(mocks.verifyPayment).toHaveBeenCalledWith({
      razorpay_order_id: "order_1",
      razorpay_payment_id: "pay_1",
      razorpay_signature: "sig_1",
    });
    expect(mocks.toastSuccess).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(mocks.navigate).toHaveBeenCalledWith(
      "/candidate/premium/corporate-launchpad/apply",
      { replace: true }
    );
  });

  it("does not open the approval screen when the Razorpay window is dismissed", async () => {
    const { open, captured } = setupRazorpay();
    renderModal();
    fillValidForm();
    clickProceed();
    await waitFor(() => expect(open).toHaveBeenCalled());

    act(() => captured.options.modal.ondismiss());

    expect(screen.queryByText("approval-open")).not.toBeInTheDocument();
  });

  it("shows the approval screen when the Razorpay payment fails", async () => {
    const { open, on } = setupRazorpay();
    renderModal();
    fillValidForm();
    clickProceed();
    await waitFor(() => expect(open).toHaveBeenCalled());

    const failedHandler = on.mock.calls.find((call) => call[0] === "payment.failed")[1];
    act(() => failedHandler({ error: "declined" }));

    expect(await screen.findByText("approval-open")).toBeInTheDocument();
    expect(mocks.dismissRazorpayCheckout).toHaveBeenCalled();
  });

  it("uses the approval screen when approval bypass applies", async () => {
    mocks.shouldUseApprovalBypass.mockReturnValue(true);
    renderModal();
    fillValidForm();
    clickProceed();

    await screen.findByText("approval-open");
    expect(mocks.loadRazorpay).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm approval" }));

    await waitFor(() =>
      expect(mocks.verifyPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          razorpay_order_id: "order_1",
          razorpay_signature: "simulated_signature",
        })
      )
    );
    expect(mocks.navigate).toHaveBeenCalled();
  });

  it("dismisses the approval screen", async () => {
    mocks.shouldUseApprovalBypass.mockReturnValue(true);
    renderModal();
    fillValidForm();
    clickProceed();
    await screen.findByText("approval-open");

    fireEvent.click(screen.getByRole("button", { name: "Dismiss approval" }));

    expect(screen.queryByText("approval-open")).not.toBeInTheDocument();
  });

  it("falls back to the approval screen and creates a new order when order creation fails", async () => {
    mocks.createOrder.mockRejectedValueOnce(new Error("Network error"));
    renderModal();
    fillValidForm();
    clickProceed();
    await screen.findByText("approval-open");

    fireEvent.click(screen.getByRole("button", { name: "Confirm approval" }));

    await waitFor(() => expect(mocks.createOrder).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.verifyPayment).toHaveBeenCalled());
  });

  it("shows an error when payment verification fails", async () => {
    mocks.shouldUseApprovalBypass.mockReturnValue(true);
    mocks.verifyPayment.mockResolvedValue({ data: { success: false, message: "Bad signature" } });
    renderModal();
    fillValidForm();
    clickProceed();
    await screen.findByText("approval-open");

    fireEvent.click(screen.getByRole("button", { name: "Confirm approval" }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Bad signature", expect.any(Object)));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("shows an error when the approval step cannot create an order", async () => {
    mocks.createOrder.mockRejectedValue(new Error("Network error"));
    renderModal();
    fillValidForm();
    clickProceed();
    await screen.findByText("approval-open");

    fireEvent.click(screen.getByRole("button", { name: "Confirm approval" }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Could not process payment verification.")
    );
  });

  it("applies coupon discount to Remaining Program Fee while keeping Payable Today at initial registration fee", async () => {
    mocks.validateCoupon.mockResolvedValue({
      data: {
        data: {
          valid: true,
          appliesTo: "REMAINING_FEE",
          code: "LP10K",
          name: "Launchpad 10K",
          discountAmount: 10000,
          finalAmount: 109000,
        },
      },
    });
    mocks.shouldUseApprovalBypass.mockReturnValue(true);

    renderModal();
    await screen.findByText("₹1,19,000");

    fireEvent.change(screen.getByLabelText("Coupon or voucher code"), {
      target: { value: "lp10k" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(mocks.validateCoupon).toHaveBeenCalledWith({
        code: "LP10K",
        program: "Corporate Launchpad",
      })
    );

    expect(await screen.findByText("₹1,09,000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Proceed to Pay ₹1,000/i })).toBeInTheDocument();

    fillValidForm();
    clickProceed();
    await waitFor(() =>
      expect(mocks.createOrder).toHaveBeenCalledWith(
        expect.objectContaining({ couponCode: "LP10K" })
      )
    );
  });
});
