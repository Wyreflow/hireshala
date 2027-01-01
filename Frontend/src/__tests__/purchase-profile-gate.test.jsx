import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { tokenStorage } from "../utils/helper/tokenStorage";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  getCandidateProfile: vi.fn(),
  loadRazorpay: vi.fn(),
  dismissRazorpayCheckout: vi.fn(),
  shouldUseApprovalBypass: vi.fn(() => false),
  createConsultationDetails: vi.fn(),
  createPaymentOrder: vi.fn(),
  verifyPayment: vi.fn(),
  getCareerLaunchpadQuote: vi.fn(),
  createCareerLaunchpadOrder: vi.fn(),
  verifyCareerLaunchpadPayment: vi.fn(),
  createInternshipProgramPaymentOrder: vi.fn(),
  verifyInternshipProgramPayment: vi.fn(),
  getManagedPaymentQuote: vi.fn(),
  createManagedPaymentOrder: vi.fn(),
  verifyManagedPayment: vi.fn(),
  getPremiumOpportunityQuote: vi.fn(),
  createPremiumOpportunityOrder: vi.fn(),
  verifyPremiumOpportunityPayment: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), {
    error: mocks.toastError,
    success: mocks.toastSuccess,
  }),
}));

vi.mock("../services/candidate/candidateServices", () => ({
  getCandidateProfile: mocks.getCandidateProfile,
}));

vi.mock("../utils/helper/loadRazorpay", () => ({
  loadRazorpay: mocks.loadRazorpay,
  dismissRazorpayCheckout: mocks.dismissRazorpayCheckout,
  shouldUseApprovalBypass: mocks.shouldUseApprovalBypass,
}));

vi.mock("../services/candidate/careerGuidanceApi", () => ({
  createConsultationDetails: mocks.createConsultationDetails,
  createPaymentOrder: mocks.createPaymentOrder,
  verifyPayment: mocks.verifyPayment,
}));

vi.mock("../services/student/corporateLaunchpadPayment.service", () => ({
  getCareerLaunchpadQuote: mocks.getCareerLaunchpadQuote,
  createCareerLaunchpadOrder: mocks.createCareerLaunchpadOrder,
  verifyCareerLaunchpadPayment: mocks.verifyCareerLaunchpadPayment,
}));

vi.mock("../services/student/internshipProgramPayment.service", () => ({
  createInternshipProgramPaymentOrder: mocks.createInternshipProgramPaymentOrder,
  verifyInternshipProgramPayment: mocks.verifyInternshipProgramPayment,
}));

vi.mock("../services/candidate/managedPaymentApi", () => ({
  getManagedPaymentQuote: mocks.getManagedPaymentQuote,
  createManagedPaymentOrder: mocks.createManagedPaymentOrder,
  verifyManagedPayment: mocks.verifyManagedPayment,
}));

vi.mock("../services/student/premiumOpportunity.service", () => ({
  getPremiumOpportunityQuote: mocks.getPremiumOpportunityQuote,
  createPremiumOpportunityOrder: mocks.createPremiumOpportunityOrder,
  verifyPremiumOpportunityPayment: mocks.verifyPremiumOpportunityPayment,
}));

vi.mock("../hooks/usePremiumOpportunityPrice", () => ({
  default: () => ({ amount: 199 }),
  formatRupees: (val) => `₹${val}`,
}));

vi.mock("../components/Common_ui/Modal/PaymentApprovalModal", () => ({
  default: ({ isOpen, onConfirmPayment }) =>
    isOpen ? (
      <div>
        <span>approval-modal-open</span>
        <button type="button" onClick={onConfirmPayment}>
          Confirm approval
        </button>
      </div>
    ) : null,
}));

import ProfileIncompleteModal from "../components/Common_ui/Modal/ProfileIncompleteModal";
import ConsultationForm from "../pages/Candidate/CareerGuidance/Components/ConsultationForm";
import CorporateRegistrationModal from "../pages/Candidate/Premium/CorporateLaunchpad/components/CorporateRegistrationModal";
import EnrollmentModal from "../pages/Candidate/Premium/PremiumInternshipProgram/components/EnrollmentModal";
import { fillAndProceedEnrollmentModal } from "./enrollmentModalTestHelper";
import ConfirmManagedHiringModal from "../components/Common_ui/Modal/ConfirmManagedHiringModal";
import PremiumApplyModal from "../pages/Candidate/managedhiring/PremiumApplyModal";

const EXPECTED_MSG =
  "Please complete your profile before proceeding with the purchase.";

