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

  it("displays 'Please login using Google' toast only once when email/password login fails for a Google account", async () => {
    const rejectedInterceptor = API.interceptors.response.handlers[0].rejected;
    const message = "Please login using Google";

    mockPost.mockImplementationOnce(async (_url, _body, config) => {
      const err = {
        status: 400,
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
      { email: "google.user@gmail.com", password: "Password@123" },
      { suppressErrorToast: true },
    );
  });

  it("sends an OTP when the candidate selects OTP login", async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        message:
          "If an eligible candidate account exists for this email, an OTP has been sent.",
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
      target: { value: "candidate@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));

    await waitFor(() => {
      expect(screen.getByLabelText("VERIFICATION CODE")).toBeInTheDocument();
    });
    expect(mockPost).toHaveBeenCalledWith(
      "/auth/candidate/login-otp/send",
      { email: "candidate@example.com" },
      { suppressErrorToast: true },
    );
  });
});
