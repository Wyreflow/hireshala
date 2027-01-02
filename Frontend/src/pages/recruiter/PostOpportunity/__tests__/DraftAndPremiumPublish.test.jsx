import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  locationState: null,
  createJob: vi.fn(),
  updateJob: vi.fn(),
  getRecruiterPostedJobById: vi.fn(),
  createInternship: vi.fn(),
  updateInternship: vi.fn(),
  getRecruiterPostedInternshipById: vi.fn(),
  createRecruiterPaymentOrder: vi.fn(),
  verifyRecruiterPayment: vi.fn(),
  loadRazorpay: vi.fn(),
  razorpayInstances: [],
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => h.navigate,
    useLocation: () => ({
      pathname: "/recruiter/post-job",
      search: "",
      state: h.locationState,
    }),
  };
});

vi.mock("react-hot-toast", async () => {
  const { createReactHotToastMock } = await import(
    "../../../../test-utils/reactHotToastMock"
  );
  return createReactHotToastMock({
    toastInfo: h.toastInfo,
    toastSuccess: h.toastSuccess,
    toastError: h.toastError,
  });
});

vi.mock("../../Navbar/RecruiterNavbar", () => ({ default: () => <div /> }));
vi.mock("../components/RichTextArea", () => ({
  default: ({ label, value, onChange, required, error }) => (
    <div>
      <label>
        <span>{label}</span>
        <textarea
          aria-label={label}
          aria-required={required}
          aria-invalid={Boolean(error)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {error && <span role="alert">{error}</span>}
    </div>
  ),
}));
vi.mock("../components/CustomSelect", () => ({
  default: ({ label, value, onChange, options = [] }) => (
    <label>
      <span>{label}</span>
      <input
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-options-count={options.length}
      />
    </label>
  ),
}));

vi.mock("../../../../services/recruiter/recruiter-job", () => ({
  createJob: (...args) => h.createJob(...args),
  updateJob: (...args) => h.updateJob(...args),
  getRecruiterPostedJobById: (...args) => h.getRecruiterPostedJobById(...args),
}));

vi.mock("../../../../services/recruiter/recruiter-internship", () => ({
  createInternship: (...args) => h.createInternship(...args),
  updateInternship: (...args) => h.updateInternship(...args),
  getRecruiterPostedInternshipById: (...args) => h.getRecruiterPostedInternshipById(...args),
}));

vi.mock("../../../../services/recruiter/recruiter-payment", () => ({
  createRecruiterPaymentOrder: (...args) => h.createRecruiterPaymentOrder(...args),
  verifyRecruiterPayment: (...args) => h.verifyRecruiterPayment(...args),
}));

vi.mock("../../../../utils/helper/loadRazorpay", () => ({
  loadRazorpay: (...args) => h.loadRazorpay(...args),
}));

vi.mock("../../../../hooks/usePostingQuota", () => ({
  default: () => ({
    total: 5,
    used: 1,
    remaining: 4,
    isQuotaDisabled: false,
    disabledNote: "",
    appsPerPost: 50,
    paidPrice: "₹2,999",
  }),
}));

vi.mock("../../../../hooks/useProgramPricing", () => ({
  default: () => ({
    paidJobPost: { price: 2999 },
  }),
}));

import PostJob from "../PostJob";
import PostInternship from "../PostInternship";
import ListingsTable from "../ListingsTable";

describe("Draft Persistence and Premium Publishing Flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.locationState = null;
    h.razorpayInstances = [];
    h.loadRazorpay.mockResolvedValue(true);
    h.getRecruiterPostedJobById.mockResolvedValue({ success: false });
    h.getRecruiterPostedInternshipById.mockResolvedValue({ success: false });

    window.Razorpay = class MockRazorpay {
      constructor(options) {
        this.options = options;
        this.events = {};
        h.razorpayInstances.push(this);
      }
      on(event, cb) {
        this.events[event] = cb;
      }
      open() {}
    };
  });

  it("shows required errors for empty job description fields when publishing is attempted", async () => {
    render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );

    await screen.findByLabelText("About the Role & Roles and Responsibilities");
    fireEvent.click(screen.getByRole("button", { name: /Publish Job/i }));

    expect(
      await screen.findByText("About the Role & Roles and Responsibilities is required.")
    ).toBeInTheDocument();
    expect(h.createJob).not.toHaveBeenCalled();

    fireEvent.change(
      screen.getByLabelText("About the Role & Roles and Responsibilities"),
      {
        target: { value: "<p>Build product features</p>" },
      }
    );
    expect(
      screen.queryByText("About the Role & Roles and Responsibilities is required.")
    ).not.toBeInTheDocument();
  });

  it("shows required errors for empty internship description fields when publishing is attempted", async () => {
    render(
      <MemoryRouter>
        <PostInternship />
      </MemoryRouter>
    );

    await screen.findByLabelText("About the Internship & Roles and Responsibilities");
    fireEvent.click(screen.getByRole("button", { name: /Publish Internship/i }));

    expect(
      await screen.findByText("About the Internship & Roles and Responsibilities is required.")
    ).toBeInTheDocument();
    expect(h.createInternship).not.toHaveBeenCalled();

    fireEvent.change(
      screen.getByLabelText("About the Internship & Roles and Responsibilities"),
      {
        target: { value: "<p>Learn product development</p>" },
      }
    );
    expect(
      screen.queryByText("About the Internship & Roles and Responsibilities is required.")
    ).not.toBeInTheDocument();
  });

  it("saves a Job draft with all 7 required fields without initiating payment, and restores + updates on Edit", async () => {
    h.createJob.mockResolvedValue({
      success: true,
      data: { data: { jobId: "HSPJ70", jobObjectId: "65f000000000000000000070", status: "DRAFT" } },
    });

    const { unmount } = render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Profile \/ Role/i), {
      target: { value: "Senior React Developer" },
    });
    fireEvent.change(
      screen.getByLabelText("About the Role & Roles and Responsibilities"),
      { target: { value: "<p>Lead frontend architecture</p>" } }
    );
    fireEvent.click(screen.getByLabelText("Health Insurance"));
    fireEvent.change(screen.getByLabelText("Additional Employee Benefits"), {
      target: { value: "Home office setup stipend" },
    });
    fireEvent.change(screen.getByLabelText("Additional Information"), {
      target: { value: "Remote first team" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    await waitFor(() => expect(h.createJob).toHaveBeenCalledTimes(1));
    const savedPayload = h.createJob.mock.calls[0][0];
    expect(savedPayload.status).toBe("DRAFT");
    expect(savedPayload.aboutTheRole).toBe("<p>Lead frontend architecture</p>");
    expect(savedPayload.roleResponsibilities).toEqual([]);
    expect(savedPayload.skills).toEqual([]);
    expect(savedPayload.eligibility).toEqual([]);
    expect(savedPayload.employeeBenefits).toEqual(["healthInsurance"]);
    expect(savedPayload.additionalEmployeeBenefits).toBe("Home office setup stipend");
    expect(savedPayload.additionalInfo).toBe("Remote first team");
    expect(h.createRecruiterPaymentOrder).not.toHaveBeenCalled();

    unmount();

    // Now reopen the draft for editing (including authoritative detail fetch)
    const draftFromDb = {
      _id: "65f000000000000000000070",
      jobId: "HSPJ70",
      status: "DRAFT",
      title: "Senior React Developer",
      aboutTheRole: "<p>Lead frontend architecture</p>",
      roleResponsibilities: ["<ul><li>Build React apps</li></ul>"],
      skills: ["TypeScript"],
      eligibility: ["3+ years React experience"],
      employeeBenefits: ["healthInsurance"],
      additionalEmployeeBenefits: "Home office setup stipend",
      additionalInfo: "Remote first team",
      location: { city: "Pune", state: "MH", country: "India" },
      workMode: "REMOTE",
      numberOfOpenings: 3,
      experience: "Senior-level experience across product teams and complex technical projects",
      department: "Engineering",
    };

    h.locationState = { editItem: { _id: "65f000000000000000000070", status: "DRAFT", title: "Senior React Developer" } };
    h.getRecruiterPostedJobById.mockResolvedValue({ success: true, data: { data: draftFromDb } });
    h.updateJob.mockResolvedValue({ success: true, data: { data: { jobObjectId: "65f000000000000000000070", status: "DRAFT" } } });

    render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByLabelText("About the Role & Roles and Responsibilities").value
      ).toBe("<p>Lead frontend architecture</p>");
    });
    expect(screen.getByLabelText(/Experience Level/)).toHaveAttribute("maxLength", "100");
    expect(screen.getByLabelText(/Experience Level/)).toHaveValue(
      "Senior-level experience across product teams and complex technical projects"
    );
    expect(screen.getByLabelText("Preferred Qualifications & Required Skills")).toHaveValue(
      "<ul><li>TypeScript</li></ul>"
    );
    expect(screen.getByLabelText("Health Insurance").checked).toBe(true);
    expect(screen.getByLabelText("Additional Employee Benefits").value).toBe("Home office setup stipend");
    expect(screen.getByLabelText("Additional Information").value).toBe("Remote first team");

    // Edit a field and save again
    fireEvent.change(screen.getByLabelText("Additional Information"), {
      target: { value: "Updated interview guidance" },
    });
    fireEvent.change(screen.getByLabelText(/Experience Level/), {
      target: { value: "Advanced experience across multiple products and large cross-functional engineering teams" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    await waitFor(() => expect(h.updateJob).toHaveBeenCalledTimes(1));
    expect(h.updateJob.mock.calls[0][0]).toBe("65f000000000000000000070");
    expect(h.updateJob.mock.calls[0][1].additionalInfo).toBe("Updated interview guidance");
    expect(h.updateJob.mock.calls[0][1].experience).toBe(
      "Advanced experience across multiple products and large cross-functional engineering teams"
    );
    expect(h.updateJob.mock.calls[0][1].roleResponsibilities).toEqual([
      "<ul><li>Build React apps</li></ul>",
    ]);
    expect(h.updateJob.mock.calls[0][1].eligibility).toEqual([
      "3+ years React experience",
    ]);
    expect(h.updateJob.mock.calls[0][1].status).toBe("DRAFT");
  });

  it("saves and restores all 7 required Internship draft fields without initiating payment", async () => {
    h.createInternship.mockResolvedValue({
      success: true,
      data: { data: { _id: "65f000000000000000000088", status: "DRAFT" } },
    });

    const { unmount } = render(
      <MemoryRouter>
        <PostInternship />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Profile \/ Role/i), {
      target: { value: "Product Design Intern" },
    });
    fireEvent.change(
      screen.getByLabelText("About the Internship & Roles and Responsibilities"),
      { target: { value: "<p>Design user flows</p>" } }
    );
    fireEvent.click(screen.getByLabelText("Mentorship"));
    fireEvent.change(screen.getByLabelText("Additional Employee Benefits"), {
      target: { value: "Design software license" },
    });
    fireEvent.change(screen.getByLabelText("Additional Information"), {
      target: { value: "Portfolio link required" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    await waitFor(() => expect(h.createInternship).toHaveBeenCalledTimes(1));
    const savedPayload = h.createInternship.mock.calls[0][0];
    expect(savedPayload.status).toBe("DRAFT");
    expect(savedPayload.aboutRole).toBe("<p>Design user flows</p>");
    expect(savedPayload.rolesAndResponsibilities).toBe("");
    expect(savedPayload.skills).toEqual([]);
    expect(savedPayload.eligibility).toBe("");
    expect(savedPayload.perks).toEqual(["Mentorship"]);
    expect(savedPayload.additionalPerks).toBe("Design software license");
    expect(savedPayload.additionalInfo).toBe("Portfolio link required");
    expect(h.createRecruiterPaymentOrder).not.toHaveBeenCalled();

    unmount();

    const internshipDraftFromDb = {
      _id: "65f000000000000000000088",
      status: "DRAFT",
      title: "Product Design Intern",
      aboutRole: "<p>Design user flows</p>",
      rolesAndResponsibilities: "<ul><li>Create Figma prototypes</li></ul>",
      skills: ["Figma"],
      eligibility: "Design students",
      perks: ["Mentorship"],
      additionalPerks: "Design software license",
      additionalInfo: "Portfolio link required",
      workMode: "REMOTE",
      internshipDuration: "A customized duration covering an extended academic year and seasonal project schedule",
      internshipType: "Paid",
      stipend: { min: 15000, max: 20000 },
    };

    h.locationState = { editItem: { _id: "65f000000000000000000088", status: "DRAFT", title: "Product Design Intern" } };
    h.getRecruiterPostedInternshipById.mockResolvedValue({
      success: true,
      data: { data: internshipDraftFromDb },
    });

    render(
      <MemoryRouter>
        <PostInternship />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByLabelText("About the Internship & Roles and Responsibilities").value
      ).toBe("<p>Design user flows</p>");
    });
    expect(screen.getByLabelText(/Specify Duration/)).toHaveAttribute("maxLength", "100");
    expect(screen.getByLabelText(/Specify Duration/)).toHaveValue(
      "A customized duration covering an extended academic year and seasonal project schedule"
    );
    expect(screen.getByLabelText("Preferred Qualifications & Required Skills")).toHaveValue(
      "<ul><li>Figma</li></ul>"
    );
    expect(screen.getByLabelText("Mentorship").checked).toBe(true);
    expect(screen.getByLabelText("Additional Employee Benefits").value).toBe(
      "Design software license"
    );
    expect(screen.getByLabelText("Additional Information").value).toBe("Portfolio link required");

    // Edit an internship draft field and save again -> must call updateInternship (no duplicate)
    h.updateInternship.mockResolvedValue({
      success: true,
      data: { data: { _id: "65f000000000000000000088", status: "DRAFT" } },
    });
    fireEvent.change(screen.getByLabelText("Additional Information"), {
      target: { value: "Updated portfolio instructions" },
    });
    fireEvent.change(screen.getByLabelText(/Specify Duration/), {
      target: { value: "Custom duration spanning a full academic year and multiple seasonal project rotations" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    await waitFor(() => expect(h.updateInternship).toHaveBeenCalledTimes(1));
    expect(h.createInternship).toHaveBeenCalledTimes(1);
    expect(h.updateInternship.mock.calls[0][0]).toBe("65f000000000000000000088");
    expect(h.updateInternship.mock.calls[0][1].additionalInfo).toBe("Updated portfolio instructions");
    expect(h.updateInternship.mock.calls[0][1].internshipDuration).toBe(
      "Custom duration spanning a full academic year and multiple seasonal project rotations"
    );
    expect(h.updateInternship.mock.calls[0][1].rolesAndResponsibilities).toBe(
      "<ul><li>Create Figma prototypes</li></ul>"
    );
    expect(h.updateInternship.mock.calls[0][1].eligibility).toBe("Design students");
    expect(h.updateInternship.mock.calls[0][1].status).toBe("DRAFT");
  });

  it("uses MongoDB jobObjectId (not HSPJ70) for Per Job Post payment order, checkout, verification, and retry", async () => {
    h.createJob.mockResolvedValue({
      success: true,
      data: {
        data: {
          jobId: "HSPJ70",
          jobObjectId: "65f000000000000000000070",
          status: "PENDING_PAYMENT",
        },
      },
    });
    h.updateJob.mockResolvedValue({
      success: true,
      data: {
        data: {
          jobId: "HSPJ70",
          jobObjectId: "65f000000000000000000070",
          status: "PENDING_PAYMENT",
        },
      },
    });
    h.createRecruiterPaymentOrder.mockResolvedValue({
      success: true,
      data: {
        data: {
          id: "order_rzp_123",
          amount: 299900,
          currency: "INR",
          keyId: "rzp_test_123",
        },
      },
    });
    h.verifyRecruiterPayment.mockResolvedValue({
      success: true,
      data: { data: { status: "UNDER_REVIEW", isPaid: true } },
    });

    render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Profile \/ Role/i), {
      target: { value: "Backend Engineer" },
    });
    fireEvent.change(screen.getByLabelText("Location"), {
      target: { value: "Bengaluru, Karnataka" },
    });
    fireEvent.change(screen.getByLabelText(/Number of Openings/i), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText(/Experience Level/i), {
      target: { value: "1-2 Years" },
    });
    fireEvent.change(screen.getByLabelText(/Minimum CTC/i), {
      target: { value: "800000" },
    });
    fireEvent.change(
      screen.getByLabelText("About the Role & Roles and Responsibilities"),
      { target: { value: "<p>Core backend APIs, Scale services, Node.js</p>" } }
    );
    fireEvent.click(screen.getByLabelText(/I confirm that the information is accurate/i));

    fireEvent.click(screen.getByRole("button", { name: /Publish Job/i }));

    const perJobBtn = await screen.findByRole("button", { name: /Choose Per Job Post/i });
    fireEvent.click(perJobBtn);

    await waitFor(() => expect(h.createRecruiterPaymentOrder).toHaveBeenCalledTimes(1));
    expect(h.createRecruiterPaymentOrder).toHaveBeenCalledWith({
      opportunityType: "job",
      opportunityId: "65f000000000000000000070",
    });
    expect(h.razorpayInstances).toHaveLength(1);

    // 1. Simulate payment failure -> must NOT verify or publish
    act(() => {
      h.razorpayInstances[0].events["payment.failed"]?.({
        error: { description: "Card declined" },
      });
    });
    expect(h.verifyRecruiterPayment).not.toHaveBeenCalled();
    expect(h.toastError).toHaveBeenCalledWith("Card declined");

    // 2. Retry payment -> updates existing job instead of duplicating, then verifies on success
    const retryPerJobBtn = screen.getByRole("button", { name: /Choose Per Job Post/i });
    await waitFor(() => expect(retryPerJobBtn).not.toBeDisabled());
    fireEvent.click(retryPerJobBtn);
    await waitFor(() => expect(h.createRecruiterPaymentOrder).toHaveBeenCalledTimes(2));
    expect(h.updateJob).toHaveBeenCalledWith(
      "65f000000000000000000070",
      expect.objectContaining({ status: "PENDING_PAYMENT", postingPlan: "premium" })
    );

    await h.razorpayInstances[1].options.handler({
      razorpay_order_id: "order_rzp_123",
      razorpay_payment_id: "pay_rzp_456",
      razorpay_signature: "sig_abc",
    });

    await waitFor(() => expect(h.verifyRecruiterPayment).toHaveBeenCalledTimes(1));
    expect(h.verifyRecruiterPayment).toHaveBeenCalledWith({
      opportunityType: "job",
      opportunityId: "65f000000000000000000070",
      razorpay_order_id: "order_rzp_123",
      razorpay_payment_id: "pay_rzp_456",
      razorpay_signature: "sig_abc",
    });
  });

  it("shows PENDING_PAYMENT listings as Pending Payment (never Active) in ListingsTable", () => {
    render(
      <MemoryRouter>
        <ListingsTable
          listings={[
            {
              id: "65f000000000000000000070",
              jobTitle: "Unpaid Job",
              openings: 1,
              location: "Pune",
              mode: "REMOTE",
              applicationsCount: 0,
              status: "Pending Payment",
              rawStatus: "PENDING_PAYMENT",
              isInternship: false,
              rawJob: { _id: "65f000000000000000000070", status: "PENDING_PAYMENT" },
            },
          ]}
        />
      </MemoryRouter>
    );

    const row = screen.getByRole("button", { name: "Unpaid Job" }).closest("tr");
    expect(row).toBeTruthy();
    expect(within(row).getByText("Pending Payment")).toBeInTheDocument();
    expect(within(row).queryByText("Active")).toBeNull();
  });

  it("uses internship ObjectId for Per Internship Post payment order, checkout, failure/retry, and verification", async () => {
    h.createInternship.mockResolvedValue({
      success: true,
      data: {
        data: {
          _id: "65f000000000000000000088",
          internshipId: "HSPI88",
          status: "PENDING_PAYMENT",
        },
      },
    });
    h.updateInternship.mockResolvedValue({
      success: true,
      data: {
        data: {
          _id: "65f000000000000000000088",
          status: "PENDING_PAYMENT",
        },
      },
    });
    h.createRecruiterPaymentOrder.mockResolvedValue({
      success: true,
      data: {
        data: {
          id: "order_rzp_int_88",
          amount: 299900,
          currency: "INR",
          keyId: "rzp_test_123",
        },
      },
    });
    h.verifyRecruiterPayment.mockResolvedValue({
      success: true,
      data: { data: { status: "UNDER_REVIEW", isPaid: true } },
    });

    render(
      <MemoryRouter>
        <PostInternship />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Profile \/ Role/i), {
      target: { value: "Frontend Engineering Intern" },
    });
    fireEvent.change(screen.getByLabelText("Internship Duration"), {
      target: { value: "3 Months" },
    });
    fireEvent.change(screen.getByLabelText("Location"), {
      target: { value: "Bengaluru" },
    });
    fireEvent.change(screen.getByLabelText(/Number of Openings/i), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText(/Minimum Stipend/i), {
      target: { value: "15000" },
    });
    fireEvent.change(
      screen.getByLabelText("About the Internship & Roles and Responsibilities"),
      { target: { value: "<p>Build React features, Ship UI components, React</p>" } }
    );
    fireEvent.click(screen.getByLabelText(/I confirm that the information is accurate/i));

    fireEvent.click(screen.getByRole("button", { name: /Publish Internship/i }));

    const perInternshipBtn = await screen.findByRole("button", { name: /Choose Per Internship Post/i });
    fireEvent.click(perInternshipBtn);

    await waitFor(() => expect(h.createRecruiterPaymentOrder).toHaveBeenCalledTimes(1));
    expect(h.createRecruiterPaymentOrder).toHaveBeenCalledWith({
      opportunityType: "internship",
      opportunityId: "65f000000000000000000088",
    });
    expect(h.razorpayInstances).toHaveLength(1);

    // Simulate payment failure -> must NOT verify or publish
    act(() => {
      h.razorpayInstances[0].events["payment.failed"]?.({
        error: { description: "UPI declined" },
      });
    });
    expect(h.verifyRecruiterPayment).not.toHaveBeenCalled();
    expect(h.toastError).toHaveBeenCalledWith("UPI declined");

    // Retry payment -> updates existing internship instead of creating a duplicate
    const retryBtn = screen.getByRole("button", { name: /Choose Per Internship Post/i });
    await waitFor(() => expect(retryBtn).not.toBeDisabled());
    fireEvent.click(retryBtn);

    await waitFor(() => expect(h.createRecruiterPaymentOrder).toHaveBeenCalledTimes(2));
    expect(h.createInternship).toHaveBeenCalledTimes(1);
    expect(h.updateInternship).toHaveBeenCalledWith(
      "65f000000000000000000088",
      expect.objectContaining({ status: "PENDING_PAYMENT", postingPlan: "premium" })
    );

    await h.razorpayInstances[1].options.handler({
      razorpay_order_id: "order_rzp_int_88",
      razorpay_payment_id: "pay_rzp_int_88",
      razorpay_signature: "sig_int_88",
    });

    await waitFor(() => expect(h.verifyRecruiterPayment).toHaveBeenCalledTimes(1));
    expect(h.verifyRecruiterPayment).toHaveBeenCalledWith({
      opportunityType: "internship",
      opportunityId: "65f000000000000000000088",
      razorpay_order_id: "order_rzp_int_88",
      razorpay_payment_id: "pay_rzp_int_88",
      razorpay_signature: "sig_int_88",
    });
  });

  it("displays unclipped Edit and Delete actions for internship drafts in ListingsTable and triggers edit/delete with internship id", () => {
    const onDeleteJob = vi.fn();
    render(
      <MemoryRouter>
        <ListingsTable
          onDeleteJob={onDeleteJob}
          listings={[
            {
              id: "65f000000000000000000088",
              _id: "65f000000000000000000088",
              jobTitle: "Product Design Intern",
              openings: 2,
              location: "Bengaluru",
              mode: "REMOTE",
              applicationsCount: 0,
              status: "Draft",
              rawStatus: "DRAFT",
              isInternship: true,
              rawJob: {
                _id: "65f000000000000000000088",
                status: "DRAFT",
                internshipDuration: "3 Months",
                stipend: { min: 15000, max: 20000 },
              },
            },
          ]}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByLabelText("More options"));
    const editBtn = screen.getByRole("button", { name: /Edit/i });
    const deleteBtn = screen.getByRole("button", { name: /Delete/i });
    expect(editBtn).toBeInTheDocument();
    expect(deleteBtn).toBeInTheDocument();
    expect(editBtn.parentElement.className).toContain("fixed");

    fireEvent.click(editBtn);
    fireEvent.click(screen.getByRole("button", { name: /Yes, Edit/i }));
    expect(h.navigate).toHaveBeenCalledWith("/recruiter/post-internship", {
      state: {
        editItem: expect.objectContaining({ _id: "65f000000000000000000088", status: "DRAFT" }),
      },
    });

    fireEvent.click(screen.getByLabelText("More options"));
    fireEvent.click(screen.getByRole("button", { name: /Delete/i }));
    fireEvent.click(screen.getByRole("button", { name: /Yes, Delete/i }));
    expect(onDeleteJob).toHaveBeenCalledWith("65f000000000000000000088", true);
  });

  it.each([
    ["PostJob", PostJob, /Profile \/ Role/i, /Backend Engineer/i, () => h.createJob],
    ["PostInternship", PostInternship, /Profile \/ Role/i, /Product Intern/i, () => h.createInternship],
  ])("%s caps openings input and blocks saving above 100000", async (_name, Component, titleRegex, sampleTitle, getCreateMock) => {
    render(
      <MemoryRouter>
        <Component />
      </MemoryRouter>
    );

    const openingsInput = screen.getByLabelText(/Number of Openings/i);
    fireEvent.change(screen.getByLabelText(titleRegex), {
      target: { value: sampleTitle.source },
    });
    fireEvent.change(openingsInput, { target: { value: "1111111111111111" } });
    expect(openingsInput).toHaveValue("111111");
    expect(screen.getByRole("alert")).toHaveTextContent("Number of Openings cannot exceed 100,000.");

    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));
    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith("Number of Openings cannot exceed 100,000.")
    );
    expect(getCreateMock()).not.toHaveBeenCalled();
  });

  it("allows selecting 2 or 3 work modes in PostJob and saves workMode and workModes", async () => {
    h.createJob.mockResolvedValue({
      success: true,
      data: { data: { jobId: "HSPJ91", jobObjectId: "65f000000000000000000091", status: "DRAFT" } },
    });

    render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Profile \/ Role/i), {
      target: { value: "Full Stack Engineer" },
    });

    const remoteCb = screen.getByRole("checkbox", { name: "Remote" });
    const onsiteCb = screen.getByRole("checkbox", { name: "On-site" });
    const hybridCb = screen.getByRole("checkbox", { name: "Hybrid" });

    expect(onsiteCb).toBeChecked();
    expect(remoteCb).not.toBeChecked();

    fireEvent.click(remoteCb);
    fireEvent.click(hybridCb);

    expect(remoteCb).toBeChecked();
    expect(onsiteCb).toBeChecked();
    expect(hybridCb).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    await waitFor(() => expect(h.createJob).toHaveBeenCalledTimes(1));
    expect(h.createJob.mock.calls[0][0].workModes).toEqual([
      "REMOTE",
      "WORK_FROM_OFFICE",
      "HYBRID",
    ]);
    expect(h.createJob.mock.calls[0][0].workMode).toBe(
      "REMOTE, WORK_FROM_OFFICE, HYBRID",
    );
  });

  it("allows selecting multiple work modes in PostInternship and does not pop up stipend toast while typing", async () => {
    h.createInternship.mockResolvedValue({
      success: true,
      data: { data: { _id: "65f000000000000000000092", status: "DRAFT" } },
    });

    render(
      <MemoryRouter>
        <PostInternship />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Profile \/ Role/i), {
      target: { value: "Product Intern" },
    });

    fireEvent.change(screen.getByLabelText(/Minimum Stipend/i), {
      target: { value: "10000" },
    });
    fireEvent.change(screen.getByLabelText(/Maximum Stipend/i), {
      target: { value: "2" },
    });
    expect(h.toastError).not.toHaveBeenCalled();

    const remoteCb = screen.getByRole("checkbox", { name: "Remote" });
    const hybridCb = screen.getByRole("checkbox", { name: "Hybrid" });
    expect(remoteCb).toBeChecked();
    fireEvent.click(hybridCb);
    expect(hybridCb).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    await waitFor(() => expect(h.createInternship).toHaveBeenCalledTimes(1));
    expect(h.createInternship.mock.calls[0][0].workModes).toEqual(["REMOTE", "HYBRID"]);
    expect(h.createInternship.mock.calls[0][0].workMode).toBe("REMOTE, HYBRID");
  });

  it("keeps at least one work mode selected in PostJob and PostInternship when trying to uncheck the last mode", () => {
    const { unmount } = render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );

    const onsiteCb = screen.getByRole("checkbox", { name: "On-site" });
    const remoteCb = screen.getByRole("checkbox", { name: "Remote" });
    expect(onsiteCb).toBeChecked();

    // Attempting to uncheck the only selected mode keeps it selected and shows notice
    fireEvent.click(onsiteCb);
    expect(onsiteCb).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("At least one work mode must be selected.");

    // Selecting another mode clears the notice and allows unchecking the first mode
    fireEvent.click(remoteCb);
    expect(remoteCb).toBeChecked();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.click(onsiteCb);
    expect(onsiteCb).not.toBeChecked();
    expect(remoteCb).toBeChecked();

    unmount();

    render(
      <MemoryRouter>
        <PostInternship />
      </MemoryRouter>
    );

    const internRemoteCb = screen.getByRole("checkbox", { name: "Remote" });
    const internHybridCb = screen.getByRole("checkbox", { name: "Hybrid" });
    expect(internRemoteCb).toBeChecked();

    fireEvent.click(internRemoteCb);
    expect(internRemoteCb).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("At least one work mode must be selected.");

    fireEvent.click(internHybridCb);
    expect(internHybridCb).toBeChecked();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.click(internRemoteCb);
    expect(internRemoteCb).not.toBeChecked();
    expect(internHybridCb).toBeChecked();
  });
});