const ONE_MONTH_PLAN = {
  planId: "oneMonth",
  name: "One Month",
  price: "₹349",
  priceAmount: 349,
};

const renderAndSubmitConsultationForm = (selectedPlan = ONE_MONTH_PLAN) => {
  render(
    <MemoryRouter>
      <ConsultationForm selectedPlan={selectedPlan} />
    </MemoryRouter>
  );

  fireEvent.change(screen.getByLabelText(/full name/i), {
    target: { name: "fullName", value: "Asha Rao" },
  });
  fireEvent.change(screen.getByLabelText(/mobile number/i), {
    target: { name: "mobile", value: "9876543210" },
  });
  fireEvent.change(screen.getByLabelText(/email address/i), {
    target: { name: "email", value: "asha@example.com" },
  });
  fireEvent.change(screen.getByLabelText(/tell us about your career goals/i), {
    target: { name: "goals", value: "Need structured guidance for placements." },
  });
  fireEvent.change(document.getElementById("candidateType"), {
    target: { name: "candidateType", value: "College Student" },
  });
  fireEvent.change(document.getElementById("qualification"), {
    target: { name: "qualification", value: "Other" },
  });
  fireEvent.change(document.getElementById("preferredDomain"), {
    target: { name: "preferredDomain", value: "Software Development" },
  });
  fireEvent.change(document.getElementById("careerStatus"), {
    target: { name: "careerStatus", value: "Exploring Career Options" },
  });
  fireEvent.change(document.getElementById("supportNeeded"), {
    target: { name: "supportNeeded", value: "Career Guidance" },
  });
  fireEvent.change(document.getElementById("preferredContactMethod"), {
    target: { name: "preferredContactMethod", value: "Phone Call" },
  });
  fireEvent.click(screen.getByRole("checkbox"));

  fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));
};

const createValidTestJwt = () => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ sub: "student-1", exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `${header}.${payload}.sig`;
};

