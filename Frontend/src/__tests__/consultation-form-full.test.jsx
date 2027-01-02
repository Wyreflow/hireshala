import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock("../services/candidate/careerGuidanceApi", () => ({
  createConsultationDetails: vi.fn(),
  createPaymentOrder: vi.fn(),
  verifyPayment: vi.fn(),
}));

vi.mock("../services/candidate/candidateServices", () => ({
  getCandidateProfile: vi.fn(),
}));

vi.mock("../utils/helper/loadRazorpay", () => ({
  loadRazorpay: vi.fn(() => Promise.resolve(true)),
}));

import ConsultationForm from "../pages/Candidate/CareerGuidance/Components/ConsultationForm";
import {
  createConsultationDetails,
  createPaymentOrder,
  verifyPayment,
} from "../services/candidate/careerGuidanceApi";
import { getCandidateProfile } from "../services/candidate/candidateServices";
import { loadRazorpay } from "../utils/helper/loadRazorpay";

const fillValidForm = () => {
  [
    { label: /full name/i, name: "fullName", value: "John Doe" },
    { label: /mobile number/i, name: "mobile", value: "9876543210" },
    { label: /email address/i, name: "email", value: "john@example.com" },
    { label: /candidate type/i, name: "candidateType", value: "College Student" },
    { label: /qualification/i, name: "qualification", value: "B.Tech / B.E." },
    { label: /preferred career domain/i, name: "preferredDomain", value: "Software Development" },
    { label: /current career status/i, name: "careerStatus", value: "Looking for Internship" },
    { label: /what support do you need/i, name: "supportNeeded", value: "Career Guidance" },
    { label: /tell us about your career goals/i, name: "goals", value: "Looking for career transition advice." },
    { label: /preferred contact method/i, name: "preferredContactMethod", value: "WhatsApp" },
  ].forEach(({ label, name, value }) => {
    fireEvent.change(screen.getByLabelText(label), { target: { name, value } });
  });
  const termsCheckbox = screen.getByRole("checkbox");
  if (!termsCheckbox.checked) {
    fireEvent.click(termsCheckbox);
  }
};

