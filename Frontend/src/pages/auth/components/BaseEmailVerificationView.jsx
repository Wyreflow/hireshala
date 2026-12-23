import { useState, useEffect } from "react";
import { Clock, ArrowLeft } from "lucide-react";
import LeftPanel from "../CandidateLogin/components/LeftPanel";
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
    <div
      className="flex min-h-screen w-full flex-col bg-white lg:flex-row"
      style={{ fontFamily: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}
    >
      <LeftPanel widthClassName="w-full lg:w-[48%] min-h-[550px] sm:min-h-[650px] lg:min-h-screen" />

      <main className="relative z-10 flex w-full items-center lg:items-start justify-center bg-white px-5 py-9 lg:w-1/2 lg:px-[72px] lg:py-12 rounded-t-[24px] lg:rounded-none -mt-[40px] lg:mt-0 border-t-[3px] border-t-[#0070FF] lg:border-t-0 shadow-[0_-8px_20px_rgba(0,0,0,0.1)] lg:shadow-none">
        <div className="w-full max-w-[520px] mt-6 lg:mt-[50px] flex flex-col items-center">
          <h2 className="mb-2 text-[28px] font-extrabold text-slate-900 lg:text-[34px] lg:mb-3 text-center">
            Verify Your Email
          </h2>
          <p className="mb-2.5 font-['Inter'] text-[14px] text-slate-500 lg:text-[15px] text-center">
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

            <div className="mb-2 mt-[10px] flex w-full max-w-[500px] items-center justify-center gap-2.5 rounded-xl bg-[#EEF4FF] px-4 py-3 font-semibold text-[#155EEF]">
              <Clock size={16} />
              <span>OTP expires in {formatTime(otpExpiry)}</span>
            </div>

            <button
              type="submit"
              disabled={otp.some((d) => d === "")}
              className={`mt-[18px] h-[48px] w-full max-w-[500px] rounded-[10px] text-[15px] font-bold text-white transition-opacity ${
                otp.some((d) => d === "") ? "cursor-not-allowed opacity-50" : "hover:opacity-90"
              }`}
              style={{ background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)" }}
            >
              Verify Email
            </button>
          </form>

          <div className="w-full max-w-[500px]">
            <AuthDivider text="OR" className="lg:my-8" />
          </div>

          <div className="flex w-full max-w-[500px] flex-col">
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
            className="mt-10 flex items-center justify-center gap-1 text-[13px] font-semibold text-[#667085] hover:text-[#101828]"
          >
            <ArrowLeft size={16} />
            {backText}
          </button>
        </div>
      </main>
    </div>
  );
}
