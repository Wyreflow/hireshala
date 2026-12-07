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
  createOrder: vi.fn(),
  verifyPayment: vi.fn(),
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
  createCareerLaunchpadOrder: mocks.createOrder,
  verifyCareerLaunchpadPayment: mocks.verifyPayment,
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

const programData = {
  name: "Corporate Launchpad",
  price: 120000,
  registrationCharge: 1000,
  programDuration: 12,
  description: "A 12-month career bootcamp with guaranteed deployment.",
  candidateType: "Student / Fresher / Experienced",
  profiles: [
    { profileName: "Full-Stack Software Engineer", locationAndWorkmode: "Hybrid, On-site | Bengaluru, Pune", description: "Build web products end to end." },
    { profileName: "Backend & Cloud Engineer", locationAndWorkmode: "On-site | Bengaluru, Hyderabad", description: "Scalable APIs and cloud deployment." },
  ],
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
  fireEvent.change(screen.getByLabelText(/mobile no/i), { target: { value: "9876543210" } });
  fireEvent.change(screen.getByLabelText(/email id/i), { target: { value: "test@example.com" } });
  fireEvent.change(screen.getByLabelText(/candidate type/i), { target: { value: "Student" } });
  fireEvent.change(screen.getByLabelText(/^profile/i), { target: { value: "Backend & Cloud Engineer" } });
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
    mocks.createOrder.mockResolvedValue(orderResponse);
    mocks.verifyPayment.mockResolvedValue({ data: { success: true } });
    document.body.style.overflow = "";
  });

  afterEach(() => {
    cleanup();
    delete window.Razorpay;
  });

  it("renders nothing when closed", () => {
    const { container } = render(<CorporateRegistrationModal isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the registration fee now and the remaining fee later", () => {
    renderModal();
    expect(screen.getByRole("heading", { name: /corporate launchpad/i })).toBeInTheDocument();
    expect(screen.getAllByText(/₹1,000/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Adjusted against ₹1,20,000/)).toBeInTheDocument();
    expect(screen.getByText(/Remaining Fee: ₹1,19,000/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /proceed to pay/i })).toBeInTheDocument();
  });

  it("uses default fees when no program data is given", () => {
    render(<CorporateRegistrationModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText(/Remaining Fee: ₹1,19,000/)).toBeInTheDocument();
  });

  it("prefills name and email from the logged-in user", () => {
    mocks.profile = {
      firstName: "Prefilled",
      lastName: "Name",
      email: "prefilled@example.com",
    };
    renderModal();
    expect(screen.getByLabelText(/full name/i)).toHaveValue("Prefilled Name");
    expect(screen.getByLabelText(/email id/i)).toHaveValue("prefilled@example.com");
  });

  it("locks page scroll while open and restores it on unmount", () => {
    const { unmount } = renderModal();
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("shows validation errors and does not start payment when the form is empty", () => {
    renderModal();
    clickProceed();
    expect(screen.getByText("Please enter your full name (minimum 2 characters).")).toBeInTheDocument();
    expect(screen.getByText("Please enter a valid 10-digit Indian mobile number.")).toBeInTheDocument();
    expect(screen.getByText("Please enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Please select your candidate type.")).toBeInTheDocument();
    expect(screen.getByText("Please select a profile to continue.")).toBeInTheDocument();
    expect(screen.getByText("Please accept the Terms & Conditions to proceed.")).toBeInTheDocument();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("rejects an invalid email", () => {
    renderModal();
    fillValidForm();
    fireEvent.change(screen.getByLabelText(/email id/i), { target: { value: "bad@" } });
    clickProceed();
    expect(screen.getByText("Please enter a valid email address.")).toBeInTheDocument();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it("keeps only digits in the mobile field and clears errors when typing", () => {
    renderModal();
    clickProceed();
    const mobile = screen.getByLabelText(/mobile no/i);
    fireEvent.change(mobile, { target: { value: "98765abc43210" } });
    expect(mobile).toHaveValue("9876543210");
    expect(screen.queryByText("Please enter a valid 10-digit Indian mobile number.")).not.toBeInTheDocument();
  });

  it("shows profile details when a profile is selected", () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/^profile/i), { target: { value: "Backend & Cloud Engineer" } });
    expect(screen.getByRole("heading", { name: "Backend & Cloud Engineer" })).toBeInTheDocument();
    expect(screen.getByText("12 Months")).toBeInTheDocument();
    expect(screen.getByText("On-site")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru, Hyderabad")).toBeInTheDocument();
    expect(screen.getByText("Scalable APIs and cloud deployment.")).toBeInTheDocument();
    expect(screen.queryByText("Build web products end to end.")).not.toBeInTheDocument();
    expect(screen.queryByText(/A 12-month career bootcamp/)).not.toBeInTheDocument();
    expect(screen.getByText(/Eligible:/)).toBeInTheDocument();
  });

  it("shows no description when the admin did not write one for that profile", () => {
    renderModal({
      programData: { ...programData, profiles: [{ profileName: "Data Science", locationAndWorkmode: "Remote | Pan India" }] },
    });
    fireEvent.change(screen.getByLabelText(/^profile/i), { target: { value: "Data Science" } });

    expect(screen.getByRole("heading", { name: "Data Science" })).toBeInTheDocument();
    expect(screen.queryByText(/A 12-month career bootcamp/)).not.toBeInTheDocument();
  });

  it("offers exactly the profiles the admin has set up", () => {
    renderModal({
      programData: {
        ...programData,
        profiles: [
          { profileName: "Data Science", locationAndWorkmode: "Remote | Pan India" },
          { profileName: "  ", locationAndWorkmode: "ignored: no name" },
          { profileName: "Cloud & DevOps", locationAndWorkmode: "" },
        ],
      },
    });

    const options = Array.from(screen.getByLabelText(/^profile/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(options).toEqual([
      "Choose a Corporate Launchpad profile to view deployment details",
      "Data Science",
      "Cloud & DevOps",
    ]);
    expect(screen.queryByRole("option", { name: "Full-Stack Software Engineer" })).not.toBeInTheDocument();
  });

  it("does not offer a profile the admin has set inactive", () => {
    renderModal({
      programData: {
        ...programData,
        profiles: [
          { profileName: "Data Science", locationAndWorkmode: "Remote | Pan India" },
          { profileName: "Hidden Role", locationAndWorkmode: "Remote | Pan India", isActive: false },
        ],
      },
    });

    expect(screen.getByRole("option", { name: "Data Science" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Hidden Role" })).not.toBeInTheDocument();
  });

  it("builds the candidate type choices from the admin's text", () => {
    renderModal({ programData: { ...programData, candidateType: "Student / Fresher" } });

    const options = Array.from(screen.getByLabelText(/candidate type/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(options).toEqual(["Select candidate type", "Student", "Fresher"]);
  });

  it("falls back to Student, Fresher and Experienced when no candidate type is set", () => {
    renderModal({ programData: { ...programData, candidateType: "" } });

    const options = Array.from(screen.getByLabelText(/candidate type/i).querySelectorAll("option")).map((o) => o.textContent);
    expect(options).toEqual(["Select candidate type", "Student", "Fresher", "Experienced"]);
  });

  it("does not ask for a profile when the admin has not added any", () => {
    renderModal({ programData: { ...programData, profiles: [] } });

    expect(screen.queryByLabelText(/^profile/i)).not.toBeInTheDocument();
    clickProceed();
    expect(screen.queryByText("Please select a profile to continue.")).not.toBeInTheDocument();
  });

  it("asks for a profile when the admin has added some", () => {
    renderModal();
    clickProceed();
    expect(screen.getByText("Please select a profile to continue.")).toBeInTheDocument();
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

  it("sends the chosen profile and candidate type with the payment order", async () => {
    setupRazorpay();
    renderModal();
    fillValidForm();
    clickProceed();

    await waitFor(() => expect(mocks.createOrder).toHaveBeenCalledTimes(1));
    expect(mocks.createOrder).toHaveBeenCalledWith({
      profile: "Backend & Cloud Engineer",
      candidateType: "Student",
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
});