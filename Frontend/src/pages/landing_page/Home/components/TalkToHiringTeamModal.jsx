import { useState, useEffect } from "react";
import { X, ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { submitManagedHiring } from "../../../../services/recuriter/managedHiring";
import Select from "../../../../components/Common_ui/Select/Select";
import MultiSelect from "../../../../components/Common_ui/Select/MultiSelect";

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
  candidateType: [],
  numberOfOpenings: "",
  jobLocation: [],
  experienceRequired: "",
  salaryRange: "",
  hiringTimeline: "",
  jobDetails: "",
};

// Reusable Input Field Component
const InputField = ({ label, name, type = "text", placeholder, required, value, error, onChange, maxLength, className = "" }) => (
  <div className={className}>
    <label htmlFor={name} className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
      {label} {required && <span className="text-red-500 ml-0.5">*</span>}
    </label>
    <input
      id={name}
      type={type}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      maxLength={maxLength}
      className={`w-full h-11 px-4 text-xs sm:text-sm border rounded-xl outline-none transition bg-slate-50/50 focus:bg-white focus:border-blue-600 ${
        error ? "border-red-500 bg-red-50/20" : "border-slate-200"
      }`}
    />
    {error && <p className="mt-1 text-xs text-red-500 font-medium">{error}</p>}
  </div>
);

