import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import RecruiterSignup from "../RecruiterSignup/RecruiterSignup";
import { validateEmail } from "../utils/authValidators";

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  getCompanyDirectory: vi.fn(),
  sendOtpHandler: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => h.navigate,
  Link: ({ children }) => <a>{children}</a>,
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../services/recuriter/recruiter-auth", () => ({
  getCompanyDirectory: h.getCompanyDirectory,
  sendOtpHandler: h.sendOtpHandler,
  recruiterSignup: vi.fn(),
}));

vi.mock("../../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    setRecruiterSignupInfo: vi.fn(),
    clearRecruiterSignupInfo: vi.fn(),
    getRecruiterSignupInfo: vi.fn(),
  },
}));

vi.mock("../components/RecruiterLeftHero", () => ({ default: () => <div /> }));
vi.mock("../CandidateLogin/components/BackButton", () => ({
  default: () => <button type="button">Back</button>,
}));

describe("RecruiterSignup company selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    h.getCompanyDirectory.mockResolvedValue({
      success: true,
      data: {
        data: {
          companies: [
            {
              _id: "65b2a1f8c1234567890abcde",
              organizationName: "Acme Inc",
              companyType: "Private",
            },
          ],
        },
      },
    });
    h.sendOtpHandler.mockResolvedValue({ success: true });
  });

  it("stores the selected directory company id with the pending signup", async () => {
    render(<RecruiterSignup />);

    fireEvent.change(screen.getByPlaceholderText("John"), {
      target: { value: "Asha" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Rao" },
    });

    const companyInput = screen.getByPlaceholderText("Enter Company Name");
    fireEvent.focus(companyInput);
    const option = await screen.findByText("Acme Inc");
    fireEvent.mouseDown(option);

    expect(companyInput.value).toBe("Acme Inc");
    expect(h.getCompanyDirectory).toHaveBeenCalledWith({ search: "", limit: 20 });

    fireEvent.change(screen.getByPlaceholderText("name@company.com"), {
      target: { value: "asha@acme.com" },
    });
    const passwords = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(passwords[0], { target: { value: "Strong@123" } });
    fireEvent.change(passwords[1], { target: { value: "Strong@123" } });

    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    await waitFor(() => expect(h.sendOtpHandler).toHaveBeenCalledTimes(1));
    const pending = JSON.parse(sessionStorage.getItem("pendingRecruiterSignup"));
    expect(pending.companyId).toBe("65b2a1f8c1234567890abcde");
    expect(h.navigate).toHaveBeenCalledWith("/recruiter-email-verification", {
      state: { email: "asha@acme.com", fromSignup: true },
    });
  });

  it("clears the selected id when the company field is edited", async () => {
    render(<RecruiterSignup />);
    const companyInput = screen.getByPlaceholderText("Enter Company Name");

    fireEvent.focus(companyInput);
    fireEvent.mouseDown(await screen.findByText("Acme Inc"));
    fireEvent.change(companyInput, { target: { value: "Acme" } });

    // Submitting with an unlisted company should not carry a directory id.
    fireEvent.change(screen.getByPlaceholderText("John"), {
      target: { value: "Asha" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Rao" },
    });
    fireEvent.change(screen.getByPlaceholderText("name@company.com"), {
      target: { value: "asha@newco.com" },
    });
    const passwords = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(passwords[0], { target: { value: "Strong@123" } });
    fireEvent.change(passwords[1], { target: { value: "Strong@123" } });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    await waitFor(() => expect(h.sendOtpHandler).toHaveBeenCalledTimes(1));
    const pending = JSON.parse(sessionStorage.getItem("pendingRecruiterSignup"));
    expect(pending.companyId).toBeNull();
  });
});

