import { useEffect, useMemo, useState } from "react";
import { Loader2, Check, Sparkles, X } from "lucide-react";
import toast from "react-hot-toast";
import { submitNeedHelp } from "../../../../../services/candidate/candidate-needhelp";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";
import { useProfilePrefillSync } from "../../../../../hooks/useProfilePrefillSync";
import {
  isValidEmailSyntax,
  normalizeEmail,
} from "../../../../../utils/helper/validation";

const EDUCATION_OPTIONS = [
  "B.Tech / B.E.",
  "BCA",
  "MCA",
  "BBA",
  "MBA",
  "B.Com",
  "M.Com",
  "B.Sc",
  "M.Sc",
  "Other",
];

const ACADEMIC_YEAR_OPTIONS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Final Year",
  "Graduate",
  "Postgraduate",
  "Other",
];

const DOMAIN_OPTIONS = [
  "Software Development",
  "Web Development",
  "Data Science & AI",
  "Digital Marketing",
  "Human Resources",
  "Business Development",
  "Finance & Accounting",
  "Other",
];

const WORK_MODE_OPTIONS = ["Remote", "On-site", "Hybrid", "Open to All"];

const JOINING_AVAILABILITY_OPTIONS = [
  { value: "Immediately", label: "Immediately" },
  { value: "Within 15 Days", label: "Within 15 Days" },
  { value: "Within 1 Month", label: "Within 1 Month" },
  { value: "Within 2 Months", label: "Within 2 Months" },
  { value: "Within 3 Months", label: "Within 3 Months" },
  { value: "After 3 Months", label: "After 3 Months" },
  { value: "Flexible", label: "Flexible – As per opportunity" },
];

const ENQUIRY_TYPE_OPTIONS = [
  "Program Details",
  "Fees & Payment",
  "Eligibility Criteria",
  "Internship Selection Process",
  "100-Day Selection Guarantee",
  "Partner Companies",
  "Other",
];

const CONTACT_METHOD_OPTIONS = ["Phone Call", "WhatsApp", "Email"];

const CALLBACK_TIME_OPTIONS = ["10 AM – 1 PM", "1 PM – 4 PM", "4 PM – 6 PM"];

const INITIAL_FORM_DATA = {
  fullName: "",
  phoneNumber: "",
  email: "",
  college: "",
  education: "",
  academicYear: "",
  city: "",
  domain: "",
  otherDomain: "",
  workMode: "",
  joiningAvailability: "",
  enquiryType: "",
  otherEnquiryType: "",
  question: "",
  contactMethod: "",
  callbackTime: "",
  consent: false,
};

const fieldClass = (hasError) =>
  `w-full rounded-[7px] border px-[12px] py-[11px] text-[12px] outline-none bg-white text-[#26364c] placeholder:text-[#98a1af] transition focus:shadow-[0_0_0_3px_rgba(23,101,197,0.08)] ${
    hasError
      ? "border-red-400 focus:border-red-500"
      : "border-[#dce3ed] focus:border-[#1765c5]"
  }`;

const labelClass =
  "block text-[12px] font-semibold text-[#34445c] mb-[7px]";

const sectionLabelClass =
  "text-[11px] font-bold text-[#1758a5] uppercase tracking-[0.6px] mt-[22px] mb-[14px] pb-[9px] border-b border-[#edf0f4]";

