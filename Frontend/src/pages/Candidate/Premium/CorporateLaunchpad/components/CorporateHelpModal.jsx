import { useEffect, useMemo, useState } from "react";
import { X, ArrowRight, Loader2, Check, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import PrivateApi from "../../../../../utils/privateApi";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";
import { useProfilePrefillSync } from "../../../../../hooks/useProfilePrefillSync";
import { formatRupees, readLaunchpadPricing } from "../utils/launchpadPricing";

const SUPPORT_EMAIL = "support@hireshala.com";

const QUALIFICATION_OPTIONS = [
  "Diploma",
  "B.Tech / B.E.",
  "BCA",
  "MCA",
  "BBA",
  "MBA",
  "B.Com",
  "M.Com",
  "B.Sc",
  "M.Sc",
  "BA",
  "MA",
  "Other",
];

const ACADEMIC_STATUS_OPTIONS = [
  "Currently Studying",
  "Final Year Student",
  "Recently Graduated",
  "Postgraduate",
  "Other",
];

const PASSING_YEAR_OPTIONS = [
  "2025",
  "2026",
  "2027",
  "2028",
  "2029",
  "2030",
  "Other",
];

const DEFAULT_CAREER_DOMAIN_OPTIONS = [
  "Software Development",
  "Web Development",
  "Data Science & AI",
  "Cloud Computing & DevOps",
  "Cybersecurity",
  "Digital Marketing",
  "Business Development",
  "Sales & Marketing",
  "Human Resources",
  "Finance & Accounting",
  "Operations & Management",
  "Other / Not Sure",
];

const readActiveProfileNames = (programData) =>
  (Array.isArray(programData?.profiles) ? programData.profiles : [])
    .filter((profile) => profile?.isActive !== false)
    .map((profile) => String(profile?.profileName || "").trim())
    .filter(Boolean);

const WORK_MODE_OPTIONS = ["Remote", "On-site", "Hybrid", "Open to All"];

const EXPERIENCE_LEVEL_OPTIONS = [
  "Fresher - No Work Experience",
  "Internship Experience",
  "Less than 1 Year",
  "1–2 Years",
  "More than 2 Years",
];

const JOINING_AVAILABILITY_OPTIONS = [
  "Immediately",
  "Within 15 Days",
  "Within 1 Month",
  "Within 2 Months",
  "Within 3 Months",
  "After 3 Months",
  "Flexible",
];

const PROGRAM_COMMITMENT_OPTIONS = [
  "Yes, I am available",
  "I need more information",
];

const CONTACT_METHOD_OPTIONS = ["Phone Call", "WhatsApp", "Email"];

const CALLBACK_TIME_OPTIONS = [
  "10 AM – 1 PM",
  "1 PM – 4 PM",
  "4 PM – 6 PM",
];

const buildTopics = (programData) => {
  const pricing = readLaunchpadPricing(programData);
  const registrationLabel =
    pricing.isConfigured && pricing.registrationCharge > 0
      ? `${formatRupees(pricing.registrationCharge)} Registration Process`
      : "Registration Process";

  const deploymentDays = Number(programData?.deploymentCommitment);
  const deploymentLabel =
    Number.isFinite(deploymentDays) && deploymentDays > 0
      ? `${deploymentDays}-Day Deployment Commitment`
      : "60-Day Deployment Commitment";

  return [
    { label: "Program Details", value: "PROGRAM_DETAILS" },
    { label: "Eligibility Criteria", value: "ELIGIBILITY_CRITERIA" },
    { label: registrationLabel, value: "REGISTRATION_FEE" },
    { label: "Total Program Fee & Payment Schedule", value: "PROGRAM_FEE_AND_PAYMENT" },
    { label: deploymentLabel, value: "DEPLOYMENT_COMMITMENT" },
    { label: "Refund Policy & Terms", value: "REFUND_POLICY" },
    { label: "Partner Companies", value: "PARTNER_COMPANIES" },
    { label: "Program Curriculum & Skills", value: "PROGRAM_CURRICULUM_AND_SKILLS" },
    { label: "Other", value: "OTHER" },
  ];
};

const EMPTY_FORM = {
  fullName: "",
  mobileNumber: "",
  email: "",
  city: "",
  college: "",
  qualification: "",
  academicStatus: "",
  passingYear: "",
  careerDomain: "",
  workMode: "",
  preferredLocation: "",
  experienceLevel: "",
  skills: "",
  joiningAvailability: "",
  programCommitment: "",
  topic: "",
  question: "",
  contactMethod: "",
  callbackTime: "",
  consentAccepted: false,
};

const LABEL_CLASS = "block text-xs font-semibold text-slate-700 mb-1.5";
const SECTION_LABEL_CLASS =
  "text-[11px] font-bold uppercase tracking-wider text-[#083D9B] pb-2 border-b border-slate-200/80";

const fieldClass = (hasError) =>
  `w-full text-xs sm:text-sm rounded-xl border ${
    hasError
      ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
      : "border-slate-300 focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15"
  } bg-slate-50 focus:bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition`;

const formatTicketDate = (value) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const displayTicketStatus = (status) => {
  const normalized = String(status || "PENDING").toUpperCase();
  if (normalized === "NEW" || normalized === "PENDING") return "Pending";
  if (normalized === "IN_PROGRESS") return "In Progress";
  if (normalized === "RESOLVED") return "Resolved";
  if (normalized === "CLOSED") return "Closed";
  return status || "Pending";
};

function SelectChevron() {
  return (
    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 border-x-[5px] border-x-transparent border-t-[6px] border-t-slate-600" />
  );
}

function SelectField({ id, label, required = false, value, onChange, options, placeholder, error }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label} {required && <span className="text-rose-600">*</span>}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={onChange}
          className={`${fieldClass(error)} h-11 px-3.5 pr-9 appearance-none`}
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <SelectChevron />
      </div>
      {error && <p className="mt-1 text-[11px] text-rose-600 font-medium">{error}</p>}
    </div>
  );
}

