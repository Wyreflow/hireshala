import  { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, Mail, Lock, Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";

import { CandidateAuthLayout } from "../components/AuthSplitLayout";
import CandidateOtpVerificationPanel from "../components/CandidateOtpVerificationPanel";
import AuthInput from "../CandidateLogin/components/AuthInput";
import GoogleButton from "../CandidateLogin/components/GoogleButton";
import AuthDivider from "../CandidateLogin/components/AuthDivider";
import PrimaryButton from "../CandidateLogin/components/PrimaryButton";
import {
  validateEmail,
  validatePassword,
  validateConfirmPassword,
  validateName,
  setAuthMeta,
} from "../utils/authValidators";
import { candidateSignup } from "../../../services/candidate/candidate-auth/candidate-authentication";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

const NAME_MAX = 50;
const EMAIL_MAX = 100;
const PASSWORD_MAX = 50;

// single source of truth for the field rules
const computeErrors = ({ firstName, lastName, email, password, confirmPassword }) => ({
  firstName: validateName(firstName, "First Name"),
  lastName: validateName(lastName, "Last Name"),
  email: validateEmail(email, { maxLength: EMAIL_MAX }),
  password: validatePassword(password, { minLength: 8, maxLength: PASSWORD_MAX, strict: true }),
  confirmPassword: validateConfirmPassword(password, confirmPassword),
});

export default function CandidateSignup() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");

  const [errors, setErrors] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [touched, setTouched] = useState({});

  const navigate = useNavigate();

  useEffect(() => {
    setAuthMeta({
      title: "Candidate Registration | Hireshala",
      description:
        "Create your candidate account to connect with top tech companies and internships.",
    });
  }, []);

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    runValidation(field);
  };

  // `overrides` carries the value just typed, since state hasn't updated yet
  const runValidation = (fieldKey, overrides = {}) => {
    const all = computeErrors({
      firstName: overrides.firstName ?? firstName,
      lastName: overrides.lastName ?? lastName,
      email: overrides.email ?? email,
      password: overrides.password ?? password,
      confirmPassword: overrides.confirmPassword ?? confirmPassword,
    });

    setErrors((prev) => (fieldKey ? { ...prev, [fieldKey]: all[fieldKey] } : all));
  };

  // strips anything that isn't a letter, space, apostrophe or hyphen
  const cleanName = (val) => val.replace(/[^a-zA-Z\s'-]/g, "").slice(0, NAME_MAX);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate all fields
    const newErrors = computeErrors({ firstName, lastName, email, password, confirmPassword });

    setErrors(newErrors);
    setTouched({
      firstName: true,
      lastName: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    // Stop if there are validation errors
    if (Object.values(newErrors).some((err) => err !== "")) {
      return;
    }

    setIsSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();

    try {
      // Step 1: Create unverified account on the server (server hashes password and sends OTP)
      const signupResult = await candidateSignup({
        firstName: trimmedFirstName,
        lastName: trimmedLastName,
        email: normalizedEmail,
        password,
        confirmPassword,
      });

      if (!signupResult.success) {
        const errorMessage = signupResult.message || "Failed to create account";
        
        // Show email-specific error if it's about duplicate/existing email
        if (errorMessage.toLowerCase().includes("already") || 
            errorMessage.toLowerCase().includes("verified") ||
            errorMessage.toLowerCase().includes("exist")) {
          setErrors((prev) => ({ ...prev, email: errorMessage }));
        }
        
        toast.error(errorMessage);
        return;
      }

      // Store only non-secret signup info for UI purposes (never store passwords in web storage)
      tokenStorage.setCandidateSignupInfo(trimmedFirstName, trimmedLastName, normalizedEmail);

      toast.success("Verification code sent! Please check your email.");
      setVerificationEmail(normalizedEmail);
      
    } catch (error) {
      console.error("❌ [CANDIDATE SIGNUP] Error:", error);
      
      const errorMessage = error?.response?.data?.message || 
                          error?.message || 
                          "An error occurred. Please try again.";
      
      // Handle email already exists error
      if (errorMessage.toLowerCase().includes("already") || 
          errorMessage.toLowerCase().includes("exist")) {
        setErrors((prev) => ({ ...prev, email: errorMessage }));
      }
      
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <CandidateAuthLayout
      onBack={() => (verificationEmail ? setVerificationEmail("") : navigate(-1))}
    >
      {verificationEmail ? (
        <CandidateOtpVerificationPanel
          email={verificationEmail}
          onBack={() => setVerificationEmail("")}
        />
      ) : (
        <>
          <h2 className="mb-1 text-[25px] font-semibold leading-tight text-[#101828] sm:text-[28px]">
            Create Candidate Account
          </h2>
          <p className="mb-4 text-[14px] leading-5 text-[#667085] sm:text-[15px]">
            Start Exploring Opportunities - It&apos;s Free
            <br className="hidden sm:block" />
            Join the community and start your professional journey today.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <AuthInput
                id="firstName"
                label="FIRST NAME"
                value={firstName}
                onChange={(e) => {
                  const val = cleanName(e.target.value);
                  setFirstName(val);
                  if (touched.firstName) runValidation("firstName", { firstName: val });
                }}
                onBlur={() => handleBlur("firstName")}
                error={errors.firstName}
                placeholder="Enter First Name"
                roundedClassName="rounded-[12px]"
                containerClassName="h-[50px] sm:h-[52px]"
                maxLength={NAME_MAX}
              />
              <AuthInput
                id="lastName"
                label="LAST NAME"
                value={lastName}
                onChange={(e) => {
                  const val = cleanName(e.target.value);
                  setLastName(val);
                  if (touched.lastName) runValidation("lastName", { lastName: val });
                }}
                onBlur={() => handleBlur("lastName")}
                error={errors.lastName}
                placeholder="Enter Last Name"
                roundedClassName="rounded-[12px]"
                containerClassName="h-[50px] sm:h-[52px]"
                maxLength={NAME_MAX}
              />
            </div>

            <AuthInput
              id="email"
              label="EMAIL ADDRESS"
              icon={Mail}
              type="email"
              value={email}
              onChange={(e) => {
                const val = e.target.value.slice(0, EMAIL_MAX);
                setEmail(val);
                if (touched.email) runValidation("email", { email: val });
              }}
              onBlur={() => handleBlur("email")}
              error={errors.email}
              placeholder="Enter Your Email"
              roundedClassName="rounded-[12px]"
              containerClassName="h-[50px] sm:h-[52px]"
              maxLength={EMAIL_MAX}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <AuthInput
                id="password"
                label="PASSWORD"
                icon={Lock}
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  const val = e.target.value.slice(0, PASSWORD_MAX);
                  setPassword(val);
                  if (touched.password) runValidation("password", { password: val });
                }}
                onBlur={() => handleBlur("password")}
                error={errors.password}
                placeholder="Enter Your Password"
                roundedClassName="rounded-[12px]"
                containerClassName="h-[50px] sm:h-[52px]"
                maxLength={PASSWORD_MAX}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="flex items-center text-[#94A3B8] hover:text-[#334155] transition-colors p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                }
              />

              <AuthInput
                id="confirmPassword"
                label="CONFIRM PASSWORD"
                icon={ShieldCheck}
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => {
                  const val = e.target.value.slice(0, PASSWORD_MAX);
                  setConfirmPassword(val);
                  if (touched.confirmPassword)
                    runValidation("confirmPassword", { confirmPassword: val });
                }}
                onBlur={() => handleBlur("confirmPassword")}
                error={errors.confirmPassword}
                placeholder="Confirm Your Password"
                roundedClassName="rounded-[12px]"
                containerClassName="h-[50px] sm:h-[52px]"
                maxLength={PASSWORD_MAX}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    className="flex items-center text-[#94A3B8] hover:text-[#334155] transition-colors p-1 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                }
              />
            </div>

            <PrimaryButton
              heightClassName="h-[50px] sm:h-[54px]"
              shadowClassName="shadow-[0_4px_12px_rgba(0,74,198,0.16)]"
              className="mt-1 rounded-[10px] text-[15px]"
              gradientClassName="bg-[linear-gradient(180deg,#003996_0%,#005DF6_100%)]"
              disabled={isSubmitting}
              loading={isSubmitting}
            >
              SignUp
            </PrimaryButton>
          </form>

          <AuthDivider text="OR" className="my-2 sm:my-3" />

          <GoogleButton
            buttonClassName="h-[50px] sm:h-[54px]"
            shadowClassName="shadow-none hover:shadow-sm"
          />

          <p className="mt-3 text-center text-[13px] text-[#667085] sm:text-[14px]">
            Already have an account?
            <Link
              to="/candidate-login"
              className="ml-1.5 font-semibold text-[#004AC6] hover:underline"
            >
              Log In
            </Link>
          </p>
        </>
      )}
    </CandidateAuthLayout>
  );
}