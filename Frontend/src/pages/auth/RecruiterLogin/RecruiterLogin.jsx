import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import toast from "react-hot-toast";

import AuthSplitLayout from "../components/AuthSplitLayout";
import AuthInput from "../CandidateLogin/components/AuthInput";
import PrimaryButton from "../CandidateLogin/components/PrimaryButton";
import ForgotPassword from "../ForgotPassword/ForgotPassword";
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

const EMAIL_MAX = 100;
const PASSWORD_MAX = 50;

export default function RecruiterLogin() {
  const navigate = useNavigate();
  const location = useLocation();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState(() =>
    location.state?.verified ? location.state.email || "" : "",
  );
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

  const validateLoginEmail = (value) =>
    validateEmail(value, { isCorporate: true, maxLength: EMAIL_MAX });

  const handleEmailBlur = () => {
    setTouched((prev) => ({ ...prev, email: true }));
    setErrors((prev) => ({ ...prev, email: validateLoginEmail(email) }));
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

  const handleSubmit = async (event) => {
    event.preventDefault();

    const emailError = validateLoginEmail(email);
    const passwordError = validatePassword(password, {
      minLength: 6,
      maxLength: PASSWORD_MAX,
    });
    setTouched({ email: true, password: true });
    setErrors({ email: emailError, password: passwordError });
    if (emailError || passwordError) return;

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
            result.data?.portalMode === "managed_hiring",
        );
        safeSetItem(
          "recruiterPortalMode",
          isManagedHiring ? "managed_hiring" : "recruiter",
        );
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
          (typeof location.state?.from === "string"
            ? location.state.from
            : null);
        let targetDestination = defaultDestination;

        if (!requiresOnboarding && rawFrom) {
          if (isManagedHiring) {
            if (rawFrom.startsWith("/recruiter-manage-hiring")) {
              targetDestination = rawFrom.replace(
                /^\/recruiter-manage-hiring/,
                "/premium-hr-recruiter",
              );
            } else if (rawFrom.startsWith("/premium-hr-recruiter")) {
              targetDestination = rawFrom;
            }
          } else if (
            rawFrom.startsWith("/recruiter") &&
            !rawFrom.startsWith("/recruiter-manage-hiring") &&
            !rawFrom.startsWith("/premium-hr-recruiter")
          ) {
            targetDestination = rawFrom;
          }
        }

        if (
          targetDestination === "/premium-hr-recruiter" ||
          targetDestination === "/premium-hr-recruiter/"
        ) {
          targetDestination = "/premium-hr-recruiter/dashboard";
        }
        navigate(targetDestination, { replace: true });
      } else {
        console.error("❌ [RECRUITER LOGIN] Login failed:", result.message);
        toast.error(
          result.message || "Login failed. Please check your credentials.",
        );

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
    if (
      location.state?.from === "/recruiter-signup" ||
      location.state?.from?.pathname === "/recruiter-signup"
    ) {
      navigate("/recruiter-signup");
      return;
    }
    navigate("/");
  };

  return (
    <>
      <AuthSplitLayout
        onBack={handleBack}
      >
        <h1 className="mb-1 text-[25px] font-semibold leading-tight text-[#101828] sm:text-[28px]">
          Welcome Recruiter
        </h1>
        <p className="mb-4 text-[14px] leading-5 text-[#667085] sm:text-[15px]">
          Enter your details to access your recruitment dashboard.
        </p>

        {accountRemovedMessage && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700"
          >
            {accountRemovedMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <AuthInput
            id="email"
            label="CORPORATE E-MAIL"
            icon={Mail}
            type="email"
            value={email}
            onChange={(event) => {
              const value = event.target.value.slice(0, EMAIL_MAX);
              setEmail(value);
              if (touched.email) {
                setErrors((prev) => ({
                  ...prev,
                  email: validateLoginEmail(value),
                }));
              }
            }}
            onBlur={handleEmailBlur}
            error={errors.email}
            placeholder="name@company.com"
            autoComplete="email"
            maxLength={EMAIL_MAX}
            roundedClassName="rounded-[12px]"
            containerClassName="h-[50px] sm:h-[52px]"
          />

          <div>
            <AuthInput
              id="password"
              label="PASSWORD"
              icon={Lock}
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => {
                const value = event.target.value.slice(0, PASSWORD_MAX);
                setPassword(value);
                if (touched.password) {
                  setErrors((prev) => ({
                    ...prev,
                    password: validatePassword(value, {
                      minLength: 6,
                      maxLength: PASSWORD_MAX,
                    }),
                  }));
                }
              }}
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
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="flex cursor-pointer items-center p-1 text-[#94A3B8] transition-colors hover:text-[#334155]"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              }
            />
            <div className="flex justify-end pt-1">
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

        <p className="mt-4 text-center text-[13px] text-[#667085] sm:text-[14px]">
          Don&apos;t have an account?
          <Link
            to="/recruiter-signup"
            className="ml-1.5 font-semibold text-[#004AC6] hover:underline"
          >
            Create Account
          </Link>
        </p>
      </AuthSplitLayout>

      {showForgotPassword && (
        <ForgotPassword
          portal="recruiter"
          onClose={() => setShowForgotPassword(false)}
        />
      )}
    </>
  );
}
