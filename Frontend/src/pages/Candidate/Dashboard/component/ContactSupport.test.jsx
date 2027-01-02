import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import ContactSupport from "./ContactSupport";

const mockNavigate = vi.hoisted(() => vi.fn());
vi.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }));

const api = vi.hoisted(() => ({
  submitNeedHelp: vi.fn(),
  candidateProfile: vi.fn(),
  getCandidateEmail: vi.fn(),
}));
vi.mock("../../../../services/candidate/candidate-needhelp", () => ({
  submitNeedHelp: api.submitNeedHelp,
}));
vi.mock("../../../../services/candidate/candidateServices", () => ({
  candidateProfile: api.candidateProfile,
  getCandidateEmail: api.getCandidateEmail,
}));
vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

const FULL_PROFILE = {
  data: {
    data: {
      firstName: "Asha",
      lastName: "Verma",
      personal: { contactNumber: "+91 98765 43210" },
    },
  },
};
const EMAIL_RES = { data: { data: { email: "asha@example.com" } } };
const EMPTY_PROFILE = { data: { data: null } };

const onClose = vi.fn();
const renderOpen = (props = {}) =>
  render(<ContactSupport isOpen onClose={onClose} {...props} />);

const nameInput = () => screen.getByPlaceholderText("Hireshala");
const emailInput = () => screen.getByPlaceholderText("Hireshala.com@gmail.com");
const phoneInput = () => screen.getByPlaceholderText("+91 98765 43210");
const subjectInput = () =>
  screen.getByPlaceholderText("Enter your support subject");
const summaryInput = () =>
  screen.getByPlaceholderText("Briefly tell us what you need help with");
const messageInput = () =>
  screen.getByPlaceholderText("Describe your issue in 50 to 500 characters...");
const submitBtn = () =>
  screen.getByRole("button", { name: /submit support request/i });

const waitForPrefill = () =>
  waitFor(() => expect(nameInput()).toHaveValue("Asha Verma"));

const VALID_MESSAGE =
  "The upload button does nothing when I try to upload my resume. ".repeat(4).trim();

const fillRest = async (user) => {
  await user.type(subjectInput(), "Technical Issue");
  await user.type(summaryInput(), "Cannot upload resume");
  fireEvent.change(messageInput(), { target: { value: VALID_MESSAGE } });
};

