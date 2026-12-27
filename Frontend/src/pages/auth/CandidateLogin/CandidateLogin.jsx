import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import AuthSplitLayout from "../components/AuthSplitLayout";
import AuthInput from "./components/AuthInput";
import GoogleButton from "./components/GoogleButton";
import AuthDivider from "./components/AuthDivider";
import PrimaryButton from "./components/PrimaryButton";
import ForgotPassword from "../ForgotPassword/ForgotPassword";
import OtpInputGroup from "../components/OtpInputGroup";
import { useOtp } from "../hooks/useOtp";
import {
  candidateLogin,
  sendCandidateLoginOtp,
  verifyCandidateLoginOtp,
} from "../../../services/candidate/candidate-auth/candidate-authentication";
import {
  validateEmail,
  validatePassword,
} from "../../../utils/helper/validation";
import { handleCandidateLoginRedirect } from "../../../utils/helper/candidateLoginRedirect";
import { useApiError } from "../../../hooks/useApiError";

const EMAIL_MAX = 100;
const PASSWORD_MAX = 50;

function CandidateLogin() {
  const [loginMode, setLoginMode] = useState("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpError, setOtpError] = useState("");

  const {
    otp,
    inputRefs,
    otpExpiry,
    setOtpExpiry,
    resendCountdown,
    setResendCountdown,
    focusedIndex,
    setFocusedIndex,
    handleChange: handleOtpInputChange,
    handleKeyDown: handleOtpKeyDown,
    handlePaste: handleOtpPaste,
    formatTime,
    resetOtp,
    isComplete: isOtpComplete,
  } = useOtp({ length: 6, initialExpiry: 300, initialResend: 60 });

  const [errors, setErrors] = useState({
    email: "",
    password: "",
  });

  const [touched, setTouched] = useState({
    email: false,
    password: false,
  });

  const navigate = useNavigate();
  //I called the api-error hook
  const { handleError } = useApiError();

  useEffect(() => {
    if (resendCountdown === 0) return undefined;

    const timerId = setTimeout(() => {
      setResendCountdown((remaining) => Math.max(remaining - 1, 0));
    }, 1000);
    return () => clearTimeout(timerId);
  }, [resendCountdown]);

  const handleEmailChange = (e) => {
    const val = e.target.value.slice(0, EMAIL_MAX);
    setEmail(val);
    if (otpSent) {
      setOtpSent(false);
      resetOtp();
      setOtpError("");
      setResendCountdown(0);
    }
    if (touched.email || errors.email) {
      setErrors((prev) => ({
        ...prev,
        email: validateEmail(val, { maxLength: EMAIL_MAX }),
      }));
    }
  };

  const handlePasswordChange = (e) => {
    const val = e.target.value.slice(0, PASSWORD_MAX);
    setPassword(val);
    if (touched.password || errors.password) {
      setErrors((prev) => ({
        ...prev,
        password: validatePassword(val, {
          minLength: 6,
          maxLength: PASSWORD_MAX,
        }),
      }));
    }
  };

  const handleEmailBlur = () => {
    setTouched((prev) => ({ ...prev, email: true }));
    setErrors((prev) => ({
      ...prev,
      email: validateEmail(email, { maxLength: EMAIL_MAX }),
    }));
  };

  const handlePasswordBlur = () => {
    setTouched((prev) => ({ ...prev, password: true }));
    setErrors((prev) => ({
      ...prev,
      password: validatePassword(password, {
        minLength: 6,
        maxLength: PASSWORD_MAX,
      }),
    }));
  };

  const handleModeChange = (mode) => {
    if (mode === loginMode) return;
    setLoginMode(mode);
    setErrors({ email: "", password: "" });
    setOtpError("");
    if (mode === "password") {
      setOtpSent(false);
      resetOtp();
    }
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();

    const emailErr = validateEmail(email, { maxLength: EMAIL_MAX });
    setTouched((prev) => ({ ...prev, email: true }));
    setErrors((prev) => ({ ...prev, email: emailErr }));
    setOtpError("");

    if (emailErr) return;

    setIsSubmitting(true);
    try {
      const response = await sendCandidateLoginOtp({ email });
      if (response.success) {
        setOtpSent(true);
        resetOtp();
        setOtpExpiry(300);
        setResendCountdown(60);
        toast.success(
          response.message || "OTP sent! Please check your email.",
        );
      } else {
        const msg =
          response.message || "Failed to send OTP. Please try again.";
        setErrors((prev) => ({ ...prev, email: msg }));
        toast.error(msg);
      }
    } catch (error) {
      handleError(error, { showToast: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0 || isSubmitting) return;
    await handleSendOtp();
  };

  const handleChangeOtpEmail = () => {
    setOtpSent(false);
    setOtpError("");
    resetOtp();
    setOtpExpiry(300);
    setResendCountdown(60);
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();

    const emailErr = validateEmail(email, { maxLength: EMAIL_MAX });
    if (emailErr) {
      setErrors((prev) => ({ ...prev, email: emailErr }));
      return;
    }

    const code = otp.join("");
    if (code.length !== 6) {
      setOtpError("Please enter the 6-digit OTP.");
      return;
    }

    if (otpExpiry <= 0) {
      setOtpError("OTP has expired. Please request a new one.");
      toast.error("OTP has expired. Please request a new one.");
      return;
    }

    setOtpError("");
    setIsSubmitting(true);
    try {
      const response = await verifyCandidateLoginOtp({ email, otp: code });
      if (response.success) {
        toast.success("Login successful!");
        await handleCandidateLoginRedirect(navigate, response);
      } else {
        handleError(response.originalError || new Error(response.message), {
          showToast: false,
        });
        const msg =
          response.message || "Invalid or expired OTP. Please try again.";
        setOtpError(msg);
        toast.error(msg);
      }
    } catch (error) {
      handleError(error, { showToast: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const emailErr = validateEmail(email, { maxLength: EMAIL_MAX });
    const passwordErr = validatePassword(password, {
      minLength: 6,
      maxLength: PASSWORD_MAX,
    });

    setTouched({ email: true, password: true });
    setErrors({ email: emailErr, password: passwordErr });

    if (emailErr || passwordErr) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await candidateLogin({ email, password });

      if (response.success) {
        toast.success("Login successful!");
        await handleCandidateLoginRedirect(navigate, response);
      } else {
        // Use the hook to handle errors programmatically
        handleError(
          response.originalError || new Error(response.message),
          {
            showToast: false, // Suppress automatic toast to handle manually
          },
        );

        let errorMessage =
          response.message || "Invalid email or password. Please try again.";

        if (Array.isArray(errorMessage)) {
          errorMessage = errorMessage.join(", ");
        } else if (typeof errorMessage !== "string") {
          errorMessage = "Invalid email or password. Please try again.";
        }
        if (errorMessage.includes("verify")) {
          setErrors((prev) => ({
            ...prev,
            email:
              "Please verify your email first. Check your inbox for the OTP.",
          }));
          toast.error("Please verify your email first.");
        } else if (errorMessage.includes("disabled")) {
          setErrors((prev) => ({
            ...prev,
            email: "Your account has been disabled. Please contact support.",
          }));
          toast.error("Your account has been disabled.");
        } else {
          setErrors((prev) => ({
            ...prev,
            email: errorMessage,
          }));
          toast.error(errorMessage);
        }
      }
    } catch (error) {
      // Handle API errors from the catch block
      handleError(error, {
        showToast: true, // Show error automatically
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <AuthSplitLayout
        onBack={() => navigate("/")}
        heroTitle="Your next career step starts"
        heroAccent="here."
        heroAccentClassName="block text-[#8CE7FF]"
        heroDescription=""
        heroFeatureItems={null}
        heroBenefits={[
          "Explore Exciting Career Opportunities",
          "Unlock Exclusive Premium Opportunities",
          "Get the Career Support You Need",
        ]}
        heroFooter="Jobs. Internships. Career Support."
        mobileHeroLogoOnly
      >
        <h2 className="mb-1 text-[25px] font-semibold leading-tight text-[#101828] sm:text-[28px]">
          Welcome Candidate
        </h2>
        <p className="mb-4 text-[14px] leading-5 text-[#667085] sm:text-[15px]">
          Every Great Career Begins with One Click.
          <br className="hidden sm:block" /> Login to explore new opportunities
          at Hireshala platform.
        </p>

          <div
            role="tablist"
            aria-label="Login method"
            className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={loginMode === "password"}
              onClick={() => handleModeChange("password")}
              className={`rounded-lg py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                loginMode === "password"
                  ? "bg-white text-[#004AC6] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Login with Password
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={loginMode === "otp"}
              onClick={() => handleModeChange("otp")}
              className={`rounded-lg py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                loginMode === "otp"
                  ? "bg-white text-[#004AC6] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Login with OTP
            </button>
          </div>

          {loginMode === "password" ? (
            <form
              id="candidate-login-form"
              onSubmit={handleSubmit}
              className="flex flex-col gap-3 sm:gap-3.5"
            >
              <AuthInput
                id="email"
                label="EMAIL ADDRESS"
                icon={Mail}
                type="email"
                value={email}
                onChange={handleEmailChange}
                onBlur={handleEmailBlur}
                error={errors.email}
                placeholder="Enter Your Email"
                autoComplete="email"
                maxLength={EMAIL_MAX}
                roundedClassName="rounded-[12px]"
                containerClassName="h-[50px] sm:h-[52px]"
              />

              <div className="flex flex-col gap-1">
                <AuthInput
                  id="password"
                  label="PASSWORD"
                  icon={Lock}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={handlePasswordChange}
                  onBlur={handlePasswordBlur}
                  error={errors.password}
                  placeholder="Enter Your Password"
                  autoComplete="current-password"
                  maxLength={PASSWORD_MAX}
                  roundedClassName="rounded-[12px]"
                  containerClassName="h-[50px] sm:h-[52px]"
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      className="flex cursor-pointer items-center p-1 text-[#94A3B8] transition-colors hover:text-[#334155]"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  }
                />
                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(true)}
                    className="cursor-pointer font-inter text-[11px] font-semibold tracking-wider text-[#2563EB] transition-colors hover:text-[#1d46b0] hover:underline sm:text-[12px]"
                  >
                    FORGOT PASSWORD?
                  </button>
                </div>
              </div>

              <PrimaryButton
                heightClassName="h-[50px] sm:h-[54px]"
                shadowClassName="shadow-[0_4px_12px_rgba(0,74,198,0.16)]"
                className="mt-1 rounded-[10px] text-[15px]"
                gradientClassName="bg-[linear-gradient(180deg,#003996_0%,#005DF6_100%)]"
                disabled={isSubmitting}
                loading={isSubmitting}
              >
                Log In
              </PrimaryButton>
            </form>
          ) : !otpSent ? (
            <form
              onSubmit={handleSendOtp}
              className="flex flex-col gap-3 sm:gap-3.5"
            >
              <AuthInput
                id="email"
                label="EMAIL ADDRESS"
                icon={Mail}
                type="email"
                value={email}
                onChange={handleEmailChange}
                onBlur={handleEmailBlur}
                error={errors.email}
                placeholder="Enter Your Email"
                autoComplete="email"
                maxLength={EMAIL_MAX}
                roundedClassName="rounded-[12px]"
                containerClassName="h-[50px] sm:h-[52px]"
              />

              <PrimaryButton
                heightClassName="h-[50px] sm:h-[54px]"
                shadowClassName="shadow-[0_4px_12px_rgba(0,74,198,0.16)]"
                className="mt-1 rounded-[10px] text-[15px]"
                gradientClassName="bg-[linear-gradient(180deg,#003996_0%,#005DF6_100%)]"
                disabled={isSubmitting}
                loading={isSubmitting}
              >
                Send OTP
              </PrimaryButton>
            </form>
          ) : (
            <form
              onSubmit={handleVerifyOtp}
              className="flex flex-col gap-3 sm:gap-3.5"
            >
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-600 border border-slate-200">
                <span className="truncate">
                  OTP sent to <strong className="text-slate-900">{email}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleChangeOtpEmail}
                  className="ml-2 shrink-0 font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Change Email
                </button>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  ENTER 6-DIGIT OTP
                </label>
                <OtpInputGroup
                  otp={otp}
                  inputRefs={inputRefs}
                  handleChange={(idx, val) => {
                    setOtpError("");
                    handleOtpInputChange(idx, val);
                  }}
                  handleKeyDown={handleOtpKeyDown}
                  handlePaste={(e) => {
                    setOtpError("");
                    handleOtpPaste(e);
                  }}
                  focusedIndex={focusedIndex}
                  setFocusedIndex={setFocusedIndex}
                  disabled={isSubmitting}
                />
                {otpError && (
                  <p role="alert" className="text-xs font-medium text-red-600 text-center">
                    {otpError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {otpExpiry > 0
                    ? `Expires in ${formatTime(otpExpiry)}`
                    : "OTP expired"}
                </span>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCountdown > 0 || isSubmitting}
                  className="font-semibold text-[#2563EB] hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                >
                  {resendCountdown > 0
                    ? `Resend OTP in ${resendCountdown}s`
                    : "Resend OTP"}
                </button>
              </div>

              <PrimaryButton
                heightClassName="h-[50px] sm:h-[54px]"
                shadowClassName="shadow-[0_4px_12px_rgba(0,74,198,0.16)]"
                className="mt-1 rounded-[10px] text-[15px]"
                gradientClassName="bg-[linear-gradient(180deg,#003996_0%,#005DF6_100%)]"
                disabled={isSubmitting || !isOtpComplete || otpExpiry <= 0}
                loading={isSubmitting}
              >
                Verify OTP & Login
              </PrimaryButton>
            </form>
          )}

          <AuthDivider text="OR" className="my-2 sm:my-3" />

          <div className="relative z-20">
            <GoogleButton
              buttonClassName="h-[50px] sm:h-[54px]"
              shadowClassName="shadow-none hover:shadow-sm"
            />
          </div>

          <p className="mt-3 text-center text-[13px] text-[#667085] sm:text-[14px]">
            Don&apos;t have an account?
            <Link
              to="/candidate-signup"
              className="ml-1.5 font-semibold text-[#004AC6] hover:underline"
            >
              SignUp
            </Link>
          </p>
      </AuthSplitLayout>

      {showForgotPassword && (
        <ForgotPassword
          portal="candidate"
          onClose={() => setShowForgotPassword(false)}
        />
      )}
    </>
  );
}

export default CandidateLogin;