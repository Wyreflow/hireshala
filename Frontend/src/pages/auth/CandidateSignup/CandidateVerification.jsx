import { useNavigate, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { Clock, ChevronLeft } from "lucide-react";
import toast from "react-hot-toast";

import doodleGirl from "../../../assets/images/Doodle girl.svg";
import LeftPanel from "../CandidateLogin/components/LeftPanel";
import { sendOtpHandler, verifyOtpHandler } from "../../../services/constants/constantServices";
import { candidateLogin, candidateSignup } from "../../../services/candidate/candidate-auth/candidate-authentication";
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
      className={`h-[52px] w-[52px] rounded-[10px] border-2 bg-white text-center text-xl font-bold outline-none transition-all duration-150 ${isFocused
        ? "border-[#4B5563] shadow-[0_6px_20px_rgba(21,94,239,0.08)]"
        : "border-slate-900/20"
        }`}
    />
  );
}

export default function CandidateVerification() {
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
        console.log("✅ [CANDIDATE VERIFICATION] Coming from signup - OTP already sent");
        otpSentRef.current = true;
        return;
      }

      // Only send OTP if not coming from signup (e.g., user refreshed or came directly)
      otpSentRef.current = true;
      setIsSendingOtp(true);
      try {
        console.log("📤 [CANDIDATE VERIFICATION] Page accessed directly - sending OTP...");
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
  }, [email, location?.state?.fromSignup]);

  const handlePaste = (e) => {
    e.preventDefault();
    const paste = e.clipboardData.getData("text").trim().slice(0, OTP_LENGTH);
    if (!/^\d+$/.test(paste)) return;
    const arr = paste.split("");
    while (arr.length < OTP_LENGTH) arr.push("");
    setOtp(arr);
    const firstEmpty = arr.indexOf("");
    const focusIndex = firstEmpty === -1 ? OTP_LENGTH - 1 : firstEmpty;
    setTimeout(() => inputRefs.current[focusIndex]?.focus(), 0);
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
    console.log("🔐 [CANDIDATE VERIFICATION] Step 1: Verifying OTP...");
    
    try {
      const response = await verifyOtpHandler(email, code, "REGISTER");
      
      if (response.success) {
        console.log("✅ [CANDIDATE VERIFICATION] Step 2: OTP verified! Now creating account...");
        
        // Get pending signup data from sessionStorage
        const pendingSignupData = sessionStorage.getItem('pendingCandidateSignup');
        
        if (pendingSignupData) {
          const signupData = JSON.parse(pendingSignupData);
          
          console.log("📝 [CANDIDATE VERIFICATION] Step 3: Calling signup API...");
          
          // Now call the actual signup API after OTP verification
          const signupResult = await candidateSignup(signupData);
          
          if (signupResult.success) {
            console.log("✅ [CANDIDATE VERIFICATION] Account created successfully!");

            // Ensure onboarding drafts from any prior account do not bleed into the new profile
            clearFormPersistenceStorage();

            // Establish authenticated session only when registering in this signup page session
            const loginResult = await candidateLogin({
              email: signupData.email,
              password: signupData.password,
              preserveUnrelatedAuthStorage: true,
            });

            // Clear temporary data
            sessionStorage.removeItem('pendingCandidateSignup');

            if (loginResult.success) {
              toast.success("Account created successfully!");
              navigate("/student/dashboard", { replace: true });
            } else {
              toast.success("Account created successfully! You can now login.");
              navigate("/candidate-login");
            }
          } else {
            console.error("❌ [CANDIDATE VERIFICATION] Signup failed:", signupResult.message);
            toast.error(signupResult.message || "Failed to create account. Please try signing up again.");
            
            // Clear data and redirect back to signup
            sessionStorage.removeItem('pendingCandidateSignup');
            setTimeout(() => {
              navigate("/candidate-signup");
            }, 2000);
          }
        } else {
          // No pending signup data found - this is a resend verification scenario
          console.log("⚠️ [CANDIDATE VERIFICATION] No pending signup data - user already exists");
          toast.success("Email verified successfully! You can now login.");
          navigate("/candidate-login");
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
    <div
      className="flex min-h-screen w-full flex-col bg-white lg:flex-row"
      style={{
        fontFamily:
          "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <LeftPanel
        widthClassName="lg:w-[48%]"
        headlineClassName="mt-7 max-w-[520px] text-[28px] font-bold leading-[1.15] lg:text-[36px]"
      >
        <div className="pointer-events-none absolute bottom-[14px] left-10 z-[2] w-[90%] max-w-[560px]">
          <img
            src={doodleGirl}
            alt="illustration"
            className="block h-8vh w-80% object-contain"
          />
        </div>
      </LeftPanel>
      <main className="flex w-full items-center justify-center bg-[#FFFFFF] px-5 py-9 lg:w-[52%] lg:px-16 lg:py-12">
        <div className="w-full max-w-[590px] pt-3 text-center">
          <h1 className="mb-2 text-[34px] font-bold text-slate-900">
            Verify Your Email
          </h1>
          <p className="mb-2.5 text-sm text-slate-500">
            We&rsquo;ve sent a 6-digit verification code to
          </p>
          <p className="mb-2 font-semibold text-slate-900">{email}</p>
          <p className="mb-3 text-sm text-slate-500">
            Please enter the code below to continue.
          </p>

          <form onSubmit={handleVerify} className="flex flex-col items-center">
            <div
              className="my-5 flex justify-center gap-4"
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

            <div className="mx-auto mb-2 mt-[18px] flex w-full max-w-[500px] items-center justify-center gap-2.5 rounded-xl bg-[#EEF4FF] px-4 py-3 font-semibold text-[#155EEF]">
              <Clock size={16} />
              <span>OTP expires in {formatTime(otpExpiry)}</span>
            </div>

            <button
              type="submit"
              disabled={isVerifyingOtp}
              className="mx-auto mt-[18px] h-[52px] w-full max-w-[500px] rounded-xl bg-[linear-gradient(135deg,#155EEF_0%,#001C55_100%)] text-base font-bold text-white shadow-[0_8px_24px_rgba(3,61,255,0.16)] transition-transform duration-150 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isVerifyingOtp ? "Verifying..." : "Verify Email"}
            </button>
          </form>

          <div className="mx-auto mb-2 mt-[26px] flex max-w-[500px] items-center gap-3.5">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[13px] text-slate-500">OR</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <p className="mx-auto max-w-[500px] text-right text-[13px] text-slate-500">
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
            className="mx-auto mt-[22px] flex max-w-[420px] items-center gap-2 text-sm text-slate-500"
          >
            <ChevronLeft size={16} />
            <span>Back to Sign Up</span>
          </button>
        </div>
      </main>
    </div>
  );
}
