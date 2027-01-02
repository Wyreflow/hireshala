import { useState, useEffect, useCallback } from "react";
import { X, Loader2, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { submitManagedHiring } from "../../../../services/recruiter/managedHiring";
import { HIRING_MODEL_OPTIONS } from "../../../../constants/managedHiring";
import Select from "../../../../components/Common_ui/Select/Select";
import MultiSelect from "../../../../components/Common_ui/Select/MultiSelect";

const SECTION_HEADING_CLASS =
  "text-lg sm:text-xl font-bold text-slate-900 font-hanken pb-2.5 mb-4 border-b border-slate-200";

const INITIAL_FORM = {
  companyName: "",
  contactPerson: "",
  personDesignation: "",
  workEmail: "",
  phone: "",
  website: "",
  companyAddress: "",
  country: "",
  jobRole: "",
  hiringType: [],
  hiringModel: "",
  candidateType: [],
  numberOfOpenings: "",
  jobLocation: "",
  experienceRequired: "",
  salaryRange: "",
  hiringTimeline: "",
  jobDetails: "",
};

const LIMITS = {
  companyName: 60,
  contactPerson: 50,
  personDesignation: 50,
  workEmail: 80,
  website: 100,
  companyAddress: 150,
  country: 56,
  jobRole: 60,
  numberOfOpenings: 4,
  jobLocation: 60,
  experienceRequired: 30,
  salaryRange: 40,
  jobDetails: 1000,
};

// Reusable Input Field Component (matched in height, border, and spacing with Select/MultiSelect)
const InputField = ({
  label,
  name,
  type = "text",
  placeholder,
  required,
  value,
  error,
  onChange,
  className = "",
}) => (
  <div className={`w-full flex flex-col gap-1.5 ${className}`}>
    <label
      htmlFor={name}
      className="block text-sm font-bold text-gray-800 select-none"
    >
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    <input
      id={name}
      type={type}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`w-full h-12 px-4 text-sm font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal border rounded-xl outline-none transition-all duration-200 ${
        error
          ? "border-red-500 bg-red-50/30 focus:ring-2 focus:ring-red-200"
          : "border-[#D1D5DB] bg-white hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
      }`}
    />
    {error && (
      <span className="text-xs text-red-500 font-medium mt-0.5">{error}</span>
    )}
  </div>
);

