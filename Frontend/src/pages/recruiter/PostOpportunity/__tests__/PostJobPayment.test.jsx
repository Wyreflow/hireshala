import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { isObjectIdString, resolveJobObjectId } from "../postingHelpers";
import PostJob from "../PostJob";

const [createJobMock, updateJobMock, createOrderMock, verifyPaymentMock] = vi.hoisted(() => [
  vi.fn(),
  vi.fn(),
  vi.fn(),
  vi.fn(),
]);

vi.mock("../../Navbar/RecruiterNavbar", () => ({ default: () => <nav aria-label="Recruiter Navbar" /> }));
vi.mock("../../../../hooks/usePostingQuota", () => ({
  default: () => ({ total: 5, used: 1, remaining: 4, paidPrice: "₹2,999", isQuotaDisabled: false, appsPerPost: "Unlimited" }),
}));
vi.mock("../../../../services/recruiter/recruiter-job", () => ({
  createJob: createJobMock,
  updateJob: updateJobMock,
}));
vi.mock("../components/RichTextArea", () => ({
  default: ({ label, value, onChange, placeholder }) => (
    <textarea aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock("../../../../services/recruiter/recruiter-payment", () => ({
  createRecruiterPaymentOrder: createOrderMock,
  verifyRecruiterPayment: verifyPaymentMock,
}));
vi.mock("../../../../utils/helper/loadRazorpay", () => ({ loadRazorpay: vi.fn(() => Promise.resolve(true)) }));
vi.mock("../../../../hooks/useProgramPricing", () => ({
  default: () => ({ freeJobPost: { jobPostsPerMonth: 5 }, paidJobPost: { price: 2999, visibilityDuration: 30, applicationsPerJob: "Unlimited" } }),
}));
vi.mock("react-hot-toast", () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

describe("resolveJobObjectId", () => {
  const validObjectId = "675001122334455667788990";

  it("prefers jobObjectId over custom jobId code like HSPJ64 and ignores stale non-ObjectId editingJobId", () => {
    expect(resolveJobObjectId(null, { jobId: "HSPJ64", jobObjectId: validObjectId, status: "PENDING_PAYMENT" })).toBe(validObjectId);
    expect(resolveJobObjectId("HSPJ64", { jobId: "HSPJ64", jobObjectId: validObjectId })).toBe(validObjectId);
  });

  it("falls back to _id, id, or nested job._id and rejects bare HSPJ64", () => {
    expect(resolveJobObjectId(null, { _id: validObjectId, jobId: "HSPJ64" })).toBe(validObjectId);
    expect(resolveJobObjectId(null, { id: validObjectId })).toBe(validObjectId);
    expect(resolveJobObjectId(null, { job: { _id: validObjectId } })).toBe(validObjectId);
    expect(resolveJobObjectId(null, { jobId: "HSPJ64" })).toBeNull();
    expect(isObjectIdString(validObjectId)).toBe(true);
    expect(isObjectIdString("HSPJ64")).toBe(false);
  });
});

describe("PostJob Starter Plan checkout", () => {
  const validObjectId = "675001122334455667788990";
  const pendingJobResponse = {
    success: true,
    data: { data: { jobId: "HSPJ64", jobObjectId: validObjectId, status: "PENDING_PAYMENT" } },
  };

  const fillStarterJobForm = async () => {
    fireEvent.click(screen.getByText("Select or type your city"));
    const citySearch = await screen.findByPlaceholderText("Search or type your city name...");
    fireEvent.change(citySearch, { target: { value: "Bengaluru" } });
    const [firstCity] = await screen.findAllByRole("option", { name: /Bengaluru/i });
    fireEvent.click(firstCity);

    const textInputs = [
      [screen.getByPlaceholderText("e.g. Software Developer"), "Frontend Engineer"],
      [screen.getByPlaceholderText("e.g. 5"), "2"],
      [screen.getByPlaceholderText("e.g. 400000"), "600000"],
      [screen.getByLabelText("About the Role"), "Build web apps"],
      [screen.getByLabelText("Roles and Responsibility"), "Develop React UI"],
      [
        screen.getByPlaceholderText("Describe eligible experience, degrees, qualifications, minimum years, or other criteria..."),
        "B.Tech in CS",
      ],
    ];
    for (const [el, value] of textInputs) {
      fireEvent.change(el, { target: { value } });
    }

    fireEvent.change(screen.getByLabelText("Required Skills"), {
      target: { value: "<p>HTML</p>" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /I confirm that the information is accurate/i }));
  };

  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    delete window.Razorpay;
  });

  it("passes jobObjectId (not HSPJ64) to payment order, verification, and subsequent retries", async () => {
    let capturedOptions = null;
    window.Razorpay = function MockRazorpay(opts) {
      capturedOptions = opts;
      return { open: vi.fn() };
    };
    createJobMock.mockResolvedValue(pendingJobResponse);
    updateJobMock.mockResolvedValue(pendingJobResponse);
    verifyPaymentMock.mockResolvedValue({ success: true });
    createOrderMock.mockResolvedValue({
      success: true,
      data: { data: { id: "order_123", amount: 299900, currency: "INR", keyId: "rzp_test_123" } },
    });

    render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );

    await fillStarterJobForm();
    fireEvent.submit(document.querySelector("#post-job-form"));

    const starterBtn = await screen.findByRole("button", { name: /Choose Per Job Post/i });
    fireEvent.click(starterBtn);

    await waitFor(() => {
      expect(createOrderMock).toHaveBeenCalledWith({ opportunityType: "job", opportunityId: validObjectId });
      expect(capturedOptions).not.toBeNull();
    });

    act(() => {
      capturedOptions.modal.ondismiss();
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Choose Per Job Post/i })).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole("button", { name: /Choose Per Job Post/i }));
    await waitFor(() => {
      expect(updateJobMock).toHaveBeenCalledWith(validObjectId, expect.any(Object));
    });

    const paymentProof = {
      razorpay_order_id: "order_123",
      razorpay_payment_id: "pay_123",
      razorpay_signature: "sig_123",
    };
    await act(async () => capturedOptions.handler(paymentProof));

    expect(verifyPaymentMock).toHaveBeenCalledWith({
      opportunityType: "job",
      opportunityId: validObjectId,
      ...paymentProof,
    });
  });

  it("uses jobObjectId when saving a draft opened from editItem", async () => {
    updateJobMock.mockResolvedValue(pendingJobResponse);

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/recruiter/post-job",
            state: { editItem: { jobId: "HSPJ64", jobObjectId: validObjectId, title: "Draft Job", status: "DRAFT" } },
          },
        ]}
      >
        <PostJob />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /save as draft/i }));

    await waitFor(() => {
      expect(updateJobMock).toHaveBeenCalledWith(validObjectId, expect.objectContaining({ status: "DRAFT" }));
    });
  });
});
