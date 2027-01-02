import { useEffect, useMemo, useState } from "react";
import { X, ArrowRight, Loader2, Check, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import PrivateApi from "../../../../../utils/privateApi";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";
import { useProfilePrefillSync } from "../../../../../hooks/useProfilePrefillSync";
import {
  resolvePastedInputValue,
  validateNonNumericTextField,
} from "../../../../../utils/helper/validation";
import { tokenStorage } from "../../../../../utils/helper/tokenStorage";
import { formatRupees, readLaunchpadPricing } from "../utils/launchpadPricing";

const SUPPORT_EMAIL = "support@hireshala.com";
const MAX_SKILLS_LENGTH = 2000;

const HELP_SELECT_OPTIONS = {
  qualification: ["Diploma", "B.Tech / B.E.", "BCA", "MCA", "BBA", "MBA", "B.Com", "M.Com", "B.Sc", "M.Sc", "BA", "MA", "Other"],
  academicStatus: ["Currently Studying", "Final Year Student", "Recently Graduated", "Postgraduate", "Other"],
  passingYear: ["2025", "2026", "2027", "2028", "2029", "2030", "Other"],
  careerDomain: ["Software Development", "Web Development", "Data Science & AI", "Cloud Computing & DevOps", "Cybersecurity", "Digital Marketing", "Business Development", "Sales & Marketing", "Human Resources", "Finance & Accounting", "Operations & Management", "Other"],
  workMode: ["Remote", "On-site", "Hybrid", "Open to All"],
  experienceLevel: ["Fresher - No Work Experience", "Internship Experience", "Less than 1 Year", "1–2 Years", "More than 2 Years"],
  joiningAvailability: ["Immediately", "Within 15 Days", "Within 1 Month", "Within 2 Months", "Within 3 Months", "After 3 Months", "Flexible"],
  programCommitment: ["Yes, I am available", "I need more information"],
  contactMethod: ["Phone Call", "WhatsApp", "Email"],
  callbackTime: ["10 AM – 1 PM", "1 PM – 4 PM", "4 PM – 6 PM"],
};

const TEXT_ONLY_FIELD_RULES = {
  city: {
    requiredMessage: "Current city is required",
    numericOnlyMessage: "Please enter a valid city name, not only numbers",
  },
  college: {
    requiredMessage: "College / university name is required",
    numericOnlyMessage: "Please enter a valid college or university name, not only numbers",
  },
};

const REQUIRED_FIELDS = [
  ["qualification", "Please select your qualification", false],
  ["academicStatus", "Please select your academic status", false],
  ["passingYear", "Please select your passing year", false],
  ["workMode", "Please select your preferred work mode", false],
  ["experienceLevel", "Please select your experience level", false],
  ["skills", "Please mention your key skills", true],
  ["joiningAvailability", "Please select when you can start", false],
  ["topic", "Please select what you would like to know", false],
  ["contactMethod", "Please select your preferred contact method", false],
];

const readActiveProfileNames = (programData) =>
  (Array.isArray(programData?.profiles) ? programData.profiles : [])
    .filter((profile) => profile?.isActive !== false)
    .map((profile) => String(profile?.profileName || "").trim())
    .filter(Boolean);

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
  otherCareerDomain: "",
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

const LABEL_CLS = "block text-xs font-semibold text-slate-700 mb-1.5";
const SECTION_CLS = "text-[11px] font-bold uppercase tracking-wider text-[#083D9B] pb-2 border-b border-slate-200/80";
const ERR_CLS = "mt-1 text-[11px] text-rose-600 font-medium";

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
  const map = { NEW: "Pending", PENDING: "Pending", IN_PROGRESS: "In Progress", RESOLVED: "Resolved", CLOSED: "Closed" };
  return map[String(status || "PENDING").toUpperCase()] || status || "Pending";
};

const resolveTicketNumber = (record) =>
  record?.ticketNumber || (record?.id ? `CLP-${String(record.id).slice(-6).toUpperCase()}` : "—");

function FieldLabel({ htmlFor, label, required, optional }) {
  return (
    <label htmlFor={htmlFor} className={LABEL_CLS}>
      {label}{" "}
      {required && <span className="text-rose-600">*</span>}
      {optional && <span className="text-slate-400 font-normal">(Optional)</span>}
    </label>
  );
}

