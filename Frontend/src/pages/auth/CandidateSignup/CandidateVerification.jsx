import { useNavigate, useLocation } from "react-router-dom";
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import { useEffect, useRef, useState } from "react";
import { Clock, ChevronLeft } from "lucide-react";
import toast from "react-hot-toast";

import { CandidateAuthLayout } from "../components/AuthSplitLayout";
import { sendOtpHandler, verifyOtpHandler } from "../../../services/constants/constantServices";
import { clearFormPersistenceStorage } from "../../../utils/helper/storageHelper";
import { useOtp } from "../hooks/useOtp";


const OTP_LENGTH = 6;
const OTP_EXPIRY_SECONDS = 600;
const RESEND_COOLDOWN_SECONDS = 60;
const OTP_POSITION_KEYS = Array.from({ length: OTP_LENGTH }, (_, i) => `position-${i}`);

function OtpInput({
  inputRef,
  value,
  onChange,
  onKeyDown,
  onFocus,
  onBlur,
  isFocused,
}) {
  return (
    <input
      ref={inputRef}
      value={value}
      onChange={onChange}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      maxLength={1}
      inputMode="numeric"
      aria-label="OTP digit"
      className={`h-11 w-11 sm:h-[52px] sm:w-[50px] rounded-[10px] border-2 bg-white text-center text-xl font-bold outline-none transition-all duration-150 ${isFocused
        ? "border-[#4B5563] shadow-[0_6px_20px_rgba(21,94,239,0.08)]"
        : "border-slate-900/20"
        }`}
    />
  );
}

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
    <CandidateAuthLayout
      onBack={() => navigate("/candidate-signup")}
    >
      <div className="text-center">
        <h2 className="mb-2 text-[25px] font-bold text-slate-900 sm:text-[28px]">
          Verify Your Email
        </h2>
        <p className="mb-2 text-sm text-slate-500">
          We&rsquo;ve sent a 6-digit verification code to
        </p>
        <p className="mb-2 font-semibold text-slate-900">{email}</p>
        <p className="mb-3 text-sm text-slate-500">
          Please enter the code below to continue.
        </p>

        <form onSubmit={handleVerify} className="flex flex-col items-center">
          <div
            className="my-4 flex justify-center gap-2 sm:gap-3"
            onPaste={handlePaste}
          >
            {otp.map((digit, idx) => (
              <OtpInput
                key={OTP_POSITION_KEYS[idx]}
                inputRef={(el) => (inputRefs.current[idx] = el)}
                value={digit}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onFocus={() => setFocusedIndex(idx)}
                onBlur={() => setFocusedIndex(-1)}
                isFocused={focusedIndex === idx}
              />
            ))}
          </div>

          <div className="mx-auto mb-2 mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#EEF4FF] px-4 py-3 font-semibold text-[#155EEF]">
            <Clock size={16} />
            <span>OTP expires in {formatTime(otpExpiry)}</span>
          </div>

          <button
            type="submit"
            disabled={isVerifyingOtp}
            className="mx-auto mt-4 h-[52px] w-full rounded-xl bg-[linear-gradient(135deg,#155EEF_0%,#001C55_100%)] text-base font-bold text-white shadow-[0_8px_24px_rgba(3,61,255,0.16)] transition-transform duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isVerifyingOtp ? "Verifying..." : "Verify Email"}
          </button>
        </form>

        <div className="mx-auto mb-2 mt-6 flex items-center gap-3.5">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[13px] text-slate-500">OR</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <p className="text-right text-[13px] text-slate-500">
          Didn&rsquo;t receive the email?
        </p>

        <div className="mt-3 flex flex-col items-center gap-2.5">
          <p className="text-[13px] text-slate-500">
            Resend available in{" "}
            <span className="font-bold text-[#1a5cf0]">
              {resendCountdown > 0 ? `${resendCountdown} sec` : "0 sec"}
            </span>
          </p>
          <button
            type="button"
            onClick={handleResend}
            disabled={resendCountdown > 0 || isSendingOtp}
            className={`h-9 rounded-full px-6 text-sm font-bold text-white transition-opacity duration-150 ${resendCountdown > 0 || isSendingOtp
              ? "cursor-not-allowed bg-[#1a5cf0]/50"
              : "bg-[#1a5cf0] hover:opacity-90"
              }`}
          >
            {isSendingOtp ? "Sending..." : "Resend"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate("/candidate-signup")}
          className="mx-auto mt-5 flex items-center gap-2 text-sm text-slate-500"
        >
          <ChevronLeft size={16} />
          <span>Back to Sign Up</span>
        </button>
      </div>
    </CandidateAuthLayout>
  );
}
