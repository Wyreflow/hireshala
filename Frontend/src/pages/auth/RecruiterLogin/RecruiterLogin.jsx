import { useState, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import toast from "react-hot-toast";

import ForgotPassword from "../ForgotPassword/ForgotPassword";
import RecruiterLeftHero from "../components/RecruiterLeftHero";
import BackButton from "../CandidateLogin/components/BackButton";
import {
  validateEmail,
  validatePassword,
  setAuthMeta,
} from "../utils/authValidators";
import { recruiterLogin } from "../../../services/recruiter/recruiter-auth";
import { safeSetItem } from "../../../utils/helper/storageHelper";
import {
  clearAccountDeletedNotice,
  readAccountDeletedNotice,
} from "../../../utils/session/accountDeletionHandler";

import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";

const EMAIL_MAX = 100;
const PASSWORD_MAX = 50;

export default function RecruiterLogin() {
  const navigate = useNavigate();
  const location = useLocation();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [errors, setErrors] = useState({ email: "", password: "" });
  const [touched, setTouched] = useState({ email: false, password: false });
  const [accountRemovedMessage] = useState(() => readAccountDeletedNotice());

  useEffect(() => {
    if (!accountRemovedMessage) return undefined;
    clearAccountDeletedNotice();
    toast.error(accountRemovedMessage, {
      id: "account-deleted-toast",
      duration: 6000,
    });
    return undefined;
  }, [accountRemovedMessage]);

  useEffect(() => {
    setAuthMeta({
      title: "Recruiter Login | Hireshala",
      description:
        "Log in to your recruiter portal to manage job postings, applications, and campus hiring.",
    });

    // Check if user was redirected from email verification
    let active = true;
    if (location.state?.verified && location.state?.message) {
      toast.success(location.state.message, { duration: 5000 });

      // Pre-fill email if provided
      if (location.state?.email) {
        const verifiedEmail = location.state.email;
        void Promise.resolve().then(() => {
          if (active) setEmail(verifiedEmail);
        });
      }

      // Clear the state to prevent showing message on refresh
      window.history.replaceState({}, document.title);
    }
    return () => {
      active = false;
    };
  }, [location]);

  const validateLoginEmail = (val) =>
    validateEmail(val, { isCorporate: true, maxLength: EMAIL_MAX });

  const handleEmailBlur = () => {
    setTouched((prev) => ({ ...prev, email: true }));
    setErrors((prev) => ({
      ...prev,
      email: validateLoginEmail(email),
    }));
  };

  const handlePasswordBlur = () => {
    setTouched((prev) => ({ ...prev, password: true }));
    setErrors((prev) => ({
      ...prev,
      password: validatePassword(password, { minLength: 6, maxLength: PASSWORD_MAX }),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const emailErr = validateLoginEmail(email);
    const passwordErr = validatePassword(password, { minLength: 6, maxLength: PASSWORD_MAX });

    setTouched({ email: true, password: true });
    setErrors({ email: emailErr, password: passwordErr });

    if (emailErr || passwordErr) return;

    setIsSubmitting(true);

    try {
      const result = await recruiterLogin({
        email,
        password,
        portalType: "recruiter",
      });

      if (result.success) {
        const isManagedHiring = Boolean(
          result.data?.isManagedHiring ||
            result.data?.portalMode === "managed_hiring"
        );
        safeSetItem("recruiterPortalMode", isManagedHiring ? "managed_hiring" : "recruiter");

        toast.success("Login successful! Welcome back.");

        const requiresOnboarding = Boolean(
          !isManagedHiring &&
            (result.data?.isFirstLogin || result.data?.needsProfileCompletion)
        );
        const defaultDest = isManagedHiring
          ? "/premium-hr-recruiter/dashboard"
          : requiresOnboarding
          ? result.data?.nextOnboardingPath || "/recruiter/info"
          : "/recruiter/dashboard";
        const rawFrom =
          location.state?.from?.pathname ||
          (typeof location.state?.from === "string" ? location.state.from : null);

        let targetDest = defaultDest;

        if (!requiresOnboarding && rawFrom) {
          if (isManagedHiring) {
            if (rawFrom.startsWith("/recruiter-manage-hiring")) {
              targetDest = rawFrom.replace(/^\/recruiter-manage-hiring/, "/premium-hr-recruiter");
            } else if (rawFrom.startsWith("/premium-hr-recruiter")) {
              targetDest = rawFrom;
            }
          } else {
            if (
              rawFrom.startsWith("/recruiter") &&
              !rawFrom.startsWith("/recruiter-manage-hiring") &&
              !rawFrom.startsWith("/premium-hr-recruiter")
            ) {
              targetDest = rawFrom;
            }
          }
        }

        if (targetDest === "/premium-hr-recruiter" || targetDest === "/premium-hr-recruiter/") {
          targetDest = "/premium-hr-recruiter/dashboard";
        }

        navigate(targetDest, { replace: true });
      } else {
        console.error("❌ [RECRUITER LOGIN] Login failed:", result.message);
        toast.error(result.message || "Login failed. Please check your credentials.");

        // Set field-specific errors if available
        if (result.message?.toLowerCase().includes("email")) {
          setErrors((prev) => ({ ...prev, email: result.message }));
        } else if (result.message?.toLowerCase().includes("password")) {
          setErrors((prev) => ({ ...prev, password: result.message }));
        }
      }
    } catch (error) {
      console.error("❌ [RECRUITER LOGIN] Error during login:", error);
      toast.error("An error occurred during login. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    if (location.state?.from === "/recruiter-signup" || location.state?.from?.pathname === "/recruiter-signup") {
      navigate("/recruiter-signup");
      return;
    }
    navigate("/");
  };

  return (
    <div
      className="flex min-h-dvh min-h-screen w-full flex-col bg-[#004AC6] lg:h-screen lg:max-h-screen lg:flex-row lg:bg-white lg:overflow-hidden"
      style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
    >
      {/* LEFT HERO */}
      <RecruiterLeftHero variant="login" />
  
      {/* RIGHT LOGIN SECTION */}
      <main
        className="
          relative
          z-10
          flex
          w-full
          flex-1
          justify-center
          bg-white
  
          px-5
          py-9
  
          lg:w-1/2
          lg:px-12
          lg:py-10
          lg:h-screen
          lg:overflow-y-auto
  
          rounded-t-[32px]
          sm:rounded-t-[40px]
          -mt-[64px]
  
          border-t-[3px]
          border-t-[#0070FF]
  
          shadow-[0_-8px_20px_rgba(0,0,0,0.1)]
  
          lg:mt-0
          lg:rounded-none
          lg:border-t-0
          lg:shadow-none
        "
      >
        {/* BACK BUTTON */}
        <BackButton
          onClick={handleBack}
          className="
            left-5
            top-5
  
            sm:left-6
            sm:top-6
  
            lg:left-12
            lg:top-9
          "
        />
  
        {/* LOGIN CONTENT */}
        <div
          className="
            w-full
            max-w-md
            xl:max-w-[440px]
  
            mt-8
            sm:mt-10
  
            lg:mt-12
            xl:mt-20
          "
        >
          {/* HEADING */}
          <h1
            className="
              mb-3
              text-2xl
              font-bold
              tracking-tight
              text-[#191C1E]
              font-manrope
  
              sm:text-3xl
  
              lg:mb-4
              lg:text-4xl
            "
          >
            Welcome Recruiter
          </h1>
  
          {/* DESCRIPTION */}
          <p
            className="
              mb-8
              max-w-md
              text-sm
              font-normal
              leading-relaxed
              text-[#434655]
              font-inter
  
              sm:mb-10
              sm:text-base
  
              lg:mb-12
            "
          >
            Enter your details to access your recruitment dashboard.
          </p>

          {accountRemovedMessage && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              {accountRemovedMessage}
            </div>
          )}
  
          {/* FORM */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-5 sm:gap-6 lg:gap-7"
          >
            {/* EMAIL */}
            <div>
              <label
                htmlFor="email"
                className="
                  mb-1.5
                  block
                  text-xs
                  font-bold
                  uppercase
                  tracking-wider
                  text-[#334155]
                  font-inter
                "
              >
                Corporate E-mail
              </label>
  
              <div
                className={`
                  flex
                  h-11
                  sm:h-12
                  items-center
                  gap-3
                  rounded-xl
                  border
                  bg-[#F8FAFC]
                  px-3.5
                  transition-all
                  duration-150
  
                  focus-within:border-[#004AC6]
                  focus-within:bg-white
                  focus-within:shadow-[0_0_0_4px_rgba(0,74,198,0.06)]
  
                  ${
                    errors.email
                      ? "border-red-400"
                      : "border-[#E2E8F0]"
                  }
                `}
              >
                <Mail
                  size={18}
                  className="shrink-0 text-[#94A3B8]"
                />
  
                <input
                  id="email"
                  type="email"
                  value={email}
                  maxLength={EMAIL_MAX}
                  onChange={(e) => {
                    const val = e.target.value.slice(0, EMAIL_MAX);
  
                    setEmail(val);
  
                    if (touched.email) {
                      setErrors((prev) => ({
                        ...prev,
                        email: validateLoginEmail(val),
                      }));
                    }
                  }}
                  onBlur={handleEmailBlur}
                  placeholder="name@company.com"
                  className="
                    w-full
                    flex-1
                    border-none
                    bg-transparent
                    text-sm
                    font-normal
                    text-[#191C1E]
                    outline-none
                    placeholder:text-[#94A3B8]
                    font-inter
  
                    sm:text-base
                  "
                />
              </div>
  
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-red-500 font-inter">
                  {errors.email}
                </p>
              )}
            </div>
  
            {/* PASSWORD */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="password"
                className="
                  mb-1.5
                  block
                  text-xs
                  font-bold
                  uppercase
                  tracking-wider
                  text-[#334155]
                  font-inter
                "
              >
                Password
              </label>
  
              <div
                className={`
                  flex
                  h-11
                  sm:h-12
                  items-center
                  gap-3
                  rounded-xl
                  border
                  bg-[#F8FAFC]
                  px-3.5
                  transition-all
                  duration-150
  
                  focus-within:border-[#004AC6]
                  focus-within:bg-white
                  focus-within:shadow-[0_0_0_4px_rgba(0,74,198,0.06)]
  
                  ${
                    errors.password
                      ? "border-red-400"
                      : "border-[#E2E8F0]"
                  }
                `}
              >
                <Lock
                  size={18}
                  className="shrink-0 text-[#94A3B8]"
                />
  
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  maxLength={PASSWORD_MAX}
                  onChange={(e) => {
                    const val = e.target.value.slice(0, PASSWORD_MAX);
  
                    setPassword(val);
  
                    if (touched.password) {
                      setErrors((prev) => ({
                        ...prev,
                        password: validatePassword(val, {
                          minLength: 6,
                          maxLength: PASSWORD_MAX,
                        }),
                      }));
                    }
                  }}
                  onBlur={handlePasswordBlur}
                  placeholder="Enter Your Password"
                  className="
                    w-full
                    flex-1
                    border-none
                    bg-transparent
                    text-sm
                    font-normal
                    text-[#191C1E]
                    outline-none
                    placeholder:text-[#94A3B8]
                    font-inter
  
                    sm:text-base
                  "
                />
  
                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((prev) => !prev)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  className="
                    flex
                    cursor-pointer
                    items-center
                    p-1
                    text-[#94A3B8]
                    transition-colors
                    hover:text-[#334155]
                  "
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
  
              {errors.password && (
                <p className="mt-1 text-xs font-medium text-red-500 font-inter">
                  {errors.password}
                </p>
              )}
  
              {/* FORGOT PASSWORD */}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(true)}
                  className="
                    cursor-pointer
                    text-xs
                    font-semibold
                    uppercase
                    tracking-wider
                    text-[#2563EB]
                    transition-colors
                    hover:text-[#1d46b0]
                    hover:underline
                    font-inter
                  "
                >
                  FORGOT PASSWORD?
                </button>
              </div>
            </div>
  
            {/* LOGIN BUTTON */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="
                flex
                h-12
                w-full
                items-center
                justify-center
                gap-2
                rounded-xl
                bg-gradient-to-b
                from-[#1A5CF0]
                to-[#0A36A9]
                text-base
                font-bold
                text-white
                shadow-md
                transition-all
                duration-200
                hover:opacity-95
                active:scale-[0.99]
                disabled:cursor-not-allowed
                disabled:opacity-60
  
                sm:h-14
              "
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <svg
                    className="h-5 w-5 animate-spin text-white"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
  
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
  
                  Logging in...
                </span>
              ) : (
                <>
                  Log In
                  <ArrowRight
                    size={18}
                    strokeWidth={2.5}
                  />
                </>
              )}
            </button>
          </form>
  
          {/* CREATE ACCOUNT */}
          <p
            className="
              mt-4
              text-center
              text-sm
              font-normal
              text-[#434655]
              font-inter
  
              sm:mt-5
              sm:text-base
            "
          >
            Don't have an account?{" "}
            <Link
              to="/recruiter-signup"
              className="
                font-semibold
                text-[#004AC6]
                hover:underline
                font-inter
              "
            >
              Create Account
            </Link>
          </p>
        </div>
      </main>
  
      {/* FORGOT PASSWORD MODAL */}
      {showForgotPassword && (
        <ForgotPassword
          portal="recruiter"
          onClose={() => setShowForgotPassword(false)}
        />
      )}
    </div>
  );
}