describe("ConsultationForm full coverage", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    window.Razorpay = undefined;
    getCandidateProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          firstName: "John",
          lastName: "Doe",
          email: "john@example.com",
          personal: { contactNumber: "9876543210" },
          profileCompleted: true,
        },
      },
    });
    HTMLDialogElement.prototype.showModal = vi.fn(function () {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.close = vi.fn(function () {
      this.removeAttribute("open");
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates details and completes the payment flow", async () => {
    const selectedPlan = {
      planId: "oneMonth",
      name: "One Month",
      price: "₹349",
      priceAmount: 349,
    };
    const onSuccess = vi.fn().mockResolvedValue(undefined);
    createConsultationDetails.mockResolvedValue({
      success: true,
      data: { data: { _id: "c123" } },
    });
    createPaymentOrder.mockResolvedValue({
      success: true,
      data: { data: { id: "order_123", amount: 34900, currency: "INR", keyId: "rzp_test" } },
    });
    verifyPayment.mockResolvedValue({ success: true });

    let razorpayOptions;
    const razorpayOpen = vi.fn();
    const razorpayOn = vi.fn();
    window.Razorpay = vi.fn(function (options) {
      razorpayOptions = options;
      this.open = razorpayOpen;
      this.on = razorpayOn;
    });

    render(<ConsultationForm selectedPlan={selectedPlan} onSuccess={onSuccess} />);

    const submitButton = screen.getByRole("button", { name: /proceed to pay/i });
    fireEvent.click(submitButton);
    expect(await screen.findByText(/full name is required/i)).toBeInTheDocument();

    fillValidForm();
    fireEvent.click(submitButton);

    await waitFor(() => expect(razorpayOpen).toHaveBeenCalled());
    expect(loadRazorpay).toHaveBeenCalled();
    expect(createConsultationDetails).toHaveBeenCalledWith({
      fullName: "John Doe",
      mobileNumber: "9876543210",
      emailAddress: "john@example.com",
      candidateType: "College Student",
      qualification: "B.Tech / B.E.",
      preferredDomain: "Software Development",
      careerStatus: "Looking for Internship",
      supportNeeded: "Career Guidance",
      goalsAndChallenges: "Looking for career transition advice.",
      preferredContactMethod: "WhatsApp",
      termsAccepted: true,
    });
    // The price the candidate was looking at is sent along, so the server can refuse a stale one.
    expect(createPaymentOrder).toHaveBeenCalledWith("c123", "oneMonth", 349);

    const failedHandler = razorpayOn.mock.calls.find(
      ([eventName]) => eventName === "payment.failed",
    )[1];
    act(() => failedHandler({ error: { description: "Card declined" } }));
    expect(screen.getByRole("alert")).toHaveTextContent("Card declined");

    act(() => razorpayOptions.handler({
      razorpay_order_id: "order_123",
      razorpay_payment_id: "payment_123",
      razorpay_signature: "signature",
    }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    const cancelEvent = new Event("cancel", { cancelable: true });
    fireEvent(screen.getByRole("dialog"), cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    razorpayOptions.modal.ondismiss();
    await waitFor(() => expect(verifyPayment).toHaveBeenCalledWith({
      razorpay_order_id: "order_123",
      razorpay_payment_id: "payment_123",
      razorpay_signature: "signature",
    }), { timeout: 3000 });
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(
      "/student/career-support/dashboard",
      { replace: true },
    ));
    expect(onSuccess).toHaveBeenCalled();
  });

  it("accepts any digits in mobile input and shows validation error on submit", () => {
    render(<ConsultationForm />);
    const phoneInput = screen.getAllByLabelText(/mobile number/i).find((el) => el.tagName === "INPUT");
    fireEvent.change(phoneInput, { target: { name: "mobile", value: "123" } });
    expect(phoneInput.value).toBe("123");

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { name: "email", value: "invalid-email" },
    });
    fireEvent.click(screen.getByRole("button", { name: /proceed to payment/i }));
    expect(screen.getByText(/valid email address/i)).toBeInTheDocument();
  });

  it("pre-fills full name, mobile, and email from candidate profile", async () => {
    render(<ConsultationForm />);

    // Allow async profile fetch and form prefill to complete
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Enter your full name")).toHaveValue(
        "John Doe"
      );
    });
    expect(screen.getByPlaceholderText("10-digit mobile number")).toHaveValue(
      "9876543210"
    );
    expect(
      screen.getByPlaceholderText("Enter your email address")
    ).toHaveValue("john@example.com");
  });

  it("does not overwrite user-typed values when profile loads", async () => {
    render(<ConsultationForm />);

    // User types before profile resolves
    const nameInput = screen.getByPlaceholderText("Enter your full name");
    fireEvent.change(nameInput, {
      target: { name: "fullName", value: "Custom Name" },
    });

    // Allow async profile fetch to complete
    await waitFor(() => expect(getCandidateProfile).toHaveBeenCalled());

    expect(nameInput).toHaveValue("Custom Name");
  });

  it("shows mobile validation error for too-short number", () => {
    render(<ConsultationForm />);
    const phoneInput = screen.getAllByLabelText(/mobile number/i).find((el) => el.tagName === "INPUT");
    fireEvent.change(phoneInput, { target: { name: "mobile", value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: /proceed to payment/i }));
    expect(screen.getByText(/valid.*mobile|10-digit/i)).toBeInTheDocument();
  });

  it("requires a selected plan before starting payment", async () => {
    render(<ConsultationForm />);
    fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

    expect(await screen.findByText(/please select a career support plan/i)).toBeInTheDocument();
    expect(createConsultationDetails).not.toHaveBeenCalled();
  });

  it.each([
    ["payment SDK failure", () => loadRazorpay.mockResolvedValueOnce(false), /could not load the payment window/i],
    ["consultation save failure", () => {
      createConsultationDetails.mockResolvedValueOnce({ success: false, message: "Save failed" });
    }, "Save failed"],
    ["missing consultation reference", () => {
      createConsultationDetails.mockResolvedValueOnce({ success: true, data: { data: {} } });
    }, /consultation reference/i],
    ["payment order failure", () => {
      createConsultationDetails.mockResolvedValueOnce({ success: true, data: { data: { _id: "c123" } } });
      createPaymentOrder.mockResolvedValueOnce({ success: false, message: "Order failed" });
    }, "Order failed"],
    ["missing order id", () => {
      createConsultationDetails.mockResolvedValueOnce({ success: true, data: { data: { _id: "c123" } } });
      createPaymentOrder.mockResolvedValueOnce({ success: true, data: { data: { keyId: "rzp_test" } } });
    }, /payment order/i],
    ["missing payment key", () => {
      vi.stubEnv("VITE_RAZORPAY_KEY_ID", "");
      createConsultationDetails.mockResolvedValueOnce({ success: true, data: { data: { _id: "c123" } } });
      createPaymentOrder.mockResolvedValueOnce({ success: true, data: { data: { id: "order_1" } } });
    }, /razorpay is not configured/i],
    ["missing checkout", () => {
      createConsultationDetails.mockResolvedValueOnce({ success: true, data: { data: { _id: "c123" } } });
      createPaymentOrder.mockResolvedValueOnce({
        success: true,
        data: { data: { id: "order_1", keyId: "rzp_test" } },
      });
    }, /checkout did not load/i],
  ])("shows an explicit message for %s", async (_scenario, configure, expectedMessage) => {
    configure();
    if (_scenario === "missing checkout") {
      window.Razorpay = undefined;
    }

    render(<ConsultationForm selectedPlan={{ planId: "oneMonth", name: "One Month" }} />);
    fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(expectedMessage);
  });

  describe("when the admin changed the price after the page loaded", () => {
    const stalePlan = { planId: "oneMonth", name: "One Month", price: "₹299", priceAmount: 299 };

    beforeEach(() => {
      createConsultationDetails.mockResolvedValue({
        success: true,
        data: { data: { _id: "c123" } },
      });
      window.Razorpay = vi.fn(function () {
        this.open = vi.fn();
        this.on = vi.fn();
      });
    });

    it("shows the new price message, refreshes the plans and starts no payment", async () => {
      const onPriceChanged = vi.fn();
      createPaymentOrder.mockResolvedValue({
        success: false,
        message: "The price of this plan has changed to ₹349. Please review the new price and try again.",
        error: { code: "PRICE_CHANGED" },
      });

      render(<ConsultationForm selectedPlan={stalePlan} onPriceChanged={onPriceChanged} />);
      fillValidForm();
      fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(/changed to ₹349/i);
      expect(onPriceChanged).toHaveBeenCalledTimes(1);
      expect(window.Razorpay).not.toHaveBeenCalled();
    });

    it("does not refresh the plans for any other payment error", async () => {
      const onPriceChanged = vi.fn();
      createPaymentOrder.mockResolvedValue({
        success: false,
        message: "Selected Career Support plan is unavailable.",
        error: { code: "NO_CODE" },
      });

      render(<ConsultationForm selectedPlan={stalePlan} onPriceChanged={onPriceChanged} />);
      fillValidForm();
      fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(/unavailable/i);
      expect(onPriceChanged).not.toHaveBeenCalled();
    });

    it("still shows the message when the page gave no refresh callback", async () => {
      createPaymentOrder.mockResolvedValue({
        success: false,
        message: "The price of this plan has changed to ₹349.",
        error: { code: "PRICE_CHANGED" },
      });

      render(<ConsultationForm selectedPlan={stalePlan} />);
      fillValidForm();
      fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(/changed to ₹349/i);
    });
  });

  it("reports failed payment verification", async () => {
    createConsultationDetails.mockResolvedValue({
      success: true,
      data: { data: { _id: "c123" } },
    });
    createPaymentOrder.mockResolvedValue({
      success: true,
      data: { data: { id: "order_123", amount: 34900, currency: "INR", keyId: "rzp_test" } },
    });
    verifyPayment.mockResolvedValue({ success: false, message: "Verification failed" });

    let razorpayOptions;
    window.Razorpay = vi.fn(function (options) {
      razorpayOptions = options;
      this.open = vi.fn();
      this.on = vi.fn();
    });
    render(<ConsultationForm selectedPlan={{ planId: "oneMonth", name: "One Month" }} />);
    fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));
    await waitFor(() => expect(razorpayOptions).toBeDefined());

    act(() => razorpayOptions.handler({
      razorpay_order_id: "order_123",
      razorpay_payment_id: "payment_123",
      razorpay_signature: "signature",
    }));
    expect(await screen.findByText(/career guidance session booked/i)).toBeInTheDocument();
    expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent(
      "Verification failed",
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
