import { useState, useEffect } from "react";
import { Clock, ArrowLeft } from "lucide-react";
import { CandidateAuthLayout } from "./AuthSplitLayout";
import AuthDivider from "../CandidateLogin/components/AuthDivider";
import OtpInputGroup from "./OtpInputGroup";
import { useOtp } from "../hooks/useOtp";

export default function BaseEmailVerificationView({
  email,
  onVerify,
  onResend,
  onBack,
  backText = "Back to Sign Up",
  otpLength = 6,
  expirySeconds = 300,
  resendSeconds = 60,
}) {
  const [focusedIndex, setFocusedIndex] = useState(-1);

 const {
  otp,
  inputRefs,
  otpExpiry,
  resendCountdown,
  setResendCountdown,
  handleChange,
  handleKeyDown,
  handlePaste,
  handleResend,
  formatTime,
} = useOtp({
  length: otpLength,
  initialExpiry: expirySeconds,
  initialResend: resendSeconds,
});

useEffect(() => {
  setResendCountdown(resendSeconds);
}, [resendSeconds, setResendCountdown]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const code = otp.join("");
    if (onVerify) {
      onVerify(code);
    }
  };

  const handleResendClick = async () => {
  if (resendCountdown > 0) return;

  try {
    await onResend?.(email);

    // OTP successfully resend hone ke baad timer start/reset
    handleResend();
  } catch (error) {
    console.error("Resend OTP failed:", error);
  }
};

  return (
    <CandidateAuthLayout onBack={onBack}>
      <div className="flex flex-col items-center">
        <h2 className="mb-2 text-[25px] font-extrabold text-slate-900 sm:text-[28px] lg:mb-3 text-center">
          Verify Your Email
        </h2>
        <p className="mb-2 font-['Inter'] text-[14px] text-slate-500 lg:text-[15px] text-center">
          We&rsquo;ve sent a {otpLength}-digit verification code to
        </p>
        <p className="mb-2 font-semibold text-slate-900 lg:text-[15px] text-center">{email}</p>
        <p className="mb-6 font-['Inter'] text-[14px] text-slate-500 lg:text-[15px] text-center">
          Please enter the code below to continue.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col w-full items-center">
          <div className="mb-5 flex justify-center gap-2 sm:gap-3">
            <OtpInputGroup
              otp={otp}
              inputRefs={inputRefs}
              handleChange={handleChange}
              handleKeyDown={handleKeyDown}
              handlePaste={handlePaste}
              focusedIndex={focusedIndex}
              setFocusedIndex={setFocusedIndex}
            />
          </div>

          <div className="mb-2 mt-[10px] flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#EEF4FF] px-4 py-3 font-semibold text-[#155EEF]">
            <Clock size={16} />
            <span>OTP expires in {formatTime(otpExpiry)}</span>
          </div>

          <button
            type="submit"
            disabled={otp.some((d) => d === "")}
            className={`mt-[18px] h-[48px] w-full rounded-[10px] text-[15px] font-bold text-white transition-opacity ${
              otp.some((d) => d === "") ? "cursor-not-allowed opacity-50" : "hover:opacity-90"
            }`}
            style={{ background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)" }}
          >
            Verify Email
          </button>
        </form>

        <div className="w-full">
          <AuthDivider text="OR" className="lg:my-6" />
        </div>

        <div className="flex w-full flex-col">
          <p className="text-right text-[13px] text-slate-500 mb-4">
            Didn&rsquo;t receive the email?
          </p>
          <div className="flex flex-col items-center gap-3">
            <p className="text-[13px] text-slate-500 text-center">
              Resend available in{" "}
              <span className="font-bold text-[#155EEF]">
                {resendCountdown > 0 ? `${resendCountdown} sec` : "0 sec"}
              </span>
            </p>
            <button
              type="button"
              onClick={handleResendClick}
              disabled={resendCountdown > 0}
              className={`h-8 rounded-full px-8 text-xs font-bold text-white transition-opacity duration-150 ${
                resendCountdown > 0 ? "cursor-not-allowed opacity-50" : "hover:opacity-90"
              }`}
              style={{ background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)" }}
            >
              Resend
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="mt-8 flex items-center justify-center gap-1 text-[13px] font-semibold text-[#667085] hover:text-[#101828]"
        >
          <ArrowLeft size={16} />
          {backText}
        </button>
      </div>
    </CandidateAuthLayout>
  );
}