export default function CorporateHelpModal({ isOpen, onClose, programData }) {
  const { profile, isLoading: isProfileLoading } = useCandidateProfile({
    enabled: isOpen,
  });
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [viewMode, setViewMode] = useState("form"); // "form" | "success" | "existing"
  const [ticketInfo, setTicketInfo] = useState(null);

  const topics = useMemo(() => buildTopics(programData), [programData]);
  const topicLabels = useMemo(() => topics.map((t) => t.label), [topics]);
  const careerDomainOptions = useMemo(() => {
    const activeProfiles = readActiveProfileNames(programData);
    return activeProfiles.length > 0 ? activeProfiles : DEFAULT_CAREER_DOMAIN_OPTIONS;
  }, [programData]);
  const programDuration =
    Number(programData?.programDuration) > 0 ? Number(programData.programDuration) : 12;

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
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleClose = () => {
    setViewMode("form");
    setTicketInfo(null);
    setErrors({});
    onClose();
  };

  const setField = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (formData.fullName.trim().length < 2) {
      newErrors.fullName = "Full name must be at least 2 characters";
    }
    if (!/^[6-9]\d{9}$/.test(formData.mobileNumber.trim())) {
      newErrors.mobileNumber = "Please enter a valid 10-digit Indian mobile number";
    }
    if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(formData.email.trim())) {
      newErrors.email = "Please enter a valid email address";
    }
    if (!formData.city.trim()) newErrors.city = "Current city is required";
    if (!formData.college.trim()) newErrors.college = "College / university name is required";
    if (!formData.qualification) newErrors.qualification = "Please select your qualification";
    if (!formData.academicStatus) newErrors.academicStatus = "Please select your academic status";
    if (!formData.passingYear) newErrors.passingYear = "Please select your passing year";
    if (!careerDomainOptions.includes(formData.careerDomain)) {
      newErrors.careerDomain = "Please select your preferred career domain";
    }
    if (!formData.workMode) newErrors.workMode = "Please select your preferred work mode";
    if (!formData.experienceLevel) newErrors.experienceLevel = "Please select your experience level";
    if (!formData.skills.trim()) newErrors.skills = "Please mention your key skills";
    if (!formData.joiningAvailability) newErrors.joiningAvailability = "Please select when you can start";
    if (!formData.programCommitment) {
      newErrors.programCommitment = `Please confirm your availability for the ${programDuration}-month program`;
    }
    if (!formData.topic) newErrors.topic = "Please select what you would like to know";
    if (!formData.contactMethod) newErrors.contactMethod = "Please select your preferred contact method";
    if (!formData.consentAccepted) {
      newErrors.consentAccepted = "Please agree to be contacted regarding your enquiry";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const topicValue = topics.find((t) => t.label === formData.topic)?.value;
    if (!topicValue) {
      setErrors((prev) => ({ ...prev, topic: "Please select a valid enquiry topic" }));
      return;
    }

    setLoading(true);
    try {
      const payload = {
        fullName: formData.fullName.trim(),
        mobileNumber: formData.mobileNumber.trim(),
        email: formData.email.trim(),
        city: formData.city.trim(),
        college: formData.college.trim(),
        qualification: formData.qualification,
        academicStatus: formData.academicStatus,
        passingYear: formData.passingYear,
        careerDomain: formData.careerDomain,
        workMode: formData.workMode,
        preferredLocation: formData.preferredLocation.trim(),
        experienceLevel: formData.experienceLevel,
        skills: formData.skills.trim(),
        joiningAvailability: formData.joiningAvailability,
        programCommitment: formData.programCommitment,
        topic: topicValue,
        question: formData.question.trim(),
        contactMethod: formData.contactMethod,
        callbackTime: formData.callbackTime,
        consentAccepted: Boolean(formData.consentAccepted),
      };

      const response = await PrivateApi.post(
        "/premium/corporate-launchpad/help-enquiries",
        payload
      );
      const res = response.data;

      if (res && res.success !== false) {
        const saved = res.data || {};
        setTicketInfo({
          ticketNumber: saved.ticketNumber || (saved.id ? `CLP-${String(saved.id).slice(-6).toUpperCase()}` : "—"),
          createdAt: saved.createdAt || new Date().toISOString(),
          status: displayTicketStatus(saved.status),
        });
        setViewMode("success");
        setFormData(EMPTY_FORM);
        toast.success("Your enquiry has been submitted! Our team will contact you shortly.");
      } else {
        toast.error(res?.message || "Failed to submit enquiry. Please try again.");
      }
    } catch (err) {
      const errData = err?.response?.data;
      if (err?.response?.status === 409 && errData?.code === "ACTIVE_ENQUIRY_EXISTS") {
        const existing = errData.data || {};
        setTicketInfo({
          ticketNumber: existing.ticketNumber || (existing.id ? `CLP-${String(existing.id).slice(-6).toUpperCase()}` : "—"),
          createdAt: existing.createdAt,
          status: displayTicketStatus(existing.status),
        });
        setViewMode("existing");
        return;
      }
      console.error("Enquiry submission error:", err);
      toast.error(errData?.message || "An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const supportTicket = ticketInfo?.ticketNumber || "—";
  const supportMailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    `Enquiry Status - ${supportTicket}`
  )}&body=${encodeURIComponent(
    `Hello Hireshala Support Team,\n\nI would like to know the current status of my enquiry.\nTicket Number: ${supportTicket}\n\nThank you.`
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
      <button
        type="button"
        aria-label="Close modal"
        onClick={!loading ? handleClose : undefined}
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm border-0 cursor-default"
      />
      <dialog
        open
        aria-labelledby="launchpad-help-title"
        className="relative z-10 w-full max-w-2xl bg-white text-slate-900 [color-scheme:light] rounded-3xl shadow-2xl border border-slate-200 overflow-hidden m-0 p-0"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#062873] to-[#083D9B] px-6 sm:px-8 py-5 text-white flex items-start justify-between gap-4">
          <div>
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-md text-blue-100">
              Corporate Launchpad
            </span>
            <h2 id="launchpad-help-title" className="text-xl sm:text-2xl font-extrabold tracking-tight mt-2">
              Start Your Corporate Journey
            </h2>
            <p className="mt-1 text-xs sm:text-[13px] text-blue-100/90 leading-relaxed">
              Share your details to learn about the Corporate Launchpad, eligibility, program process and registration.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            aria-label="Close"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {viewMode === "form" && (
          <form onSubmit={handleSubmit} noValidate className="px-6 sm:px-8 py-6 space-y-5 max-h-[70vh] overflow-y-auto">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Corporate Launchpad Enquiry
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Complete the form and our team will contact you.
              </p>
            </div>

            {isProfileLoading && (
              <p role="status" className="text-xs text-slate-500">
                Loading profile...
              </p>
            )}

            {/* 01 · Personal Information */}
            <div className="space-y-4">
              <div className={SECTION_LABEL_CLASS}>01 · Personal Information</div>
              <div>
                <label htmlFor="help-fullName" className={LABEL_CLASS}>
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="help-fullName"
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => setField("fullName", e.target.value)}
                  placeholder="Enter your full name"
                  className={`${fieldClass(errors.fullName)} h-11 px-3.5`}
                />
                {errors.fullName && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.fullName}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="help-mobileNumber" className={LABEL_CLASS}>
                    Mobile Number <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="help-mobileNumber"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={formData.mobileNumber}
                    onChange={(e) =>
                      setField("mobileNumber", e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    placeholder="10-digit mobile number"
                    className={`${fieldClass(errors.mobileNumber)} h-11 px-3.5`}
                  />
                  {errors.mobileNumber && (
                    <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.mobileNumber}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="help-email" className={LABEL_CLASS}>
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="help-email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setField("email", e.target.value)}
                    placeholder="Enter email address"
                    className={`${fieldClass(errors.email)} h-11 px-3.5`}
                  />
                  {errors.email && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.email}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="help-city" className={LABEL_CLASS}>
                  Current City <span className="text-rose-600">*</span>
                </label>
                <input
                  id="help-city"
                  type="text"
                  value={formData.city}
                  onChange={(e) => setField("city", e.target.value)}
                  placeholder="Enter your city"
                  className={`${fieldClass(errors.city)} h-11 px-3.5`}
                />
                {errors.city && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.city}</p>}
              </div>
            </div>

            {/* 02 · Education Details */}
            <div className="space-y-4">
              <div className={SECTION_LABEL_CLASS}>02 · Education Details</div>
              <div>
                <label htmlFor="help-college" className={LABEL_CLASS}>
                  College / University Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="help-college"
                  type="text"
                  value={formData.college}
                  onChange={(e) => setField("college", e.target.value)}
                  placeholder="Enter institution name"
                  className={`${fieldClass(errors.college)} h-11 px-3.5`}
                />
                {errors.college && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.college}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SelectField
                  id="help-qualification"
                  label="Highest / Current Qualification"
                  required
                  value={formData.qualification}
                  onChange={(e) => setField("qualification", e.target.value)}
                  options={QUALIFICATION_OPTIONS}
                  placeholder="Select qualification"
                  error={errors.qualification}
                />
                <SelectField
                  id="help-academicStatus"
                  label="Academic Status"
                  required
                  value={formData.academicStatus}
                  onChange={(e) => setField("academicStatus", e.target.value)}
                  options={ACADEMIC_STATUS_OPTIONS}
                  placeholder="Select status"
                  error={errors.academicStatus}
                />
              </div>

              <SelectField
                id="help-passingYear"
                label="Passing Year"
                required
                value={formData.passingYear}
                onChange={(e) => setField("passingYear", e.target.value)}
                options={PASSING_YEAR_OPTIONS}
                placeholder="Select passing year"
                error={errors.passingYear}
              />
            </div>

            {/* 03 · Career Preferences */}
            <div className="space-y-4">
              <div className={SECTION_LABEL_CLASS}>03 · Career Preferences</div>
              <SelectField
                id="help-careerDomain"
                label="Preferred Career Domain"
                required
                value={formData.careerDomain}
                onChange={(e) => setField("careerDomain", e.target.value)}
                options={careerDomainOptions}
                placeholder="Select your preferred domain"
                error={errors.careerDomain}
              />
              <SelectField
                id="help-workMode"
                label="Preferred Work Mode"
                required
                value={formData.workMode}
                onChange={(e) => setField("workMode", e.target.value)}
                options={WORK_MODE_OPTIONS}
                placeholder="Select work mode"
                error={errors.workMode}
              />
              <div>
                <label htmlFor="help-preferredLocation" className={LABEL_CLASS}>
                  Preferred Job Location <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="help-preferredLocation"
                  type="text"
                  value={formData.preferredLocation}
                  onChange={(e) => setField("preferredLocation", e.target.value)}
                  placeholder="Enter preferred city or location"
                  className={`${fieldClass(errors.preferredLocation)} h-11 px-3.5`}
                />
              </div>
            </div>

            {/* 04 · Skills & Experience */}
            <div className="space-y-4">
              <div className={SECTION_LABEL_CLASS}>04 · Skills &amp; Experience</div>
              <SelectField
                id="help-experienceLevel"
                label="Current Experience Level"
                required
                value={formData.experienceLevel}
                onChange={(e) => setField("experienceLevel", e.target.value)}
                options={EXPERIENCE_LEVEL_OPTIONS}
                placeholder="Select experience level"
                error={errors.experienceLevel}
              />
              <div>
                <label htmlFor="help-skills" className={LABEL_CLASS}>
                  Key Skills <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="help-skills"
                  rows={3}
                  value={formData.skills}
                  onChange={(e) => setField("skills", e.target.value)}
                  placeholder="Mention your skills, tools or technologies"
                  className={`${fieldClass(errors.skills)} p-3.5 resize-y`}
                />
                {errors.skills && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.skills}</p>}
              </div>
            </div>

            {/* 05 · Program Availability */}
            <div className="space-y-4">
              <div className={SECTION_LABEL_CLASS}>05 · Program Availability</div>
              <SelectField
                id="help-joiningAvailability"
                label="When Would You Like to Start?"
                required
                value={formData.joiningAvailability}
                onChange={(e) => setField("joiningAvailability", e.target.value)}
                options={JOINING_AVAILABILITY_OPTIONS}
                placeholder="Select your availability"
                error={errors.joiningAvailability}
              />
              <SelectField
                id="help-programCommitment"
                label={`Are You Available for a ${programDuration}-Month Program?`}
                required
                value={formData.programCommitment}
                onChange={(e) => setField("programCommitment", e.target.value)}
                options={PROGRAM_COMMITMENT_OPTIONS}
                placeholder="Select your response"
                error={errors.programCommitment}
              />
            </div>

            {/* 06 · Enquiry Details */}
            <div className="space-y-4">
              <div className={SECTION_LABEL_CLASS}>06 · Enquiry Details</div>
              <SelectField
                id="help-topic"
                label="What Would You Like to Know?"
                required
                value={formData.topic}
                onChange={(e) => setField("topic", e.target.value)}
                options={topicLabels}
                placeholder="Select enquiry type"
                error={errors.topic}
              />
              <div>
                <label htmlFor="help-question" className={LABEL_CLASS}>
                  Your Question <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  id="help-question"
                  rows={3}
                  value={formData.question}
                  onChange={(e) => setField("question", e.target.value)}
                  placeholder="Write your question here..."
                  className={`${fieldClass(errors.question)} p-3.5 resize-y`}
                />
              </div>
            </div>

            {/* 07 · Contact Preferences */}
            <div className="space-y-4">
              <div className={SECTION_LABEL_CLASS}>07 · Contact Preferences</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SelectField
                  id="help-contactMethod"
                  label="Preferred Contact Method"
                  required
                  value={formData.contactMethod}
                  onChange={(e) => setField("contactMethod", e.target.value)}
                  options={CONTACT_METHOD_OPTIONS}
                  placeholder="Select method"
                  error={errors.contactMethod}
                />
                <SelectField
                  id="help-callbackTime"
                  label="Preferred Callback Time"
                  value={formData.callbackTime}
                  onChange={(e) => setField("callbackTime", e.target.value)}
                  options={CALLBACK_TIME_OPTIONS}
                  placeholder="Select time"
                />
              </div>
            </div>

            {/* Consent */}
            <div>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.consentAccepted}
                  onChange={(e) => setField("consentAccepted", e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#083D9B] cursor-pointer shrink-0"
                />
                <span className="text-[11px] text-slate-600 leading-relaxed">
                  I agree to be contacted by Hireshala regarding my Corporate Launchpad enquiry through phone, email, or WhatsApp.
                </span>
              </label>
              {errors.consentAccepted && (
                <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.consentAccepted}</p>
              )}
            </div>

            {/* Submit & Privacy */}
            <div className="pt-2 space-y-3">
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={loading}
                  className="h-11 px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 h-11 px-6 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] active:scale-[0.99] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin stroke-[2.5]" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <span>Submit Enquiry</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                    </>
                  )}
                </button>
              </div>
              <p className="text-center text-[11px] text-slate-400">
                Your information will be used for Corporate Launchpad enquiry and program-related communication.
              </p>
            </div>
          </form>
        )}

        {viewMode === "success" && (
          <div className="px-6 sm:px-8 py-9 text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6 stroke-[2.75]" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Enquiry Submitted Successfully!
              </h3>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                Thank you for contacting Hireshala. Your enquiry has been recorded. Please keep your ticket number for future communication.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="block text-[10px] text-slate-400 font-semibold uppercase">Ticket Number</span>
                <strong className="block text-xs font-bold text-[#083D9B] mt-1">{supportTicket}</strong>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="block text-[10px] text-slate-400 font-semibold uppercase">Enquiry Date &amp; Time</span>
                <strong className="block text-xs font-semibold text-slate-800 mt-1">
                  {formatTicketDate(ticketInfo?.createdAt)}
                </strong>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="block text-[10px] text-slate-400 font-semibold uppercase">Status</span>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-bold">
                  {ticketInfo?.status || "Pending"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full h-11 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] text-white font-bold text-xs sm:text-sm transition cursor-pointer"
            >
              Done
            </button>
          </div>
        )}

        {viewMode === "existing" && (
          <div className="px-6 sm:px-8 py-9 text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                You Already Have an Active Enquiry
              </h3>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
                Your previous enquiry is still being processed. To avoid duplicate requests, you can submit a new enquiry only after this one has been resolved.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="block text-[10px] text-slate-400 font-semibold uppercase">Ticket Number</span>
                <strong className="block text-xs font-bold text-[#083D9B] mt-1">{supportTicket}</strong>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="block text-[10px] text-slate-400 font-semibold uppercase">Enquiry Date &amp; Time</span>
                <strong className="block text-xs font-semibold text-slate-800 mt-1">
                  {formatTicketDate(ticketInfo?.createdAt)}
                </strong>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="block text-[10px] text-slate-400 font-semibold uppercase">Status</span>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-bold">
                  {ticketInfo?.status || "Pending"}
                </span>
              </div>
            </div>

            <div className="bg-blue-50/80 border border-blue-200/80 rounded-xl p-3.5 text-left text-xs text-slate-600 leading-relaxed">
              For an update on your enquiry, please contact our support team using the email address below. Make sure to include your ticket number so we can assist you faster.
              <div className="mt-2 font-semibold text-slate-800">
                Email:{" "}
                <a href={supportMailto} className="text-[#083D9B] hover:underline break-all">
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href={supportMailto}
                className="w-full h-11 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] text-white font-bold text-xs sm:text-sm flex items-center justify-center transition"
              >
                Contact Support
              </a>
              <button
                type="button"
                onClick={handleClose}
                className="w-full h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
