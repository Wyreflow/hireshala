import { useNavigate, useLocation } from "react-router-dom";
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import { useEffect, useRef, useState } from "react";
import { Clock, ChevronLeft } from "lucide-react";
import toast from "react-hot-toast";

import OtpInputGroup from "../components/OtpInputGroup";
import RecruiterLeftHero from "../components/RecruiterLeftHero";
import { sendOtpHandler, verifyOtpHandler } from "../../../services/constants/constantServices";
import { clearFormPersistenceStorage } from "../../../utils/helper/storageHelper";
import { useOtp } from "../hooks/useOtp";


const OTP_LENGTH = 6;
const OTP_EXPIRY_SECONDS = 600;
const RESEND_COOLDOWN_SECONDS = 60;

export default function CandidateVerification() {
  const scheduleTimeout = useSafeTimeout();
  const navigate = useNavigate();
  const location = useLocation();

  const params = new URLSearchParams(location.search);
  const emailFromQuery = params.get("email") || "";
  const email = (location?.state?.email || emailFromQuery || "abc@gmail.com")
    .trim()
    .toLowerCase();

  const {
    otp,
    setOtp,
    inputRefs,
    otpExpiry,
    setOtpExpiry,
    resendCountdown,
    setResendCountdown,
    focusedIndex,
    setFocusedIndex,
    handleChange,
    handleKeyDown,
    handleResend: resetOtpState,
    formatTime,
  } = useOtp({
    length: OTP_LENGTH,
    initialExpiry: OTP_EXPIRY_SECONDS,
    initialResend: RESEND_COOLDOWN_SECONDS,
  });
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  // Track if initial OTP has been sent to prevent duplicate calls
  const otpSentRef = useRef(false);

  //important to right this
  useEffect(() => {
    const sendInitialOtp = async () => {
      // Prevent duplicate OTP sends
      if (otpSentRef.current || !email || email === "abc@gmail.com") return;

      // Check if coming from signup page
      const fromSignup = location?.state?.fromSignup;
      
      if (fromSignup) {
        // OTP already sent from signup page
        otpSentRef.current = true;
        return;
      }

      // Only send OTP if not coming from signup (e.g., user refreshed or came directly)
      otpSentRef.current = true;
      setIsSendingOtp(true);
      try {
        const response = await sendOtpHandler(email, "REGISTER");
        if (response.success) {
          toast.success("OTP sent to your email");
          setOtpExpiry(OTP_EXPIRY_SECONDS);
          setResendCountdown(RESEND_COOLDOWN_SECONDS);
        } else {
          toast.error(response.message || "Failed to send OTP");
        }
      } catch (err) {
        console.error("Send initial OTP error:", err);
        toast.error("An error occurred while sending OTP");
      } finally {
        setIsSendingOtp(false);
      }
    };

    void sendInitialOtp();
  }, [email, location?.state?.fromSignup, setOtpExpiry, setResendCountdown]);

  const handlePaste = (e) => {
    e.preventDefault();
    const paste = e.clipboardData.getData("text").trim().slice(0, OTP_LENGTH);
    if (!/^\d+$/.test(paste)) return;
    const arr = paste.split("");
    while (arr.length < OTP_LENGTH) arr.push("");
    setOtp(arr);
    const firstEmpty = arr.indexOf("");
    const focusIndex = firstEmpty === -1 ? OTP_LENGTH - 1 : firstEmpty;
    scheduleTimeout(() => inputRefs.current[focusIndex]?.focus(), 0);
  };

  const handleResend = async () => {
    if (resendCountdown > 0 || isSendingOtp) return;
    // alert("message")

    setIsSendingOtp(true);
    try {
      const response = await sendOtpHandler(email, "REGISTER");
      if (response.success) {
        toast.success(response.message || "OTP resent successfully");
        resetOtpState();
      } else {
        toast.error(response.message || "Failed to resend OTP");
      }
    } catch (err) {
      console.error("Resend OTP error:", err);
      toast.error("An error occurred while resending OTP");
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();

    if (isVerifyingOtp) return;

    const code = otp.join("");
    if (code.length !== OTP_LENGTH) {
      toast.error("Please enter the complete 6-digit OTP");
      return;
    }

    setIsVerifyingOtp(true);

    try {
      const response = await verifyOtpHandler(email, code, "REGISTER");
      
      if (response.success) {
        // Ensure onboarding drafts from any prior account do not bleed into the new profile
        clearFormPersistenceStorage();
        sessionStorage.removeItem('pendingCandidateSignup');
        toast.success("Email verified successfully! You can now login.");
        navigate("/candidate-login", { state: { email, verified: true } });
      } else {
        toast.error(response.message || "Invalid OTP. Please try again.");
      }
    } catch (err) {
      console.error("Verification error:", err);
      toast.error("An error occurred during verification. Please try again.");
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  return (
    <div
      className="flex min-h-dvh min-h-screen w-full flex-col overflow-x-hidden bg-[#004AC6] lg:h-screen lg:max-h-screen lg:flex-row lg:bg-white lg:overflow-hidden"
      style={{
        fontFamily:
          "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <RecruiterLeftHero variant="gradient" />

      <main className="-mt-6 relative z-10 flex w-full flex-1 items-center justify-center overflow-visible bg-white px-0 py-0 sm:-mt-8 lg:mt-0 lg:overflow-y-auto lg:px-12 lg:py-10">
        <div className="relative z-10 w-full max-w-[460px] space-y-3 rounded-t-[32px] border border-slate-100 bg-white p-6 text-center shadow-lg sm:rounded-t-[40px] sm:p-9 lg:rounded-none lg:border-none lg:bg-transparent lg:p-0 lg:shadow-none">
          <h1 className="text-2xl font-bold leading-tight text-[#101828] sm:text-[30px]">
            Verify Your Email
          </h1>

          <div className="mt-3 space-y-1">
            <p className="text-sm leading-relaxed text-[#667085] sm:text-base">
              We&rsquo;ve sent a 6-digit verification code to
            </p>
            <p className="text-sm font-semibold leading-relaxed tracking-wide text-[#101828] sm:text-base">
              {email}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#667085] sm:text-sm">
              Please enter the code below to continue.
            </p>
          </div>

          <form onSubmit={handleVerify} className="mt-8 space-y-6">
            <OtpInputGroup
              otp={otp}
              inputRefs={inputRefs}
              handleChange={handleChange}
              handleKeyDown={handleKeyDown}
              handlePaste={handlePaste}
              focusedIndex={focusedIndex}
              setFocusedIndex={setFocusedIndex}
              containerClassName="my-4 flex items-center justify-center gap-2 sm:gap-3"
              inputClassName="h-11 w-11 rounded-xl border-2 border-[#4B5563] bg-white text-center text-xl font-semibold text-[#101828] outline-none transition-colors focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20 sm:h-[52px] sm:w-[52px]"
              ariaPrefix="OTP digit"
            />

            <div className="mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-[#EEF4FF] text-xs font-medium text-[#155EEF] sm:text-sm">
              <Clock size={16} />
              <span>OTP expires in {formatTime(otpExpiry)}</span>
            </div>

            <button
              type="submit"
              disabled={otp.join("").length < OTP_LENGTH || isVerifyingOtp}
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#1A5CF0] to-[#0A36A9] text-base font-bold text-white shadow-md transition-all duration-200 hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isVerifyingOtp ? "Verifying..." : "Verify Email"}
            </button>
          </form>

          <div className="my-7 flex items-center gap-4">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-xs text-[#667085]">OR</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <div className="mt-6 flex flex-col items-center space-y-2">
            <p className="text-xs leading-relaxed text-[#667085] sm:text-sm">
              Resend available in{" "}
              <span className="font-semibold text-[#155EEF]">
                {resendCountdown > 0 ? `${resendCountdown} sec` : "0 sec"}
              </span>
            </p>
            <button
              type="button"
              onClick={handleResend}
              disabled={resendCountdown > 0 || isSendingOtp}
              className={`mt-2 h-10 rounded-full px-8 text-xs font-semibold shadow-sm transition-all sm:text-sm ${
                resendCountdown > 0 || isSendingOtp
                ? "cursor-not-allowed bg-gray-200 text-gray-400"
                : "bg-gradient-to-b from-[#1A5CF0] to-[#0A36A9] text-white hover:opacity-95 active:scale-[0.98]"
                }`}
            >
              {isSendingOtp ? "Sending..." : "Resend OTP"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate("/candidate-signup")}
            className="mt-6 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-[#667085] transition hover:text-[#155EEF]"
          >
            <ChevronLeft size={20} strokeWidth={2.5} />
            <span>Back to Sign Up</span>
          </button>
        </div>
      </main>
    </div>
  );
}
