
import "@testing-library/jest-dom/vitest";

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  within,
} from "@testing-library/react";

import { MemoryRouter } from "react-router-dom";

import AssuranceBanner from "../pages/Candidate/Premium/PremiumInternshipProgram/components/AssuranceBanner";
import EnrollmentBar from "../pages/Candidate/Premium/PremiumInternshipProgram/components/EnrollmentBar";
import FaqSection from "../pages/Candidate/Premium/PremiumInternshipProgram/components/FaqSection";
import HeroBanner from "../pages/Candidate/Premium/PremiumInternshipProgram/components/HeroBanner";
import HowItWorks from "../pages/Candidate/Premium/PremiumInternshipProgram/components/HowItWorks";

const data = {
  name: "Premium Internship",
  price: 10000,
  selectionTimeline: 100,
  isActive: true,
  description: "Industry experience",
};

const paymentProgram = {
  name: "Premium Internship",
  price: 10000,
};

// --------------------------------------------------
// Mocks
// --------------------------------------------------

vi.mock("../utils/helper/loadRazorpay", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    loadRazorpay: vi.fn(),
  };
});

vi.mock("../services/student/internshipProgramPayment.service", () => ({
  createInternshipProgramPaymentOrder: vi.fn(),
  verifyInternshipProgramPayment: vi.fn(),
}));

vi.mock("../services/student/coupon.service", () => ({
  validateCandidateCoupon: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

import { loadRazorpay } from "../utils/helper/loadRazorpay";

import {
  createInternshipProgramPaymentOrder,
  verifyInternshipProgramPayment,
} from "../services/student/internshipProgramPayment.service";
import { validateCandidateCoupon } from "../services/student/coupon.service";

import toast from "react-hot-toast";

import EnrollmentModal from "../pages/Candidate/Premium/PremiumInternshipProgram/components/EnrollmentModal";

// Every EnrollmentModal test must have Router context.
const renderEnrollmentModal = (props) => {
  return render(
    <MemoryRouter>
      <EnrollmentModal {...props} />
    </MemoryRouter>
  );
};

const fillRequiredPaymentFields = (candidateType = "Student") => {
  fireEvent.change(screen.getByLabelText(/full name/i), {
    target: { value: "Aarav Kumar" },
  });
  fireEvent.change(screen.getByLabelText(/mobile no/i), {
    target: { value: "9876543210" },
  });
  fireEvent.change(screen.getByLabelText(/email id/i), {
    target: { value: "aarav@example.com" },
  });
  fireEvent.change(screen.getByLabelText(/candidate type/i), {
    target: { value: candidateType },
  });
  fireEvent.change(document.getElementById("joiningAvailability"), {
    target: { value: "Immediately" },
  });
};

// --------------------------------------------------
// Presentational components
// --------------------------------------------------

describe("Internship presentational components", () => {
  it("renders AssuranceBanner with custom and fallback timeline", () => {
    const { rerender } = render(
      <AssuranceBanner programData={data} />
    );

    expect(
      screen.getByRole("heading", {
        name: /Your 100-Day Internship Assurance/i,
      })
    ).toBeInTheDocument();

    rerender(<AssuranceBanner />);

    expect(
      screen.getByRole("heading", {
        name: /Your 100-Day Internship Assurance/i,
      })
    ).toBeInTheDocument();
  });

  it("renders HowItWorks with custom and fallback pricing", () => {
    const { rerender } = render(
      <HowItWorks programData={data} />
    );

    expect(
      screen.getByText(/₹10,000 program service charge/i)
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Selection Within 100 Days/i)
    ).toBeInTheDocument();

    rerender(<HowItWorks />);

    expect(
      screen.getByText(/Selection Within 100 Days/i)
    ).toBeInTheDocument();
  });

  it("renders EnrollmentBar available and unavailable states", () => {
    const onEnroll = vi.fn();

    const { rerender } = render(
      <EnrollmentBar
        onEnroll={onEnroll}
        programData={data}
      />
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: /complete enrollment/i,
      })
    );

    expect(onEnroll).toHaveBeenCalled();

    rerender(
      <EnrollmentBar
        onEnroll={onEnroll}
        programData={{ ...data, isActive: false }}
      />
    );

    expect(
      screen.getByRole("button", {
        name: /view enrollment notice/i,
      })
    ).toBeInTheDocument();
  });

  it("renders HeroBanner actions and availability labels", () => {
    const onEnroll = vi.fn();
    const onHowItWorks = vi.fn();

    const { rerender } = render(
      <HeroBanner
        onEnroll={onEnroll}
        onHowItWorks={onHowItWorks}
        programData={data}
      />
    );

    expect(
      screen.getByText("ENROLLMENT OPEN")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", {
        name: /enroll now/i,
      })[0]
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: /how it works/i,
      })
    );

    expect(onEnroll).toHaveBeenCalled();
    expect(onHowItWorks).toHaveBeenCalled();

    rerender(
      <HeroBanner
        onEnroll={onEnroll}
        onHowItWorks={onHowItWorks}
        programData={{ ...data, isActive: false }}
      />
    );

    expect(
      screen.getByText("BATCH FULL")
    ).toBeInTheDocument();

    expect(
      screen.getAllByText("View Enrollment Notice").length
    ).toBeGreaterThan(0);
  });

  it("uses the exact selectionTimeline from programData without clamping values below 100", () => {
    const customProgram = { ...data, selectionTimeline: 45 };

    render(
      <MemoryRouter>
        <HeroBanner onEnroll={vi.fn()} onHowItWorks={vi.fn()} programData={customProgram} />
        <HowItWorks programData={customProgram} />
        <AssuranceBanner programData={customProgram} />
        <FaqSection programData={customProgram} />
        <EnrollmentModal isOpen={true} onClose={vi.fn()} programData={customProgram} />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/45-Day Selection Guarantee/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("45-Day Guarantee")).toBeInTheDocument();
    expect(screen.getByText(/Selection Within 45 Days/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Your 45-Day Internship Assurance/i })).toBeInTheDocument();
    expect(screen.getByText(/What is the 45-day guarantee\?/i)).toBeInTheDocument();
    expect(screen.queryByText(/100-Day/i)).not.toBeInTheDocument();
  });

  it("renders the four glass-effect hero feature pills instead of the descriptive paragraph", () => {
    render(
      <HeroBanner
        onEnroll={vi.fn()}
        onHowItWorks={vi.fn()}
        programData={{ ...data, selectionTimeline: 34, description: "" }}
      />
    );

    expect(screen.queryByText("Legacy paragraph description")).not.toBeInTheDocument();

    const highlightsList = screen.getByRole("list", { name: /program key highlights/i });
    const items = within(highlightsList).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items.map((el) => el.textContent)).toEqual([
      "34-Day Selection Guarantee",
      "Direct Internship Opportunities",
      "Personalized Support",
      "One-on-One Mentorship",
    ]);

    items.forEach((item) => {
      const svg = item.querySelector("svg");
      expect(svg).toHaveAttribute("aria-hidden", "true");
    });
  });
});