export default function InternshipEnquiryModal({ isOpen, onClose, programData }) {
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState({});

  const domainOptions = useMemo(() => {
    const activeProfiles = (
      Array.isArray(programData?.profiles) ? programData.profiles : []
    )
      .filter((item) => item?.isActive !== false)
      .map((item) => String(item?.profileName || "").trim())
      .filter(Boolean);

    if (activeProfiles.length === 0) {
      return DOMAIN_OPTIONS;
    }

    return activeProfiles.includes("Other")
      ? activeProfiles
      : [...activeProfiles, "Other"];
  }, [programData]);

  const { profile, isLoading: isProfileLoading } = useCandidateProfile({
    enabled: isOpen,
  });

  useProfilePrefillSync({
    isOpen,
    isProfileLoading,
    profile,
    setForm: setFormData,
    setErrors,
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleClose = () => {
    setSubmitted(false);
    setErrors({});
    onClose();
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
      ...(name === "domain" && value !== "Other" ? { otherDomain: "" } : {}),
      ...(name === "enquiryType" && value !== "Other"
        ? { otherEnquiryType: "" }
        : {}),
    }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (name === "domain" && value !== "Other" && errors.otherDomain) {
      setErrors((prev) => ({ ...prev, otherDomain: "" }));
    }
    if (
      name === "enquiryType" &&
      value !== "Other" &&
      errors.otherEnquiryType
    ) {
      setErrors((prev) => ({ ...prev, otherEnquiryType: "" }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.fullName.trim()) newErrors.fullName = "Full name is required";

    const cleanPhone = formData.phoneNumber.replace(/\D/g, "").slice(-10);
    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = "Mobile number is required";
    } else if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      newErrors.phoneNumber = "Enter a valid 10-digit Indian mobile number";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email address is required";
    } else if (!isValidEmailSyntax(formData.email)) {
      newErrors.email = "Enter a valid email address";
    }

    if (!formData.college.trim()) {
      newErrors.college = "College / University name is required";
    }
    if (!formData.education) {
      newErrors.education = "Please select your education";
    }
    if (!formData.academicYear) {
      newErrors.academicYear = "Please select your academic year";
    }
    if (!formData.city.trim()) {
      newErrors.city = "Current city is required";
    }
    if (!formData.domain) {
      newErrors.domain = "Please select preferred domain";
    } else if (formData.domain === "Other" && !formData.otherDomain.trim()) {
      newErrors.otherDomain = "Please specify your preferred domain";
    }
    if (!formData.workMode) {
      newErrors.workMode = "Please select preferred work mode";
    }
    if (!formData.joiningAvailability) {
      newErrors.joiningAvailability = "Please select joining availability";
    }
    if (!formData.enquiryType) {
      newErrors.enquiryType = "Please select enquiry type";
    } else if (
      formData.enquiryType === "Other" &&
      !formData.otherEnquiryType.trim()
    ) {
      newErrors.otherEnquiryType = "Please specify what you would like to know";
    }
    if (!formData.contactMethod) {
      newErrors.contactMethod = "Please select preferred contact method";
    }
    if (!formData.consent) {
      newErrors.consent = "Please agree to be contacted by Hireshala";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const cleanPhone = formData.phoneNumber.replace(/\D/g, "").slice(-10);
      const questionText = formData.question.trim();
      const resolvedDomain =
        formData.domain === "Other"
          ? formData.otherDomain.trim()
          : formData.domain;
      const resolvedEnquiryType =
        formData.enquiryType === "Other"
          ? formData.otherEnquiryType.trim()
          : formData.enquiryType;

      const extraDetailsLines = [
        `College / University: ${formData.college.trim()}`,
        `Current Education: ${formData.education}`,
        `Academic Year: ${formData.academicYear}`,
        `Current City: ${formData.city.trim()}`,
        `Preferred Domain: ${resolvedDomain}`,
        `Work Mode: ${formData.workMode}`,
        `Joining Availability: ${formData.joiningAvailability}`,
        `Enquiry Type: ${resolvedEnquiryType}`,
        `Preferred Contact: ${formData.contactMethod}`,
        ...(formData.callbackTime ? [`Callback Time: ${formData.callbackTime}`] : []),
        ...(questionText ? [`Question: ${questionText}`] : []),
      ];

      const finalMessage = extraDetailsLines.join("\n");

      const payload = {
        fullName: formData.fullName.trim(),
        email: normalizeEmail(formData.email),
        whatsappNumber: cleanPhone,
        program: "PREMIUM_INTERNSHIP",
        supportSubject: resolvedDomain,
        subject: resolvedDomain,
        querySummary: `${resolvedDomain} — ${resolvedEnquiryType}`,
        summary: `${resolvedDomain} — ${resolvedEnquiryType}`,
        messageDescription: finalMessage,
        message: finalMessage,
      };

      const res = await submitNeedHelp(payload);
      if (res && res.success !== false) {
        toast.success(
          "Your enquiry has been submitted! Our team will contact you shortly."
        );
        setSubmitted(true);
        setFormData(INITIAL_FORM_DATA);
      } else {
        toast.error(res?.message || "Failed to submit enquiry. Please try again.");
      }
    } catch (err) {
      console.error("Enquiry submission error:", err);
      toast.error("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-[18px] animate-fadeIn">
      <button
        type="button"
        aria-label="Close modal"
        onClick={handleClose}
        className="fixed inset-0 bg-[#091830]/55 backdrop-blur-[3px] border-0 cursor-default"
      />

      <div className="relative z-10 w-full max-w-[550px] max-h-[92vh] overflow-y-auto overflow-x-hidden no-scrollbar rounded-[14px] bg-white shadow-[0_20px_70px_rgba(0,0,0,0.2)] font-['Inter',Arial,sans-serif] text-[#17243a] animate-scaleUp">
        {/* Header */}
        <div className="relative overflow-hidden bg-[linear-gradient(135deg,#0B2A6F_0%,#1348A8_55%,#1D63DC_100%)] px-5 py-5 sm:px-[27px] sm:py-[24px] text-white">
          {/* Subtle ambient glow accents */}
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 left-1/3 h-28 w-44 rounded-full bg-[#60a5fa]/20 blur-2xl" />

          <div className="relative z-10">
            <div className="mb-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="text-[13px] font-extrabold tracking-[2.2px] text-white">
                  HIRESHALA
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold tracking-[0.4px] text-[#e0edff] backdrop-blur-xs">
                  <Sparkles className="h-3 w-3 text-[#93c5fd]" />
                  <span>INTERNSHIP PROGRAM SUPPORT</span>
                </span>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close popup"
                className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-white/90 backdrop-blur-xs transition hover:bg-white/20 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 className="m-0 mb-1.5 text-[20px] sm:text-[22px] font-bold tracking-tight leading-snug text-white">
              Talk to Our Program Advisor
            </h2>

            <p className="m-0 text-[12px] leading-[1.65] text-[#dbeafe]">
              Have questions about the Internship Program? Share your details
              and our team will help you understand the program and enrollment
              process.
            </p>
          </div>
        </div>

        {/* Success Screen */}
        {submitted ? (
          <div className="px-[25px] py-[40px] text-center">
            <div className="mx-auto mb-[15px] grid h-[50px] w-[50px] place-items-center rounded-full bg-[#e5f7ed] text-[#15945a]">
              <Check className="h-6 w-6 stroke-[2.5]" />
            </div>
            <h3 className="m-0 mb-2 text-[19px] font-bold text-[#17243a]">
              Enquiry Submitted Successfully!
            </h3>
            <p className="m-0 text-[12px] leading-[1.7] text-[#718096]">
              Thank you for your interest in the Hireshala Internship Program.
              Our team will contact you regarding your enquiry.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-5 w-full rounded-[7px] bg-[#0758c9] p-[14px] text-[13px] font-bold text-white transition hover:bg-[#0647a5] cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          /* Form Body */
          <div className="px-5 py-5 sm:px-[27px] sm:py-[25px]">
            <div className="mb-[5px] text-[15px] font-bold text-[#17243a]">
              Request a Callback
            </div>
            <div className="mb-[18px] text-[11px] text-[#7d899a]">
              Fill in the details below. Our team will contact you.
            </div>

            {isProfileLoading && (
              <p role="status" className="mb-3 text-xs text-[#68768a]">
                Loading profile...
              </p>
            )}

            <form onSubmit={handleSubmit} noValidate>
              {/* Personal Information */}
              <div className="text-[11px] font-bold text-[#1758a5] uppercase tracking-[0.6px] mt-1 mb-[14px] pb-[9px] border-b border-[#edf0f4]">
                Personal Information
              </div>

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-fullName" className={labelClass}>
                  Full Name <span className="text-[#dc4444]">*</span>
                </label>
                <input
                  id="enquiry-fullName"
                  type="text"
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  className={fieldClass(errors.fullName)}
                />
                {errors.fullName && (
                  <p className="mt-1 text-[11px] text-red-500">{errors.fullName}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-[14px]">
                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-phone" className={labelClass}>
                    Mobile Number <span className="text-[#dc4444]">*</span>
                  </label>
                  <input
                    id="enquiry-phone"
                    type="tel"
                    name="phoneNumber"
                    maxLength={10}
                    value={formData.phoneNumber}
                    onChange={handleChange}
                    placeholder="10-digit number"
                    className={fieldClass(errors.phoneNumber)}
                  />
                  {errors.phoneNumber && (
                    <p className="mt-1 text-[11px] text-red-500">{errors.phoneNumber}</p>
                  )}
                </div>

                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-email" className={labelClass}>
                    Email Address <span className="text-[#dc4444]">*</span>
                  </label>
                  <input
                    id="enquiry-email"
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="Enter email address"
                    className={fieldClass(errors.email)}
                  />
                  {errors.email && (
                    <p className="mt-1 text-[11px] text-red-500">{errors.email}</p>
                  )}
                </div>
              </div>

              {/* Education Details */}
              <div className={sectionLabelClass}>Education Details</div>

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-college" className={labelClass}>
                  College / University Name <span className="text-[#dc4444]">*</span>
                </label>
                <input
                  id="enquiry-college"
                  type="text"
                  name="college"
                  value={formData.college}
                  onChange={handleChange}
                  placeholder="Enter college or university name"
                  className={fieldClass(errors.college)}
                />
                {errors.college && (
                  <p className="mt-1 text-[11px] text-red-500">{errors.college}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-[14px]">
                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-education" className={labelClass}>
                    Current Education <span className="text-[#dc4444]">*</span>
                  </label>
                  <select
                    id="enquiry-education"
                    name="education"
                    value={formData.education}
                    onChange={handleChange}
                    className={fieldClass(errors.education)}
                  >
                    <option value="">Select education</option>
                    {EDUCATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  {errors.education && (
                    <p className="mt-1 text-[11px] text-red-500">{errors.education}</p>
                  )}
                </div>

                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-academicYear" className={labelClass}>
                    Current Academic Year <span className="text-[#dc4444]">*</span>
                  </label>
                  <select
                    id="enquiry-academicYear"
                    name="academicYear"
                    value={formData.academicYear}
                    onChange={handleChange}
                    className={fieldClass(errors.academicYear)}
                  >
                    <option value="">Select academic year</option>
                    {ACADEMIC_YEAR_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  {errors.academicYear && (
                    <p className="mt-1 text-[11px] text-red-500">{errors.academicYear}</p>
                  )}
                </div>
              </div>

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-city" className={labelClass}>
                  Current City <span className="text-[#dc4444]">*</span>
                </label>
                <input
                  id="enquiry-city"
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  placeholder="Enter your city"
                  className={fieldClass(errors.city)}
                />
                {errors.city && (
                  <p className="mt-1 text-[11px] text-red-500">{errors.city}</p>
                )}
              </div>

              {/* Internship Preferences */}
              <div className={sectionLabelClass}>Internship Preferences</div>

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-domain" className={labelClass}>
                  Preferred Internship Domain <span className="text-[#dc4444]">*</span>
                </label>
                <select
                  id="enquiry-domain"
                  name="domain"
                  value={formData.domain}
                  onChange={handleChange}
                  className={fieldClass(errors.domain)}
                >
                  <option value="">Select preferred domain</option>
                  {domainOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {errors.domain && (
                  <p className="mt-1 text-[11px] text-red-500">{errors.domain}</p>
                )}
              </div>

              {formData.domain === "Other" && (
                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-otherDomain" className={labelClass}>
                    Other Preferred Domain{" "}
                    <span className="text-[#dc4444]">*</span>
                  </label>
                  <input
                    id="enquiry-otherDomain"
                    type="text"
                    name="otherDomain"
                    value={formData.otherDomain}
                    onChange={handleChange}
                    placeholder="e.g. Cybersecurity, Cloud Engineering, Product Management"
                    className={fieldClass(errors.otherDomain)}
                  />
                  <p className="mt-1 text-[10.5px] text-[#7d899a]">
                    Write the internship domain or role you are looking for.
                  </p>
                  {errors.otherDomain && (
                    <p className="mt-1 text-[11px] text-red-500">
                      {errors.otherDomain}
                    </p>
                  )}
                </div>
              )}

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-workMode" className={labelClass}>
                  Preferred Work Mode <span className="text-[#dc4444]">*</span>
                </label>
                <select
                  id="enquiry-workMode"
                  name="workMode"
                  value={formData.workMode}
                  onChange={handleChange}
                  className={fieldClass(errors.workMode)}
                >
                  <option value="">Select work mode</option>
                  {WORK_MODE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {errors.workMode && (
                  <p className="mt-1 text-[11px] text-red-500">{errors.workMode}</p>
                )}
              </div>

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-joiningAvailability" className={labelClass}>
                  When Can You Join the Internship Program?{" "}
                  <span className="text-[#dc4444]">*</span>
                </label>
                <select
                  id="enquiry-joiningAvailability"
                  name="joiningAvailability"
                  value={formData.joiningAvailability}
                  onChange={handleChange}
                  className={fieldClass(errors.joiningAvailability)}
                >
                  <option value="">Select your availability</option>
                  {JOINING_AVAILABILITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {errors.joiningAvailability && (
                  <p className="mt-1 text-[11px] text-red-500">
                    {errors.joiningAvailability}
                  </p>
                )}
              </div>

              {/* Enquiry Details */}
              <div className={sectionLabelClass}>Enquiry Details</div>

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-enquiryType" className={labelClass}>
                  What Would You Like to Know? <span className="text-[#dc4444]">*</span>
                </label>
                <select
                  id="enquiry-enquiryType"
                  name="enquiryType"
                  value={formData.enquiryType}
                  onChange={handleChange}
                  className={fieldClass(errors.enquiryType)}
                >
                  <option value="">Select enquiry type</option>
                  {ENQUIRY_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {errors.enquiryType && (
                  <p className="mt-1 text-[11px] text-red-500">{errors.enquiryType}</p>
                )}
              </div>

              {formData.enquiryType === "Other" && (
                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-otherEnquiryType" className={labelClass}>
                    Other Enquiry Topic{" "}
                    <span className="text-[#dc4444]">*</span>
                  </label>
                  <input
                    id="enquiry-otherEnquiryType"
                    type="text"
                    name="otherEnquiryType"
                    value={formData.otherEnquiryType}
                    onChange={handleChange}
                    placeholder="e.g. Certificate details, mentorship schedule, stipend"
                    className={fieldClass(errors.otherEnquiryType)}
                  />
                  <p className="mt-1 text-[10.5px] text-[#7d899a]">
                    Briefly write what you would like to ask about the program.
                  </p>
                  {errors.otherEnquiryType && (
                    <p className="mt-1 text-[11px] text-red-500">
                      {errors.otherEnquiryType}
                    </p>
                  )}
                </div>
              )}

              <div className="mb-[16px] min-w-0">
                <label htmlFor="enquiry-question" className={labelClass}>
                  Your Question{" "}
                  <span className="font-normal text-[#929cab]">(Optional)</span>
                </label>
                <textarea
                  id="enquiry-question"
                  name="question"
                  value={formData.question}
                  onChange={handleChange}
                  placeholder="Write your question here..."
                  className={`${fieldClass(false)} h-[75px] resize-y`}
                />
              </div>

              {/* Contact Preferences */}
              <div className={sectionLabelClass}>Contact Preferences</div>

              <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-[14px]">
                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-contactMethod" className={labelClass}>
                    Preferred Contact Method <span className="text-[#dc4444]">*</span>
                  </label>
                  <select
                    id="enquiry-contactMethod"
                    name="contactMethod"
                    value={formData.contactMethod}
                    onChange={handleChange}
                    className={fieldClass(errors.contactMethod)}
                  >
                    <option value="">Select method</option>
                    {CONTACT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  {errors.contactMethod && (
                    <p className="mt-1 text-[11px] text-red-500">
                      {errors.contactMethod}
                    </p>
                  )}
                </div>

                <div className="mb-[16px] min-w-0">
                  <label htmlFor="enquiry-callbackTime" className={labelClass}>
                    Preferred Callback Time
                  </label>
                  <select
                    id="enquiry-callbackTime"
                    name="callbackTime"
                    value={formData.callbackTime}
                    onChange={handleChange}
                    className={fieldClass(false)}
                  >
                    <option value="">Select time</option>
                    {CALLBACK_TIME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Consent */}
              <div className="my-[19px]">
                <label className="flex items-start gap-[9px] text-[10px] leading-[1.6] text-[#68768a] cursor-pointer">
                  <input
                    type="checkbox"
                    name="consent"
                    checked={formData.consent}
                    onChange={handleChange}
                    className="mt-[2px] shrink-0 accent-[#0758c9] cursor-pointer"
                  />
                  <span>
                    I agree to be contacted by Hireshala regarding my enquiry
                    through phone, email or WhatsApp.
                  </span>
                </label>
                {errors.consent && (
                  <p className="mt-1 text-[11px] text-red-500">{errors.consent}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-[7px] bg-[#0758c9] p-[14px] text-[13px] font-bold text-white transition hover:bg-[#0647a5] disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Submit Enquiry →</span>
                )}
              </button>

              <div className="mt-[13px] text-center text-[10px] text-[#98a1af]">
                Your information is used only for program-related
                communication.
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
