import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";

import RecruiterLeftHero from "../components/RecruiterLeftHero";
import {
  getCompanyDirectory,
  recruiterSignup,
} from "../../../services/recruiter/recruiter-auth";
import { tokenStorage } from "../../../utils/helper/tokenStorage";
import BackButton from "../CandidateLogin/components/BackButton";

import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Building2,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import {
  validateEmail,
  validatePassword,
  validateConfirmPassword,
  validateName,
  validateCompany,
  setAuthMeta,
} from "../utils/authValidators";

const NAME_MAX = 50;
const COMPANY_MAX = 100;
const EMAIL_MAX = 100;
const PASSWORD_MAX = 50;

export default function RecruiterSignup() {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [company, setCompany] = useState("");
  const [companyId, setCompanyId] = useState(null);
  const [directoryCompanies, setDirectoryCompanies] = useState([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const [isCompanyDropdownOpen, setIsCompanyDropdownOpen] = useState(false);
  const companyDropdownRef = useRef(null);

  useEffect(() => {
    if (!isCompanyDropdownOpen) return undefined;

    let isActive = true;
    const timer = setTimeout(async () => {
      const result = await getCompanyDirectory({
        search: company.trim(),
        limit: 20,
      });
      if (!isActive || !result?.success) return;

      const companies = result.data?.data?.companies || result.data?.companies || [];
      setDirectoryCompanies(
        companies.map((item) => ({
          id: item._id,
          companyName: item.organizationName,
          companyType: item.companyType,
          companyIcon:
            typeof item.logo === "string"
              ? item.logo
              : item.logo?.url || item.logo?.secureUrl,
        }))
      );
    }, 200);

    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [company, isCompanyDropdownOpen]);

  const filteredCompanies = useMemo(
    () => directoryCompanies.filter((c) => c.companyName),
    [directoryCompanies]
  );

  const handleSelectCompany = (comp) => {
    const selectedName = comp.companyName;
    setCompany(selectedName);
    setCompanyId(comp.id || null);
    localStorage.setItem("recruiterSelectedCompany", selectedName);
    localStorage.setItem("recruiter-company", selectedName);
    if (comp.companyWebsite) {
      localStorage.setItem("recruiterSelectedCompanyWebsite", comp.companyWebsite);
    }
    setIsCompanyDropdownOpen(false);
    setErrors((prev) => ({ ...prev, company: "" }));
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        companyDropdownRef.current &&
        !companyDropdownRef.current.contains(e.target)
      ) {
        setIsCompanyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    setAuthMeta({
      title: "Recruiter Registration | Hireshala",
      description:
        "Register your company on Hireshala to hire top candidates and interns.",
    });
  }, []);

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    runValidation(field);
  };

  // `overrides` carries the value just typed, since state hasn't updated yet
  const runValidation = (fieldKey, overrides = {}) => {
    const fName = overrides.firstName ?? firstName;
    const lName = overrides.lastName ?? lastName;
    const org = overrides.company ?? company;
    const mail = overrides.email ?? email;
    const pass = overrides.password ?? password;
    const confirmPass = overrides.confirmPassword ?? confirmPassword;

    setErrors((prev) => {
      const updated = { ...prev };
      if (!fieldKey || fieldKey === "firstName")
        updated.firstName = validateName(fName, "First Name");
      if (!fieldKey || fieldKey === "lastName")
        updated.lastName = validateName(lName, "Last Name");
      if (!fieldKey || fieldKey === "company")
        updated.company = validateCompany(org, { maxLength: COMPANY_MAX });
      if (!fieldKey || fieldKey === "email")
        updated.email = validateEmail(mail, {
          allowAllTlds: true,
          maxLength: EMAIL_MAX,
        });
      if (!fieldKey || fieldKey === "password")
        updated.password = validatePassword(pass, {
          minLength: 8,
          maxLength: PASSWORD_MAX,
          strict: true,
        });
      if (!fieldKey || fieldKey === "confirmPassword")
        updated.confirmPassword = validateConfirmPassword(pass, confirmPass);
      return updated;
    });
  };

  // strips anything that isn't a letter, space, apostrophe or hyphen
  const cleanName = (val) =>
    val.replace(/[^a-zA-Z\s'-]/g, "").slice(0, NAME_MAX);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate all fields
    const newErrors = {
      firstName: validateName(firstName, "First Name"),
      lastName: validateName(lastName, "Last Name"),
      company: validateCompany(company, { maxLength: COMPANY_MAX }),
      email: validateEmail(email, { allowAllTlds: true, maxLength: EMAIL_MAX }),
      password: validatePassword(password, {
        minLength: 8,
        maxLength: PASSWORD_MAX,
        strict: true,
      }),
      confirmPassword: validateConfirmPassword(password, confirmPassword),
    };

    setErrors(newErrors);
    setTouched({
      firstName: true,
      lastName: true,
      company: true,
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

    try {
      // Step 1: Create unverified recruiter account on the server (server hashes password and sends OTP)
      console.log("🚀 [RECRUITER SIGNUP] Creating unverified account and sending OTP...");
      const signupResult = await recruiterSignup({
        firstName,
        lastName,
        companyName: company,
        companyId,
        email: normalizedEmail,
        password,
        confirmPassword,
      });

      if (!signupResult.success) {
        const errorMessage =
          signupResult.message || "Failed to create account";

        // Show email-specific error if it's about duplicate/existing email
        if (
          errorMessage.toLowerCase().includes("already") ||
          errorMessage.toLowerCase().includes("verified") ||
          errorMessage.toLowerCase().includes("exist")
        ) {
          setErrors((prev) => ({ ...prev, email: errorMessage }));
        }

        toast.error(errorMessage);
        return;
      }

      console.log("✅ [RECRUITER SIGNUP] Unverified account created and OTP sent");

      // Store only non-secret signup info for UI purposes (never store passwords in web storage)
      tokenStorage.setRecruiterSignupInfo?.(
        firstName,
        lastName,
        normalizedEmail,
        company,
      );
      if (company) {
        localStorage.setItem("recruiterSelectedCompany", company);
        localStorage.setItem("recruiter-company", company);
      }

      toast.success("Verification code sent! Please check your email.");
      navigate("/recruiter-email-verification", {
        state: { email: normalizedEmail, fromSignup: true },
      });
    } catch (error) {
      console.error("❌ [RECRUITER SIGNUP] Error:", error);

      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        "An error occurred. Please try again.";

      // Handle email already exists error
      if (
        errorMessage.toLowerCase().includes("already") ||
        errorMessage.toLowerCase().includes("exist")
      ) {
        setErrors((prev) => ({ ...prev, email: errorMessage }));
      }

      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    navigate("/");
  };

  return (
    <div
      className="flex min-h-dvh min-h-screen w-full flex-col overflow-x-hidden bg-[#004AC6] lg:h-screen lg:max-h-screen lg:flex-row lg:bg-white lg:overflow-hidden"
      style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
    >
      {/* LEFT HERO */}
      <RecruiterLeftHero variant="registration" />
  
      {/* RIGHT PANEL */}
      <div className="flex w-full flex-1 lg:h-full lg:overflow-hidden">
  <div
    className="
      relative
      flex
      flex-1
      items-start
      justify-center
      w-full
      lg:w-1/2
      lg:items-center
      lg:bg-white

      px-0
      py-0
      lg:px-12
      lg:py-10

      overflow-visible
      lg:overflow-y-auto
    "
  >
    {/* =====================================
        DESKTOP BACK BUTTON
        ===================================== */}
    <div className="absolute left-0 top-0 z-30 hidden h-full w-full pointer-events-none lg:block">
      <div className="pointer-events-auto">
        <BackButton
          onClick={handleBack}
          className=" left-5 top-5 md:left-12 md:top-9"
        />
      </div>
    </div>

    {/* =====================================
        FORM CARD
        ===================================== */}
    <div
      className="
        relative
        z-10
        w-full
        max-w-full

        -mt-16
        sm:-mt-24

        rounded-t-[32px]
        sm:rounded-t-[40px]

        bg-white

        px-6
        pt-5
        pb-8

        sm:px-9
        sm:pt-9
        sm:pb-9

        shadow-lg

        lg:mt-0
        lg:max-w-md
        xl:max-w-[460px]

        lg:rounded-none
        lg:px-0
        lg:py-0
        lg:shadow-none
        lg:border-none
      "
    >

      {/* =====================================
          MOBILE BACK BUTTON
          ===================================== */}
      <div
        className="
          relative
          mb-7
          flex
          h-11
          w-full
          items-center
          lg:hidden
        "
      >
        <BackButton
          onClick={handleBack}
          className="left-0 top-0"
        />
      </div>

      {/* =====================================
          HEADING
          ===================================== */}
      <h1
        className="
          mb-2
          text-2xl
          font-bold
          leading-tight
          text-[#101828]

          sm:text-3xl

          lg:mb-3
          lg:text-4xl
        "
      >
        Recruiter Registration
      </h1>

      <p
        className="
          mb-6
          text-sm
          leading-relaxed
          text-[#667085]

          sm:text-base

          lg:mb-10
        "
      >
        Expand your team with India's Top talent.
      </p>
  
            <form
              noValidate
              onSubmit={handleSubmit}
              className="space-y-4 sm:space-y-5 lg:space-y-7"
            >
              {/* FIRST + LAST NAME */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6">
                <div>
                  <label
                    htmlFor="firstName"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#101828]"
                  >
                    First Name
                  </label>
  
                  <input
                    id="firstName"
                    type="text"
                    value={firstName}
                    maxLength={NAME_MAX}
                    onChange={(e) => {
                      const val = cleanName(e.target.value);
  
                      setFirstName(val);
  
                      if (touched.firstName) {
                        runValidation("firstName", {
                          firstName: val,
                        });
                      }
                    }}
                    onBlur={() => handleBlur("firstName")}
                    placeholder="John"
                    className={`h-11 w-full rounded-xl border bg-gray-50 px-4 text-sm outline-none transition placeholder:text-gray-400 ${
                      errors.firstName
                        ? "border-red-400 focus:border-red-500"
                        : "border-gray-200 focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
                    }`}
                  />
  
                  {errors.firstName && (
                    <p className="mt-1 text-xs font-medium text-red-500">
                      {errors.firstName}
                    </p>
                  )}
                </div>
  
                <div>
                  <label
                    htmlFor="lastName"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#101828]"
                  >
                    Last Name
                  </label>
  
                  <input
                    id="lastName"
                    type="text"
                    value={lastName}
                    maxLength={NAME_MAX}
                    onChange={(e) => {
                      const val = cleanName(e.target.value);
  
                      setLastName(val);
  
                      if (touched.lastName) {
                        runValidation("lastName", {
                          lastName: val,
                        });
                      }
                    }}
                    onBlur={() => handleBlur("lastName")}
                    placeholder="Doe"
                    className={`h-11 w-full rounded-xl border bg-gray-50 px-4 text-sm outline-none transition placeholder:text-gray-400 ${
                      errors.lastName
                        ? "border-red-400 focus:border-red-500"
                        : "border-gray-200 focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
                    }`}
                  />
  
                  {errors.lastName && (
                    <p className="mt-1 text-xs font-medium text-red-500">
                      {errors.lastName}
                    </p>
                  )}
                </div>
              </div>
  
              {/* COMPANY */}
              <div className="relative" ref={companyDropdownRef}>
                <label
                  htmlFor="company"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#101828]"
                >
                  Company / Organization
                </label>

                <div className="relative">
                  <Building2
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                  />

                  <input
                    id="company"
                    type="text"
                    value={company}
                    maxLength={COMPANY_MAX}
                    autoComplete="off"
                    onChange={(e) => {
                      const val = e.target.value.slice(0, COMPANY_MAX);

                      setCompany(val);
                      setCompanyId(null);
                      localStorage.setItem("recruiterSelectedCompany", val);
                      localStorage.setItem("recruiter-company", val);
                      if (!isCompanyDropdownOpen) setIsCompanyDropdownOpen(true);

                      if (touched.company) {
                        runValidation("company", {
                          company: val,
                        });
                      }
                    }}
                    onFocus={() => setIsCompanyDropdownOpen(true)}
                    onBlur={() => handleBlur("company")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        if (filteredCompanies.length > 0 && company.trim()) {
                          const exactMatch = filteredCompanies.find(
                            (c) =>
                              c.companyName.toLowerCase() ===
                              company.trim().toLowerCase()
                          );
                          if (exactMatch) {
                            handleSelectCompany(exactMatch);
                          }
                        }
                        setIsCompanyDropdownOpen(false);
                      } else if (e.key === "Escape") {
                        setIsCompanyDropdownOpen(false);
                      }
                    }}
                    placeholder="Enter Company Name"
                    className={`h-11 w-full rounded-xl border bg-gray-50 pl-11 pr-10 text-sm outline-none transition placeholder:text-gray-400 ${
                      errors.company
                        ? "border-red-400 focus:border-red-500"
                        : isCompanyDropdownOpen
                        ? "border-[#155EEF] ring-2 ring-[#155EEF]/20"
                        : "border-gray-200 focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
                    }`}
                  />

                  {/* Dropdown Chevron inside the box */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsCompanyDropdownOpen((prev) => !prev);
                    }}
                    className="absolute right-0 top-0 bottom-0 px-3 text-slate-400 hover:text-slate-600 flex items-center justify-center transition cursor-pointer"
                    title="View directory companies"
                    tabIndex={-1}
                  >
                    <ChevronDown
                      size={18}
                      className={`transition-transform duration-200 ${
                        isCompanyDropdownOpen ? "rotate-180 text-[#155EEF]" : ""
                      }`}
                    />
                  </button>
                </div>

                {/* Dropdown Suggestions */}
                {isCompanyDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden py-1 max-h-56 overflow-y-auto animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="px-3.5 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                      <span>Directory Companies</span>
                      <span className="text-[10px] font-normal text-slate-400">
                        Click to select
                      </span>
                    </div>

                    {filteredCompanies.length > 0 ? (
                      filteredCompanies.map((c) => {
                        const isSelected =
                          c.companyName.toLowerCase() ===
                          company.toLowerCase().trim();
                        return (
                          <button
                            key={c.id || c.companyName}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectCompany(c);
                            }}
                            className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition cursor-pointer ${
                              isSelected
                                ? "bg-blue-50 text-[#155EEF] font-bold"
                                : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium"
                            }`}
                          >
                            <span>{c.companyName}</span>
                            {c.companyIcon ? (
                              <img
                                src={c.companyIcon}
                                alt={c.companyName}
                                className="w-5 h-5 object-contain shrink-0" loading="lazy" decoding="async" width="20" height="20" />
                            ) : (
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded font-normal ${
                                  isSelected
                                    ? "bg-blue-100 text-[#155EEF]"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {c.companyType || "Company"}
                              </span>
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setIsCompanyDropdownOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-xs text-slate-600 bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer flex items-center justify-between transition"
                      >
                        <span>
                          Use &quot;<strong className="text-slate-900">{company}</strong>&quot; as custom company
                        </span>
                        <span className="text-[10px] text-blue-600 font-medium">Custom</span>
                      </button>
                    )}
                  </div>
                )}

                {errors.company && (
                  <p className="mt-1 text-xs font-medium text-red-500">
                    {errors.company}
                  </p>
                )}
              </div>
  
              {/* EMAIL */}
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#101828]"
                >
                  Email Address
                </label>
  
                <div className="relative">
                  <Mail
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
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
                        runValidation("email", {
                          email: val,
                        });
                      }
                    }}
                    onBlur={() => handleBlur("email")}
                    placeholder="name@company.com"
                    className={`h-11 w-full rounded-xl border bg-gray-50 pl-11 pr-4 text-sm outline-none transition placeholder:text-gray-400 ${
                      errors.email
                        ? "border-red-400 focus:border-red-500"
                        : "border-gray-200 focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
                    }`}
                  />
                </div>
  
                {errors.email && (
                  <p className="mt-1 text-xs font-medium text-red-500">
                    {errors.email}
                  </p>
                )}
              </div>
  
              {/* PASSWORDS */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6">
                {/* PASSWORD */}
                <div>
                  <label
                    htmlFor="password"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#101828]"
                  >
                    Password
                  </label>
  
                  <div className="relative">
                    <Lock
                      size={18}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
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
                          runValidation("password", {
                            password: val,
                          });
                        }
                      }}
                      onBlur={() => handleBlur("password")}
                      placeholder="••••••••"
                      className={`h-11 w-full rounded-xl border bg-gray-50 pl-11 pr-10 text-sm outline-none transition placeholder:text-gray-400 ${
                        errors.password
                          ? "border-red-400 focus:border-red-500"
                          : "border-gray-200 focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
                      }`}
                    />
  
                    <button
                      type="button"
                      onClick={() =>
                        setShowPassword((prev) => !prev)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-gray-400 transition hover:text-gray-600"
                    >
                      {showPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
  
                  {errors.password && (
                    <p className="mt-1 text-xs font-medium text-red-500">
                      {errors.password}
                    </p>
                  )}
                </div>
  
                {/* CONFIRM PASSWORD */}
                <div>
                  <label
                    htmlFor="confirmPassword"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#101828]"
                  >
                    Confirm Password
                  </label>
  
                  <div className="relative">
                    <ShieldCheck
                      size={18}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                    />
  
                    <input
                      id="confirmPassword"
                      type={
                        showConfirmPassword
                          ? "text"
                          : "password"
                      }
                      value={confirmPassword}
                      maxLength={PASSWORD_MAX}
                      onChange={(e) => {
                        const val = e.target.value.slice(
                          0,
                          PASSWORD_MAX
                        );
  
                        setConfirmPassword(val);
  
                        if (touched.confirmPassword) {
                          runValidation("confirmPassword", {
                            confirmPassword: val,
                          });
                        }
                      }}
                      onBlur={() =>
                        handleBlur("confirmPassword")
                      }
                      placeholder="••••••••"
                      className={`h-11 w-full rounded-xl border bg-gray-50 pl-11 pr-10 text-sm outline-none transition placeholder:text-gray-400 ${
                        errors.confirmPassword
                          ? "border-red-400 focus:border-red-500"
                          : "border-gray-200 focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
                      }`}
                    />
  
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword((prev) => !prev)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-gray-400 transition hover:text-gray-600"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
  
                  {errors.confirmPassword && (
                    <p className="mt-1 text-xs font-medium text-red-500">
                      {errors.confirmPassword}
                    </p>
                  )}
                </div>
              </div>
  
              {/* SUBMIT */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#1A5CF0] to-[#0A36A9] text-base font-bold text-white shadow-md transition-all duration-200 hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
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
  
                    Creating Account...
                  </span>
                ) : (
                  "SignUp"
                )}
              </button>
            </form>
  
            {/* LOGIN */}
            <p className="mt-5 text-center text-sm text-[#667085]">
              Already have an account?{" "}
              <Link
                to="/recruiter-login"
                className="font-bold text-[#155EEF] hover:underline"
              >
                Login
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
