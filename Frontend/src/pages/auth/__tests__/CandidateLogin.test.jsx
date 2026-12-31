import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockPost = vi.fn();
const mockNavigate = vi.fn();

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("react-hot-toast", () => ({
  default: {
    success: (...args) => mockToastSuccess(...args),
    error: (...args) => mockToastError(...args),
  },
}));

vi.mock("@react-oauth/google", () => ({
  GoogleLogin: () => <div data-testid="google-login" />,
}));

vi.mock("../../../utils/api", async (importOriginal) => {
  const actual = await importOriginal();
  const client = actual.default;
  client.post = (...args) => mockPost(...args);
  return { default: client };
});

import CandidateLogin from "../CandidateLogin/CandidateLogin";
import API from "../../../utils/api";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

describe("CandidateLogin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPost.mockReset();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("displays 'Invalid email or password' toast only once when email/password login fails", async () => {
    const rejectedInterceptor = API.interceptors.response.handlers[0].rejected;
    const message = "Invalid email or password";

    mockPost.mockImplementationOnce(async (_url, _body, config) => {
      const err = {
        status: 401,
        config: { responseType: "json", ...config },
        response: { data: { message } },
      };
      await rejectedInterceptor(err);
    });

    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText("Enter Your Email"), {
      target: { value: "google.user@gmail.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter Your Password"), {
      target: { value: "Password@123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Log In" }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledTimes(1);
    });

    expect(mockToastError).toHaveBeenCalledWith(message);
    expect(mockPost).toHaveBeenCalledWith(
      "/auth/login",
      { email: "google.user@gmail.com", password: "Password@123", portal: "candidate" },
      { suppressErrorToast: true },
    );
  });

  it("selects Login with Password by default and keeps Google login visible in both modes", () => {
    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    const passwordTab = screen.getByRole("tab", { name: "Login with Password" });
    const otpTab = screen.getByRole("tab", { name: "Login with OTP" });
    expect(passwordTab).toHaveAttribute("aria-selected", "true");
    expect(otpTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByTestId("google-login")).toBeInTheDocument();

    fireEvent.click(otpTab);
    expect(otpTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Send OTP" })).toBeInTheDocument();
    expect(screen.getByTestId("google-login")).toBeInTheDocument();
  });

  it("completes Email OTP login flow, sends OTP, and supports Change Email", async () => {

    mockPost.mockResolvedValueOnce({
      data: {
        success: true,
        message: "If an eligible candidate account exists for this email, an OTP has been sent.",
      },
    });

    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Login with OTP" }));
    fireEvent.change(screen.getByPlaceholderText("Enter Your Email"), {
      target: { value: "Student@Example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        "/auth/candidate/login-otp/send",
        { email: "student@example.com" },
        { suppressErrorToast: true },
      );
    });

    expect(screen.getByLabelText("OTP digit 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Resend OTP in/i })).toBeDisabled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: /Your next career step starts here\./i }),
    ).toBeInTheDocument();

    // Change Email resets back to email entry step
    fireEvent.click(screen.getByRole("button", { name: "Change Email" }));
    expect(screen.getByRole("button", { name: "Send OTP" })).toBeInTheDocument();
  });

  it("verifies 6-digit OTP, initializes candidate session, redirects, and shows invalid OTP errors", async () => {
    const payload = btoa(JSON.stringify({ sub: "cand-2", role: "student" }));
    const jwt = `header.${payload}.signature`;

    mockPost
      .mockResolvedValueOnce({
        data: { success: true, message: "OTP sent" },
      })
      .mockRejectedValueOnce({
        response: { data: { message: "Invalid OTP" } },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            accessToken: jwt,
            profileCompletionPercentage: 85,
            user: {
              _id: "cand-2",
              email: "asha@example.com",
              firstName: "Asha",
              lastName: "Rao",
              role: "student",
              profileCompletionPercentage: 85,
            },
          },
        },
      });

    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Login with OTP" }));
    fireEvent.change(screen.getByPlaceholderText("Enter Your Email"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));

    await waitFor(() => {
      expect(screen.getByLabelText("OTP digit 1")).toBeInTheDocument();
    });

    const digits = ["1", "2", "3", "4", "5", "6"];
    digits.forEach((d, idx) => {
      fireEvent.change(screen.getByLabelText(`OTP digit ${idx + 1}`), {
        target: { value: d },
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Verify OTP & Login" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid OTP");
    });

    fireEvent.click(screen.getByRole("button", { name: "Verify OTP & Login" }));
    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        "/auth/candidate/login-otp/verify",
        { email: "asha@example.com", otp: "123456" },
        { suppressErrorToast: true },
      );
      expect(tokenStorage.getToken()).toBe(jwt);
      expect(mockNavigate).toHaveBeenCalledWith("/student/dashboard");
    });
  });

  it("renders the career hero content on desktop while displaying only the Hireshala logo in mobile hero view", () => {
    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    const logo = screen.getByAltText("Hireshala");
    expect(logo).toBeInTheDocument();

    const heading = screen.getByRole("heading", {
      name: /Your next career step starts here\./i,
    });
    expect(heading).toBeInTheDocument();
    expect(
      screen.getByText("Explore Exciting Career Opportunities"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Unlock Exclusive Premium Opportunities"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Get the Career Support You Need"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Jobs. Internships. Career Support."),
    ).toBeInTheDocument();

    expect(
      screen.queryByText(/Hire the right talent/i),
    ).not.toBeInTheDocument();

    // Mobile view hides hero copy, feature list, footer, and decorative rings while keeping full Hireshala logo lockup visible
    const heroContentWrapper = heading.parentElement;
    expect(heroContentWrapper).toHaveClass("hidden", "lg:block");
    expect(logo).toHaveClass("w-52", "sm:w-56", "max-w-full", "h-auto", "object-contain");
    expect(screen.getByText("Recruit. Connect. Grow.").parentElement).toHaveClass("flex");
    expect(screen.getByRole("heading", { name: "Welcome Candidate" })).toBeVisible();
  });

  it("displays the admin block reason when login returns a disabled account error with reason", async () => {
    const disabledMsg = "Your account has been disabled. Reason: Violated platform guidelines";
    mockPost.mockRejectedValueOnce({
      response: {
        status: 403,
        data: { message: disabledMsg },
      },
    });

    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText(/Enter your email/i), {
      target: { value: "blocked@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Enter your password/i), {
      target: { value: "Password@123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Log In/i }));

    await waitFor(() => {
      expect(screen.getByText(disabledMsg)).toBeInTheDocument();
      expect(mockToastError).toHaveBeenCalledWith(disabledMsg);
    });
  });

  it("blocks invalid/typo emails and surfaces unregistered-email rejection on Login with OTP", async () => {
    mockPost.mockRejectedValueOnce({
      response: {
        status: 404,
        data: { message: "Email is not registered" },
      },
    });

    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Login with OTP" }));

    fireEvent.change(screen.getByPlaceholderText("Enter Your Email"), {
      target: { value: "student@gmial.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));

    expect(await screen.findByText("Please enter a valid email address")).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText("Enter Your Email"), {
      target: { value: "missing@gmail.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));

    await waitFor(() => {
      expect(screen.getByText("Email is not registered")).toBeInTheDocument();
    });
    expect(screen.queryByLabelText("OTP digit 1")).not.toBeInTheDocument();
  });

  it("shows the unregistered signup prompt alert when password login rejects an unverified email", async () => {
    const rejectedInterceptor = API.interceptors.response.handlers[0].rejected;
    const expectedMsg =
      "This email address is not registered with Hireshala. Please sign up to create your account.";

    mockPost.mockImplementationOnce(async (_url, _body, config) => {
      const err = {
        status: 403,
        config: { responseType: "json", ...config },
        response: { data: { message: "Please verify your email first" } },
      };
      await rejectedInterceptor(err);
    });

    render(
      <MemoryRouter>
        <CandidateLogin />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText("Enter Your Email"), {
      target: { value: "wyreflowgroup@gmail.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter Your Password"), {
      target: { value: "Password@123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Log In" }));

    await waitFor(() => {
      expect(screen.getByText(expectedMsg)).toBeInTheDocument();
      expect(mockToastError).toHaveBeenCalledWith(expectedMsg);
    });
  });
});