describe("RecruiterSignup company name and email validation", () => {
  const fillValidBaseFields = ({ company = "Amazon", email = "name@amazon.com" } = {}) => {
    fireEvent.change(screen.getByPlaceholderText("John"), {
      target: { value: "Asha" },
    });
    fireEvent.change(screen.getByPlaceholderText("Doe"), {
      target: { value: "Rao" },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter Company Name"), {
      target: { value: company },
    });
    fireEvent.change(screen.getByPlaceholderText("name@company.com"), {
      target: { value: email },
    });
    const passwords = screen.getAllByPlaceholderText("••••••••");
    fireEvent.change(passwords[0], { target: { value: "Strong@123" } });
    fireEvent.change(passwords[1], { target: { value: "Strong@123" } });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    h.getCompanyDirectory.mockResolvedValue({
      success: true,
      data: { data: { companies: [] } },
    });
    h.sendOtpHandler.mockResolvedValue({ success: true });
  });

  it("accepts valid alphabetic and alphanumeric company names", async () => {
    for (const company of ["Amazon", "Google123", "Acme & Co."]) {
      vi.clearAllMocks();
      const { unmount } = render(<RecruiterSignup />);
      fillValidBaseFields({ company, email: "name@amazon.com" });
      fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

      await waitFor(() => expect(h.sendOtpHandler).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("Please enter a valid company name.")).toBeNull();
      unmount();
    }
  });

  it("rejects numeric-only and empty company names and clears error when corrected", async () => {
    render(<RecruiterSignup />);
    fillValidBaseFields({ company: "12345", email: "name@amazon.com" });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    expect(await screen.findByText("Please enter a valid company name.")).toBeInTheDocument();
    expect(h.sendOtpHandler).not.toHaveBeenCalled();

    const companyInput = screen.getByPlaceholderText("Enter Company Name");
    fireEvent.change(companyInput, { target: { value: "" } });
    expect(
      await screen.findByText("Company / Organization name is required")
    ).toBeInTheDocument();

    fireEvent.change(companyInput, { target: { value: "Infosys" } });
    expect(screen.queryByText("Please enter a valid company name.")).toBeNull();
    expect(
      screen.queryByText("Company / Organization name is required")
    ).toBeNull();
  });

  it("accepts personal and corporate email domains including .org", async () => {
    for (const email of [
      "name@gmail.com",
      "name@yahoo.com",
      "name@outlook.com",
      "name@hotmail.com",
      "name@amazon.com",
      "name@google.com",
      "name@microsoft.com",
      "name@infosys.com",
      "employee@company.org",
    ]) {
      vi.clearAllMocks();
      const { unmount } = render(<RecruiterSignup />);
      fillValidBaseFields({ company: "Amazon", email });
      fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

      await waitFor(() => expect(h.sendOtpHandler).toHaveBeenCalledWith(email, "REGISTER"));
      expect(
        screen.queryByText("Please enter a valid email address (e.g. name@domain.com)")
      ).toBeNull();
      unmount();
    }
  });

  it("rejects numeric-only, malformed, and missing-domain emails", async () => {
    const invalidEmails = [
      "33333",
      "123456",
      "name@",
      "@company.com",
      "name@company",
      "name@company..com",
      "name@-company.com",
    ];

    render(<RecruiterSignup />);
    fillValidBaseFields({ company: "Amazon", email: invalidEmails[0] });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    expect(
      await screen.findByText("Please enter a valid email address (e.g. name@domain.com)")
    ).toBeInTheDocument();
    expect(h.sendOtpHandler).not.toHaveBeenCalled();

    const emailInput = screen.getByPlaceholderText("name@company.com");
    for (const invalidEmail of invalidEmails.slice(1)) {
      fireEvent.change(emailInput, { target: { value: invalidEmail } });
      expect(
        screen.getByText("Please enter a valid email address (e.g. name@domain.com)")
      ).toBeInTheDocument();
    }

    fireEvent.change(emailInput, { target: { value: "name@gmail.com" } });
    expect(
      screen.queryByText("Please enter a valid email address (e.g. name@domain.com)")
    ).toBeNull();
  });

  it("preserves default .com/.in restriction when allowAllTlds is not enabled", () => {
    expect(validateEmail("candidate@gmail.com", { maxLength: 100 })).toBe("");
    expect(validateEmail("employee@company.org", { maxLength: 100 })).toBe(
      "Email must end in .com or .in"
    );
    expect(
      validateEmail("employee@company.org", { allowAllTlds: true, maxLength: 100 })
    ).toBe("");
  });

  it("shows 'Email already exists' and stays on signup without asking for OTP when email is already registered", async () => {
    h.sendOtpHandler.mockResolvedValue({
      success: false,
      message: "Email already exists",
    });

    render(<RecruiterSignup />);
    fillValidBaseFields({ company: "Amazon", email: "Existing@Amazon.com" });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    await waitFor(() =>
      expect(h.sendOtpHandler).toHaveBeenCalledWith("existing@amazon.com", "REGISTER")
    );
    expect(await screen.findByText("Email already exists")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Email already exists");
    expect(h.navigate).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("pendingRecruiterSignup")).toBeNull();
  });
});