describe("ContactSupport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.candidateProfile.mockResolvedValue(FULL_PROFILE);
    api.getCandidateEmail.mockResolvedValue(EMAIL_RES);
    api.submitNeedHelp.mockResolvedValue({ success: true, message: "Sent!" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /* ── Visibility ── */

  it("renders nothing and skips the profile fetch when closed", () => {
    render(<ContactSupport isOpen={false} onClose={onClose} />);
    expect(screen.queryByText("Contact Us")).not.toBeInTheDocument();
    expect(api.candidateProfile).not.toHaveBeenCalled();
  });

  it("renders the modal and quick support links when open", async () => {
    renderOpen();
    await waitForPrefill();
    expect(screen.getByText("Contact Us")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /email support/i })).toHaveAttribute(
      "href",
      "mailto:support@Hireshala.com"
    );
    expect(screen.getByRole("link", { name: /call support/i })).toHaveAttribute(
      "href",
      "tel:+911140993101"
    );
    expect(screen.getByRole("link", { name: /whatsapp support/i })).toHaveAttribute(
      "target",
      "_blank"
    );
  });

  it("disappears when isOpen turns false", async () => {
    const { rerender } = renderOpen();
    await waitForPrefill();
    rerender(<ContactSupport isOpen={false} onClose={onClose} />);
    expect(screen.queryByText("Contact Us")).not.toBeInTheDocument();
  });

  /* ── Prefill ── */

  it("prefills name, locked email and 10-digit phone from the profile", async () => {
    renderOpen();
    await waitForPrefill();
    expect(emailInput()).toHaveValue("asha@example.com");
    expect(emailInput()).toBeDisabled();
    expect(screen.getByText("Linked to your account")).toBeInTheDocument();
    expect(phoneInput()).toHaveValue("9876543210");
  });

  it("prevents editing the locked account email and still submits the locked email", async () => {
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();

    expect(emailInput()).toBeDisabled();
    fireEvent.change(emailInput(), {
      target: { name: "email", value: "other@example.com" },
    });
    expect(emailInput()).toHaveValue("asha@example.com");

    await fillRest(user);
    await user.click(submitBtn());

    await waitFor(() =>
      expect(api.submitNeedHelp).toHaveBeenCalledWith(
        expect.objectContaining({ email: "asha@example.com" }),
        true
      )
    );
  });

  it("accepts only numeric digits and caps contact number at 10 digits", async () => {
    api.candidateProfile.mockResolvedValue(EMPTY_PROFILE);
    const user = userEvent.setup();
    renderOpen();
    await waitFor(() => expect(api.candidateProfile).toHaveBeenCalled());

    const input = phoneInput();
    expect(input).toHaveAttribute("maxLength", "10");
    expect(input).toHaveAttribute("inputMode", "numeric");

    await user.type(input, "98abc765!@#43210999");
    expect(input).toHaveValue("9876543210");

    fireEvent.change(input, {
      target: { name: "contactNumber", value: "98765432101234" },
    });
    expect(input).toHaveValue("9876543210");
  });

  it("falls back to profile email and mobile", async () => {
    api.candidateProfile.mockResolvedValue({
      data: { data: { firstName: "Ravi", email: "ravi@x.com", mobile: "9123456789" } },
    });
    api.getCandidateEmail.mockResolvedValue({});
    renderOpen();
    await waitFor(() => expect(nameInput()).toHaveValue("Ravi"));
    expect(emailInput()).toHaveValue("ravi@x.com");
    expect(phoneInput()).toHaveValue("9123456789");
  });

  it("falls back to the whatsapp number", async () => {
    api.candidateProfile.mockResolvedValue({
      data: { data: { firstName: "Mira", personal: { whatsappNumber: "9000000001" } } },
    });
    renderOpen();
    await waitFor(() => expect(phoneInput()).toHaveValue("9000000001"));
  });

  it("leaves the form empty when the profile has no data", async () => {
    api.candidateProfile.mockResolvedValue(EMPTY_PROFILE);
    renderOpen();
    await waitFor(() => expect(api.candidateProfile).toHaveBeenCalled());
    expect(nameInput()).toHaveValue("");
    expect(emailInput()).toHaveValue("");
  });

  it("logs and survives a profile fetch failure", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    api.candidateProfile.mockRejectedValue(new Error("boom"));
    renderOpen();
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(
        "Failed to fetch profile for contact support",
        expect.any(Error)
      )
    );
    expect(nameInput()).toHaveValue("");
  });

  /* ── Validation ── */

  it("shows every required-field error on an empty submit", async () => {
    api.candidateProfile.mockResolvedValue(EMPTY_PROFILE);
    const user = userEvent.setup();
    renderOpen();
    await waitFor(() => expect(api.candidateProfile).toHaveBeenCalled());

    await user.click(submitBtn());

    expect(screen.getByText("Full name is required")).toBeInTheDocument();
    expect(screen.getByText("Email address is required")).toBeInTheDocument();
    expect(screen.getByText("Contact number is required")).toBeInTheDocument();
    expect(screen.getByText("Please select a support subject")).toBeInTheDocument();
    expect(screen.getByText("Query summary is required")).toBeInTheDocument();
    expect(screen.getByText("Message / Description is required")).toBeInTheDocument();
    expect(api.submitNeedHelp).not.toHaveBeenCalled();
  });

  it.each(["12345", "5123456789"])(
    "rejects invalid email, phone (%s) and short message",
    async (phone) => {
      api.candidateProfile.mockResolvedValue(EMPTY_PROFILE);
      const user = userEvent.setup();
      renderOpen();
      await waitFor(() => expect(api.candidateProfile).toHaveBeenCalled());

      await user.type(nameInput(), "Asha");
      await user.type(emailInput(), "not-an-email");
      await user.type(phoneInput(), phone);
      await user.type(subjectInput(), "Other");
      await user.type(summaryInput(), "Help");
      await user.type(messageInput(), "abc");
      await user.click(submitBtn());

      expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
      expect(
        screen.getByText("Please enter a valid 10-digit mobile number")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Description must be at least 50 characters")
      ).toBeInTheDocument();
      expect(api.submitNeedHelp).not.toHaveBeenCalled();
    }
  );

  it.each([
    "user..name@example.com",
    ".user@example.com",
    "user.@example.com",
    "user@-example.com",
    "user@example-.com",
    "user@example..com",
    "user@example.123",
    "user@example.c",
  ])("rejects syntactically invalid email (%s) on blur and submit", async (badEmail) => {
    api.candidateProfile.mockResolvedValue(EMPTY_PROFILE);
    const user = userEvent.setup();
    renderOpen();
    await waitFor(() => expect(api.candidateProfile).toHaveBeenCalled());

    await user.type(nameInput(), "Asha");
    await user.type(emailInput(), badEmail);
    fireEvent.blur(emailInput());

    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(emailInput()).toHaveAttribute("aria-invalid", "true");

    await user.type(phoneInput(), "9876543210");
    await fillRest(user);
    await user.click(submitBtn());

    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(api.submitNeedHelp).not.toHaveBeenCalled();
  });

  it("clears a field error as soon as the user types", async () => {
    api.candidateProfile.mockResolvedValue(EMPTY_PROFILE);
    const user = userEvent.setup();
    renderOpen();
    await waitFor(() => expect(api.candidateProfile).toHaveBeenCalled());

    await user.click(submitBtn());
    expect(screen.getByText("Full name is required")).toBeInTheDocument();

    await user.type(nameInput(), "A");
    expect(screen.queryByText("Full name is required")).not.toBeInTheDocument();
  });

  /* ── Submit ── */

  it("submits a cleaned payload and shows the success modal", async () => {
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);

    await user.click(submitBtn());

    await waitFor(() =>
      expect(api.submitNeedHelp).toHaveBeenCalledWith(
        expect.objectContaining({
          fullName: "Asha Verma",
          email: "asha@example.com",
          whatsappNumber: "9876543210",
          subject: "Technical Issue",
          supportSubject: "Technical Issue",
          querySummary: "Cannot upload resume",
          message: VALID_MESSAGE,
          program: "GENERAL",
        }),
        true
      )
    );
    expect(toast.success).toHaveBeenCalledWith("Sent!");
    expect(await screen.findByText("Enquiry Submitted Successfully")).toBeInTheDocument();
    expect(screen.getByText(/#TK-\d{5}/)).toBeInTheDocument();
    expect(screen.getByText("Under Review")).toBeInTheDocument();
  });

  it("displays the server-returned ticketId so it matches Admin Student Enquiries", async () => {
    api.submitNeedHelp.mockResolvedValueOnce({
      success: true,
      message: "Success",
      data: {
        success: true,
        message: "Need help request submitted successfully",
        data: {
          _id: "enq-123",
          ticketId: "#TK-84219",
          enquiryId: "GEN-2026-0001",
          createdAt: "2026-12-27T10:15:00.000Z",
        },
      },
    });
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);

    await user.click(submitBtn());

    expect(await screen.findByText("Enquiry Submitted Successfully")).toBeInTheDocument();
    expect(screen.getByText("#TK-84219")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Need help request submitted successfully");
  });

  it("uses the default success message when the API sends none", async () => {
    api.submitNeedHelp.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);
    await user.click(submitBtn());

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Support request submitted successfully.")
    );
  });

  it("shows the loading state while submitting", async () => {
    let resolve;
    api.submitNeedHelp.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);
    await user.click(submitBtn());

    expect(await screen.findByRole("button", { name: /submitting/i })).toBeDisabled();

    resolve({ success: true, message: "ok" });
    expect(await screen.findByText("Enquiry Submitted Successfully")).toBeInTheDocument();
  });

  it("shows the API message when success is false", async () => {
    api.submitNeedHelp.mockResolvedValue({ success: false, message: "Nope" });
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);
    await user.click(submitBtn());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Nope"));
    expect(screen.getByRole("alert")).toHaveTextContent("Nope");
    expect(screen.queryByText("Enquiry Submitted Successfully")).not.toBeInTheDocument();
    expect(submitBtn()).toBeEnabled();

    await user.type(summaryInput(), " updated");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uses the default error message when success is false with no message", async () => {
    api.submitNeedHelp.mockResolvedValue({ success: false });
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);
    await user.click(submitBtn());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Something went wrong. Please try again.")
    );
  });

  it.each([
    ["server message", { response: { data: { message: "Server says no" } } }, "Server says no"],
    ["error message", new Error("Network down"), "Network down"],
    ["nothing", {}, "Failed to submit support request. Please try again."],
  ])("handles a thrown error with %s", async (_label, error, expected) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.submitNeedHelp.mockRejectedValue(error);
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);
    await user.click(submitBtn());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expected));
    expect(submitBtn()).toBeEnabled();
  });

  /* ── Closing and navigation ── */

  it("calls onClose from the backdrop and the X button", async () => {
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    const closeButtons = screen.getAllByRole("button", { name: "Close dialog" });

    await user.click(closeButtons[0]);
    await user.click(closeButtons[1]);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("resets the form when closing", async () => {
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();

    await user.click(screen.getAllByRole("button", { name: "Close dialog" })[1]);

    expect(onClose).toHaveBeenCalled();
    expect(nameInput()).toHaveValue("");
    expect(emailInput()).toHaveValue("");
  });

  it("closes the success modal through its backdrop", async () => {
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);
    await user.click(submitBtn());
    await screen.findByText("Enquiry Submitted Successfully");

    const closeButtons = screen.getAllByRole("button", { name: "Close dialog" });
    await user.click(closeButtons[closeButtons.length - 1]);

    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByText("Enquiry Submitted Successfully")).not.toBeInTheDocument();
  });

  it("'Go to Dashboard' closes the modal and navigates", async () => {
    const user = userEvent.setup();
    renderOpen();
    await waitForPrefill();
    await fillRest(user);
    await user.click(submitBtn());

    await user.click(await screen.findByRole("button", { name: "Go to Dashboard" }));

    expect(onClose).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith("/student/dashboard");
  });
});