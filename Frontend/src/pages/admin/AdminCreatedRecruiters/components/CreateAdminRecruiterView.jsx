import { memo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, ShieldCheck } from "lucide-react";
import {
  EMPLOYEE_ID_MAX_LENGTH,
  validateEmail,
  isValidIndianMobileNumber,
  normalizeEmail,
  validateRecruiterEmployeeId,
} from "../../../../utils/helper/validation";

const COMPANY_SIZE_OPTIONS = [
  "1–10 employees",
  "11–50 employees",
  "51–200 employees",
  "201–500 employees",
  "500+ employees",
];

const INPUT_CLASS =
  "w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all bg-white";

const CreateAdminRecruiterView = memo(function CreateAdminRecruiterView({
  onBack,
  onCreateRecruiter,
}) {
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    contactNumber: "",
    whatsappNumber: "",
    designation: "HR Recruiter",
    employeeId: "",
    linkedinUrl: "",
    workLocation: "",
    password: "",
    confirmPassword: "",
    companyName: "",
    companyEmail: "",
    companySize: "11–50 employees",
    website: "",
    registrationNumber: "",
    headquartersLocation: "",
    fullAddress: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    const firstName = formData.firstName.trim();
    const lastName = formData.lastName.trim();
    const normalizedEmail = normalizeEmail(formData.email);
    const contactNumber = formData.contactNumber.trim();
    const designation = formData.designation.trim();
    const workLocation = formData.workLocation.trim();
    const companyName = formData.companyName.trim();

    if (firstName.length < 2 || firstName.length > 50 || !/^[A-Za-z ]+$/.test(firstName)) {
  setError("First name must be 2–50 characters and contain only letters and spaces.");
  return;
}
    if (lastName.length < 2 || lastName.length > 50 || !/^[A-Za-z ]+$/.test(lastName)) {
  setError("Last name must be 2–50 characters and contain only letters and spaces.");
  return;
}

const emailError = validateEmail(normalizedEmail, { maxLength: 254 });

if (emailError) {
  setError(emailError);
  return;
}

   if (!isValidIndianMobileNumber(contactNumber)) {
  setError("Please enter a valid 10-digit Indian contact number.");
  return;
}

if (
  formData.whatsappNumber.trim() &&
  !isValidIndianMobileNumber(formData.whatsappNumber)
) {
  setError("Please enter a valid 10-digit Indian WhatsApp number.");
  return;
}

    if (designation.length < 2) {
      setError("Designation must be at least 2 characters.");
      return;
    }

    const employeeIdError = validateRecruiterEmployeeId(formData.employeeId);
    if (employeeIdError) {
      setError(employeeIdError);
      return;
    }

    const linkedinUrl = formData.linkedinUrl.trim();
    if (
      linkedinUrl &&
      !/^https?:\/\//i.test(linkedinUrl) &&
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(linkedinUrl)
    ) {
      setError("LinkedIn Profile URL must use http or https.");
      return;
    }

    if (workLocation.length < 2) {
      setError("Please enter the recruiter's work location.");
      return;
    }

    if (companyName.length < 2) {
      setError("Company name must be at least 2 characters.");
      return;
    }

    const companyEmail = normalizeEmail(formData.companyEmail);
    if (companyEmail && !isValidEmailSyntax(companyEmail)) {
      setError("Please enter a valid official company email address.");
      return;
    }

    if (!formData.password || formData.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const payload = {
      firstName,
      lastName,
      email: normalizedEmail,
      password: formData.password,
      confirmPassword: formData.confirmPassword,
      contactNumber,
      whatsappNumber: formData.whatsappNumber.trim() || contactNumber,
      designation,
      employeeId: formData.employeeId.trim(),
      linkedinUrl,
      workLocation,
      companyName,
      companyEmail: companyEmail || normalizedEmail,
      companySize: formData.companySize || "11–50 employees",
      website: formData.website.trim(),
      registrationNumber: formData.registrationNumber.trim(),
      headquartersLocation:
        formData.headquartersLocation.trim() || workLocation,
      fullAddress:
        formData.fullAddress.trim() ||
        formData.headquartersLocation.trim() ||
        workLocation,
    };

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setError("");

    try {
      const result = await onCreateRecruiter?.(payload);
      if (result?.success) {
        onBack?.();
      } else if (result?.message) {
        setError(result.message);
      }
    } catch (err) {
      const message =
        err?.message || "Failed to create recruiter account. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 font-['Inter',sans-serif] animate-in fade-in duration-200">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs px-3.5 py-1.5 border border-slate-200 bg-white rounded-lg font-normal text-slate-600 hover:text-[#005DF6] hover:border-[#005DF6]/40 transition-colors cursor-pointer shadow-2xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Admin Created Recruiters</span>
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-[11px] font-normal text-slate-400 tracking-wider uppercase block mb-1">
            RECRUITER MANAGEMENT
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Create Recruiter Account
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Pre-Verified Account
            </span>
          </div>
          <p className="text-xs text-slate-500 font-normal mt-1">
            Create a recruiter login with company details. The account and linked company will be marked verified immediately.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 font-medium"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Card 01: Recruiter Personal & Login Credentials */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#005DF6] font-medium text-xs flex items-center justify-center shrink-0 border border-blue-100">
              01
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 tracking-tight">
                Recruiter Details & Login Credentials
              </h2>
              <p className="text-xs text-slate-400 font-normal mt-0.5">
                Enter the recruiter&apos;s personal details and login credentials.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="acr-first-name"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                First Name <span className="text-rose-500">*</span>
              </label>
              <input
  id="acr-first-name"
  type="text"
  required
  minLength={2}
  maxLength={50}
  value={formData.firstName}
  onChange={(e) => {
    const value = e.target.value;
    updateField("firstName", value);

    if (!value.trim()) {
      setFieldErrors(prev => ({ ...prev, firstName: "First name is required." }));
    } else if (value.trim().length < 2) {
      setFieldErrors(prev => ({ ...prev, firstName: "Minimum 2 characters required." }));
    } else if (value.length > 50) {
      setFieldErrors(prev => ({ ...prev, firstName: "Maximum 50 characters allowed." }));
    } else if (!/^[A-Za-z ]+$/.test(value)) {
      setFieldErrors(prev => ({ ...prev, firstName: "Only letters and spaces allowed." }));
    } else {
      setFieldErrors(prev => ({ ...prev, firstName: "" }));
    }
  }}
  placeholder="Enter first name"
  className={INPUT_CLASS}
/>
{fieldErrors.firstName && (
  <p className="mt-1 text-sm text-red-500">{fieldErrors.firstName}</p>
)}
            </div>

            <div>
              <label
                htmlFor="acr-last-name"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Last Name <span className="text-rose-500">*</span>
              </label>
              <input
  id="acr-last-name"
  type="text"
  required
  minLength={2}
  maxLength={50}
  value={formData.lastName}
  onChange={(e) => {
    const value = e.target.value;
    updateField("lastName", value);

    if (!value.trim()) {
      setFieldErrors(prev => ({ ...prev, lastName: "Last name is required." }));
    } else if (value.trim().length < 2) {
      setFieldErrors(prev => ({ ...prev, lastName: "Minimum 2 characters required." }));
    } else if (value.length > 50) {
      setFieldErrors(prev => ({ ...prev, lastName: "Maximum 50 characters allowed." }));
    } else if (!/^[A-Za-z ]+$/.test(value)) {
      setFieldErrors(prev => ({ ...prev, lastName: "Only letters and spaces allowed." }));
    } else {
      setFieldErrors(prev => ({ ...prev, lastName: "" }));
    }
  }}
  placeholder="Enter last name"
  className={INPUT_CLASS}
/>
{fieldErrors.lastName && (
  <p className="mt-1 text-sm text-red-500">{fieldErrors.lastName}</p>
)}
            </div>

            <div>
              <label
                htmlFor="acr-email"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Login / Work Email <span className="text-rose-500">*</span>
              </label>
              <input
  id="acr-email"
  type="email"
  required
  maxLength={254}
  value={formData.email}
  onChange={(e) => {
    const value = e.target.value;
    updateField("email", value);

    const email = value.trim().toLowerCase();

    if (!email) {
      setFieldErrors(prev => ({ ...prev, email: "Recruiter email is required." }));
    } else if (email.length > 254) {
      setFieldErrors(prev => ({ ...prev, email: "Maximum 254 characters allowed." }));
    } else if (!/^[^\s@]+@[^\s@]+\.(com|in)$/i.test(email)) {
      setFieldErrors(prev => ({ ...prev, email: "Enter a valid .com or .in email address." }));
    } else {
      setFieldErrors(prev => ({ ...prev, email: "" }));
    }
  }}
  placeholder="recruiter@company.com"
  className={INPUT_CLASS}
/>
{fieldErrors.email && (
  <p className="mt-1 text-sm text-red-500">{fieldErrors.email}</p>
)}
            </div>

            <div>
              <label
                htmlFor="acr-designation"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Designation <span className="text-rose-500">*</span>
              </label>
              <input
                id="acr-designation"
                type="text"
                required
                value={formData.designation}
                onChange={(e) => updateField("designation", e.target.value)}
                placeholder="e.g. HR Recruiter, Talent Acquisition Lead"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-employee-id"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Employee ID
              </label>
              <input
                id="acr-employee-id"
                type="text"
                maxLength={EMPLOYEE_ID_MAX_LENGTH}
                value={formData.employeeId}
                onChange={(e) => updateField("employeeId", e.target.value)}
                placeholder="e.g. EMP-1042"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-linkedin-url"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                LinkedIn Profile
              </label>
              <input
                id="acr-linkedin-url"
                type="url"
                value={formData.linkedinUrl}
                onChange={(e) => updateField("linkedinUrl", e.target.value)}
                placeholder="https://linkedin.com/in/username"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-contact-number"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Contact Number <span className="text-rose-500">*</span>
              </label>
              <input
               id="acr-contact-number"
               type="tel"
               inputMode="numeric"
               required
               maxLength={10}
               value={formData.contactNumber}
               onChange={(e) =>
               updateField("contactNumber", e.target.value.replace(/\D/g, "").slice(0, 10))
               }
              placeholder="Enter 10-digit contact number"
              className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-whatsapp-number"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                WhatsApp Number
              </label>
              <input
               id="acr-whatsapp-number"
               type="tel"
               inputMode="numeric"
               maxLength={10}
               value={formData.whatsappNumber}
               onChange={(e) =>
               updateField("whatsappNumber", e.target.value.replace(/\D/g, "").slice(0, 10))
              }
              placeholder="Enter 10-digit WhatsApp number"
              className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="acr-work-location"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Work Location <span className="text-rose-500">*</span>
              </label>
              <input
                id="acr-work-location"
                type="text"
                required
                value={formData.workLocation}
                onChange={(e) => updateField("workLocation", e.target.value)}
                placeholder="e.g. Bengaluru, India"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-password"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="acr-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={formData.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  placeholder="Minimum 8 characters"
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="acr-confirm-password"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Confirm Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="acr-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    updateField("confirmPassword", e.target.value)
                  }
                  placeholder="Re-enter password"
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                >
                  {showConfirmPassword ? (
                    <EyeOff size={15} />
                  ) : (
                    <Eye size={15} />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Card 02: Company Details */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#005DF6] font-medium text-xs flex items-center justify-center shrink-0 border border-blue-100">
              02
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 tracking-tight">
                Company Details
              </h2>
              <p className="text-xs text-slate-400 font-normal mt-0.5">
                Enter the verified company details linked to this recruiter account.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="acr-company-name"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Company Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="acr-company-name"
                type="text"
                required
                value={formData.companyName}
                onChange={(e) => updateField("companyName", e.target.value)}
                placeholder="Enter company / organization name"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-company-email"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Official Company Email
              </label>
              <input
                id="acr-company-email"
                type="email"
                value={formData.companyEmail}
                onChange={(e) => updateField("companyEmail", e.target.value)}
                placeholder="Defaults to recruiter login email"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-company-size"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Company Size
              </label>
              <select
                id="acr-company-size"
                value={formData.companySize}
                onChange={(e) => updateField("companySize", e.target.value)}
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                {COMPANY_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="acr-website"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Company Website
              </label>
              <input
                id="acr-website"
                type="url"
                value={formData.website}
                onChange={(e) => updateField("website", e.target.value)}
                placeholder="https://company.com"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-registration-number"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                CIN/REGISTRATION NUMBER
              </label>
              <input
                id="acr-registration-number"
                type="text"
                maxLength={100}
                value={formData.registrationNumber}
                onChange={(e) =>
                  updateField("registrationNumber", e.target.value)
                }
                placeholder="Enter CIN or registration number"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="acr-headquarters"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Headquarters Location
              </label>
              <input
                id="acr-headquarters"
                type="text"
                value={formData.headquartersLocation}
                onChange={(e) =>
                  updateField("headquartersLocation", e.target.value)
                }
                placeholder="Defaults to work location if blank"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="acr-full-address"
                className="text-xs font-medium text-slate-600 block mb-1.5"
              >
                Full Company Address
              </label>
              <input
                id="acr-full-address"
                type="text"
                value={formData.fullAddress}
                onChange={(e) => updateField("fullAddress", e.target.value)}
                placeholder="Defaults to headquarters / work location if blank"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Card 03: Automatic Verification Summary */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 font-medium text-xs flex items-center justify-center shrink-0 border border-emerald-100">
              03
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 tracking-tight">
                Automatic Verification Status
              </h2>
              <p className="text-xs text-slate-400 font-normal mt-0.5">
                Accounts created here skip pending review and are immediately active and verified.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              "Email Verified (No OTP needed)",
              "Recruiter Account Approved",
              "Company Status Verified",
              "Ready to Post Immediately",
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-emerald-800 text-xs font-medium"
              >
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Form Footer */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onBack}
            disabled={isSubmitting}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition cursor-pointer disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#012C95] hover:bg-[#002068] text-xs font-medium text-white shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck size={15} />
            <span>
              {isSubmitting
                ? "Creating Verified Account..."
                : "Create Verified Recruiter"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
});

export default CreateAdminRecruiterView;