const TalkToHiringTeamModal = ({ isOpen, onClose }) => {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [touched, setTouched] = useState({});
  const [limitHit, setLimitHit] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleDone = useCallback(() => {
    setIsSubmitted(false);
    setFormData(INITIAL_FORM);
    setTouched({});
    setLimitHit(""); 
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => e.key === "Escape" && handleDone();
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, handleDone]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    let { name, value } = e.target;

    // Contact Person Name & Person Designation: Only letters, spaces, dots, and hyphens (no numbers/symbols)
    if (name === "contactPerson" || name === "personDesignation") {
      value = value.replace(/[^a-zA-Z\s.-]/g, "");
    }

    // Phone / WhatsApp: Only numbers (0-9) and max 10 digits
    if (name === "phone") {
      value = value.replace(/\D/g, "").slice(0, 10);
    }

    // Number of Openings: Only positive numbers
    if (name === "numberOfOpenings") {
      value = value.replace(/\D/g, "");
    }

    const max = LIMITS[name];
    const tooLong = Boolean(max) && value.length > max;
    setLimitHit(tooLong ? name : "");
    if (tooLong) value = value.slice(0, max);

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleChipToggle = (name, option) => {
    setFormData((prev) => {
      const current = Array.isArray(prev[name])
        ? prev[name]
        : prev[name]
          ? [prev[name]]
          : [];
      const updated = current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option];
      return { ...prev, [name]: updated };
    });
  };

  const validate = () => {
    const errs = {};
    const f = formData;

    if (!f.companyName.trim()) errs.companyName = "Company Name is required";
    else if (f.companyName.trim().length < 2)
      errs.companyName = "Company Name must be at least 2 characters";

    if (!f.contactPerson.trim()) {
      errs.contactPerson = "Contact Person Name is required";
    } else if (!/^[a-zA-Z\s.-]+$/.test(f.contactPerson.trim())) {
      errs.contactPerson = "Contact Person Name should contain only letters";
    }

    if (!f.personDesignation.trim()) {
      errs.personDesignation = "Person Designation is required";
    } else if (!/^[a-zA-Z\s.-]+$/.test(f.personDesignation.trim())) {
      errs.personDesignation = "Person Designation should contain only letters";
    }

    if (!f.workEmail.trim()) errs.workEmail = "Work Email is required";
    else if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(f.workEmail.trim()))
      errs.workEmail = "Enter a valid work email address";

    const phoneDigits = f.phone.trim();
    if (!phoneDigits) {
      errs.phone = "Phone / WhatsApp number is required";
    } else if (phoneDigits.length !== 10) {
      errs.phone = "Phone number must be exactly 10 digits";
    } else if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      errs.phone =
        "Enter a valid 10-digit Indian mobile number (starts with 6-9)";
    }

    const websiteRegex =
      /^(?:https?:\/\/)?(?:www\.)?(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/;
    if (!f.website.trim()) {
      errs.website = "Company Website is required";
    } else if (!websiteRegex.test(f.website.trim())) {
      errs.website =
        "Enter a valid website URL (e.g. https://company.com or company.com)";
    }

    if (!f.companyAddress.trim())
      errs.companyAddress = "Company Address is required";
    if (!f.country.trim()) errs.country = "Country is required";
    if (!f.jobRole.trim()) errs.jobRole = "Job Role / Position is required";

    const isMultiEmpty = (val) =>
      !val ||
      (Array.isArray(val) && val.length === 0) ||
      (typeof val === "string" && !val.trim());
    if (isMultiEmpty(f.hiringType))
      errs.hiringType = "Please select at least one hiring type";
    if (isMultiEmpty(f.candidateType))
      errs.candidateType = "Please select at least one candidate type";

    const openingsStr = String(f.numberOfOpenings || "").trim();
    if (!openingsStr) errs.numberOfOpenings = "Number of Openings is required";

    if (!String(f.jobLocation || "").trim())
      errs.jobLocation = "Job Location is required";
    if (!f.salaryRange.trim())
      errs.salaryRange = "Salary / Stipend Range is required";
    if (!f.hiringTimeline)
      errs.hiringTimeline = "Please select expected hiring timeline";
    if (!f.hiringModel) errs.hiringModel = "Please select a hiring model";

    if (!f.jobDetails.trim()) {
      errs.jobDetails = "Hiring Requirement / Job Details are required";
    } else if (f.jobDetails.trim().length < 20) {
      errs.jobDetails = "Job details must be at least 20 characters";
    }

    Object.entries(LIMITS).forEach(([key, max]) => {
      if (f[key].length > max) errs[key] = "Character limit exceeded";
    });
    // Backend needs at least 2 characters in these fields
    [
      "contactPerson",
      "personDesignation",
      "companyAddress",
      "country",
      "jobRole",
    ].forEach((key) => {
      if (f[key].trim().length === 1)
        errs[key] = "Minimum 2 characters required";
    });

    return errs;
  };

  const fieldErrors = validate();
  const isFormValid = Object.keys(fieldErrors).length === 0;
  const errors = Object.fromEntries(
    Object.entries(fieldErrors).filter(([key]) => touched[key]),
  );
  if (limitHit) errors[limitHit] = "Character limit exceeded";

  const handleBlur = (e) => {
    const { name } = e.target;
    setLimitHit("");
    if (name) setTouched((prev) => ({ ...prev, [name]: true }));
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!isFormValid) return;

    setIsSubmitting(true);
    try {
      const payload = {
        companyName: (formData.companyName || "").trim(),
        contactPersonName: (formData.contactPerson || "").trim(),
        personDesignation: (formData.personDesignation || "").trim(),
        designation: (formData.personDesignation || "").trim(),
        workEmail: (formData.workEmail || "").trim(),
        phoneNumber: (formData.phone || "").trim(),
        companyWebsite: (formData.website || "").trim(),
        companyAddress: (formData.companyAddress || "").trim(),
        country: (formData.country || "").trim(),
        jobRole: (formData.jobRole || "").trim(),
        hiringType: Array.isArray(formData.hiringType)
          ? formData.hiringType.join(", ")
          : formData.hiringType || "",
        candidateType: Array.isArray(formData.candidateType)
          ? formData.candidateType.join(", ")
          : formData.candidateType || "",
        numberOfOpenings: Number(formData.numberOfOpenings) || 1,
        jobLocation: String(formData.jobLocation || "").trim(),
        experienceRequired: (formData.experienceRequired || "").trim(),
        salaryRange: (formData.salaryRange || "").trim(),
        expectedHiringTimeline: formData.hiringTimeline || "Within 30 Days",
        hiringModel: formData.hiringModel || "",
        hiringRequirement: (formData.jobDetails || "").trim(),
      };

      const res = await submitManagedHiring(payload);

      if (res?.success) {
        setIsSubmitted(true);
        toast.success(
          res?.data?.message ||
            res?.message ||
            "Hiring requirement submitted successfully!",
        );
      } else {
        const backendError =
          (Array.isArray(res?.data?.code) && res?.data?.code[0]) ||
          (Array.isArray(res?.error?.code) && res?.error?.code[0]) ||
          (Array.isArray(res?.code) && res?.code[0]) ||
          res?.message ||
          res?.error?.message ||
          "Validation failed. Please check your inputs.";

        toast.error(backendError);
      }
    } catch (err) {
      console.error("❌ Error in handleSubmit:", err);
      toast.error("Something went wrong while submitting. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ================= THANK YOU SUCCESS POPUP =================
  if (isSubmitted) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
      >
        <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto overflow-x-hidden bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-8 text-center my-auto animate-in zoom-in-95 duration-200 min-w-0 break-words [overflow-wrap:anywhere]">
          <button
            type="button"
            onClick={handleDone}
            className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="mx-auto w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mb-4 border border-emerald-100 shadow-inner">
            <div className="w-14 h-14 bg-emerald-500 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <CheckCircle2 className="w-8 h-8 text-white stroke-[2.5]" />
            </div>
          </div>
          <span className="inline-block px-3 py-1 text-[11px] font-bold tracking-wider uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full mb-2">
            Requirement Submitted
          </span>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-hanken">
            Thank You! 🎉
          </h3>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 font-inter leading-relaxed max-w-md mx-auto">
            Your hiring requirement has been submitted successfully to
            Hireshala. Our team will review details & contact you.
          </p>
          <div className="mt-5 p-4 bg-slate-50 border border-slate-200/70 rounded-2xl text-left space-y-2 text-xs text-slate-700 font-inter">
            <p className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5">
              🚀 What happens next?
            </p>
            <div className="flex items-start gap-2 text-slate-600">
              <span className="text-emerald-600 font-bold">•</span>
              <span>Our talent team will review your role details.</span>
            </div>
            <div className="flex items-start gap-2 text-slate-600">
              <span className="text-emerald-600 font-bold">•</span>
              <span>
                We will schedule a call to confirm candidate shortlists.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDone}
            className="mt-6 w-full py-3 px-6 bg-gradient-to-r from-[#012C95] to-[#0056E0] hover:from-[#012377] hover:to-[#0047C0] text-white font-bold text-sm rounded-xl transition duration-200 shadow-md cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-white rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 my-auto min-w-0">
        {/* HEADER */}
        <div className="relative bg-white px-6 pt-6 pb-3 sm:px-8 sm:pt-7 sm:pb-4 shrink-0">
          <button
            type="button"
            onClick={handleDone}
            aria-label="Close modal"
            className="absolute top-5 right-5 sm:top-6 sm:right-6 p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-hanken pr-10">
            Talk to Hiring Team
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-inter">
            Share your hiring requirements and our team will contact you to
            discuss the next steps.
          </p>
        </div>

        {/* FORM BODY */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 pt-2 pb-6 sm:px-8 sm:pt-2 sm:pb-8 text-slate-800 min-w-0 break-words [overflow-wrap:anywhere]">
          <form
            id="hiringRequirementForm"
            onSubmit={handleSubmit}
            onBlur={handleBlur}
            noValidate
            className="space-y-6"
          >
            {/* Section 1 */}
            <div>
              <h3 className={SECTION_HEADING_CLASS}>Company Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <InputField
                  label="Company Name"
                  name="companyName"
                  placeholder="Enter company name"
                  required
                  value={formData.companyName}
                  error={errors.companyName}
                  onChange={handleChange}
                  className="sm:col-span-2"
                />
                <InputField
                  label="Contact Person Name"
                  name="contactPerson"
                  placeholder="Enter contact person name"
                  required
                  value={formData.contactPerson}
                  error={errors.contactPerson}
                  onChange={handleChange}
                />
                <InputField
                  label="Work Email"
                  name="workEmail"
                  type="email"
                  placeholder="name@company.com"
                  required
                  value={formData.workEmail}
                  error={errors.workEmail}
                  onChange={handleChange}
                />
                <InputField
                  label="Phone Number / WhatsApp"
                  name="phone"
                  type="tel"
                  placeholder="10-digit mobile number"
                  required
                  value={formData.phone}
                  error={errors.phone}
                  onChange={handleChange}
                />
                <InputField
                  label="Company Website"
                  name="website"
                  type="url"
                  placeholder="https://company.com"
                  required
                  value={formData.website}
                  error={errors.website}
                  onChange={handleChange}
                />
                <InputField
                  label="Person Designation"
                  name="personDesignation"
                  placeholder="e.g. HR Manager / Recruiter"
                  required
                  value={formData.personDesignation}
                  error={errors.personDesignation}
                  onChange={handleChange}
                />
                <InputField
                  label="Country"
                  name="country"
                  placeholder="Enter country (e.g. India)"
                  required
                  value={formData.country}
                  error={errors.country}
                  onChange={handleChange}
                />
                <InputField
                  label="Company Address"
                  name="companyAddress"
                  placeholder="Enter company address"
                  required
                  value={formData.companyAddress}
                  error={errors.companyAddress}
                  onChange={handleChange}
                  className="sm:col-span-2"
                />
              </div>
            </div>

            {/* Section 2 */}
            <div>
              <h3 className={SECTION_HEADING_CLASS}>Hiring Requirements</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <InputField
                  label="Job Role / Position"
                  name="jobRole"
                  placeholder="e.g. Software Developer"
                  required
                  value={formData.jobRole}
                  error={errors.jobRole}
                  onChange={handleChange}
                  className="sm:col-span-2"
                />
                <Select
                  label="Hiring Model"
                  name="hiringModel"
                  required
                  options={HIRING_MODEL_OPTIONS}
                  value={formData.hiringModel}
                  error={errors.hiringModel}
                  onChange={(val) =>
                    handleChange({
                      target: { name: "hiringModel", value: val },
                    })
                  }
                  placeholder="Select hiring model"
                  searchable={false}
                  className="sm:col-span-2"
                />
                <InputField
                  label="Number of Openings"
                  name="numberOfOpenings"
                  placeholder="e.g. 10"
                  required
                  value={formData.numberOfOpenings}
                  error={errors.numberOfOpenings}
                  onChange={handleChange}
                />
                <InputField
                  label="Job Location"
                  name="jobLocation"
                  placeholder="e.g. Pune/hybrid"
                  required
                  value={formData.jobLocation}
                  error={errors.jobLocation}
                  onChange={handleChange}
                />
                <InputField
                  label="Experience Required"
                  name="experienceRequired"
                  placeholder="e.g. 2–5 years"
                  value={formData.experienceRequired}
                  error={errors.experienceRequired}
                  onChange={handleChange}
                />
                <InputField
                  label="Salary / Stipend Range"
                  name="salaryRange"
                  placeholder="e.g. ₹20,000–₹30,000 / month"
                  required
                  value={formData.salaryRange}
                  error={errors.salaryRange}
                  onChange={handleChange}
                />
                <MultiSelect
                  label="Hiring Type"
                  placeholder="Select hiring type"
                  required
                  options={["Full-time", "Internship", "Contract", "Part-time"]}
                  selectedValues={formData.hiringType}
                  error={errors.hiringType}
                  onToggle={(opt) => handleChipToggle("hiringType", opt)}
                  searchable={false}
                />
                <MultiSelect
                  label="Candidate Type"
                  placeholder="Select candidate type"
                  required
                  options={["Fresher", "Experienced", "Both"]}
                  selectedValues={formData.candidateType}
                  error={errors.candidateType}
                  onToggle={(opt) => handleChipToggle("candidateType", opt)}
                  searchable={false}
                />
                <Select
                  label="Expected Hiring Timeline"
                  name="hiringTimeline"
                  required
                  options={[
                    "Immediate (Within 7 Days)",
                    "Within 15 Days",
                    "Within 30 Days",
                    "More than 30 Days",
                  ]}
                  value={formData.hiringTimeline}
                  error={errors.hiringTimeline}
                  onChange={(val) =>
                    handleChange({
                      target: { name: "hiringTimeline", value: val },
                    })
                  }
                  placeholder="Select expected hiring timeline"
                  searchable={false}
                  className="sm:col-span-2"
                />

                {/* Textarea */}
                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <label
                    htmlFor="jobDetails"
                    className="block text-sm font-bold text-gray-800 select-none"
                  >
                    Hiring Requirement / Job Details{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="jobDetails"
                    name="jobDetails"
                    rows={4}
                    value={formData.jobDetails}
                    onChange={handleChange}
                    placeholder="Describe the role, required skills, qualifications and responsibilities..."
                    className={`w-full p-4 text-sm font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal border rounded-xl outline-none transition-all duration-200 resize-y ${
                      errors.jobDetails
                        ? "border-red-500 bg-red-50/30 focus:ring-2 focus:ring-red-200"
                        : "border-[#D1D5DB] bg-white hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    }`}
                  />
                  {errors.jobDetails && (
                    <span className="text-xs text-red-500 font-medium mt-0.5">
                      {errors.jobDetails}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* FOOTER */}
        <div className="bg-white border-t border-slate-100 px-6 py-4 sm:px-8 sm:py-5 space-y-3 shrink-0">
          <div className="rounded-xl bg-[#F0F5FF] border border-[#DCE7FE] px-4 py-3 text-xs text-slate-600 font-inter leading-relaxed">
            <span className="font-bold text-slate-800">
              Pricing Information:
            </span>{" "}
            The displayed rates are starting standard prices. Final pricing
            depends on the hiring requirements, service agreement and mutually
            agreed terms.
          </div>
          <button
            type="submit"
            form="hiringRequirementForm"
            disabled={!isFormValid || isSubmitting}
            className="w-full py-3.5 px-6 bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white font-semibold text-sm rounded-xl transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:bg-[#93C5FD] disabled:hover:bg-[#93C5FD] disabled:active:scale-100 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Submitting...</span>
              </>
            ) : (
              <span>Submit Hiring Requirement</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TalkToHiringTeamModal;