const TalkToHiringTeamModal = ({ isOpen, onClose }) => {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => e.key === "Escape" && handleDone();
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDone = () => {
    setIsSubmitted(false);
    setFormData(INITIAL_FORM);
    setErrors({});
    onClose();
  };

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

    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleChipToggle = (name, option) => {
    setFormData((prev) => {
      const current = Array.isArray(prev[name]) ? prev[name] : (prev[name] ? [prev[name]] : []);
      const updated = current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option];
      return { ...prev, [name]: updated };
    });
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const validate = () => {
    const errs = {};
    const f = formData;

    if (!f.companyName.trim()) errs.companyName = "Company Name is required";
    else if (f.companyName.trim().length < 2) errs.companyName = "Company Name must be at least 2 characters";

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
    else if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(f.workEmail.trim())) errs.workEmail = "Enter a valid work email address";

    const phoneDigits = f.phone.trim();
    if (!phoneDigits) {
      errs.phone = "Phone / WhatsApp number is required";
    } else if (phoneDigits.length !== 10) {
      errs.phone = "Phone number must be exactly 10 digits";
    } else if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      errs.phone = "Enter a valid 10-digit Indian mobile number (starts with 6-9)";
    }

    const websiteRegex = /^(?:https?:\/\/)?(?:www\.)?(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/;
    if (!f.website.trim()) {
      errs.website = "Company Website is required";
    } else if (!websiteRegex.test(f.website.trim())) {
      errs.website = "Enter a valid website URL (e.g. https://company.com or company.com)";
    }

    if (!f.companyAddress.trim()) errs.companyAddress = "Company Address is required";
    if (!f.country.trim()) errs.country = "Country is required";
    if (!f.jobRole.trim()) errs.jobRole = "Job Role / Position is required";

    const isMultiEmpty = (val) => !val || (Array.isArray(val) && val.length === 0) || (typeof val === "string" && !val.trim());
    if (isMultiEmpty(f.hiringType)) errs.hiringType = "Please select at least one hiring type";
    if (isMultiEmpty(f.candidateType)) errs.candidateType = "Please select at least one candidate type";

    const openingsStr = String(f.numberOfOpenings || "").trim();
    if (!openingsStr) errs.numberOfOpenings = "Number of Openings is required";

    if (isMultiEmpty(f.jobLocation)) errs.jobLocation = "Please select at least one location type";
    if (!f.salaryRange.trim()) errs.salaryRange = "Salary / Stipend Range is required";
    if (!f.hiringTimeline) errs.hiringTimeline = "Please select expected hiring timeline";

    if (!f.jobDetails.trim()) {
  errs.jobDetails = "Hiring Requirement / Job Details are required";
} else if (f.jobDetails.trim().length < 20) {
  errs.jobDetails =
    "Job details must be at least 20 characters";
}

    if (Object.keys(errs).length > 0) {
      console.warn("⚠️ [TalkToHiringTeamModal] Validation failed for fields:", errs);
    } else {
      console.log("✅ [TalkToHiringTeamModal] All fields valid!");
    }

    setErrors(errs);
    return errs;
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    console.log("🚀 [TalkToHiringTeamModal] Submit button clicked! Form data:", formData);

    const errs = validate();
    const errorKeys = Object.keys(errs);
    if (errorKeys.length > 0) {
      const firstError = errs[errorKeys[0]];
      toast.error(firstError || "Please fill in all required fields.");
      return;
    }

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
          : (formData.hiringType || ""),
        candidateType: Array.isArray(formData.candidateType)
          ? formData.candidateType.join(", ")
          : (formData.candidateType || ""),
        numberOfOpenings: Number(formData.numberOfOpenings) || 1,
        jobLocation: Array.isArray(formData.jobLocation)
          ? formData.jobLocation.join(", ")
          : (formData.jobLocation || ""),
        experienceRequired: formData.experienceRequired || "Fresher (0 Years)",
        salaryRange: (formData.salaryRange || "").trim(),
        expectedHiringTimeline: formData.hiringTimeline || "Within 30 Days",
        hiringRequirement: (formData.jobDetails || "").trim(),
      };

      console.log("📤 [TalkToHiringTeamModal] Calling submitManagedHiring API with payload:", payload);
      const res = await submitManagedHiring(payload);
      console.log("📥 [TalkToHiringTeamModal] API Response:", res);

      if (res?.success) {
        setIsSubmitted(true);
        toast.success(res?.data?.message || res?.message || "Hiring requirement submitted successfully!");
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
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
        <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 p-6 sm:p-8 text-center my-auto animate-in zoom-in-95 duration-200">
          <button type="button" onClick={handleDone} className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
          <div className="mx-auto w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mb-4 border border-emerald-100 shadow-inner">
            <div className="w-14 h-14 bg-emerald-500 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <CheckCircle2 className="w-8 h-8 text-white stroke-[2.5]" />
            </div>
          </div>
          <span className="inline-block px-3 py-1 text-[11px] font-bold tracking-wider uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full mb-2">Requirement Submitted</span>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-hanken">Thank You! 🎉</h3>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 font-inter leading-relaxed max-w-md mx-auto">
            Your hiring requirement has been submitted successfully to Hireshala. Our team will review details & contact you.
          </p>
          <div className="mt-5 p-4 bg-slate-50 border border-slate-200/70 rounded-2xl text-left space-y-2 text-xs text-slate-700 font-inter">
            <p className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5">🚀 What happens next?</p>
            <div className="flex items-start gap-2 text-slate-600"><span className="text-emerald-600 font-bold">•</span><span>Our talent team will review your role details.</span></div>
            <div className="flex items-start gap-2 text-slate-600"><span className="text-emerald-600 font-bold">•</span><span>We will schedule a call to confirm candidate shortlists.</span></div>
          </div>
          <button type="button" onClick={handleDone} className="mt-6 w-full py-3 px-6 bg-gradient-to-r from-[#012C95] to-[#0056E0] hover:from-[#012377] hover:to-[#0047C0] text-white font-bold text-sm rounded-xl transition duration-200 shadow-md cursor-pointer">
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-white rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 my-auto">
        {/* HEADER */}
        <div className="relative bg-gradient-to-r from-[#012C95] via-[#0047C0] to-[#0056E0] px-6 py-6 sm:px-8 sm:py-7 text-white shrink-0">
          <button type="button" onClick={handleDone} className="absolute top-5 right-5 sm:top-6 sm:right-6 p-2 text-white/90 hover:text-white bg-white/15 hover:bg-white/25 rounded-full transition cursor-pointer">
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
          <span className="inline-block px-3 py-1 mb-2 text-[11px] font-bold tracking-wider uppercase text-white bg-white/20 border border-white/30 rounded-full">Hire With Hireshala</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-hanken">Talk to Hiring Team</h2>
          <p className="mt-1 text-xs sm:text-sm text-blue-100/90 font-inter">Share your hiring requirement and our team will help you find the right candidates.</p>
        </div>

        {/* FORM BODY */}
        <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8 sm:py-8 space-y-8 text-slate-800">
          <form id="hiringRequirementForm" onSubmit={handleSubmit} noValidate className="space-y-6">
            {/* Section 1 */}
            <div>
              <div className="mb-4 sm:mb-5">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-hanken">Company Details</h3>
                <p className="text-xs sm:text-sm text-slate-500 font-inter">Tell us about your company and the right person to contact.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                <InputField label="Company Name" name="companyName" placeholder="Enter company name" required value={formData.companyName} error={errors.companyName} onChange={handleChange} />
                <InputField label="Contact Person Name" name="contactPerson" placeholder="Enter contact person name" required value={formData.contactPerson} error={errors.contactPerson} onChange={handleChange} />
                <InputField label="Person Designation" name="personDesignation" placeholder="e.g. HR Manager / Recruiter" required value={formData.personDesignation} error={errors.personDesignation} onChange={handleChange} />
                <InputField label="Work Email" name="workEmail" type="email" placeholder="name@company.com" required value={formData.workEmail} error={errors.workEmail} onChange={handleChange} />
                <InputField label="Phone Number / WhatsApp" name="phone" type="tel" placeholder="10-digit mobile number" required value={formData.phone} error={errors.phone} onChange={handleChange} maxLength={10} />
                <InputField label="Company Website" name="website" type="url" placeholder="https://company.com" required value={formData.website} error={errors.website} onChange={handleChange} />
                <InputField label="Company Address" name="companyAddress" placeholder="Enter company address" required value={formData.companyAddress} error={errors.companyAddress} onChange={handleChange} />
                <InputField label="Country" name="country" placeholder="Enter country (e.g. India)" required value={formData.country} error={errors.country} onChange={handleChange} />
              </div>
            </div>

            {/* Section 2 */}
            <div className="pt-6 border-t border-slate-100">
              <div className="mb-4 sm:mb-5">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-hanken">Hiring Requirements</h3>
                <p className="text-xs sm:text-sm text-slate-500 font-inter">Tell us what kind of talent you are looking for.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                <InputField label="Job Role / Position" name="jobRole" placeholder="e.g. Software Developer" required value={formData.jobRole} error={errors.jobRole} onChange={handleChange} />
                <MultiSelect label="Hiring Type" placeholder="Select hiring type" required options={["Full-time", "Internship", "Contract", "Part-time"]} selectedValues={formData.hiringType} error={errors.hiringType} onToggle={(opt) => handleChipToggle("hiringType", opt)} searchable={false} />
                <MultiSelect label="Candidate Type" placeholder="Select candidate type" required options={["Fresher", "Experienced", "Both"]} selectedValues={formData.candidateType} error={errors.candidateType} onToggle={(opt) => handleChipToggle("candidateType", opt)} searchable={false} />
                <InputField label="Number of Openings" name="numberOfOpenings" placeholder="e.g. 10" required value={formData.numberOfOpenings} error={errors.numberOfOpenings} onChange={handleChange} />
                <MultiSelect label="Job Location" placeholder="Select job location" required options={["On-site", "Remote", "Hybrid"]} selectedValues={formData.jobLocation} error={errors.jobLocation} onToggle={(opt) => handleChipToggle("jobLocation", opt)} searchable={false} />
                <Select label="Experience Required" name="experienceRequired" options={["Fresher (0 Years)", "1-2 Years", "2-5 Years", "5+ Years"]} value={formData.experienceRequired} error={errors.experienceRequired} onChange={(val) => handleChange({ target: { name: "experienceRequired", value: val } })} placeholder="Select experience required" searchable={false} />
                <InputField label="Salary / Stipend Range" name="salaryRange" placeholder="e.g. ₹20,000–₹30,000 / month" required value={formData.salaryRange} error={errors.salaryRange} onChange={handleChange} />
                <Select label="Expected Hiring Timeline" name="hiringTimeline" required options={["Immediate (Within 7 Days)", "Within 15 Days", "Within 30 Days", "More than 30 Days"]} value={formData.hiringTimeline} error={errors.hiringTimeline} onChange={(val) => handleChange({ target: { name: "hiringTimeline", value: val } })} placeholder="Select expected hiring timeline" searchable={false} />

                {/* Textarea */}
                <div className="sm:col-span-2">
                  <label htmlFor="jobDetails" className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                    Hiring Requirement / Job Details <span className="text-red-500 ml-0.5">*</span>
                  </label>
                  <textarea
                    id="jobDetails"
                    name="jobDetails"
                    rows={4}
                    value={formData.jobDetails}
                    onChange={handleChange}
                    placeholder="Tell us about the role, required skills, responsibilities, qualifications and any other hiring requirements..."
                    className={`w-full p-4 text-xs sm:text-sm border rounded-xl outline-none transition bg-slate-50/50 focus:bg-white focus:border-blue-600 resize-y ${
                      errors.jobDetails ? "border-red-500 bg-red-50/20" : "border-slate-200"
                    }`}
                  />
                  {errors.jobDetails && <p className="mt-1 text-xs text-red-500 font-medium">{errors.jobDetails}</p>}
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* FOOTER */}
        <div className="bg-slate-50 border-t border-slate-100 px-6 py-4 sm:px-8 sm:py-5 flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0">
          <div className="text-center sm:text-left">
            <h4 className="text-xs sm:text-sm font-bold text-slate-800 font-hanken">Hireshala Hiring Support</h4>
            <p className="text-[11px] sm:text-xs text-slate-500 max-w-md font-inter leading-relaxed">
              Our hiring team will review your requirement and contact you to discuss the next steps and applicable service terms.
            </p>
          </div>
          <button
            type="submit"
            form="hiringRequirementForm"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-[#012C95] to-[#0056E0] hover:from-[#012377] hover:to-[#0047C0] active:scale-[0.98] text-white font-semibold text-xs sm:text-sm rounded-xl transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-blue-900/20 disabled:opacity-75 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Submitting...</span>
              </>
            ) : (
              <>
                <span>Submit Hiring Requirement</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TalkToHiringTeamModal;