function TextField({ id, label, required, optional, multiline, error, ...props }) {
  const readOnlyCls = props.readOnly ? "bg-slate-100 text-slate-600 cursor-not-allowed focus:bg-slate-100" : "";
  return (
    <div>
      <FieldLabel htmlFor={id} label={label} required={required} optional={optional} />
      {multiline ? (
        <textarea id={id} rows={3} aria-invalid={Boolean(error)} {...props} className={`${fieldClass(error)} p-3.5 resize-y`} />
      ) : (
        <input id={id} aria-invalid={Boolean(error)} {...props} className={`${fieldClass(error)} ${readOnlyCls} h-11 px-3.5`} />
      )}
      {error && <p className={ERR_CLS}>{error}</p>}
    </div>
  );
}

function SelectField({ id, label, required, value, onChange, options, placeholder, error }) {
  return (
    <div>
      <FieldLabel htmlFor={id} label={label} required={required} />
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={onChange}
          className={`${fieldClass(error)} h-11 px-3.5 pr-9 appearance-none`}
        >
          <option value="" disabled>{placeholder}</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 border-x-[5px] border-x-transparent border-t-[6px] border-t-slate-600" />
      </div>
      {error && <p className={ERR_CLS}>{error}</p>}
    </div>
  );
}

function TicketStatusView({ mode, ticketInfo, supportMailto, onClose }) {
  const isExisting = mode === "existing";
  const ticket = ticketInfo?.ticketNumber || "—";
  const cards = [
    { label: "Ticket Number", value: ticket, cls: "font-bold text-[#083D9B]" },
    { label: "Enquiry Date & Time", value: formatTicketDate(ticketInfo?.createdAt), cls: "font-semibold text-slate-800" },
  ];

  return (
    <div className="px-6 sm:px-8 py-9 text-center space-y-5 flex-1 min-h-0 overflow-y-auto">
      <div
        className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
          isExisting ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
        }`}
      >
        {isExisting ? <AlertCircle className="w-6 h-6 stroke-[2.5]" /> : <Check className="w-6 h-6 stroke-[2.75]" />}
      </div>
      <div>
        <h3 className="text-lg font-extrabold text-slate-900">
          {isExisting ? "You Already Have an Active Enquiry" : "Enquiry Submitted Successfully!"}
        </h3>
        <p className="mt-1.5 text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
          {isExisting
            ? "Your previous enquiry is still being processed. To avoid duplicate requests, you can submit a new enquiry only after this one has been resolved."
            : "Thank you for contacting Hireshala. Your enquiry has been recorded. Please keep your ticket number for future communication."}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
        {cards.map((c) => (
          <div key={c.label} className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <span className="block text-[10px] text-slate-400 font-semibold uppercase">{c.label}</span>
            <strong className={`block text-xs mt-1 ${c.cls}`}>{c.value}</strong>
          </div>
        ))}
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <span className="block text-[10px] text-slate-400 font-semibold uppercase">Status</span>
          <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-bold">
            {ticketInfo?.status || "Pending"}
          </span>
        </div>
      </div>

      {isExisting && (
        <div className="bg-blue-50/80 border border-blue-200/80 rounded-xl p-3.5 text-left text-xs text-slate-600 leading-relaxed">
          For an update on your enquiry, please contact our support team using the email address below. Make sure to include your ticket number so we can assist you faster.
          <div className="mt-2 font-semibold text-slate-800">
            Email:{" "}
            <a href={supportMailto} className="text-[#083D9B] hover:underline break-all">
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {isExisting && (
          <a
            href={supportMailto}
            className="w-full h-11 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] text-white font-bold text-xs sm:text-sm flex items-center justify-center transition"
          >
            Contact Support
          </a>
        )}
        <button
          type="button"
          onClick={onClose}
          className={
            isExisting
              ? "w-full h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm transition cursor-pointer"
              : "w-full h-11 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] text-white font-bold text-xs sm:text-sm transition cursor-pointer"
          }
        >
          {isExisting ? "Close" : "Done"}
        </button>
      </div>
    </div>
  );
}

export default function CorporateHelpModal({ isOpen, onClose, programData }) {
  const { profile, isLoading: isProfileLoading } = useCandidateProfile({ enabled: isOpen });
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [viewMode, setViewMode] = useState("form");
  const [ticketInfo, setTicketInfo] = useState(null);

  const topics = useMemo(() => buildTopics(programData), [programData]);
  const topicLabels = useMemo(() => topics.map((t) => t.label), [topics]);
  const careerDomainOptions = useMemo(() => {
    const active = readActiveProfileNames(programData);
    const base = active.length > 0 ? active : HELP_SELECT_OPTIONS.careerDomain;
    return base.includes("Other") ? base : [...base, "Other"];
  }, [programData]);
  const programDuration = Number(programData?.programDuration) > 0 ? Number(programData.programDuration) : 12;

  useProfilePrefillSync({ isOpen, isProfileLoading, profile, setForm: setFormData, setErrors });

  const lockedEmail = tokenStorage.resolveAuthenticatedEmail(profile);
  const isEmailLocked = Boolean(lockedEmail);
  const effectiveEmail = isEmailLocked ? lockedEmail : formData.email;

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
    if (name === "email" && isEmailLocked) {
      return;
    }
    let nextValue = value;
    if (name === "mobileNumber") {
      nextValue = String(value ?? "").replace(/\D/g, "").slice(0, 10);
    } else if (name === "skills") {
      nextValue = String(value ?? "").slice(0, MAX_SKILLS_LENGTH);
    }
    setFormData((prev) => ({
      ...prev,
      [name]: nextValue,
      ...(name === "careerDomain" && value !== "Other" ? { otherCareerDomain: "" } : {}),
    }));
    setErrors((prev) => {
      const clearOther = name === "careerDomain" && value !== "Other" && prev.otherCareerDomain;
      const textRule = TEXT_ONLY_FIELD_RULES[name];
      if (textRule) {
        const fieldError = validateNonNumericTextField(nextValue, textRule);
        if (prev[name] === fieldError) return prev;
        return { ...prev, [name]: fieldError };
      }
      if (!prev[name] && !clearOther) return prev;
      return {
        ...prev,
        ...(prev[name] ? { [name]: "" } : {}),
        ...(clearOther ? { otherCareerDomain: "" } : {}),
      };
    });
  };

  const handleTextFieldPaste = (name) => (event) => {
    const pastedValue = resolvePastedInputValue(event, formData[name]);
    if (pastedValue !== null) {
      setField(name, pastedValue);
    }
  };

  const validate = () => {
    const next = {};
    const trimmedMobile = formData.mobileNumber.trim();
    if (formData.fullName.trim().length < 2) next.fullName = "Full name must be at least 2 characters";
    if (!trimmedMobile) next.mobileNumber = "Please enter a valid 10-digit Indian mobile number";
    else if (!/^\d{10}$/.test(trimmedMobile)) next.mobileNumber = "Mobile number must be exactly 10 digits";
    else if (!/^[6-9]\d{9}$/.test(trimmedMobile)) next.mobileNumber = "Please enter a valid 10-digit Indian mobile number";
    if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(effectiveEmail.trim())) next.email = "Please enter a valid email address";
    REQUIRED_FIELDS.forEach(([key, msg, trim]) => {
      const val = trim ? formData[key].trim() : formData[key];
      if (!val) next[key] = msg;
    });
    Object.entries(TEXT_ONLY_FIELD_RULES).forEach(([key, rule]) => {
      const fieldError = validateNonNumericTextField(formData[key], {
        ...rule,
        checkRequired: true,
      });
      if (fieldError) next[key] = fieldError;
    });
    const trimmedSkills = formData.skills.trim();
    if (formData.skills.length > MAX_SKILLS_LENGTH) {
      next.skills = `Key skills cannot exceed ${MAX_SKILLS_LENGTH} characters`;
    } else if (trimmedSkills && /^\d+$/.test(trimmedSkills)) {
      next.skills = "Please enter a skill name, not only numbers";
    }
    if (!careerDomainOptions.includes(formData.careerDomain)) {
      next.careerDomain = "Please select your preferred career domain";
    } else if (formData.careerDomain === "Other" && !formData.otherCareerDomain.trim()) {
      next.otherCareerDomain = "Please specify your preferred career domain";
    } else if (formData.careerDomain === "Other" && formData.otherCareerDomain.trim().length > 150) {
      next.otherCareerDomain = "Preferred career domain cannot exceed 150 characters";
    }
    if (!formData.programCommitment) next.programCommitment = `Please confirm your availability for the ${programDuration}-month program`;
    if (!formData.consentAccepted) next.consentAccepted = "Please agree to be contacted regarding your enquiry";
    setErrors(next);
    return Object.keys(next).length === 0;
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
      const { otherCareerDomain, ...restForm } = formData;
      const resolvedCareerDomain =
        formData.careerDomain === "Other"
          ? otherCareerDomain.trim()
          : formData.careerDomain;
      const payload = {
        ...restForm,
        fullName: formData.fullName.trim(),
        mobileNumber: formData.mobileNumber.trim(),
        email: effectiveEmail.trim(),
        city: formData.city.trim(),
        college: formData.college.trim(),
        careerDomain: resolvedCareerDomain,
        preferredLocation: formData.preferredLocation.trim(),
        skills: formData.skills.trim(),
        question: formData.question.trim(),
        topic: topicValue,
        consentAccepted: Boolean(formData.consentAccepted),
      };
      const response = await PrivateApi.post("/premium/corporate-launchpad/help-enquiries", payload);
      const res = response.data;

      if (res && res.success !== false) {
        const saved = res.data || {};
        setTicketInfo({
          ticketNumber: resolveTicketNumber(saved),
          createdAt: saved.createdAt || new Date().toISOString(),
          status: displayTicketStatus(saved.status),
        });
        setViewMode("success");
        setFormData({
          ...EMPTY_FORM,
          email: isEmailLocked ? lockedEmail : "",
        });
        toast.success("Your enquiry has been submitted! Our team will contact you shortly.");
      } else {
        toast.error(res?.message || "Failed to submit enquiry. Please try again.");
      }
    } catch (err) {
      const errData = err?.response?.data;
      if (err?.response?.status === 409 && errData?.code === "ACTIVE_ENQUIRY_EXISTS") {
        const existing = errData.data || {};
        setTicketInfo({
          ticketNumber: resolveTicketNumber(existing),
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

  const selectProps = (id, key, label, placeholder, opts = HELP_SELECT_OPTIONS[key], required = true) => ({
    id,
    label,
    required,
    value: formData[key],
    onChange: (e) => setField(key, e.target.value),
    options: opts,
    placeholder,
    error: errors[key],
  });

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
        className="relative z-10 w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[92vh] flex flex-col bg-white text-slate-900 [color-scheme:light] rounded-3xl shadow-2xl border border-slate-200 overflow-hidden m-0 p-0 min-w-0"
      >
        <div className="bg-gradient-to-r from-[#062873] to-[#083D9B] px-6 sm:px-8 py-5 text-white flex items-start justify-between gap-4 shrink-0 min-w-0">
          <div className="min-w-0 flex-1">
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

        {viewMode === "form" ? (
          <form onSubmit={handleSubmit} noValidate className="px-6 sm:px-8 py-6 space-y-5 flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden break-words [overflow-wrap:anywhere]">
            <div>
              <h3 className="text-base font-bold text-slate-900">Corporate Launchpad Enquiry</h3>
              <p className="text-xs text-slate-500 mt-0.5">Complete the form and our team will contact you.</p>
            </div>

            {isProfileLoading && <p role="status" className="text-xs text-slate-500">Loading profile...</p>}

            <div className="space-y-4">
              <div className={SECTION_CLS}>01 · Personal Information</div>
              <TextField
                id="help-fullName"
                label="Full Name"
                required
                type="text"
                value={formData.fullName}
                onChange={(e) => setField("fullName", e.target.value)}
                placeholder="Enter your full name"
                error={errors.fullName}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TextField
                  id="help-mobileNumber"
                  label="Mobile Number"
                  required
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={formData.mobileNumber}
                  onChange={(e) => setField("mobileNumber", e.target.value)}
                  placeholder="10-digit mobile number"
                  error={errors.mobileNumber}
                />
                <TextField
                  id="help-email"
                  label="Email Address"
                  required
                  type="email"
                  value={effectiveEmail}
                  readOnly={isEmailLocked}
                  onChange={(e) => setField("email", e.target.value)}
                  onPaste={(e) => {
                    if (isEmailLocked) e.preventDefault();
                  }}
                  placeholder="Enter email address"
                  error={errors.email}
                />
              </div>
              <TextField
                id="help-city"
                label="Current City"
                required
                type="text"
                value={formData.city}
                onChange={(e) => setField("city", e.target.value)}
                onPaste={handleTextFieldPaste("city")}
                placeholder="Enter your city"
                error={errors.city}
              />
            </div>

            <div className="space-y-4">
              <div className={SECTION_CLS}>02 · Education Details</div>
              <TextField
                id="help-college"
                label="College / University Name"
                required
                type="text"
                value={formData.college}
                onChange={(e) => setField("college", e.target.value)}
                onPaste={handleTextFieldPaste("college")}
                placeholder="Enter institution name"
                error={errors.college}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SelectField {...selectProps("help-qualification", "qualification", "Highest / Current Qualification", "Select qualification")} />
                <SelectField {...selectProps("help-academicStatus", "academicStatus", "Academic Status", "Select status")} />
              </div>
              <SelectField {...selectProps("help-passingYear", "passingYear", "Passing Year", "Select passing year")} />
            </div>

            <div className="space-y-4">
              <div className={SECTION_CLS}>03 · Career Preferences</div>
              <SelectField {...selectProps("help-careerDomain", "careerDomain", "Preferred Career Domain", "Select your preferred domain", careerDomainOptions)} />
              {formData.careerDomain === "Other" && (
                <TextField
                  id="help-otherCareerDomain"
                  label="Specify Preferred Career Domain"
                  required
                  type="text"
                  maxLength={150}
                  value={formData.otherCareerDomain}
                  onChange={(e) => setField("otherCareerDomain", e.target.value)}
                  placeholder="Enter your preferred career domain"
                  error={errors.otherCareerDomain}
                />
              )}
              <SelectField {...selectProps("help-workMode", "workMode", "Preferred Work Mode", "Select work mode")} />
              <TextField
                id="help-preferredLocation"
                label="Preferred Job Location"
                optional
                type="text"
                value={formData.preferredLocation}
                onChange={(e) => setField("preferredLocation", e.target.value)}
                placeholder="Enter preferred city or location"
              />
            </div>

            <div className="space-y-4">
              <div className={SECTION_CLS}>04 · Skills &amp; Experience</div>
              <SelectField {...selectProps("help-experienceLevel", "experienceLevel", "Current Experience Level", "Select experience level")} />
              <TextField
                id="help-skills"
                label="Key Skills"
                required
                multiline
                maxLength={MAX_SKILLS_LENGTH}
                value={formData.skills}
                onChange={(e) => setField("skills", e.target.value)}
                placeholder="Mention your skills, tools or technologies"
                error={errors.skills}
              />
              <p
                className="mt-1 text-right text-[11px] text-slate-500"
                aria-live="polite"
              >
                {formData.skills.length} / {MAX_SKILLS_LENGTH} characters
              </p>
            </div>

            <div className="space-y-4">
              <div className={SECTION_CLS}>05 · Program Availability</div>
              <SelectField {...selectProps("help-joiningAvailability", "joiningAvailability", "When Would You Like to Start?", "Select your availability")} />
              <SelectField {...selectProps("help-programCommitment", "programCommitment", `Are You Available for a ${programDuration}-Month Program?`, "Select your response")} />
            </div>

            <div className="space-y-4">
              <div className={SECTION_CLS}>06 · Enquiry Details</div>
              <SelectField {...selectProps("help-topic", "topic", "What Would You Like to Know?", "Select enquiry type", topicLabels)} />
              <TextField
                id="help-question"
                label="Your Question"
                optional
                multiline
                value={formData.question}
                onChange={(e) => setField("question", e.target.value)}
                placeholder="Write your question here..."
              />
            </div>

            <div className="space-y-4">
              <div className={SECTION_CLS}>07 · Contact Preferences</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SelectField {...selectProps("help-contactMethod", "contactMethod", "Preferred Contact Method", "Select method")} />
                <SelectField {...selectProps("help-callbackTime", "callbackTime", "Preferred Callback Time", "Select time", HELP_SELECT_OPTIONS.callbackTime, false)} />
              </div>
            </div>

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
              {errors.consentAccepted && <p className={ERR_CLS}>{errors.consentAccepted}</p>}
            </div>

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
                  // className="flex-1 h-11 px-6 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] active:scale-[0.99] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"

                  className="flex-1 min-h-[46px] h-11 px-6 py-3 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] active:scale-[0.99] text-white font-bold text-xs sm:text-sm leading-normal inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                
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
        ) : (
          <TicketStatusView
            mode={viewMode}
            ticketInfo={ticketInfo}
            supportMailto={supportMailto}
            onClose={handleClose}
          />
        )}
      </dialog>
    </div>
  );
}
