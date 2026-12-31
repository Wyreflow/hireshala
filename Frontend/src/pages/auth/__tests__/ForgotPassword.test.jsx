import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();

vi.mock("react-hot-toast", () => ({
  default: {
    success: (...args) => mockToastSuccess(...args),
    error: (...args) => mockToastError(...args),
  },
}));

vi.mock("../../../utils/api", async (importOriginal) => {
  const actual = await importOriginal();
  const client = actual.default;
  client.post = (...args) => mockPost(...args);
  client.patch = (...args) => mockPatch(...args);
  return { default: client };
});

import ForgotPassword from "../ForgotPassword/ForgotPassword";
import API from "../../../utils/api";
import UpdatePassword from "../UpdatePassword/UpdatePassword";

const rejectPostThroughInterceptor = (serverError) => async (_url, _body, config) => {
  const rejectedInterceptor = API.interceptors.response.handlers[0].rejected;
  await rejectedInterceptor({
    ...serverError,
    config: { ...serverError.config, ...config },
  });
};

describe("ForgotPassword Google Sign-In & single error display", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the disabled-account message inline when forgot-password is rejected", async () => {
    const rejectedInterceptor = API.interceptors.response.handlers[0].rejected;
    const serverError = {
      status: 403,
      config: { responseType: "json", suppressErrorToast: true },
      response: {
        data: {
          message: "Your account has been disabled. Please contact support.",
        },
      },
    };

    mockPost.mockImplementation(async (_url, _body, config) => {
      const err = { ...serverError, config: { ...serverError.config, ...config } };
      await rejectedInterceptor(err);
    });

    render(<ForgotPassword onClose={vi.fn()} />);

    fireEvent.change(
      screen.getByPlaceholderText("Enter your registered email address"),
      { target: { value: "blocked@example.com" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send Otp" }));

    await waitFor(() => {
      expect(
        screen.getByText(
          "Your account has been disabled. Please contact support.",
        ),
      ).toBeInTheDocument();
    });

    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("displays a clear Google Sign-In explanation only once when forgot-password fails", async () => {
    const serverError = {
      status: 400,
      config: { responseType: "json", suppressErrorToast: true },
      response: {
        data: {
          message: "Password reset is not available for Google accounts",
          code: "GOOGLE_AUTH_USER",
        },
      },
    };

    mockPost.mockImplementation(rejectPostThroughInterceptor(serverError));

    render(<ForgotPassword onClose={vi.fn()} />);

    fireEvent.change(
      screen.getByPlaceholderText("Enter your registered email address"),
      { target: { value: "google.user@gmail.com" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send Otp" }));

    await waitFor(() => {
      expect(
        screen.getAllByText(
          "Password reset is not available for Google accounts. Please log in using Continue with Google.",
        ),
      ).toHaveLength(1);
    });

    // Global interceptor toast was suppressed and inline error was not duplicated as a toast
    expect(mockToastError).not.toHaveBeenCalled();
    expect(mockPost).toHaveBeenCalledWith(
      "/auth/forgot-password",
      { email: "google.user@gmail.com" },
      { suppressErrorToast: true },
    );
  });

  it("calls toast.error only once when verify-reset-otp fails", async () => {
    mockPost.mockResolvedValueOnce({
      data: { message: "OTP sent successfully" },
    });

    mockPost.mockImplementationOnce(
      rejectPostThroughInterceptor({
        status: 400,
        config: { responseType: "json" },
        response: {
          data: { message: "Invalid OTP" },
        },
      }),
    );

    render(<ForgotPassword onClose={vi.fn()} />);

    fireEvent.change(
      screen.getByPlaceholderText("Enter your registered email address"),
      { target: { value: "candidate@example.com" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send Otp" }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledTimes(1);
    });

    for (let i = 0; i < 6; i += 1) {
      fireEvent.change(document.getElementById(`otp-${i}`), {
        target: { value: String(i + 1) },
      });
    }

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledTimes(1);
    });
    expect(mockToastError).toHaveBeenCalledWith("Invalid OTP", {
      id: "forgot-password-error",
    });
  });

  it("renders a single clear explanation when UpdatePassword is opened for a Google account", () => {
    const onClose = vi.fn();
    render(
      <UpdatePassword
        isOpen={true}
        isGoogleAccount={true}
        onClose={onClose}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByText("PASSWORD MANAGED BY GOOGLE")).toBeInTheDocument();
    expect(
      screen.getByText(/this account uses Google Sign-In and does not have a local password/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "CLOSE" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("forwards portal context and shows inline error without closing when previous password is reused", async () => {
    const samePasswordMsg =
      "New password cannot be the same as the previous password";

    mockPost
      .mockResolvedValueOnce({ data: { message: "OTP sent successfully" } })
      .mockResolvedValueOnce({ data: { message: "Email verified successfully" } })
      .mockImplementationOnce(
        rejectPostThroughInterceptor({
          status: 400,
          config: { responseType: "json" },
          response: {
            data: {
              message: samePasswordMsg,
              code: "SAME_AS_PREVIOUS_PASSWORD",
            },
          },
        }),
      )
      .mockResolvedValueOnce({ data: { message: "Password reset successfully" } });

    const onClose = vi.fn();
    render(<ForgotPassword portal="candidate" onClose={onClose} />);

    fireEvent.change(
      screen.getByPlaceholderText("Enter your registered email address"),
      { target: { value: "recruiter@company.com" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send Otp" }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenNthCalledWith(
        1,
        "/auth/forgot-password",
        { email: "recruiter@company.com", portal: "candidate" },
        { suppressErrorToast: true },
      );
    });

    for (let i = 0; i < 6; i += 1) {
      fireEvent.change(document.getElementById(`otp-${i}`), {
        target: { value: String(i + 1) },
      });
    }

    await waitFor(() => {
      expect(mockPost).toHaveBeenNthCalledWith(
        2,
        "/auth/verify-reset-otp",
        { email: "recruiter@company.com", otp: "123456", portal: "candidate" },
        { suppressErrorToast: true },
      );
      expect(screen.getByRole("button", { name: "Verified ✓" })).toBeInTheDocument();
    });

    fireEvent.change(document.getElementById("new-password"), {
      target: { value: "Existing@123" },
    });
    fireEvent.change(document.getElementById("confirm-password"), {
      target: { value: "Existing@123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Password" }));

    await waitFor(() => {
      expect(screen.getByText(samePasswordMsg)).toBeInTheDocument();
    });

    expect(mockPost).toHaveBeenNthCalledWith(
      3,
      "/auth/reset-password",
      {
        email: "recruiter@company.com",
        newPassword: "Existing@123",
        confirmPassword: "Existing@123",
        portal: "candidate",
      },
      { suppressErrorToast: true },
    );
    expect(mockToastSuccess).not.toHaveBeenCalledWith("Password reset successfully");
    expect(mockToastError).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // Editing password clears inline error and allows retrying with a new password
    fireEvent.change(document.getElementById("new-password"), {
      target: { value: "BrandNew@456" },
    });
    expect(screen.queryByText(samePasswordMsg)).not.toBeInTheDocument();

    fireEvent.change(document.getElementById("confirm-password"), {
      target: { value: "BrandNew@456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Password" }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("allows a Google-authenticated candidate to create a password via email OTP in ForgotPassword", async () => {
    mockPost
      .mockResolvedValueOnce({ data: { message: "Password reset OTP sent successfully" } })
      .mockResolvedValueOnce({ data: { message: "OTP verified successfully" } })
      .mockResolvedValueOnce({ data: { message: "Password reset successfully" } });

    const onClose = vi.fn();
    render(<ForgotPassword portal="candidate" onClose={onClose} />);

    fireEvent.change(
      screen.getByPlaceholderText("Enter your registered email address"),
      { target: { value: "google.candidate@gmail.com" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send Otp" }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenNthCalledWith(
        1,
        "/auth/forgot-password",
        { email: "google.candidate@gmail.com", portal: "candidate" },
        { suppressErrorToast: true },
      );
    });

    for (let i = 0; i < 6; i += 1) {
      fireEvent.change(document.getElementById(`otp-${i}`), {
        target: { value: String(i + 1) },
      });
    }

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Verified ✓" })).toBeInTheDocument();
    });

    fireEvent.change(document.getElementById("new-password"), {
      target: { value: "GooglePass@123" },
    });
    fireEvent.change(document.getElementById("confirm-password"), {
      target: { value: "GooglePass@123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Password" }));

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalledWith("Password reset successfully");
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("blocks invalid, typo, or reserved-domain emails before calling forgot-password API", async () => {
    render(<ForgotPassword portal="recruiter" onClose={vi.fn()} />);

    for (const invalidEmail of ["user@gmial.com", "user@bad..com", "user@test.invalid"]) {
      fireEvent.change(
        screen.getByPlaceholderText("Enter your registered email address"),
        { target: { value: invalidEmail } },
      );
      fireEvent.click(screen.getByRole("button", { name: "Send Otp" }));

      expect(await screen.findByText("Please enter a valid email address")).toBeInTheDocument();
    }
    expect(mockPost).not.toHaveBeenCalled();
  });
});
