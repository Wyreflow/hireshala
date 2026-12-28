import { memo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft } from "lucide-react";
import ExpiryDatePicker from "./ExpiryDatePicker";
import {
  isValidManagedHrEmail,
  normalizeEmail,
} from "../../../../utils/helper/validation";

const getDefaultExpiry = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const CreateHrAccountView = memo(function CreateHrAccountView({
  onBack,
  onCreateHr,
}) {
  const [formData, setFormData] = useState({
    name: "",
    role: "",
    email: "",
    mobile: "",
    jobPostingLimit: "",
    portalExpiry: getDefaultExpiry(),
    status: "Active",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const emailInputRef = useRef(null);
  const isSubmittingRef = useRef(false);

  // Custom role and expiry states
  const [isCustomRole, setIsCustomRole] = useState(false);
  const [customRoleText, setCustomRoleText] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    if (
      !formData.name.trim() ||
      !formData.role.trim() ||
      !formData.email.trim() ||
      !formData.mobile.trim()
    ) {
      setError("Please fill in all required personal and contact details.");
      return;
    }

    const normalizedEmail = normalizeEmail(formData.email);
    if (!isValidManagedHrEmail(normalizedEmail)) {
      const invalidEmailMsg = "Please enter a valid email address.";
      setEmailError(invalidEmailMsg);
      setError(invalidEmailMsg);
      toast.error(invalidEmailMsg);
      emailInputRef.current?.focus();
      return;
    }

    if (!/^\d{10}$/.test(formData.mobile.trim())) {
      setError("Contact number must be a valid 10-digit number.");
      return;
    }

    const postingLimitNum = Number(formData.jobPostingLimit);
    if (
      !Number.isInteger(postingLimitNum) ||
      postingLimitNum < 1 ||
      postingLimitNum > 9999
    ) {
      setError("Job posting limit must be a whole number between 1 and 9999.");
      return;
    }

    if (!formData.portalExpiry) {
  setError("Please select a portal expiry date.");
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

    const initials = formData.name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

    const newHr = {
      id: `hr_${Date.now()}`,
      name: formData.name.trim(),
      email: normalizedEmail,
      mobile: formData.mobile.trim(),
      role: formData.role.trim(),
      password: formData.password,
      isManagedHiring: true,
      jobPostingLimit: Number(formData.jobPostingLimit) || 25,
      portalExpiry: formData.portalExpiry,
      status: formData.status,
      initials: initials || "HR",
      today: 0,
      thisMonth: 0,
      thisYear: 0,
      allTime: 0,
      paymentCollectedThisMonth: "0",
      paidApplicationsThisMonth: 0,
      amountThisMonth: 0,
      categories: ["Internships", "Fresher jobs"],
      postedJobs: [],
    };

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setError("");
    try {
      if (onCreateHr) {
        await onCreateHr(newHr);
      }
      onBack();
    } catch (err) {
      setError(err?.message || "Failed to create HR account on server. Please try again.");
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
          <span>Back to HR Accounts</span>
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-[11px] font-normal text-slate-400 tracking-wider uppercase block mb-1">
            HR ACCOUNT MANAGEMENT
          </span>
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Create HR Account
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-normal bg-emerald-50 text-emerald-600 border border-emerald-200/80">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              New Account
            </span>
          </div>
          <p className="text-xs text-slate-500 font-normal mt-1">
            Create an HR login and control job posting access and portal validity.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 font-medium">
          {error}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Card 01: Personal & Contact Details */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#005DF6] font-medium text-xs flex items-center justify-center shrink-0 border border-blue-100">
              01
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 tracking-tight">
                Personal & Contact Details
              </h2>
              <p className="text-xs text-slate-400 font-normal mt-0.5">
                Enter the HR member's information.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label
                htmlFor="create-hr-name"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="create-hr-name"
                type="text"
                required
                value={formData.name}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Enter full name"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
              />
            </div>

            {/* HR Role / Designation */}
            <div>
              <label
                htmlFor="create-hr-role"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                HR Role / Designation <span className="text-rose-500">*</span>
              </label>
              <select
                id="create-hr-role"
                required
                value={isCustomRole ? "Custom HR" : formData.role}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "Custom HR") {
                    setIsCustomRole(true);
                    setFormData((p) => ({ ...p, role: customRoleText.trim() || "Custom HR" }));
                  } else {
                    setIsCustomRole(false);
                    setFormData((p) => ({ ...p, role: val }));
                  }
                }}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] transition-all bg-white cursor-pointer"
              >
                <option value="">Select HR role</option>
                <option value="Senior HR Executive">Senior HR Executive</option>
                <option value="Talent Acquisition HR">Talent Acquisition HR</option>
                <option value="Recruitment Lead">Recruitment Lead</option>
                <option value="HR Specialist">HR Specialist</option>
                <option value="Technical Recruiter">Technical Recruiter</option>
                <option value="HR Generalist">HR Generalist</option>
                <option value="Custom HR">Custom HR</option>
              </select>

              {isCustomRole && (
                <div className="mt-2 animate-in fade-in duration-150">
                  <input
                    type="text"
                    required
                    value={customRoleText}
                    onChange={(e) => {
                      setCustomRoleText(e.target.value);
                      setFormData((p) => ({ ...p, role: e.target.value.trim() || "Custom HR" }));
                    }}
                    placeholder="Enter custom designation (e.g. Lead Talent Partner / HR Consultant)"
                    className="w-full h-10 px-3.5 rounded-xl border border-blue-200 text-xs text-slate-700 font-normal outline-none focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all bg-blue-50/20"
                  />
                  <span className="text-[11px] text-slate-400 font-normal block mt-1">
                    Custom designation saved as "{formData.role || "Custom HR"}"
                  </span>
                </div>
              )}
            </div>

            {/* Email ID */}
            <div>
              <label
                htmlFor="create-hr-email"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Email ID <span className="text-rose-500">*</span>
              </label>
              <input
                ref={emailInputRef}
                id="create-hr-email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={emailError ? "true" : "false"}
                aria-describedby={emailError ? "create-hr-email-error" : undefined}
                value={formData.email}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setFormData((p) => ({ ...p, email: nextVal }));
                  if (emailError && (!nextVal.trim() || isValidManagedHrEmail(nextVal))) {
                    setEmailError("");
                    if (error === "Please enter a valid email address.") {
                      setError("");
                    }
                  }
                }}
                onBlur={(e) => {
                  const raw = e.target.value;
                  if (raw.trim() && !isValidManagedHrEmail(raw)) {
                    setEmailError("Please enter a valid email address.");
                  } else {
                    setEmailError("");
                  }
                }}
                placeholder="hr@company.com"
                className={`w-full h-11 px-3.5 rounded-xl border text-xs text-slate-700 font-normal outline-none transition-all ${
                  emailError
                    ? "border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-500/20"
                    : "border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15"
                }`}
              />
              {emailError && (
                <p id="create-hr-email-error" className="text-[11px] text-rose-600 mt-1.5">
                  {emailError}
                </p>
              )}
            </div>

            {/* Contact Number */}
            <div>
              <label
                htmlFor="create-hr-mobile"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Contact Number <span className="text-rose-500">*</span>
              </label>
              <input
                id="create-hr-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={formData.mobile}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setFormData((p) => ({ ...p, mobile: digits }));
                }}
                placeholder="Enter mobile number"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Card 02: Portal Access & Limits */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#005DF6] font-medium text-xs flex items-center justify-center shrink-0 border border-blue-100">
              02
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 tracking-tight">
                Portal Access & Limits
              </h2>
              <p className="text-xs text-slate-400 font-normal mt-0.5">
                Set the posting allowance and expiry date.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Job Posting Limit */}
            <div>
              <label
                htmlFor="create-hr-job-limit"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Job Posting Limit <span className="text-rose-500">*</span>
              </label>
              <input
                id="create-hr-job-limit"
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                value={formData.jobPostingLimit}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setFormData((p) => ({
                    ...p,
                    jobPostingLimit: digits,
                  }));
                }}
                placeholder="e.g. 25 job posts"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
              />
              <span className="text-[11px] text-slate-400 font-normal block mt-1.5">
                Maximum job and internship posts this HR account can publish.
              </span>
            </div>

            {/* Portal Expiry Date - Selectable */}
