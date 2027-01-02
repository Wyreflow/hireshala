import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import RecruiterEmailVerification from "../RecruiterEmailVerification/RecruiterEmailVerification";

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  verifyOtpHandler: vi.fn(),
  sendOtpHandler: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => h.navigate,
  useLocation: () => ({ state: { email: "asha@acme.com", fromSignup: true } }),
  Link: ({ children }) => <a>{children}</a>,
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../services/recruiter/recruiter-auth", () => ({
  verifyOtpHandler: h.verifyOtpHandler,
  sendOtpHandler: h.sendOtpHandler,
  recruiterSignup: vi.fn(),
}));

vi.mock("../../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getRecruiterSignupInfo: vi.fn(),
    clearRecruiterSignupInfo: vi.fn(),
  },
}));

vi.mock("../hooks/useOtp", () => ({
  useOtp: () => ({
    otp: ["1", "2", "3", "4", "5", "6"],
    inputRefs: { current: [] },
    otpExpiry: 300,
    resendCountdown: 60,
    focusedIndex: -1,
    setFocusedIndex: vi.fn(),
    handleChange: vi.fn(),
    handleKeyDown: vi.fn(),
    handlePaste: vi.fn(),
    handleResend: vi.fn(),
    formatTime: (s) => `${s}`,
  }),
}));

describe("RecruiterEmailVerification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    h.verifyOtpHandler.mockResolvedValue({ success: true });
  });

  it("verifies OTP without sessionStorage signup payload and redirects to recruiter login", async () => {
    render(<RecruiterEmailVerification />);
    fireEvent.click(screen.getByRole("button", { name: "Verify Email" }));

    await waitFor(() =>
      expect(h.navigate).toHaveBeenCalledWith("/recruiter-login", {
        state: {
          email: "asha@acme.com",
          verified: true,
          message: "Your account has been verified. Please login to continue.",
        },
      })
    );
  });
});
