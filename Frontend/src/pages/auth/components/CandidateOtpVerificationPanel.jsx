import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, ChevronLeft } from "lucide-react";
import toast from "react-hot-toast";

import OtpInputGroup from "./OtpInputGroup";
import { useOtp } from "../hooks/useOtp";
import {
  sendOtpHandler,
  verifyOtpHandler,
} from "../../../services/constants/constantServices";
import { isValidEmailSyntax } from "../../../utils/helper/validation";
import { clearFormPersistenceStorage } from "../../../utils/helper/storageHelper";

const OTP_LENGTH = 6;
const OTP_EXPIRY_SECONDS = 600;
const RESEND_COOLDOWN_SECONDS = 60;
const OTP_INPUT_CLASS =
  "h-11 w-11 sm:h-[52px] sm:w-[50px] rounded-[10px] border-2 border-slate-900/20 bg-white text-center text-xl font-bold outline-none transition-all duration-150 focus:border-[#4B5563] focus:shadow-[0_6px_20px_rgba(21,94,239,0.08)]";

export default function CandidateOtpVerificationPanel({
  email,
  sendOnMount = false,
  onBack,
  onVerified,
}) {
  const navigate = useNavigate();
  const normalizedEmail = (email || "").trim().toLowerCase();

  const {
    otp,
    inputRefs,
    otpExpiry,
    setOtpExpiry,
    resendCountdown,
    setResendCountdown,
    focusedIndex,
    setFocusedIndex,
    handleChange,
    handleKeyDown,
    handlePaste,
    handleResend: resetOtpState,
    formatTime,
  } = useOtp({
    length: OTP_LENGTH,
    initialExpiry: OTP_EXPIRY_SECONDS,
    initialResend: RESEND_COOLDOWN_SECONDS,
  });

  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const otpSentRef = useRef(false);

  useEffect(() => {
    if (
      !sendOnMount ||
      otpSentRef.current ||
      !isValidEmailSyntax(normalizedEmail, { maxLength: 100 }) ||
      normalizedEmail === "abc@gmail.com"
    ) {
      return;
    }

    otpSentRef.current = true;
    const sendInitialOtp = async () => {
      setIsSendingOtp(true);
      try {
        const response = await sendOtpHandler(normalizedEmail, "REGISTER");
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
  }, [normalizedEmail, sendOnMount, setOtpExpiry, setResendCountdown]);

  const handleResend = async () => {
    if (resendCountdown > 0 || isSendingOtp) return;
    if (
      !isValidEmailSyntax(normalizedEmail, { maxLength: 100 }) ||
      normalizedEmail === "abc@gmail.com"
    ) {
      toast.error("Please provide a valid email address.");
      return;
    }

    setIsSendingOtp(true);
    try {
      const response = await sendOtpHandler(normalizedEmail, "REGISTER");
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
      const response = await verifyOtpHandler(normalizedEmail, code, "REGISTER");
      if (response.success) {
        // Ensure onboarding drafts from any prior account do not bleed into the new profile
        clearFormPersistenceStorage();
        sessionStorage.removeItem("pendingCandidateSignup");
        if (onVerified) {
          onVerified(normalizedEmail);
        } else {
          navigate("/candidate-login", {
            state: { email: normalizedEmail, verified: true },
          });
        }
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
    <div className="text-center">
      <h2 className="mb-2 text-[25px] font-bold text-slate-900 sm:text-[28px]">
        Verify Your Email
      </h2>
      <p className="mb-2 text-sm text-slate-500">
        We&rsquo;ve sent a 6-digit verification code to
      </p>
      <p className="mb-2 font-semibold text-slate-900">{normalizedEmail}</p>
      <p className="mb-3 text-sm text-slate-500">
        Please enter the code below to continue.
      </p>

      <form onSubmit={handleVerify} className="flex flex-col items-center">
        <div className="my-4">
          <OtpInputGroup
            otp={otp}
            inputRefs={inputRefs}
            handleChange={handleChange}
            handleKeyDown={handleKeyDown}
            handlePaste={handlePaste}
            focusedIndex={focusedIndex}
            setFocusedIndex={setFocusedIndex}
            disabled={isVerifyingOtp}
            inputClassName={OTP_INPUT_CLASS}
            containerClassName="flex justify-center gap-2 sm:gap-3"
          />
        </div>

        <div className="mx-auto mb-2 mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#EEF4FF] px-4 py-3 font-semibold text-[#155EEF]">
          <Clock size={16} />
          <span>OTP expires in {formatTime(otpExpiry)}</span>
        </div>

        <button
          type="submit"
          disabled={isVerifyingOtp}
          className="mx-auto mt-4 h-[52px] w-full cursor-pointer rounded-xl bg-[linear-gradient(135deg,#155EEF_0%,#001C55_100%)] text-base font-bold text-white shadow-[0_8px_24px_rgba(3,61,255,0.16)] transition-transform duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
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
          className={`h-9 rounded-full px-6 text-sm font-bold text-white transition-opacity duration-150 ${
            resendCountdown > 0 || isSendingOtp
              ? "cursor-not-allowed bg-[#1a5cf0]/50"
              : "cursor-pointer bg-[#1a5cf0] hover:opacity-90"
          }`}
        >
          {isSendingOtp ? "Sending..." : "Resend"}
        </button>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="mx-auto mt-5 flex cursor-pointer items-center gap-2 text-sm text-slate-500 hover:text-slate-700"
      >
        <ChevronLeft size={16} />
        <span>Back to Sign Up</span>
      </button>
    </div>
  );
}