describe("Student Profile Completion Gate Before Purchase", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
    tokenStorage.removeToken();
    tokenStorage.setToken(createValidTestJwt());
    mocks.loadRazorpay.mockResolvedValue(true);
    mocks.shouldUseApprovalBypass.mockReturnValue(false);
    window.Razorpay = vi.fn(function () {
      this.open = vi.fn();
      this.on = vi.fn();
    });
  });

  afterEach(() => {
    delete window.Razorpay;
  });

  it("ProfileIncompleteModal displays required copy, navigates to /personal-info, and cancels", () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <ProfileIncompleteModal isOpen onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText(EXPECTED_MSG)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /complete profile/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mocks.navigate).toHaveBeenCalledWith("/personal-info");

    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole("button", { name: /close modal/i }));
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it("ConsultationForm blocks incomplete student and proceeds when complete", async () => {
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: false, profileCompletionPercentage: 60 } },
    });

    renderAndSubmitConsultationForm();

    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.createConsultationDetails).not.toHaveBeenCalled();
    expect(mocks.createPaymentOrder).not.toHaveBeenCalled();
    expect(mocks.loadRazorpay).not.toHaveBeenCalled();

    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: true, profileCompletionPercentage: 100 } },
    });
    mocks.createConsultationDetails.mockResolvedValueOnce({
      success: true,
      data: { data: { _id: "c_1" } },
    });
    mocks.createPaymentOrder.mockResolvedValueOnce({
      success: true,
      data: { data: { id: "order_1", amount: 34900, currency: "INR", keyId: "rzp_test" } },
    });

    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));

    await waitFor(() => expect(mocks.createPaymentOrder).toHaveBeenCalledTimes(1));
  });

  it("ConsultationForm fails closed when profile status is unknown or fetch fails", async () => {
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { firstName: "Asha" } },
    });

    renderAndSubmitConsultationForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(/unable to verify/i);
    expect(mocks.createPaymentOrder).not.toHaveBeenCalled();
  });

  it("ConsultationForm displays ProfileIncompleteModal on backend 403 PROFILE_INCOMPLETE", async () => {
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: true } },
    });
    mocks.createConsultationDetails.mockResolvedValueOnce({
      success: true,
      data: { data: { _id: "c_403" } },
    });
    mocks.createPaymentOrder.mockResolvedValueOnce({
      success: false,
      message: "Complete profile first",
      error: { status: 403, code: "PROFILE_INCOMPLETE" },
    });

    renderAndSubmitConsultationForm();

    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(window.Razorpay).not.toHaveBeenCalled();
  });

  it("CorporateRegistrationModal blocks incomplete student, intercepts 403 PROFILE_INCOMPLETE, and allows public guest", async () => {
    mocks.getCareerLaunchpadQuote.mockResolvedValue({
      data: {
        success: true,
        data: {
          programFee: 120000,
          registrationCharge: 1000,
          amount: 1000,
          remainingFee: 119000,
        },
      },
    });
    mocks.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { profileCompleted: false, profileCompletionPercentage: 40 } },
    });

    const programData = {
      name: "Corporate Launchpad",
      price: 120000,
      registrationCharge: 1000,
      candidateType: "Student / Fresher",
      profiles: [{ profileName: "Backend Engineer", locationAndWorkmode: "Remote | India" }],
    };

    const parentOnClose = vi.fn();
    render(
      <MemoryRouter>
        <CorporateRegistrationModal isOpen onClose={parentOnClose} programData={programData} />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "Asha Rao" } });
    fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: "9876543210" } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText(/candidate type/i), { target: { value: "College Student" } });
    fireEvent.change(screen.getByLabelText(/qualification \/ course/i), { target: { value: "B.Tech / B.E." } });
    fireEvent.change(screen.getByLabelText(/preferred career domain/i), { target: { value: "Backend Engineer" } });
    fireEvent.change(screen.getByLabelText(/when can you start/i), { target: { value: "Immediately" } });
    fireEvent.click(screen.getByRole("checkbox"));

    const payBtn = await screen.findByRole("button", { name: /proceed to pay ₹1,000/i });
    fireEvent.click(payBtn);

    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.createCareerLaunchpadOrder).not.toHaveBeenCalled();
    expect(mocks.loadRazorpay).not.toHaveBeenCalled();
    expect(screen.queryByText("approval-modal-open")).not.toBeInTheDocument();

    // Escape closes only ProfileIncompleteModal, not CorporateRegistrationModal
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByText(EXPECTED_MSG)).not.toBeInTheDocument());
    expect(parentOnClose).not.toHaveBeenCalled();

    // Resolved 403 PROFILE_INCOMPLETE response must open ProfileIncompleteModal, never PaymentApprovalModal
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: true } },
    });
    mocks.createCareerLaunchpadOrder.mockResolvedValueOnce({
      status: 403,
      data: { success: false, code: "PROFILE_INCOMPLETE", message: "Profile incomplete" },
    });

    fireEvent.click(payBtn);
    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(screen.queryByText("approval-modal-open")).not.toBeInTheDocument();

    // Alternate handleConfirmPaymentYes handler also enforces profile gate
    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    mocks.shouldUseApprovalBypass.mockReturnValueOnce(true);
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: true } },
    });
    mocks.createCareerLaunchpadOrder.mockResolvedValueOnce({
      data: { success: true, data: { id: "order_sim_bypass", amount: 100000 } },
    });
    fireEvent.click(payBtn);
    expect(await screen.findByText("approval-modal-open")).toBeInTheDocument();

    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: false } },
    });
    fireEvent.click(screen.getByRole("button", { name: /confirm approval/i }));
    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.verifyCareerLaunchpadPayment).not.toHaveBeenCalled();

    // Public unauthenticated guest (no token) is not blocked by profile gate
    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    localStorage.removeItem("token");
    tokenStorage.removeToken();
    mocks.createCareerLaunchpadOrder.mockResolvedValueOnce({
      data: { success: true, data: { id: "order_guest", amount: 100000, keyId: "rzp_test" } },
    });
    fireEvent.click(payBtn);
    await waitFor(() => expect(mocks.createCareerLaunchpadOrder).toHaveBeenCalledTimes(3));
  });

  it("EnrollmentModal blocks incomplete student and intercepts 403 PROFILE_INCOMPLETE", async () => {
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompletionPercentage: 50 } },
    });

    const enrollOnClose = vi.fn();
    render(
      <MemoryRouter>
        <EnrollmentModal
          isOpen
          onClose={enrollOnClose}
          programData={{ name: "Premium Internship", price: 10000 }}
        />
      </MemoryRouter>
    );

    fillAndProceedEnrollmentModal();

    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.createInternshipProgramPaymentOrder).not.toHaveBeenCalled();
    expect(screen.queryByText("approval-modal-open")).not.toBeInTheDocument();

    // Escape closes only ProfileIncompleteModal, not EnrollmentModal
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByText(EXPECTED_MSG)).not.toBeInTheDocument());
    expect(enrollOnClose).not.toHaveBeenCalled();

    // Resolved 403 PROFILE_INCOMPLETE response opens ProfileIncompleteModal, never PaymentApprovalModal
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompletionPercentage: 100 } },
    });
    mocks.createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      status: 403,
      data: { success: false, code: "PROFILE_INCOMPLETE", message: "Profile incomplete" },
    });

    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));
    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(screen.queryByText("approval-modal-open")).not.toBeInTheDocument();

    // Alternate handleConfirmPaymentYes handler also enforces profile gate
    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    mocks.shouldUseApprovalBypass.mockReturnValueOnce(true);
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompletionPercentage: 100 } },
    });
    mocks.createInternshipProgramPaymentOrder.mockResolvedValueOnce({
      data: { success: true, data: { id: "order_enroll_sim", amount: 1000000 } },
    });
    fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));
    expect(await screen.findByText("approval-modal-open")).toBeInTheDocument();

    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompletionPercentage: 60 } },
    });
    fireEvent.click(screen.getByRole("button", { name: /confirm approval/i }));
    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.verifyInternshipProgramPayment).not.toHaveBeenCalled();
  });

  it("ConfirmManagedHiringModal blocks incomplete student and intercepts 403 PROFILE_INCOMPLETE", async () => {
    mocks.getManagedPaymentQuote.mockResolvedValue({
      success: true,
      data: { data: { paymentRequired: true, amount: 199, currency: "INR" } },
    });
    mocks.getCandidateProfile.mockResolvedValue({
      success: true,
      data: { data: { firstName: "Asha", profileCompleted: false } },
    });

    render(
      <MemoryRouter>
        <ConfirmManagedHiringModal
          isOpen
          onClose={vi.fn()}
          opportunity={{ _id: "opp_1", title: "Frontend Intern" }}
        />
      </MemoryRouter>
    );

    const payBtn = await screen.findByRole("button", { name: /proceed to pay ₹199/i });
    fireEvent.click(payBtn);

    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.createManagedPaymentOrder).not.toHaveBeenCalled();
    expect(screen.queryByText("approval-modal-open")).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { firstName: "Asha", profileCompleted: true } },
    });
    mocks.createManagedPaymentOrder.mockResolvedValueOnce({
      success: false,
      message: "Complete profile",
      error: { status: 403, code: "PROFILE_INCOMPLETE" },
    });

    fireEvent.click(payBtn);
    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(screen.queryByText("approval-modal-open")).not.toBeInTheDocument();

    // Alternate handleApprovePayment handler also enforces profile gate
    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    mocks.shouldUseApprovalBypass.mockReturnValueOnce(true);
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { firstName: "Asha", profileCompleted: true } },
    });
    mocks.createManagedPaymentOrder.mockResolvedValueOnce({
      success: true,
      data: { data: { id: "order_managed_sim", amount: 19900 } },
    });
    fireEvent.click(payBtn);
    expect(await screen.findByText("approval-modal-open")).toBeInTheDocument();

    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { firstName: "Asha", profileCompleted: false } },
    });
    fireEvent.click(screen.getByRole("button", { name: /confirm approval/i }));
    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.verifyManagedPayment).not.toHaveBeenCalled();
  });

  it("PremiumApplyModal blocks incomplete student and proceeds when complete", async () => {
    mocks.getPremiumOpportunityQuote.mockResolvedValue({
      data: { success: true, data: { amount: 199 } },
    });
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: false } },
    });

    render(
      <MemoryRouter>
        <PremiumApplyModal
          isOpen
          onClose={vi.fn()}
          opportunityId="opp_1"
          opportunityTitle="SDE Intern"
        />
      </MemoryRouter>
    );

    const payBtn = await screen.findByRole("button", { name: /proceed to pay ₹199/i });
    fireEvent.click(payBtn);

    expect(await screen.findByText(EXPECTED_MSG)).toBeInTheDocument();
    expect(mocks.createPremiumOpportunityOrder).not.toHaveBeenCalled();

    fireEvent.click(within(screen.getByRole("dialog", { name: /profile incomplete/i })).getByRole("button", { name: /^cancel$/i }));
    mocks.getCandidateProfile.mockResolvedValueOnce({
      success: true,
      data: { data: { profileCompleted: true } },
    });
    mocks.createPremiumOpportunityOrder.mockResolvedValueOnce({
      data: { success: true, data: { id: "order_prem", amount: 19900, keyId: "rzp_test" } },
    });

    fireEvent.click(payBtn);
    await waitFor(() => expect(mocks.createPremiumOpportunityOrder).toHaveBeenCalledTimes(1));
  });
});