<div>
  <label
    htmlFor="create-hr-portal-expiry"
    className="text-xs font-normal text-slate-600 block mb-1.5"
  >
    Portal Expiry Date <span className="text-rose-500">*</span>
  </label>
  <ExpiryDatePicker
    id="create-hr-portal-expiry"
    value={formData.portalExpiry}
    onChange={(date) =>
      setFormData((p) => ({ ...p, portalExpiry: date }))
    }
  />
  <span className="text-[11px] text-slate-400 font-normal block mt-1.5">
    HR login stops working after this date.
  </span>
</div>
</div>

              

          {/* Account Status Radio Cards */}
          <div>
            <span className="text-xs font-normal text-slate-600 block mb-2">
              Account Status <span className="text-rose-500">*</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Option 1: Active */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 transition-all ${formData.status === "Active"
                  ? "border-[#005DF6] bg-blue-50/20 shadow-xs"
                  : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
              >
                <input
                  id="create-hr-status-active"
                  type="radio"
                  name="accountStatus"
                  value="Active"
                  checked={formData.status === "Active"}
                  onChange={() =>
                    setFormData((p) => ({ ...p, status: "Active" }))
                  }
                  className="mt-0.5 accent-[#005DF6] cursor-pointer"
                />
                <label
                  htmlFor="create-hr-status-active"
                  className="flex-1 text-xs font-medium text-slate-700 block cursor-pointer"
                >
                  Active
                  <span className="text-xs text-slate-400 font-normal block mt-0.5">
                    HR can access the portal.
                  </span>
                </label>
              </div>

              {/* Option 2: Inactive */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 transition-all ${formData.status === "Inactive"
                  ? "border-[#005DF6] bg-blue-50/20 shadow-xs"
                  : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
              >
                <input
                  id="create-hr-status-inactive"
                  type="radio"
                  name="accountStatus"
                  value="Inactive"
                  checked={formData.status === "Inactive"}
                  onChange={() =>
                    setFormData((p) => ({ ...p, status: "Inactive" }))
                  }
                  className="mt-0.5 accent-[#005DF6] cursor-pointer"
                />
                <label
                  htmlFor="create-hr-status-inactive"
                  className="flex-1 text-xs font-medium text-slate-700 block cursor-pointer"
                >
                  Inactive
                  <span className="text-xs text-slate-400 font-normal block mt-0.5">
                    HR access remains disabled.
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Card 03: Login Credentials */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#005DF6] font-medium text-xs flex items-center justify-center shrink-0 border border-blue-100">
              03
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800 tracking-tight">
                Login Credentials
              </h2>
              <p className="text-xs text-slate-400 font-normal mt-0.5">
                Create the password for HR portal sign-in.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Password */}
            <div>
              <label
                htmlFor="create-hr-password"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="create-hr-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder="Create password"
                  className="w-full h-11 pl-3.5 pr-14 rounded-xl border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#005DF6] hover:text-[#004ECC] cursor-pointer"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <span className="text-[11px] text-slate-400 font-normal block mt-1.5">
                Minimum 8 characters.
              </span>
            </div>

            {/* Confirm Password */}
            <div>
              <label
                htmlFor="create-hr-confirm-password"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Confirm Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="create-hr-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  placeholder="Confirm password"
                  className="w-full h-11 pl-3.5 pr-14 rounded-xl border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#005DF6] hover:text-[#004ECC] cursor-pointer"
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>
              <span className="text-[11px] text-slate-400 font-normal block mt-1.5">
                Enter the same password again.
              </span>
            </div>
          </div>

          {/* Security Alert Banner */}
          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-100/80 text-xs text-slate-600 flex items-start gap-2.5 font-normal">
            <span className="text-sm shrink-0">🔒</span>
            <div className="leading-relaxed">
              <span className="font-medium text-slate-700">Security:</span> Account will be securely registered in MongoDB and credentials will be active immediately for the Premium HR Recruiter portal.
            </div>
          </div>
        </div>

        {/* Footer action buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <span className="text-xs text-slate-400 font-normal self-start sm:self-auto">
            * Required fields
          </span>
          <div className="flex items-center gap-3 self-end sm:self-auto">
            <button
              type="button"
              onClick={onBack}
              className="px-6 py-2.5 rounded-xl border border-slate-200 text-xs font-normal text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#005DF6] hover:bg-[#004ECC] text-white text-xs font-medium shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{isSubmitting ? "Creating Account..." : "+ Create HR Account"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
});

export default CreateHrAccountView;