// --------------------------------------------------
// EnrollmentModal
// --------------------------------------------------

describe("EnrollmentModal", () => {
  let razorpayOptions;
  let openMock;
  let paymentFailedHandler;

  beforeEach(() => {
    vi.resetAllMocks();

    razorpayOptions = null;
    paymentFailedHandler = null;

    openMock = vi.fn();

    window.Razorpay = class RazorpayMock {
      constructor(options) {
        razorpayOptions = options;

        this.on = vi.fn((event, callback) => {
          if (event === "payment.failed") {
            paymentFailedHandler = callback;
          }
        });

        this.open = openMock;
      }
    };
  });

  afterEach(() => {
    delete window.Razorpay;
    delete window.__paymentFailed;
    localStorage.clear(); 
  });

  it("renders nothing when closed and handles Escape when open", () => {
    const onClose = vi.fn();

    const { rerender } = render(
      <MemoryRouter>
        <EnrollmentModal
          isOpen={false}
          onClose={onClose}
          programData={paymentProgram}
        />
      </MemoryRouter>
    );

    expect(
      screen.queryByRole("dialog")
    ).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <EnrollmentModal
          isOpen={true}
          onClose={onClose}
          programData={paymentProgram}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("dialog")
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).toHaveBeenCalled();
  });

    it("pre-fills name and email from the logged-in candidate", () => {
    localStorage.setItem(
      "user",
      JSON.stringify({ name: "Shrot Sagar", email: "shrot@example.com" })
    );

    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    const emailInput = screen.getByPlaceholderText("you@example.com");
    expect(screen.getByPlaceholderText("Enter your full name")).toHaveValue("Shrot Sagar");
    expect(emailInput).toHaveValue("shrot@example.com");
    expect(emailInput).toHaveAttribute("readonly");

    fireEvent.change(emailInput, { target: { value: "tampered@example.com" } });
    fireEvent.paste(emailInput, { clipboardData: { getData: () => "paste@example.com" } });
    expect(emailInput).toHaveValue("shrot@example.com");
  });

  it("leaves name and email empty when nobody is logged in", () => {
    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    const emailInput = screen.getByPlaceholderText("you@example.com");
    expect(screen.getByPlaceholderText("Enter your full name")).toHaveValue("");
    expect(emailInput).toHaveValue("");
    expect(emailInput).not.toHaveAttribute("readonly");
  });

  it("retains the logged-in email in payment submission even when an email change is attempted", async () => {
    localStorage.setItem("user", JSON.stringify({ name: "Shrot Sagar", email: "shrot@example.com" }));
    loadRazorpay.mockResolvedValueOnce(false);
    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: { success: true, data: { id: "order_locked_email", amount: 1000, keyId: "rzp_test_123" } },
    });

    renderEnrollmentModal({ isOpen: true, onClose: vi.fn(), programData: paymentProgram });
    fillRequiredPaymentFields();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

    await waitFor(() => {
      expect(createInternshipProgramPaymentOrder).toHaveBeenCalledWith(
        expect.objectContaining({ email: "shrot@example.com" })
      );
    });
  });

  describe("admin-managed profiles", () => {
    const programWithProfiles = {
      ...paymentProgram,
      profiles: [
        {
          profileName: "Cyber Security",
          locationAndWorkmode: "Remote / Hybrid | Pan India",
          description: "Hands-on SOC work.\n\nEligibility: B.Tech or BCA",
        },
        { profileName: "Cloud Engineering", locationAndWorkmode: "Remote | Bengaluru", description: "" },
      ],
    };

    const choose = (name) =>
      fireEvent.change(screen.getByDisplayValue(/choose an internship profile/i), {
        target: { value: name },
      });

    it("lists the profiles the admin set up, and nothing hardcoded", () => {
      renderEnrollmentModal({ isOpen: true, onClose: vi.fn(), programData: programWithProfiles });

      expect(screen.getByRole("option", { name: "Cyber Security" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "Cloud Engineering" })).toBeInTheDocument();
      expect(screen.queryByRole("option", { name: "HR & Talent Acquisition" })).not.toBeInTheDocument();
    });

    it("does not offer a profile the admin has set inactive", () => {
      renderEnrollmentModal({
        isOpen: true,
        onClose: vi.fn(),
        programData: {
          ...programWithProfiles,
          profiles: [
            ...programWithProfiles.profiles,
            { profileName: "Hidden Role", locationAndWorkmode: "Remote | Pan India", description: "", isActive: false },
          ],
        },
      });

      expect(screen.getByRole("option", { name: "Cyber Security" })).toBeInTheDocument();
      expect(screen.queryByRole("option", { name: "Hidden Role" })).not.toBeInTheDocument();
    });

    it("shows the chosen profile's workmode, places and description", () => {
      renderEnrollmentModal({ isOpen: true, onClose: vi.fn(), programData: programWithProfiles });

      expect(screen.queryByText(/Hands-on SOC work/i)).not.toBeInTheDocument();

      choose("Cyber Security");

      expect(screen.getByText("Remote / Hybrid")).toBeInTheDocument();
      expect(screen.getByText("Pan India")).toBeInTheDocument();
      expect(screen.getByText(/Hands-on SOC work/i)).toBeInTheDocument();
      expect(screen.getByText(/Eligibility: B.Tech or BCA/i)).toBeInTheDocument();
    });

    it("hides the profile choice when the admin has not added any profile", () => {
      renderEnrollmentModal({ isOpen: true, onClose: vi.fn(), programData: { ...paymentProgram, profiles: [] } });

      expect(screen.queryByLabelText(/^Profile/i)).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue(/choose an internship profile/i)).not.toBeInTheDocument();
    });

    it("sends the chosen profile and candidate type when the order is created", async () => {
      loadRazorpay.mockResolvedValueOnce(false);
      createInternshipProgramPaymentOrder.mockResolvedValueOnce({
        data: { success: true, data: { id: "order_profile", amount: 1000, keyId: "rzp_test_123" } },
      });

      renderEnrollmentModal({ isOpen: true, onClose: vi.fn(), programData: programWithProfiles });

      choose("Cloud Engineering");
      fireEvent.change(screen.getByLabelText(/candidate type/i), { target: { value: "Fresher" } });
      fillRequiredPaymentFields("Fresher");
      fireEvent.click(screen.getByRole("checkbox"));
      fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

      await waitFor(() => {
        expect(createInternshipProgramPaymentOrder).toHaveBeenCalledWith({
          fullName: "Aarav Kumar",
          mobile: "9876543210",
          email: "aarav@example.com",
          profile: "Cloud Engineering",
          joiningAvailability: "Immediately",
          candidateType: "Fresher",
          agreed: true,
        });
      });
    });
  });

  it("does not create an order until all required payment details are valid", async () => {
    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

    expect(screen.getByText("Full name is required.")).toBeInTheDocument();
    expect(
      screen.getByText("Enter a valid 10-digit Indian mobile number.")
    ).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Select your candidate type.")).toBeInTheDocument();
    expect(createInternshipProgramPaymentOrder).not.toHaveBeenCalled();
  });

  it("handles SDK load failure", async () => {
    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: { success: true, data: { id: "order_sdk_fail", amount: 1000, keyId: "rzp_test_123" } },
    });
    loadRazorpay.mockResolvedValueOnce(false);

    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    fillRequiredPaymentFields();
    fireEvent.click(screen.getByRole("checkbox"));

    fireEvent.click(
      screen.getByRole("button", {
        name: /proceed to pay/i,
      })
    );

    await waitFor(() => {
      expect(loadRazorpay).toHaveBeenCalled();
    });

    expect(
      createInternshipProgramPaymentOrder
    ).toHaveBeenCalled();

    expect(openMock).not.toHaveBeenCalled();
  });

  it("handles failed order response", async () => {
    loadRazorpay.mockResolvedValueOnce(true);

    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: {
        success: false,
        message: "Order failed",
      },
    });

    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    fillRequiredPaymentFields();
    fireEvent.click(screen.getByRole("checkbox"));

    fireEvent.click(
      screen.getByRole("button", {
        name: /proceed to pay/i,
      })
    );

    await waitFor(() => {
      expect(
        createInternshipProgramPaymentOrder
      ).toHaveBeenCalled();
    });

    expect(openMock).not.toHaveBeenCalled();
  });

  it("handles missing Razorpay key", async () => {
    const origKey = import.meta.env.VITE_RAZORPAY_KEY_ID;
    import.meta.env.VITE_RAZORPAY_KEY_ID = "";
    loadRazorpay.mockResolvedValueOnce(true);

    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: "order_no_key",
          amount: 1000,
          currency: "INR",
        },
      },
    });

    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    fillRequiredPaymentFields();
    fireEvent.click(screen.getByRole("checkbox"));

    fireEvent.click(
      screen.getByRole("button", {
        name: /proceed to pay/i,
      })
    );

    await waitFor(() => {
      expect(
        createInternshipProgramPaymentOrder
      ).toHaveBeenCalled();
    });

    expect(openMock).not.toHaveBeenCalled();
    import.meta.env.VITE_RAZORPAY_KEY_ID = origKey;
  });

  it("opens Razorpay and verifies successful payment", async () => {
    const onClose = vi.fn();

    loadRazorpay.mockResolvedValueOnce(true);

    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: "order_1",
          amount: 1000,
          currency: "INR",
          keyId: "rzp_test",
        },
      },
    });

    verifyInternshipProgramPayment.mockResolvedValueOnce({
      data: {
        success: true,
      },
    });

    renderEnrollmentModal({
      isOpen: true,
      onClose,
      programData: paymentProgram,
    });

    fillRequiredPaymentFields();
    fireEvent.click(screen.getByRole("checkbox"));

    fireEvent.click(
      screen.getByRole("button", {
        name: /proceed to pay/i,
      })
    );

    await waitFor(() => {
      expect(openMock).toHaveBeenCalled();
    });

    expect(razorpayOptions).toBeTruthy();
    expect(razorpayOptions.handler).toBeTypeOf("function");

    await act(async () => {
      await razorpayOptions.handler({
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: "sig",
      });
    });

    expect(
      verifyInternshipProgramPayment
    ).toHaveBeenCalledWith({
      razorpay_order_id: "order_1",
      razorpay_payment_id: "pay_1",
      razorpay_signature: "sig",
    });

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });

    expect(toast.success).toHaveBeenCalled();
  });

  it("handles payment verification failure", async () => {
    loadRazorpay.mockResolvedValueOnce(true);

    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: "order_1",
          amount: 1000,
          currency: "INR",
          keyId: "rzp_test",
        },
      },
    });

    verifyInternshipProgramPayment.mockResolvedValueOnce({
      data: {
        success: false,
        message: "Verification failed",
      },
    });

    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    fillRequiredPaymentFields();
    fireEvent.click(screen.getByRole("checkbox"));

    fireEvent.click(
      screen.getByRole("button", {
        name: /proceed to pay/i,
      })
    );

    await waitFor(() => {
      expect(openMock).toHaveBeenCalled();
    });

    await act(async () => {
      await razorpayOptions.handler({
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: "sig",
      });
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
    });

    expect(
      verifyInternshipProgramPayment
    ).toHaveBeenCalled();
  });

  it("handles Razorpay payment failure and cancellation", async () => {
    loadRazorpay.mockResolvedValueOnce(true);

    createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          id: "order_1",
          amount: 1000,
          currency: "INR",
          keyId: "rzp_test",
        },
      },
    });

    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    const payButton = screen.getByRole("button", {
      name: /proceed to pay/i,
    });

    fillRequiredPaymentFields();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(payButton);

    await waitFor(() => {
      expect(openMock).toHaveBeenCalled();
    });

    expect(paymentFailedHandler).toBeTypeOf("function");

    // Checkout cancellation should reset the submitting state.
    act(() => {
      razorpayOptions.modal.ondismiss();
    });

    await waitFor(() => {
      expect(payButton).not.toBeDisabled();
    });

    // Actual Razorpay payment failure should close checkout and open approval modal.
    act(() => {
      paymentFailedHandler({
        error: {
          description: "Declined",
        },
      });
    });

    expect(openMock).toHaveBeenCalledTimes(1);
  });

  it("disables Proceed to Pay until Terms & Conditions are accepted", () => {
    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: paymentProgram,
    });

    const payButton = screen.getByRole("button", {
      name: /proceed to pay/i,
    });
    const termsCheckbox = screen.getByRole("checkbox");

    expect(termsCheckbox).not.toBeChecked();
    expect(payButton).toBeDisabled();

    fireEvent.click(payButton);
    expect(createInternshipProgramPaymentOrder).not.toHaveBeenCalled();

    fireEvent.click(termsCheckbox);
    expect(termsCheckbox).toBeChecked();
    expect(payButton).not.toBeDisabled();
  });

  it("displays itemized Program Fee Summary breakdown when applying a coupon", async () => {
    validateCandidateCoupon.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          valid: true,
          code: "AYUSH500",
          name: "Doomsday Dhamaka",
          discountAmount: 9000,
          finalAmount: 1000,
        },
      },
    });

    renderEnrollmentModal({
      isOpen: true,
      onClose: vi.fn(),
      programData: {
        name: "Premium Internship",
        price: 20000,
        actualPrice: 20000,
        discountedPrice: 10000,
        discountPercentage: 50,
        hasActiveDiscount: true,
        discountExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        couponCelebrationEnabled: false,
      },
    });

    expect(screen.getByText("Program Fee Summary")).toBeInTheDocument();
    expect(screen.getByText("Program Service Charge")).toBeInTheDocument();
    expect(screen.getByText("50% OFF")).toBeInTheDocument();
    expect(screen.getByText("Payable Program Fee")).toBeInTheDocument();
    expect(screen.getByText("Payable Today")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Coupon or voucher code"), {
      target: { value: "ayush500" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(await screen.findByText("Coupon Discount (AYUSH500)")).toBeInTheDocument();
    expect(screen.getByText("− ₹9,000")).toBeInTheDocument();
    expect(screen.getAllByText("₹10,000").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("₹1,000").length).toBeGreaterThanOrEqual(2);
  });
});

