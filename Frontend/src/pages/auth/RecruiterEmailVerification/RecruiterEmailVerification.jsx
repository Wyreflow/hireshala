import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";

import OtpInputGroup from "../components/OtpInputGroup";
import RecruiterLeftHero from "../components/RecruiterLeftHero";
import { useOtp } from "../hooks/useOtp";
import { setAuthMeta } from "../utils/authValidators";
import { isValidEmailSyntax } from "../../../utils/helper/validation";
import {
  sendOtpHandler,
  verifyOtpHandler,
} from "../../../services/recruiter/recruiter-auth";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

import { Clock, ChevronLeft } from "lucide-react";

const OTP_LENGTH = 6;
const OTP_EXPIRY_SECONDS = 5 * 60;
const RESEND_SECONDS = 60;

export default function RecruiterEmailVerification() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  // Get email from location state or tokenStorage
  const email = (
    location.state?.email ||
    tokenStorage.getRecruiterSignupInfo?.()?.email ||
    ""
  )
    .trim()
    .toLowerCase();

  const {
    otp,
    inputRefs,
    otpExpiry,
    resendCountdown,
    focusedIndex,
    setFocusedIndex,
    handleChange,
    handleKeyDown,
    handlePaste,
    handleResend: resetOtpUI,
    formatTime,
  } = useOtp({
    length: OTP_LENGTH,
    initialExpiry: OTP_EXPIRY_SECONDS,
    initialResend: RESEND_SECONDS,
  });

  // Custom resend handler that calls the API
  const handleResend = async () => {
    if (resendCountdown > 0 || isResending) return;
    if (!isValidEmailSyntax(email, { maxLength: 100 })) {
      toast.error("Please provide a valid email address.");
      return;
    }

    setIsResending(true);
    try {
      const result = await sendOtpHandler(email, "REGISTER");

      if (result.success) {
        toast.success("Verification code sent successfully!");
        resetOtpUI(); // Reset the UI state (clear inputs, reset timers)
      } else {
        console.error(
          "❌ [EMAIL VERIFICATION] Failed to resend OTP:",
          result.message,
        );
        toast.error(result.message || "Failed to resend code");
      }
    } catch (error) {
      console.error("❌ [EMAIL VERIFICATION] Error resending OTP:", error);
      toast.error("Failed to resend code. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  useEffect(() => {
    setAuthMeta({
      title: "Recruiter Email Verification | Hireshala",
      description: "Verify your recruiter corporate email address.",
    });

    // OTP is now sent from the signup page, so we don't need to send it again
    // unless this page is accessed directly (e.g., via resend flow)
    const fromSignup = location.state?.fromSignup;
    
    if (!fromSignup && isValidEmailSyntax(email, { maxLength: 100 })) {
      // Only send OTP if not coming from signup (e.g., user refreshed page or came directly)
      const sendInitialOtp = async () => {
        const result = await sendOtpHandler(email, "REGISTER");
        if (result.success) {
          toast.success("Verification code sent to your email");
        } else {
          console.error(
            "❌ [EMAIL VERIFICATION] Failed to send initial OTP:",
            result.message,
          );
          toast.error(result.message || "Failed to send verification code");
        }
      };

      void sendInitialOtp();
    }
  }, [email, location.state?.fromSignup]);

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (otp.join("").length < OTP_LENGTH) return;

    setIsVerifying(true);

    try {
      const otpCode = otp.join("");
      const result = await verifyOtpHandler(email, otpCode, "REGISTER");

      if (result.success) {
        sessionStorage.removeItem('pendingRecruiterSignup');
        tokenStorage.clearRecruiterSignupInfo?.();

        navigate("/recruiter-login", {
          state: {
            email,
            verified: true,
            message: "Your account has been verified. Please login to continue.",
          },
        });
      } else {
        console.error(
          "❌ [EMAIL VERIFICATION] OTP verification failed:",
          result.message,
        );
        toast.error(result.message || "Invalid verification code");
      }
    } catch (error) {
      console.error(
        "❌ [EMAIL VERIFICATION] Error during verification:",
        error,
      );
      toast.error("Failed to verify code. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      className="flex min-h-dvh min-h-screen w-full flex-col overflow-x-hidden bg-[#004AC6] lg:h-screen lg:max-h-screen lg:flex-row lg:bg-white lg:overflow-hidden"
      style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
    >
      <RecruiterLeftHero variant="gradient" />

      <main className="-mt-6 relative z-10 flex w-full flex-1 items-center justify-center overflow-visible bg-white px-0 py-0 sm:-mt-8 lg:mt-0 lg:overflow-y-auto lg:px-12 lg:py-10">
        <div className="relative z-10 w-full max-w-[460px] space-y-3 rounded-t-[32px] border border-slate-100 bg-white p-6 text-center shadow-lg sm:rounded-t-[40px] sm:p-9 lg:rounded-none lg:border-none lg:bg-transparent lg:p-0 lg:shadow-none">
          <h1 className="text-2xl sm:text-[30px] font-bold text-[#101828] leading-tight">
            Verify Your Email
          </h1>

          <div className="space-y-1 mt-3">
            <p className="text-[#667085] text-sm sm:text-base leading-relaxed">
              We've sent a 6-digit verification code to
            </p>
            <p className="text-[#101828] text-sm sm:text-base font-semibold leading-relaxed tracking-wide">
              {email}
            </p>
            <p className="text-[#667085] text-xs sm:text-sm leading-relaxed mt-1">
              Please enter the code below to continue.
            </p>
          </div>

          <form onSubmit={handleVerifySubmit} className="mt-8 space-y-6">
            <OtpInputGroup
              otp={otp}
              inputRefs={inputRefs}
              handleChange={handleChange}
              handleKeyDown={handleKeyDown}
              handlePaste={handlePaste}
              focusedIndex={focusedIndex}
              setFocusedIndex={setFocusedIndex}
              containerClassName="flex items-center justify-center gap-2 sm:gap-3 my-4"
              inputClassName="w-11 h-11 sm:w-13 sm:h-13 rounded-xl border-2 border-[#4B5563] bg-white text-center text-xl font-semibold text-[#101828] outline-none transition-colors focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
              ariaPrefix="Digit"
            />

            <div className="mt-6 flex items-center justify-center gap-2 h-12 rounded-xl bg-[#EEF4FF] text-[#155EEF] text-xs sm:text-sm font-medium">
              <Clock size={18} />
              <span>OTP expires in {formatTime(otpExpiry)}</span>
            </div>

            <button
              type="submit"
              disabled={otp.join("").length < OTP_LENGTH || isVerifying}
              className="mt-6 w-full h-12 rounded-xl bg-gradient-to-b from-[#1A5CF0] to-[#0A36A9] text-white font-bold text-base flex items-center justify-center gap-2 shadow-md hover:opacity-95 active:scale-[0.99] disabled:opacity-50 transition-all duration-200 cursor-pointer"
            >
              {isVerifying ? "Verifying..." : "Verify Email"}
            </button>
          </form>

          <div className="flex items-center gap-4 my-7">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-xs text-[#667085]">OR</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <div className="mt-6 flex flex-col items-center space-y-2">
            <p className="text-xs sm:text-sm text-[#667085] leading-relaxed">
              Resend available in{" "}
              <span className="text-[#155EEF] font-semibold">
                {resendCountdown > 0 ? `${resendCountdown} sec` : "0 sec"}
              </span>
            </p>

            <button
              type="button"
              onClick={handleResend}
              disabled={resendCountdown > 0 || isResending}
              className={`mt-2 h-10 px-8 rounded-full text-xs sm:text-sm font-semibold shadow-sm transition-all cursor-pointer ${
                resendCountdown > 0 || isResending
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-gradient-to-b from-[#1A5CF0] to-[#0A36A9] text-white hover:opacity-95 active:scale-[0.98]"
              }`}
            >
              {isResending ? "Sending..." : "Resend OTP"}
            </button>
          </div>

          <div className="pt-6 flex justify-center">
            <Link
              to="/recruiter-signup"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#667085] hover:text-[#155EEF] transition"
            >
              <ChevronLeft size={20} strokeWidth={2.5} />
              <span>Back to Sign Up</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
