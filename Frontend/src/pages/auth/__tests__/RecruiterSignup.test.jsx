import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import RecruiterSignup from "../RecruiterSignup/RecruiterSignup";
import { validateEmail } from "../utils/authValidators";

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  getCompanyDirectory: vi.fn(),
  recruiterSignup: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => h.navigate,
  Link: ({ children }) => <a>{children}</a>,
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../services/recruiter/recruiter-auth", () => ({
  getCompanyDirectory: h.getCompanyDirectory,
  sendOtpHandler: vi.fn(),
  recruiterSignup: h.recruiterSignup,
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

const fillBaseFields = ({ company, email = "name@amazon.com" } = {}) => {
  fireEvent.change(screen.getByPlaceholderText("John"), {
    target: { value: "Asha" },
  });
  fireEvent.change(screen.getByPlaceholderText("Doe"), {
    target: { value: "Rao" },
  });
  if (company !== undefined) {
    fireEvent.change(screen.getByPlaceholderText("Enter Company Name"), {
      target: { value: company },
    });
  }
  fireEvent.change(screen.getByPlaceholderText("name@company.com"), {
    target: { value: email },
  });
  const passwords = screen.getAllByPlaceholderText("••••••••");
  fireEvent.change(passwords[0], { target: { value: "Strong@123" } });
  fireEvent.change(passwords[1], { target: { value: "Strong@123" } });
};

const setupSignupTest = (companies = []) => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  h.getCompanyDirectory.mockResolvedValue({
    success: true,
    data: { data: { companies } },
  });
  h.recruiterSignup.mockResolvedValue({ success: true });
};

const assertSignupSubmitted = async (expectedPayload) => {
  await waitFor(() => expect(h.recruiterSignup).toHaveBeenCalledTimes(1));
  expect(h.recruiterSignup).toHaveBeenCalledWith(
    expect.objectContaining(expectedPayload)
  );
  expect(sessionStorage.getItem("pendingRecruiterSignup")).toBeNull();
};

describe("RecruiterSignup company selection", () => {
  beforeEach(() => {
    setupSignupTest([
      {
        _id: "65b2a1f8c1234567890abcde",
        organizationName: "Acme Inc",
        companyType: "Private",
      },
    ]);
  });

  it("submits the selected directory company id directly and never stores passwords in sessionStorage", async () => {
    render(<RecruiterSignup />);

    const companyInput = screen.getByPlaceholderText("Enter Company Name");
    fireEvent.focus(companyInput);
    fireEvent.mouseDown(await screen.findByText("Acme Inc"));

    expect(companyInput.value).toBe("Acme Inc");
    expect(h.getCompanyDirectory).toHaveBeenCalledWith({ search: "", limit: 20 });

    fillBaseFields({ email: "asha@acme.com" });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    await assertSignupSubmitted({
      companyId: "65b2a1f8c1234567890abcde",
      email: "asha@acme.com",
    });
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
    fillBaseFields({ email: "asha@newco.com" });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    await assertSignupSubmitted({
      companyId: null,
      email: "asha@newco.com",
    });
  });
});

describe("RecruiterSignup company name and email validation", () => {
  beforeEach(() => {
    setupSignupTest();
  });

  it("accepts valid alphabetic and alphanumeric company names", async () => {
    for (const company of ["Amazon", "Google123", "Acme & Co."]) {
      vi.clearAllMocks();
      const { unmount } = render(<RecruiterSignup />);
      fillBaseFields({ company, email: "name@amazon.com" });
      fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

      await waitFor(() => expect(h.recruiterSignup).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("Please enter a valid company name.")).toBeNull();
      unmount();
    }
  });

  it("rejects numeric-only and empty company names and clears error when corrected", async () => {
    render(<RecruiterSignup />);
    fillBaseFields({ company: "12345", email: "name@amazon.com" });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    expect(await screen.findByText("Please enter a valid company name.")).toBeInTheDocument();
    expect(h.recruiterSignup).not.toHaveBeenCalled();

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
      fillBaseFields({ company: "Amazon", email });
      fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

      await waitFor(() =>
        expect(h.recruiterSignup).toHaveBeenCalledWith(
          expect.objectContaining({ email })
        )
      );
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
    fillBaseFields({ company: "Amazon", email: invalidEmails[0] });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    expect(
      await screen.findByText("Please enter a valid email address (e.g. name@domain.com)")
    ).toBeInTheDocument();
    expect(h.recruiterSignup).not.toHaveBeenCalled();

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

  it("shows 'Email already exists' and stays on signup without navigating when email is already registered", async () => {
    h.recruiterSignup.mockResolvedValue({
      success: false,
      message: "Email already exists",
    });

    render(<RecruiterSignup />);
    fillBaseFields({ company: "Amazon", email: "Existing@Amazon.com" });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    await waitFor(() =>
      expect(h.recruiterSignup).toHaveBeenCalledWith(
        expect.objectContaining({ email: "existing@amazon.com" })
      )
    );
    expect(await screen.findByText("Email already exists")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Email already exists");
    expect(h.navigate).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("pendingRecruiterSignup")).toBeNull();
  });

  it("displays exact backend field validation messages instead of generic Validation Error", async () => {
    h.recruiterSignup.mockResolvedValue({
      success: false,
      message: "Validation Error",
      fieldErrors: [
        { field: "companyName", message: "Please enter a valid company name." },
      ],
    });

    render(<RecruiterSignup />);
    fillBaseFields({ company: "Acme", email: "asha@acme.com" });
    fireEvent.click(screen.getByRole("button", { name: "SignUp" }));

    expect(
      await screen.findByText("Please enter a valid company name.")
    ).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Please enter a valid company name.");
    expect(h.navigate).not.toHaveBeenCalled();
  });
});
